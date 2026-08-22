#!/usr/bin/env python3
"""
Deep bulk sweep of all 229 remaining provider REVIEW rows after SAFE_WRITE batch 12.

This is one audit-only pass intended to replace many tiny workflows.

Safety:
- NO database access
- NO database writes
- NO ROR API requests
- TLS verification is never bypassed
- public HTTP(S) only
- redirects are revalidated
- same-host internal crawling only
- nothing is write-approved

Strategy:
- retry and normalize all prior official-site candidates
- include previously successful final URLs as entry points
- inspect more same-host institutional/about/contact/legal pages
- require strict exact-provider or very high multi-signal evidence for STRONG
- collision rows remain stricter than unique-ROR rows
"""

from __future__ import annotations

import argparse
import concurrent.futures
import html
import ipaddress
import json
import re
import socket
import time
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urljoin, urlparse, urlunparse

import requests
from bs4 import BeautifulSoup


EXPECTED = 229
TIMEOUT = 18
MAX_BYTES = 2_000_000
WORKERS = 10
MAX_ENTRY_PROBES = 6
MAX_INTERNAL_PROBES = 6

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "facebook.com", "linkedin.com", "instagram.com",
    "twitter.com", "x.com", "youtube.com", "unirank.org", "4icu.org",
    "free-apply.com", "studyportals.com", "mastersportal.com",
    "bachelorsportal.com", "phdportal.com", "hotcoursesabroad.com",
    "radon.nauka.gov.pl", "polon.nauka.gov.pl",
}

GENERIC_TOKENS = {
    "university", "universitat", "universite", "universita", "universidade",
    "universitatea", "universitetas", "universitet", "college", "school",
    "hochschule", "fachhochschule", "akademia", "academy", "ecole", "escola",
    "instituto", "institute", "institut", "superior", "superiore", "superieure",
    "higher", "applied", "sciences", "science", "studies", "education",
    "technology", "technische", "technological", "national", "nationale",
    "nacional", "state", "public", "private", "business", "arts", "art",
    "music", "design", "medical", "medicine", "gmbh", "ltd", "inc",
    "stichting", "hogeschool", "polytechnic", "faculty", "department",
    "of", "de", "der", "die", "des", "du", "da", "di", "della", "do", "dos",
    "the", "and", "et", "i", "im", "in", "zu", "fur", "für", "w", "u",
}

LINK_HINTS = (
    "about", "about-us", "aboutus", "institution", "university", "college",
    "school", "profile", "history", "mission", "vision", "organisation",
    "organization", "governance", "leadership", "rector", "president",
    "contact", "contacts", "impressum", "imprint", "legal", "privacy",
    "ueber", "uber", "wir-ueber-uns", "hochschule", "universitaet",
    "ateneo", "chi-siamo", "universita", "o-nas", "uczelnia", "kontakt",
    "a-propos", "presentation", "institut", "qui-sommes-nous",
    "identity", "who-we-are", "facts", "key-facts", "overview",
)

ERROR_MARKERS = (
    "404 not found",
    "page not found",
    "seite nicht gefunden",
    "fehler 404",
    "making sure you're not a bot",
    "access denied",
    "forbidden",
)


def norm(value: str | None) -> str:
    if not value:
        return ""
    value = unicodedata.normalize("NFD", value)
    value = "".join(c for c in value if unicodedata.category(c) != "Mn")
    value = value.casefold().replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def compact(value: str | None, limit: int = 500) -> str | None:
    if not value:
        return None
    value = re.sub(r"\s+", " ", html.unescape(value)).strip()
    return value[:limit] if value else None


def distinctive_tokens(name: str) -> list[str]:
    out = []
    for token in norm(name).split():
        if len(token) >= 3 and token not in GENERIC_TOKENS and token not in out:
            out.append(token)
    return out


def host_is_public(host: str) -> tuple[bool, str | None]:
    host = host.lower().rstrip(".")
    if any(part in host for part in BLOCKED_HOST_PARTS):
        return False, "blocked_host"
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        return False, "local_host"

    try:
        ip = ipaddress.ip_address(host)
        if (
            ip.is_private or ip.is_loopback or ip.is_link_local
            or ip.is_reserved or ip.is_multicast
        ):
            return False, "non_public_ip"
        return True, None
    except ValueError:
        pass

    try:
        infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except Exception:
        return True, None

    for info in infos:
        try:
            ip = ipaddress.ip_address(info[4][0])
        except ValueError:
            continue
        if (
            ip.is_private or ip.is_loopback or ip.is_link_local
            or ip.is_reserved or ip.is_multicast
        ):
            return False, "resolves_to_non_public_ip"

    return True, None


def safe_url(url: str) -> tuple[bool, str | None]:
    try:
        p = urlparse(url)
    except Exception:
        return False, "invalid_url"

    if p.scheme not in {"http", "https"} or not p.hostname:
        return False, "invalid_scheme_or_host"
    if p.username or p.password:
        return False, "credentials_in_url"

    return host_is_public(p.hostname)


def add_candidate(out: list[dict], seen: set[str], url: str | None, source: str):
    if not isinstance(url, str) or not url.strip():
        return

    try:
        p = urlparse(url.strip())
    except Exception:
        return

    if p.scheme not in {"http", "https"} or not p.hostname:
        return

    clean = urlunparse(p._replace(fragment=""))
    if clean in seen:
        return

    seen.add(clean)
    out.append({"url": clean, "source": source})


def entry_candidates(row: dict) -> list[dict]:
    out = []
    seen = set()

    # Previously successful evidence first.
    prev_best = row.get("previous_best_evidence") or {}
    add_candidate(out, seen, prev_best.get("final_url"), "previous_best_final")
    add_candidate(out, seen, prev_best.get("requested_url"), "previous_best_requested")

    # Prior successful probe finals.
    for collection_name in ("previous_entry_probes", "previous_internal_probes"):
        for probe in row.get(collection_name) or []:
            if probe.get("network_ok"):
                add_candidate(out, seen, probe.get("final_url"), collection_name + "_final")
                add_candidate(out, seen, probe.get("requested_url"), collection_name + "_requested")

    # ROR/current/pinned sources.
    for url in row.get("current_ror_websites") or []:
        add_candidate(out, seen, url, "ror_current_website")
        try:
            p = urlparse(url)
            if p.hostname:
                add_candidate(out, seen, f"https://{p.hostname}/", "ror_https_root")
        except Exception:
            pass

    for domain in row.get("current_ror_domains") or []:
        if isinstance(domain, str) and domain.strip():
            add_candidate(out, seen, f"https://{domain.strip().lower()}/", "ror_domain")

    add_candidate(out, seen, row.get("old_proposed_website"), "old_proposed")

    for url in row.get("curated_current_candidates") or []:
        add_candidate(out, seen, url, "curated_current")

    for url in row.get("recovery_probe_urls") or []:
        add_candidate(out, seen, url, "previous_recovery_probe")

    return out[:MAX_ENTRY_PROBES]


def walk_json(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk_json(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk_json(child)


def extract_page(body: bytes, final_url: str) -> dict:
    text = body.decode("utf-8", errors="replace")
    soup = BeautifulSoup(text, "html.parser")

    title = compact(soup.title.get_text(" ", strip=True) if soup.title else None)
    h1_tag = soup.find("h1")
    h1 = compact(h1_tag.get_text(" ", strip=True) if h1_tag else None)

    meta_values = []
    for attrs in (
        {"property": "og:site_name"},
        {"name": "application-name"},
        {"name": "apple-mobile-web-app-title"},
    ):
        tag = soup.find("meta", attrs=attrs)
        if tag and tag.get("content"):
            value = compact(str(tag["content"]))
            if value and value not in meta_values:
                meta_values.append(value)

    jsonld_names = []
    for tag in soup.find_all("script", attrs={"type": "application/ld+json"}):
        raw = tag.string or tag.get_text(" ", strip=True)
        if not raw:
            continue
        try:
            payload = json.loads(raw)
        except Exception:
            continue

        for node in walk_json(payload):
            node_type = node.get("@type")
            types = node_type if isinstance(node_type, list) else [node_type]
            types = {str(x).lower() for x in types if x}
            if not types.intersection({
                "organization", "educationalorganization",
                "collegeoruniversity", "school",
            }):
                continue

            value = node.get("name")
            if isinstance(value, str):
                value = compact(value)
                if value and value not in jsonld_names:
                    jsonld_names.append(value)

    links = []
    seen_links = set()
    final_host = (urlparse(final_url).hostname or "").lower()

    for tag in soup.find_all("a", href=True):
        raw_href = str(tag.get("href") or "").strip()
        if not raw_href or raw_href.startswith(("#", "mailto:", "tel:", "javascript:")):
            continue

        absolute = urljoin(final_url, raw_href)
        try:
            p = urlparse(absolute)
        except Exception:
            continue

        if p.scheme not in {"http", "https"} or not p.hostname:
            continue
        if p.hostname.lower() != final_host:
            continue

        clean = urlunparse(p._replace(fragment=""))
        if clean in seen_links:
            continue

        anchor = compact(tag.get_text(" ", strip=True), 200) or ""
        haystack = f"{p.path} {anchor}".casefold()
        score = sum(1 for hint in LINK_HINTS if hint in haystack)
        if score <= 0:
            continue

        seen_links.add(clean)
        links.append({"url": clean, "anchor": anchor, "score": score})

    links.sort(key=lambda item: (-item["score"], len(item["url"])))

    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()

    body_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))[:300_000]

    return {
        "signals": {
            "title": title,
            "h1": h1,
            "meta_site_names": meta_values,
            "jsonld_org_names": jsonld_names[:20],
        },
        "body_text": body_text,
        "internal_links": links[:30],
    }


def identity_evidence(row: dict, page: dict) -> dict:
    provider_name = row["provider_name"]
    ror_name = row.get("best_current_ror_name") or ""

    signals = page.get("signals") or {}
    metadata_values = [
        signals.get("title"),
        signals.get("h1"),
        *(signals.get("meta_site_names") or []),
        *(signals.get("jsonld_org_names") or []),
    ]

    metadata = " ".join(norm(v) for v in metadata_values if v)
    body = norm(page.get("body_text"))
    combined = f"{metadata} {body}"

    provider_n = norm(provider_name)
    ror_n = norm(ror_name)

    provider_exact_metadata = bool(provider_n and provider_n in metadata)
    provider_exact_body = bool(provider_n and provider_n in body)
    ror_exact_metadata = bool(ror_n and ror_n in metadata)
    ror_exact_body = bool(ror_n and ror_n in body)

    provider_tokens = distinctive_tokens(provider_name)
    ror_tokens = distinctive_tokens(ror_name)

    provider_matched = [t for t in provider_tokens if t in combined]
    ror_matched = [t for t in ror_tokens if t in combined]

    provider_cov = len(provider_matched) / len(provider_tokens) if provider_tokens else 0.0
    ror_cov = len(ror_matched) / len(ror_tokens) if ror_tokens else 0.0

    error_page = any(marker in metadata[:5000] for marker in ERROR_MARKERS)
    family = row["family"]

    if error_page:
        level = "DEEP_BULK_UNVERIFIED_ERROR_PAGE"

    elif family == "COLLISION":
        # Still intentionally strict for collision rows.
        if provider_exact_metadata:
            level = "DEEP_BULK_STRONG_COLLISION_EXACT_PROVIDER_METADATA"
        elif provider_exact_body and len(provider_tokens) >= 2:
            level = "DEEP_BULK_STRONG_COLLISION_EXACT_PROVIDER_BODY"
        elif (
            len(provider_tokens) >= 4
            and provider_cov >= 0.98
            and ror_cov >= 0.95
        ):
            level = "DEEP_BULK_MEDIUM_COLLISION_TOKENS"
        else:
            level = "DEEP_BULK_WEAK_COLLISION"

    else:
        if provider_exact_metadata:
            level = "DEEP_BULK_STRONG_EXACT_PROVIDER_METADATA"
        elif provider_exact_body and len(provider_tokens) >= 2:
            level = "DEEP_BULK_STRONG_EXACT_PROVIDER_BODY"
        elif (
            ror_exact_metadata
            and len(provider_tokens) >= 2
            and provider_cov >= 0.88
        ):
            level = "DEEP_BULK_STRONG_ROR_METADATA_PLUS_PROVIDER_TOKENS"
        elif (
            ror_exact_body
            and len(provider_tokens) >= 2
            and provider_cov >= 0.92
        ):
            level = "DEEP_BULK_STRONG_ROR_BODY_PLUS_PROVIDER_TOKENS"
        elif (
            len(provider_tokens) >= 3
            and provider_cov >= 0.98
            and ror_cov >= 0.95
        ):
            level = "DEEP_BULK_STRONG_COMBINED_TOKENS"
        elif (
            len(provider_tokens) >= 2
            and provider_cov >= 0.80
            and ror_cov >= 0.78
        ):
            level = "DEEP_BULK_MEDIUM_IDENTITY"
        else:
            level = "DEEP_BULK_WEAK_IDENTITY"

    return {
        "level": level,
        "provider_exact_in_metadata": provider_exact_metadata,
        "provider_exact_in_body": provider_exact_body,
        "ror_exact_in_metadata": ror_exact_metadata,
        "ror_exact_in_body": ror_exact_body,
        "provider_token_coverage": round(provider_cov, 4),
        "ror_token_coverage": round(ror_cov, 4),
        "provider_matched_tokens": provider_matched,
        "ror_matched_tokens": ror_matched,
    }


def fetch_page(url: str, row: dict) -> dict:
    started = time.monotonic()

    allowed, reason = safe_url(url)
    if not allowed:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": reason,
            "identity": {"level": "DEEP_BULK_UNVERIFIED_BLOCKED_TARGET"},
        }

    headers = {
        "User-Agent": "UniMatch-deep-bulk-remaining-provider-verification/1.0",
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.2",
    }

    try:
        with requests.get(
            url,
            headers=headers,
            timeout=TIMEOUT,
            allow_redirects=True,
            stream=True,
        ) as response:
            final_url = response.url
            final_allowed, final_reason = safe_url(final_url)

            if not final_allowed:
                return {
                    "requested_url": url,
                    "network_ok": False,
                    "status": response.status_code,
                    "final_url": final_url,
                    "error": f"unsafe_final_target:{final_reason}",
                    "identity": {"level": "DEEP_BULK_UNVERIFIED_BLOCKED_REDIRECT"},
                }

            chunks = []
            total = 0
            for chunk in response.iter_content(chunk_size=65536):
                if not chunk:
                    continue
                remaining = MAX_BYTES - total
                if remaining <= 0:
                    break
                chunks.append(chunk[:remaining])
                total += min(len(chunk), remaining)
                if total >= MAX_BYTES:
                    break

            body = b"".join(chunks)
            content_type = (response.headers.get("content-type") or "").lower()

            is_html = (
                "text/html" in content_type
                or "application/xhtml+xml" in content_type
                or b"<html" in body[:1000].lower()
            )

            if not is_html:
                return {
                    "requested_url": url,
                    "final_url": final_url,
                    "status": response.status_code,
                    "network_ok": False,
                    "error": "non_html",
                    "identity": {"level": "DEEP_BULK_UNVERIFIED_NON_HTML"},
                }

            page = extract_page(body, final_url)
            identity = identity_evidence(row, page)

            network_ok = (
                200 <= response.status_code < 400
                and urlparse(final_url).scheme.lower() == "https"
                and len(body) >= 500
            )

            return {
                "requested_url": url,
                "final_url": final_url,
                "status": response.status_code,
                "network_ok": network_ok,
                "redirect_count": len(response.history),
                "content_type": content_type or None,
                "bytes_sampled": len(body),
                "signals": page["signals"],
                "internal_links": page["internal_links"],
                "identity": identity,
                "elapsed_ms": int((time.monotonic() - started) * 1000),
                "error": None,
            }

    except Exception as exc:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": f"{type(exc).__name__}: {exc}",
            "identity": {"level": "DEEP_BULK_UNVERIFIED_EXCEPTION"},
            "elapsed_ms": int((time.monotonic() - started) * 1000),
        }


def rank(level: str) -> int:
    if level.startswith("DEEP_BULK_STRONG_"):
        return 100
    if level.startswith("DEEP_BULK_MEDIUM_"):
        return 50
    if level.startswith("DEEP_BULK_WEAK_"):
        return 10
    return 0


def verify_one(row: dict) -> dict:
    entry_results = []
    best_entry = None

    for candidate in entry_candidates(row):
        result = fetch_page(candidate["url"], row)
        entry_results.append({"source": candidate["source"], **result})

        if result.get("network_ok"):
            if (
                best_entry is None
                or rank((result.get("identity") or {}).get("level", ""))
                > rank((best_entry.get("identity") or {}).get("level", ""))
            ):
                best_entry = result

    internal_results = []

    # Collect internal candidates from every successful entry, not just one.
    candidate_links = []
    seen_links = set()

    for entry in entry_results:
        if not entry.get("network_ok"):
            continue
        final_host = (urlparse(entry.get("final_url") or "").hostname or "").lower()

        for link in entry.get("internal_links") or []:
            try:
                p = urlparse(link["url"])
            except Exception:
                continue
            if (p.hostname or "").lower() != final_host:
                continue
            if link["url"] in seen_links:
                continue
            seen_links.add(link["url"])
            candidate_links.append(link)

    candidate_links.sort(key=lambda item: (-item.get("score", 0), len(item["url"])))

    for link in candidate_links[:MAX_INTERNAL_PROBES]:
        result = fetch_page(link["url"], row)
        internal_results.append({
            "anchor": link.get("anchor"),
            "link_score": link.get("score"),
            **result,
        })

    viable = [
        r for r in entry_results + internal_results
        if r.get("network_ok")
    ]
    viable.sort(
        key=lambda r: rank((r.get("identity") or {}).get("level", "")),
        reverse=True,
    )

    best = viable[0] if viable else None
    level = (best.get("identity") or {}).get("level") if best else ""

    if level.startswith("DEEP_BULK_STRONG_"):
        deep_bulk_class = "DEEP_BULK_STRONG"
    elif level.startswith("DEEP_BULK_MEDIUM_"):
        deep_bulk_class = "DEEP_BULK_MEDIUM"
    elif best:
        deep_bulk_class = "DEEP_BULK_WEAK"
    else:
        deep_bulk_class = "DEEP_BULK_UNVERIFIED"

    return {
        **row,
        "entry_probes": entry_results,
        "internal_probes": internal_results,
        "deep_bulk_class": deep_bulk_class,
        "best_evidence": (
            {
                "requested_url": best.get("requested_url"),
                "final_url": best.get("final_url"),
                "identity": best.get("identity"),
                "signals": best.get("signals"),
            }
            if best else None
        ),
        "write_approved": False,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--candidates", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    payload = json.loads(Path(args.candidates).read_text(encoding="utf-8"))
    rows = payload.get("rows")

    if not isinstance(rows, list) or len(rows) != EXPECTED:
        raise SystemExit(f"Expected exactly {EXPECTED} candidates")

    ids = [row["provider_id"] for row in rows]
    if len(set(ids)) != EXPECTED:
        raise SystemExit("Duplicate provider IDs")

    results = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as executor:
        futures = {executor.submit(verify_one, row): row for row in rows}

        completed = 0
        for future in concurrent.futures.as_completed(futures):
            source = futures[future]

            try:
                result = future.result()
            except Exception as exc:
                result = {
                    **source,
                    "deep_bulk_class": "DEEP_BULK_EXCEPTION",
                    "error": f"{type(exc).__name__}: {exc}",
                    "write_approved": False,
                }

            results.append(result)
            completed += 1

            print(
                f"[{completed}/{EXPECTED}] "
                f"{result.get('family')} | "
                f"{result.get('country_code')} | "
                f"{result.get('provider_name')} | "
                f"{result.get('deep_bulk_class')}"
            )

    order = {row["provider_id"]: i for i, row in enumerate(rows)}
    results.sort(key=lambda row: order[row["provider_id"]])

    counts = Counter(row.get("deep_bulk_class") for row in results)

    family_counts = defaultdict(Counter)
    for row in results:
        family_counts[row["family"]][row.get("deep_bulk_class")] += 1

    strong = [row for row in results if row.get("deep_bulk_class") == "DEEP_BULK_STRONG"]
    medium = [row for row in results if row.get("deep_bulk_class") == "DEEP_BULK_MEDIUM"]
    remaining = [row for row in results if row not in strong and row not in medium]

    summary = {
        "batch": payload.get("batch"),
        "candidates": EXPECTED,
        "deep_bulk_class_counts": dict(sorted(counts.items())),
        "family_class_counts": {
            family: dict(sorted(counter.items()))
            for family, counter in sorted(family_counts.items())
        },
        "strong_candidates": len(strong),
        "medium_candidates": len(medium),
        "database_access": False,
        "database_writes": 0,
        "ror_requests": 0,
        "write_approved_rows": 0,
        "max_entry_probes_per_provider": MAX_ENTRY_PROBES,
        "max_internal_probes_per_provider": MAX_INTERNAL_PROBES,
        "tls_verification_bypassed": False,
        "next_gate": "ONE_ARTIFACT_AUDIT_BEFORE_ONE_BULK_SAFE_WRITE_BATCH13",
    }

    out = Path(args.output_dir)
    out.mkdir(parents=True, exist_ok=True)

    (out / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out / "deep-bulk-results.json").write_text(
        json.dumps({"summary": summary, "rows": results}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out / "strong-for-review.json").write_text(
        json.dumps(strong, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out / "medium-for-review.json").write_text(
        json.dumps(medium, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out / "still-review.json").write_text(
        json.dumps(remaining, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== DEEP BULK SWEEP ALL 229 REMAINING REVIEW PROVIDERS ===")
    print(f"Candidates:          {EXPECTED}")
    for key, value in sorted(counts.items()):
        print(f"{key:24} {value}")
    print(f"Strong candidates:   {len(strong)}")
    print(f"Medium candidates:   {len(medium)}")
    print("")
    print("By family:")
    for family, counter in sorted(family_counts.items()):
        print(f"  {family}: {dict(sorted(counter.items()))}")
    print("")
    print("Database access:     False")
    print("Database writes:     0")
    print("ROR requests:        0")
    print("Write approved:      0")
    print("TLS bypassed:        False")
    print(f"Output:              {out}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
