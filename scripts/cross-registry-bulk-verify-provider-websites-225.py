#!/usr/bin/env python3
"""
Cross-registry bulk verification for all 225 remaining provider REVIEW rows.

External corroboration sources:
- Wikidata SPARQL: ROR ID -> official website (P856) + labels
- OpenAlex Institutions: ROR ID -> homepage_url + display_name + country_code

Then the workflow probes returned public official websites and compares identity.

Safety:
- NO Supabase/database access
- NO database writes
- NO ROR API requests
- public GET requests only
- TLS verification is never bypassed
- redirects are revalidated
- nothing is write-approved
- two repeatedly ambiguous provider labels are hard-blocked from AUTO_SAFE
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
from urllib.parse import quote, urlparse, urlunparse

import requests
from bs4 import BeautifulSoup


EXPECTED = 225
TIMEOUT = 18
MAX_BYTES = 1_500_000
WORKERS = 10

NEVER_AUTO_APPROVE_NAMES = {
    "Universität Graz, Universität für Musik und darstellende Kunst Graz",
    "École nationale supérieure d'art",
}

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


def norm(value: str | None) -> str:
    if not value:
        return ""
    value = unicodedata.normalize("NFD", value)
    value = "".join(c for c in value if unicodedata.category(c) != "Mn")
    value = value.casefold().replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def distinctive_tokens(name: str) -> list[str]:
    out = []
    for token in norm(name).split():
        if len(token) >= 3 and token not in GENERIC_TOKENS and token not in out:
            out.append(token)
    return out


def token_coverage(a: str, b: str) -> float:
    tokens = distinctive_tokens(a)
    if not tokens:
        return 0.0
    nb = norm(b)
    return sum(1 for t in tokens if t in nb) / len(tokens)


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


def clean_https_origin(url: str | None) -> str | None:
    if not isinstance(url, str) or not url.strip():
        return None
    try:
        p = urlparse(url.strip())
    except Exception:
        return None
    if not p.hostname:
        return None
    return f"https://{p.hostname.lower()}/"


def ror_suffix(ror_id: str | None) -> str | None:
    if not isinstance(ror_id, str):
        return None
    m = re.search(r"ror\.org/([0-9a-z]+)", ror_id)
    return m.group(1) if m else None


def fetch_wikidata(ror_ids: list[str]) -> dict[str, list[dict]]:
    """Batch lookup ROR -> Wikidata label + official website."""
    out: dict[str, list[dict]] = defaultdict(list)
    endpoint = "https://query.wikidata.org/sparql"
    headers = {
        "User-Agent": "UniMatch-provider-cross-registry-audit/1.0",
        "Accept": "application/sparql-results+json",
    }

    suffixes = [s for s in (ror_suffix(x) for x in ror_ids) if s]

    for start in range(0, len(suffixes), 40):
        chunk = suffixes[start:start + 40]
        values = " ".join(json.dumps(x) for x in chunk)

        query = f"""
        SELECT ?ror ?item ?itemLabel ?website WHERE {{
          VALUES ?ror {{ {values} }}
          ?item wdt:P6782 ?ror .
          OPTIONAL {{ ?item wdt:P856 ?website . }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en,fr,de,es,it,pl,nl,ro,cs,sk,pt". }}
        }}
        """

        try:
            resp = requests.get(
                endpoint,
                params={"query": query, "format": "json"},
                headers=headers,
                timeout=30,
            )
            resp.raise_for_status()
            data = resp.json()
        except Exception:
            continue

        for binding in data.get("results", {}).get("bindings", []):
            rid = binding.get("ror", {}).get("value")
            if not rid:
                continue
            out[rid].append({
                "item": binding.get("item", {}).get("value"),
                "label": binding.get("itemLabel", {}).get("value"),
                "website": binding.get("website", {}).get("value"),
            })

        time.sleep(0.2)

    return out


def fetch_openalex_one(ror_id: str | None) -> dict | None:
    if not ror_id:
        return None

    # OpenAlex supports external-id lookup via the ROR URL in the filter.
    url = "https://api.openalex.org/institutions"
    params = {
        "filter": f"ror:{ror_id}",
        "per-page": 5,
    }
    headers = {
        "User-Agent": "UniMatch-provider-cross-registry-audit/1.0",
        "Accept": "application/json",
    }

    try:
        resp = requests.get(url, params=params, headers=headers, timeout=TIMEOUT)
        resp.raise_for_status()
        results = resp.json().get("results") or []
    except Exception:
        return None

    if not results:
        return None

    best = results[0]
    geo = best.get("geo") or {}
    return {
        "id": best.get("id"),
        "display_name": best.get("display_name"),
        "country_code": geo.get("country_code"),
        "homepage_url": best.get("homepage_url"),
        "ror": best.get("ror"),
    }


def extract_page_identity(body: bytes) -> dict:
    text = body.decode("utf-8", errors="replace")
    soup = BeautifulSoup(text, "html.parser")

    title = soup.title.get_text(" ", strip=True) if soup.title else ""
    h1_tag = soup.find("h1")
    h1 = h1_tag.get_text(" ", strip=True) if h1_tag else ""

    meta_values = []
    for attrs in (
        {"property": "og:site_name"},
        {"name": "application-name"},
        {"name": "apple-mobile-web-app-title"},
    ):
        tag = soup.find("meta", attrs=attrs)
        if tag and tag.get("content"):
            meta_values.append(str(tag["content"]))

    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()

    body_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))[:200_000]

    return {
        "title": title[:500],
        "h1": h1[:500],
        "meta_site_names": meta_values[:10],
        "body_text": body_text,
    }


def probe_website(url: str, row: dict) -> dict:
    allowed, reason = safe_url(url)
    if not allowed:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": reason,
        }

    headers = {
        "User-Agent": "UniMatch-provider-cross-registry-audit/1.0",
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.2",
    }

    try:
        with requests.get(
            url,
            headers=headers,
            timeout=TIMEOUT,
            allow_redirects=True,
            stream=True,
        ) as resp:
            final_url = resp.url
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
            for chunk in resp.iter_content(chunk_size=65536):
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
            ctype = (resp.headers.get("content-type") or "").lower()
            is_html = (
                "text/html" in ctype
                or "application/xhtml+xml" in ctype
                or b"<html" in body[:1000].lower()
            )

            if not is_html:
                return {
                    "requested_url": url,
                    "final_url": final_url,
                    "status": resp.status_code,
                    "network_ok": False,
                    "error": "non_html",
                }

            page = extract_page_identity(body)
            metadata_blob = " ".join([
                page["title"],
                page["h1"],
                *page["meta_site_names"],
            ])
            all_blob = f"{metadata_blob} {page['body_text']}"

            provider = row["provider_name"]
            ror_name = row.get("best_current_ror_name") or ""

            provider_exact_metadata = bool(norm(provider) and norm(provider) in norm(metadata_blob))
            provider_exact_body = bool(norm(provider) and norm(provider) in norm(page["body_text"]))
            provider_cov = token_coverage(provider, all_blob)
            ror_cov = token_coverage(ror_name, all_blob)

            return {
                "requested_url": url,
                "final_url": final_url,
                "status": resp.status_code,
                "network_ok": (
                    200 <= resp.status_code < 400
                    and urlparse(final_url).scheme.lower() == "https"
                    and len(body) >= 500
                ),
                "signals": {
                    "title": page["title"],
                    "h1": page["h1"],
                    "meta_site_names": page["meta_site_names"],
                },
                "identity": {
                    "provider_exact_in_metadata": provider_exact_metadata,
                    "provider_exact_in_body": provider_exact_body,
                    "provider_token_coverage": round(provider_cov, 4),
                    "ror_token_coverage": round(ror_cov, 4),
                },
            }

    except Exception as exc:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": f"{type(exc).__name__}: {exc}",
        }


def classify_row(row: dict, wikidata_map: dict[str, list[dict]], openalex: dict | None) -> dict:
    suffix = ror_suffix(row.get("ror_id"))
    wd = wikidata_map.get(suffix, []) if suffix else []

    candidates = []
    seen = set()

    def add(url: str | None, source: str):
        origin = clean_https_origin(url)
        if not origin or origin in seen:
            return
        seen.add(origin)
        candidates.append({"url": origin, "source": source})

    for item in wd:
        add(item.get("website"), "wikidata_official_website")

    if openalex:
        add(openalex.get("homepage_url"), "openalex_homepage")

    # Reuse pinned ROR/current URLs too, for cross-source agreement scoring.
    for url in row.get("current_ror_websites") or []:
        add(url, "pinned_ror_website")

    for domain in row.get("current_ror_domains") or []:
        if isinstance(domain, str) and domain.strip():
            add(f"https://{domain.strip()}/", "pinned_ror_domain")

    prev = row.get("previous_best_evidence") or {}
    add(prev.get("final_url"), "previous_best_final")

    probes = []
    for candidate in candidates[:6]:
        result = probe_website(candidate["url"], row)
        probes.append({"source": candidate["source"], **result})

    live = [p for p in probes if p.get("network_ok")]

    # Registry corroboration signals
    wd_labels = [x.get("label") for x in wd if x.get("label")]
    registry_name_blob = " ".join(wd_labels + ([openalex.get("display_name")] if openalex and openalex.get("display_name") else []))
    registry_provider_cov = token_coverage(row["provider_name"], registry_name_blob)
    registry_ror_cov = token_coverage(row.get("best_current_ror_name") or "", registry_name_blob)

    source_hosts = defaultdict(set)
    for p in live:
        host = (urlparse(p["final_url"]).hostname or "").lower()
        if host:
            source_hosts[host].add(p["source"])

    best = None
    best_score = -1

    for p in live:
        ident = p.get("identity") or {}
        host = (urlparse(p["final_url"]).hostname or "").lower()

        score = 0
        if ident.get("provider_exact_in_metadata"):
            score += 100
        elif ident.get("provider_exact_in_body"):
            score += 80

        score += int(ident.get("provider_token_coverage", 0) * 30)
        score += int(ident.get("ror_token_coverage", 0) * 20)

        # same host corroborated by multiple independent sources
        if len(source_hosts.get(host, set())) >= 2:
            score += 35

        # Registry names corroborate the provider identity
        score += int(registry_provider_cov * 25)
        score += int(registry_ror_cov * 15)

        if score > best_score:
            best = p
            best_score = score

    hard_block = row["provider_name"] in NEVER_AUTO_APPROVE_NAMES

    if not best:
        final_class = "XREG_UNVERIFIED"
    elif hard_block:
        final_class = "XREG_MANUAL_BLOCK"
    elif row["family"] == "COLLISION":
        ident = best.get("identity") or {}
        same_host_sources = len(
            source_hosts.get((urlparse(best["final_url"]).hostname or "").lower(), set())
        )
        if (
            ident.get("provider_exact_in_metadata")
            and same_host_sources >= 2
            and registry_provider_cov >= 0.75
        ):
            final_class = "XREG_STRONG"
        elif best_score >= 125:
            final_class = "XREG_MEDIUM"
        else:
            final_class = "XREG_WEAK"
    else:
        ident = best.get("identity") or {}
        same_host_sources = len(
            source_hosts.get((urlparse(best["final_url"]).hostname or "").lower(), set())
        )

        if (
            ident.get("provider_exact_in_metadata")
            and (same_host_sources >= 2 or registry_provider_cov >= 0.80)
        ):
            final_class = "XREG_STRONG"
        elif (
            ident.get("provider_exact_in_body")
            and same_host_sources >= 2
            and registry_provider_cov >= 0.70
        ):
            final_class = "XREG_STRONG"
        elif best_score >= 120:
            final_class = "XREG_MEDIUM"
        else:
            final_class = "XREG_WEAK"

    return {
        **row,
        "wikidata_matches": wd,
        "openalex_match": openalex,
        "registry_provider_token_coverage": round(registry_provider_cov, 4),
        "registry_ror_token_coverage": round(registry_ror_cov, 4),
        "probes": probes,
        "best_evidence": best,
        "best_score": best_score if best else None,
        "xreg_class": final_class,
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

    ror_ids = [r.get("ror_id") for r in rows if r.get("ror_id")]
    wikidata_map = fetch_wikidata(ror_ids)

    # OpenAlex lookups concurrently.
    openalex_by_pid = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as ex:
        futures = {
            ex.submit(fetch_openalex_one, row.get("ror_id")): row["provider_id"]
            for row in rows
        }
        for future in concurrent.futures.as_completed(futures):
            pid = futures[future]
            try:
                openalex_by_pid[pid] = future.result()
            except Exception:
                openalex_by_pid[pid] = None

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as ex:
        futures = {
            ex.submit(
                classify_row,
                row,
                wikidata_map,
                openalex_by_pid.get(row["provider_id"]),
            ): row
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
                    "xreg_class": "XREG_EXCEPTION",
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
                f"{result.get('xreg_class')}"
            )

    order = {row["provider_id"]: i for i, row in enumerate(rows)}
    results.sort(key=lambda row: order[row["provider_id"]])

    counts = Counter(row.get("xreg_class") for row in results)
    family_counts = defaultdict(Counter)

    for row in results:
        family_counts[row["family"]][row.get("xreg_class")] += 1

    strong = [r for r in results if r.get("xreg_class") == "XREG_STRONG"]
    medium = [r for r in results if r.get("xreg_class") == "XREG_MEDIUM"]
    remaining = [r for r in results if r not in strong and r not in medium]

    summary = {
        "batch": payload.get("batch"),
        "candidates": EXPECTED,
        "xreg_class_counts": dict(sorted(counts.items())),
        "family_class_counts": {
            fam: dict(sorted(cnt.items()))
            for fam, cnt in sorted(family_counts.items())
        },
        "strong_candidates": len(strong),
        "medium_candidates": len(medium),
        "database_access": False,
        "database_writes": 0,
        "ror_requests": 0,
        "wikidata_used": True,
        "openalex_used": True,
        "write_approved_rows": 0,
        "tls_verification_bypassed": False,
        "next_gate": "ONE_ARTIFACT_AUDIT_BEFORE_ONE_BULK_SAFE_WRITE_BATCH14",
    }

    out = Path(args.output_dir)
    out.mkdir(parents=True, exist_ok=True)

    (out / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out / "cross-registry-results.json").write_text(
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
    print("=== CROSS-REGISTRY BULK VERIFY 225 REMAINING PROVIDERS ===")
    print(f"Candidates:          {EXPECTED}")
    for key, value in sorted(counts.items()):
        print(f"{key:20} {value}")
    print(f"Strong candidates:   {len(strong)}")
    print(f"Medium candidates:   {len(medium)}")
    print("Database access:     False")
    print("Database writes:     0")
    print("ROR requests:        0")
    print("Wikidata used:       True")
    print("OpenAlex used:       True")
    print("Write approved:      0")
    print("TLS bypassed:        False")
    print(f"Output:              {out}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
