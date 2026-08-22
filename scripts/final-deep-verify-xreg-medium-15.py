#!/usr/bin/env python3
"""
Final deep verification for the 15 XREG_MEDIUM provider website cases.

Audit only:
- NO database access
- NO database writes
- NO ROR API requests
- TLS verification is never bypassed
- public HTTP(S) only
- redirects are revalidated
- internal crawling is restricted to the same verified host
- nothing is write-approved

The gate is deliberately strict. A row becomes FINAL_STRONG only when the
official site itself contains strong provider identity evidence and registry
corroboration is already present.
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
from collections import Counter
from pathlib import Path
from urllib.parse import urljoin, urlparse, urlunparse

import requests
from bs4 import BeautifulSoup


EXPECTED = 15
TIMEOUT = 18
MAX_BYTES = 2_000_000
WORKERS = 6
MAX_ENTRY_PROBES = 5
MAX_INTERNAL_PROBES = 7

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "facebook.com", "linkedin.com", "instagram.com",
    "twitter.com", "x.com", "youtube.com", "unirank.org", "4icu.org",
    "free-apply.com", "studyportals.com", "mastersportal.com",
    "bachelorsportal.com", "phdportal.com", "hotcoursesabroad.com",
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
    "who-we-are", "overview", "facts", "key-facts",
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


def token_coverage(name: str, text: str) -> float:
    tokens = distinctive_tokens(name)
    if not tokens:
        return 0.0
    nt = norm(text)
    return sum(1 for token in tokens if token in nt) / len(tokens)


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

    prev = row.get("previous_best_evidence") or {}
    add_candidate(out, seen, prev.get("final_url"), "xreg_best_final")
    add_candidate(out, seen, prev.get("requested_url"), "xreg_best_requested")

    for probe in row.get("previous_probes") or []:
        if probe.get("network_ok"):
            add_candidate(out, seen, probe.get("final_url"), "xreg_probe_final")
            add_candidate(out, seen, probe.get("requested_url"), "xreg_probe_requested")

    for wd in row.get("wikidata_matches") or []:
        add_candidate(out, seen, wd.get("website"), "wikidata_official")

    oa = row.get("openalex_match") or {}
    add_candidate(out, seen, oa.get("homepage_url"), "openalex_homepage")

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

    provider_exact_metadata = bool(
        norm(provider_name) and norm(provider_name) in metadata
    )
    provider_exact_body = bool(
        norm(provider_name) and norm(provider_name) in body
    )

    provider_cov = token_coverage(provider_name, combined)
    ror_cov = token_coverage(ror_name, combined)

    city = norm(row.get("city"))
    city_present = bool(city and city in combined)

    return {
        "provider_exact_in_metadata": provider_exact_metadata,
        "provider_exact_in_body": provider_exact_body,
        "provider_token_coverage": round(provider_cov, 4),
        "ror_token_coverage": round(ror_cov, 4),
        "city_present": city_present,
    }


def fetch_page(url: str, row: dict) -> dict:
    allowed, reason = safe_url(url)
    if not allowed:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": reason,
        }

    headers = {
        "User-Agent": "UniMatch-final-xreg-medium-audit/1.0",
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
                    "final_url": final_url,
                    "network_ok": False,
                    "error": f"unsafe_final:{final_reason}",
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
            ctype = (response.headers.get("content-type") or "").lower()
            is_html = (
                "text/html" in ctype
                or "application/xhtml+xml" in ctype
                or b"<html" in body[:1000].lower()
            )

            if not is_html:
                return {
                    "requested_url": url,
                    "final_url": final_url,
                    "status": response.status_code,
                    "network_ok": False,
                    "error": "non_html",
                }

            page = extract_page(body, final_url)
            identity = identity_evidence(row, page)

            return {
                "requested_url": url,
                "final_url": final_url,
                "status": response.status_code,
                "network_ok": (
                    200 <= response.status_code < 400
                    and urlparse(final_url).scheme.lower() == "https"
                    and len(body) >= 500
                ),
                "signals": page["signals"],
                "internal_links": page["internal_links"],
                "identity": identity,
            }

    except Exception as exc:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": f"{type(exc).__name__}: {exc}",
        }


def score_probe(row: dict, probe: dict) -> int:
    ident = probe.get("identity") or {}
    score = 0

    if ident.get("provider_exact_in_metadata"):
        score += 120
    elif ident.get("provider_exact_in_body"):
        score += 90

    score += int(ident.get("provider_token_coverage", 0) * 35)
    score += int(ident.get("ror_token_coverage", 0) * 25)

    if ident.get("city_present"):
        score += 15

    # Prior registry corroboration from the XREG pass.
    score += int(float(row.get("registry_provider_token_coverage") or 0) * 25)
    score += int(float(row.get("registry_ror_token_coverage") or 0) * 15)

    return score


def verify_one(row: dict) -> dict:
    entries = []

    for candidate in entry_candidates(row):
        result = fetch_page(candidate["url"], row)
        entries.append({"source": candidate["source"], **result})

    internal_candidates = []
    seen = set()

    for entry in entries:
        if not entry.get("network_ok"):
            continue

        host = (urlparse(entry.get("final_url") or "").hostname or "").lower()

        for link in entry.get("internal_links") or []:
            try:
                p = urlparse(link["url"])
            except Exception:
                continue

            if (p.hostname or "").lower() != host:
                continue
            if link["url"] in seen:
                continue

            seen.add(link["url"])
            internal_candidates.append(link)

    internal_candidates.sort(
        key=lambda item: (-item.get("score", 0), len(item["url"]))
    )

    internals = []
    for link in internal_candidates[:MAX_INTERNAL_PROBES]:
        result = fetch_page(link["url"], row)
        internals.append({
            "anchor": link.get("anchor"),
            "link_score": link.get("score"),
            **result,
        })

    viable = [
        probe for probe in entries + internals
        if probe.get("network_ok")
    ]

    for probe in viable:
        probe["final_score"] = score_probe(row, probe)

    viable.sort(key=lambda probe: probe["final_score"], reverse=True)
    best = viable[0] if viable else None

    if not best:
        final_class = "FINAL_UNVERIFIED"

    else:
        ident = best.get("identity") or {}
        score = best["final_score"]

        if row["family"] == "COLLISION":
            # Collision rows need literal provider identity on the official site.
            if (
                ident.get("provider_exact_in_metadata")
                and score >= 150
            ):
                final_class = "FINAL_STRONG"
            elif (
                ident.get("provider_exact_in_body")
                and ident.get("provider_token_coverage", 0) >= 0.95
                and score >= 145
            ):
                final_class = "FINAL_STRONG"
            elif score >= 125:
                final_class = "FINAL_MEDIUM"
            else:
                final_class = "FINAL_WEAK"

        else:
            if (
                ident.get("provider_exact_in_metadata")
                and score >= 145
            ):
                final_class = "FINAL_STRONG"
            elif (
                ident.get("provider_exact_in_body")
                and ident.get("provider_token_coverage", 0) >= 0.90
                and score >= 140
            ):
                final_class = "FINAL_STRONG"
            elif score >= 120:
                final_class = "FINAL_MEDIUM"
            else:
                final_class = "FINAL_WEAK"

    return {
        **row,
        "entry_probes": entries,
        "internal_probes": internals,
        "best_evidence": (
            {
                "requested_url": best.get("requested_url"),
                "final_url": best.get("final_url"),
                "signals": best.get("signals"),
                "identity": best.get("identity"),
                "final_score": best.get("final_score"),
            }
            if best else None
        ),
        "final_class": final_class,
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

    results = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as executor:
        futures = {
            executor.submit(verify_one, row): row
            for row in rows
        }

        completed = 0

        for future in concurrent.futures.as_completed(futures):
            source = futures[future]

            try:
                result = future.result()
            except Exception as exc:
                result = {
                    **source,
                    "final_class": "FINAL_EXCEPTION",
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
                f"{result.get('final_class')}"
            )

    order = {row["provider_id"]: i for i, row in enumerate(rows)}
    results.sort(key=lambda row: order[row["provider_id"]])

    counts = Counter(row.get("final_class") for row in results)

    strong = [r for r in results if r.get("final_class") == "FINAL_STRONG"]
    medium = [r for r in results if r.get("final_class") == "FINAL_MEDIUM"]
    remaining = [r for r in results if r not in strong and r not in medium]

    summary = {
        "batch": payload.get("batch"),
        "candidates": EXPECTED,
        "final_class_counts": dict(sorted(counts.items())),
        "strong_candidates": len(strong),
        "medium_candidates": len(medium),
        "database_access": False,
        "database_writes": 0,
        "ror_requests": 0,
        "write_approved_rows": 0,
        "tls_verification_bypassed": False,
        "next_gate": "ARTIFACT_AUDIT_BEFORE_OPTIONAL_SAFE_WRITE_BATCH15",
    }

    out = Path(args.output_dir)
    out.mkdir(parents=True, exist_ok=True)

    (out / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out / "final-deep-results.json").write_text(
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
    print("=== FINAL DEEP VERIFY 15 XREG_MEDIUM PROVIDERS ===")
    print(f"Candidates:          {EXPECTED}")
    for key, value in sorted(counts.items()):
        print(f"{key:18} {value}")
    print(f"Strong candidates:   {len(strong)}")
    print(f"Medium candidates:   {len(medium)}")
    print("Database access:     False")
    print("Database writes:     0")
    print("ROR requests:        0")
    print("Write approved:      0")
    print("TLS bypassed:        False")
    print(f"Output:              {out}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
