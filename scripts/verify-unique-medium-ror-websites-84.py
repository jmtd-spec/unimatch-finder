#!/usr/bin/env python3
"""
Verify 84 UNIQUE_MEDIUM_CURRENT_NAME provider websites.

Audit-only workflow:
- NO Supabase/database access
- NO database writes
- NO ROR requests (ROR metadata is already pinned in the candidate file)
- probes only public candidate URLs derived from current ROR metadata and the old proposal
- TLS verification is never bypassed
- nothing is write-approved

Because the ROR name similarity is only medium (0.80 <= score < 0.90),
the website evidence gate is intentionally stricter than the previous 47-row pass.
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


EXPECTED = 84
TIMEOUT = 15
MAX_BYTES = 2_000_000
WORKERS = 10
MAX_PROBES_PER_PROVIDER = 5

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
    "instituto", "institute", "superior", "superiore", "superieure", "higher",
    "applied", "sciences", "science", "studies", "education", "technology",
    "technische", "technological", "national", "nationale", "nacional", "state",
    "public", "private", "business", "arts", "art", "music", "design",
    "medical", "medicine", "gmbh", "ltd", "inc", "sro", "ops", "as",
    "of", "de", "der", "die", "des", "du", "da", "di", "della", "do", "dos",
    "the", "and", "et", "i", "im", "in", "zu", "fur", "für", "w", "u",
}

ERROR_MARKERS = (
    "404 not found",
    "page not found",
    "seite nicht gefunden",
    "fehler 404",
    "making sure you're not a bot",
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
    tokens = [
        token for token in norm(name).split()
        if len(token) >= 3 and token not in GENERIC_TOKENS
    ]
    out = []
    for token in tokens:
        if token not in out:
            out.append(token)
    return out


def host_is_public(host: str) -> tuple[bool, str | None]:
    host = host.lower().rstrip(".")

    if any(part in host for part in BLOCKED_HOST_PARTS):
        return False, "blocked_host"
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        return False, "local_host"

    try:
        direct_ip = ipaddress.ip_address(host)
        if (
            direct_ip.is_private
            or direct_ip.is_loopback
            or direct_ip.is_link_local
            or direct_ip.is_reserved
            or direct_ip.is_multicast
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
        raw = info[4][0]
        try:
            ip = ipaddress.ip_address(raw)
        except ValueError:
            continue
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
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


def build_candidates(row: dict) -> list[dict]:
    out = []
    seen = set()

    for url in row.get("current_ror_websites") or []:
        add_candidate(out, seen, url, "ror_current_website")

        try:
            p = urlparse(url)
        except Exception:
            continue

        if p.hostname:
            add_candidate(
                out,
                seen,
                f"https://{p.hostname}/",
                "ror_website_https_root",
            )
            if p.scheme == "http":
                add_candidate(
                    out,
                    seen,
                    urlunparse(p._replace(scheme="https")),
                    "ror_website_https_upgrade",
                )

    for domain in row.get("current_ror_domains") or []:
        if isinstance(domain, str) and domain.strip():
            add_candidate(
                out,
                seen,
                f"https://{domain.strip().lower()}/",
                "ror_current_domain",
            )

    old = row.get("old_proposed_website")
    add_candidate(out, seen, old, "old_proposed_website")

    if isinstance(old, str):
        try:
            p = urlparse(old)
            if p.hostname:
                add_candidate(
                    out,
                    seen,
                    f"https://{p.hostname}/",
                    "old_proposed_https_root",
                )
                if p.scheme == "http":
                    add_candidate(
                        out,
                        seen,
                        urlunparse(p._replace(scheme="https")),
                        "old_proposed_https_upgrade",
                    )
        except Exception:
            pass

    return out[:MAX_PROBES_PER_PROVIDER]


def walk_json(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk_json(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk_json(child)


def extract_signals(body: bytes, final_url: str) -> dict:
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
            t = node.get("@type")
            types = t if isinstance(t, list) else [t]
            types = {str(x).lower() for x in types if x}

            if not types.intersection({
                "organization",
                "educationalorganization",
                "collegeoruniversity",
                "school",
            }):
                continue

            value = node.get("name")
            if isinstance(value, str):
                value = compact(value)
                if value and value not in jsonld_names:
                    jsonld_names.append(value)

    canonical = None
    for tag in soup.find_all("link"):
        rel = tag.get("rel") or []
        rel_values = [
            str(value).lower()
            for value in (rel if isinstance(rel, list) else [rel])
        ]
        if "canonical" in rel_values and tag.get("href"):
            canonical = urljoin(final_url, str(tag["href"]).strip())
            break

    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()

    body_text = re.sub(
        r"\s+",
        " ",
        soup.get_text(" ", strip=True),
    )[:200_000]

    return {
        "title": title,
        "h1": h1,
        "meta_site_names": meta_values,
        "jsonld_org_names": jsonld_names[:20],
        "canonical": canonical,
        "body_text": body_text,
    }


def identity_evidence(
    provider_name: str,
    ror_name: str | None,
    signals: dict,
) -> dict:
    provider_norm = norm(provider_name)
    ror_norm = norm(ror_name)

    metadata_values = [
        signals.get("title"),
        signals.get("h1"),
        *(signals.get("meta_site_names") or []),
        *(signals.get("jsonld_org_names") or []),
    ]

    metadata_blob = " ".join(norm(v) for v in metadata_values if v)
    body_blob = norm(signals.get("body_text"))
    all_text = f"{metadata_blob} {body_blob}"

    provider_exact_metadata = bool(
        provider_norm and provider_norm in metadata_blob
    )
    provider_exact_body = bool(
        provider_norm and provider_norm in body_blob
    )
    ror_exact_metadata = bool(
        ror_norm and ror_norm in metadata_blob
    )
    ror_exact_body = bool(
        ror_norm and ror_norm in body_blob
    )

    provider_tokens = distinctive_tokens(provider_name)
    ror_tokens = distinctive_tokens(ror_name or "")

    provider_matched = [
        token for token in provider_tokens
        if token in all_text
    ]
    ror_matched = [
        token for token in ror_tokens
        if token in all_text
    ]

    provider_coverage = (
        len(provider_matched) / len(provider_tokens)
        if provider_tokens else 0.0
    )
    ror_coverage = (
        len(ror_matched) / len(ror_tokens)
        if ror_tokens else 0.0
    )

    error_page = any(
        marker in metadata_blob[:4000]
        for marker in ERROR_MARKERS
    )

    # Stricter strong gates than the 47-row high-name pass.
    if error_page:
        level = "UNVERIFIED_ERROR_PAGE"

    elif provider_exact_metadata:
        level = "STRONG_EXACT_PROVIDER_METADATA"

    elif provider_exact_body and len(provider_tokens) >= 2:
        level = "STRONG_EXACT_PROVIDER_BODY"

    elif (
        ror_exact_metadata
        and len(provider_tokens) >= 2
        and provider_coverage >= 0.85
    ):
        level = "STRONG_ROR_METADATA_PLUS_PROVIDER_TOKENS"

    elif (
        len(provider_tokens) >= 3
        and provider_coverage >= 0.90
        and ror_coverage >= 0.90
    ):
        level = "STRONG_PROVIDER_AND_ROR_TOKENS"

    elif (
        ror_exact_body
        and len(provider_tokens) >= 2
        and provider_coverage >= 0.75
    ):
        level = "MEDIUM_ROR_BODY_PLUS_PROVIDER_TOKENS"

    elif (
        len(provider_tokens) >= 2
        and provider_coverage >= 0.70
        and ror_coverage >= 0.70
    ):
        level = "MEDIUM_PROVIDER_AND_ROR_TOKENS"

    else:
        level = "WEAK_SITE_IDENTITY"

    return {
        "level": level,
        "provider_exact_in_metadata": provider_exact_metadata,
        "provider_exact_in_body": provider_exact_body,
        "ror_name_exact_in_metadata": ror_exact_metadata,
        "ror_name_exact_in_body": ror_exact_body,
        "provider_distinctive_tokens": provider_tokens,
        "provider_matched_tokens": provider_matched,
        "provider_token_coverage": round(provider_coverage, 4),
        "ror_distinctive_tokens": ror_tokens,
        "ror_matched_tokens": ror_matched,
        "ror_token_coverage": round(ror_coverage, 4),
    }


def probe(
    url: str,
    provider_name: str,
    ror_name: str | None,
) -> dict:
    started = time.monotonic()

    allowed, reason = safe_url(url)
    if not allowed:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": reason,
            "identity": {"level": "UNVERIFIED_BLOCKED_TARGET"},
        }

    headers = {
        "User-Agent": "UniMatch-provider-unique-medium-verification/1.0",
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
                    "identity": {"level": "UNVERIFIED_BLOCKED_REDIRECT"},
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

            content_type = (
                response.headers.get("content-type") or ""
            ).lower()

            is_html = (
                "text/html" in content_type
                or "application/xhtml+xml" in content_type
                or b"<html" in body[:1000].lower()
            )

            signals = {
                "title": None,
                "h1": None,
                "meta_site_names": [],
                "jsonld_org_names": [],
                "canonical": None,
                "body_text": "",
            }

            if is_html:
                signals = extract_signals(body, final_url)

            identity = (
                identity_evidence(
                    provider_name,
                    ror_name,
                    signals,
                )
                if is_html
                else {"level": "UNVERIFIED_NON_HTML"}
            )

            network_ok = (
                200 <= response.status_code < 400
                and urlparse(final_url).scheme.lower() == "https"
                and is_html
                and len(body) >= 500
            )

            public_signals = {
                key: value
                for key, value in signals.items()
                if key != "body_text"
            }

            return {
                "requested_url": url,
                "network_ok": network_ok,
                "status": response.status_code,
                "final_url": final_url,
                "redirect_count": len(response.history),
                "content_type": content_type or None,
                "bytes_sampled": len(body),
                "final_https": (
                    urlparse(final_url).scheme.lower() == "https"
                ),
                "signals": public_signals,
                "identity": identity,
                "elapsed_ms": int(
                    (time.monotonic() - started) * 1000
                ),
                "error": None,
            }

    except Exception as exc:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": f"{type(exc).__name__}: {exc}",
            "identity": {"level": "UNVERIFIED_EXCEPTION"},
            "elapsed_ms": int(
                (time.monotonic() - started) * 1000
            ),
        }


def evidence_rank(level: str) -> int:
    return {
        "STRONG_EXACT_PROVIDER_METADATA": 100,
        "STRONG_EXACT_PROVIDER_BODY": 95,
        "STRONG_ROR_METADATA_PLUS_PROVIDER_TOKENS": 90,
        "STRONG_PROVIDER_AND_ROR_TOKENS": 85,
        "MEDIUM_ROR_BODY_PLUS_PROVIDER_TOKENS": 60,
        "MEDIUM_PROVIDER_AND_ROR_TOKENS": 50,
        "WEAK_SITE_IDENTITY": 10,
    }.get(level, 0)


def verify_one(row: dict) -> dict:
    candidates = build_candidates(row)
    probes = []

    for candidate in candidates:
        result = probe(
            candidate["url"],
            row["provider_name"],
            row.get("best_current_name"),
        )

        probes.append({
            "candidate_source": candidate["source"],
            **result,
        })

    viable = [
        probe_result
        for probe_result in probes
        if probe_result.get("network_ok")
    ]

    viable.sort(
        key=lambda probe_result: evidence_rank(
            (probe_result.get("identity") or {}).get(
                "level",
                "",
            )
        ),
        reverse=True,
    )

    best = viable[0] if viable else None
    level = (
        (best.get("identity") or {}).get("level")
        if best else None
    )

    if level and level.startswith("STRONG_"):
        verification_class = "UNIQUE_MEDIUM_SITE_STRONG"

    elif level and level.startswith("MEDIUM_"):
        verification_class = "UNIQUE_MEDIUM_SITE_MEDIUM"

    elif best:
        verification_class = "UNIQUE_MEDIUM_SITE_WEAK"

    else:
        verification_class = "UNIQUE_MEDIUM_SITE_UNVERIFIED"

    return {
        **row,
        "candidate_count": len(candidates),
        "verification_class": verification_class,
        "best_probe": (
            {
                "candidate_source": best.get("candidate_source"),
                "requested_url": best.get("requested_url"),
                "final_url": best.get("final_url"),
                "identity": best.get("identity"),
                "signals": best.get("signals"),
            }
            if best else None
        ),
        "probes": probes,
        "write_approved": False,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--candidates", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    payload = json.loads(
        Path(args.candidates).read_text(encoding="utf-8")
    )

    rows = payload.get("rows")

    if not isinstance(rows, list) or len(rows) != EXPECTED:
        raise SystemExit(
            f"Expected exactly {EXPECTED} candidates"
        )

    ids = [row["provider_id"] for row in rows]

    if len(set(ids)) != EXPECTED:
        raise SystemExit("Duplicate provider IDs")

    for row in rows:
        if row.get("audit_class") != "UNIQUE_MEDIUM_CURRENT_NAME":
            raise SystemExit(
                f"Unexpected audit class: {row.get('provider_name')}"
            )

        score = float(row.get("current_name_similarity") or 0.0)
        if not (0.80 <= score < 0.90):
            raise SystemExit(
                f"Name similarity outside [0.80, 0.90): {row.get('provider_name')}"
            )

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    results = []

    with concurrent.futures.ThreadPoolExecutor(
        max_workers=WORKERS
    ) as executor:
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
                    "verification_class": "VERIFICATION_EXCEPTION",
                    "error": f"{type(exc).__name__}: {exc}",
                    "write_approved": False,
                }

            results.append(result)
            completed += 1

            print(
                f"[{completed}/{EXPECTED}] "
                f"{result.get('country_code')} | "
                f"{result.get('provider_name')} | "
                f"{result.get('verification_class')}"
            )

    order = {
        row["provider_id"]: index
        for index, row in enumerate(rows)
    }

    results.sort(
        key=lambda row: order[row["provider_id"]]
    )

    counts = Counter(
        row.get("verification_class")
        for row in results
    )

    strong = [
        row for row in results
        if row.get("verification_class")
        == "UNIQUE_MEDIUM_SITE_STRONG"
    ]

    medium = [
        row for row in results
        if row.get("verification_class")
        == "UNIQUE_MEDIUM_SITE_MEDIUM"
    ]

    remaining = [
        row for row in results
        if row not in strong and row not in medium
    ]

    summary = {
        "batch": payload.get("batch"),
        "candidates": EXPECTED,
        "verification_counts": dict(
            sorted(counts.items())
        ),
        "strong_candidates": len(strong),
        "medium_candidates": len(medium),
        "database_access": False,
        "database_writes": 0,
        "ror_requests": 0,
        "write_approved_rows": 0,
        "max_probes_per_provider": MAX_PROBES_PER_PROVIDER,
        "tls_verification_bypassed": False,
        "next_gate": (
            "ARTIFACT_AUDIT_REQUIRED_BEFORE_ANY_SAFE_WRITE_BATCH10"
        ),
    }

    (output_dir / "summary.json").write_text(
        json.dumps(
            summary,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    (output_dir / "verification-results.json").write_text(
        json.dumps(
            {
                "summary": summary,
                "rows": results,
            },
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    (output_dir / "strong-for-review.json").write_text(
        json.dumps(
            strong,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    (output_dir / "medium-for-review.json").write_text(
        json.dumps(
            medium,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    (output_dir / "still-review.json").write_text(
        json.dumps(
            remaining,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== VERIFY 84 UNIQUE MEDIUM ROR MATCHES ===")
    print(f"Candidates:          {EXPECTED}")

    for key, value in sorted(counts.items()):
        print(f"{key:30} {value}")

    print(f"Strong candidates:   {len(strong)}")
    print(f"Medium candidates:   {len(medium)}")
    print("Database access:     False")
    print("Database writes:     0")
    print("ROR requests:        0")
    print("Write approved:      0")
    print("TLS bypassed:        False")
    print(f"Output:              {output_dir}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
