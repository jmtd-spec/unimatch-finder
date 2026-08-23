#!/usr/bin/env python3
"""
Final name-based discovery bulk pass for 215 remaining provider REVIEW rows.

Discovery sources:
1. Wikidata name search -> official website (P856)
2. OpenAlex institution name search -> homepage_url
3. DuckDuckGo HTML search fallback -> candidate institutional pages

This intentionally differs from prior ROR-ID-based lookup passes.

Safety:
- NO database access
- NO database writes
- NO ROR API requests
- public HTTP(S) only
- TLS verification is never bypassed
- redirects are revalidated
- candidates resolving to private/local addresses are blocked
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
from urllib.parse import parse_qs, quote, unquote, urljoin, urlparse, urlunparse

import requests
from bs4 import BeautifulSoup


EXPECTED = 215
WORKERS = 8
TIMEOUT = 18
MAX_BYTES = 1_500_000
MAX_WIKIDATA_RESULTS = 5
MAX_OPENALEX_RESULTS = 6
MAX_DDG_RESULTS = 5
MAX_PROBES = 8

NEVER_AUTO_APPROVE_NAMES = {
    "Universität Graz, Universität für Musik und darstellende Kunst Graz",
    "École nationale supérieure d'art",
}

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "wikidata.org", "facebook.com", "linkedin.com",
    "instagram.com", "twitter.com", "x.com", "youtube.com",
    "unirank.org", "4icu.org", "free-apply.com", "studyportals.com",
    "mastersportal.com", "bachelorsportal.com", "phdportal.com",
    "hotcoursesabroad.com", "researchgate.net", "crunchbase.com",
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


def coverage(name: str, text: str) -> float:
    tokens = distinctive_tokens(name)
    if not tokens:
        return 0.0
    ntext = norm(text)
    return sum(1 for t in tokens if t in ntext) / len(tokens)


def host_is_public(host: str) -> tuple[bool, str | None]:
    host = host.lower().rstrip(".")

    if any(part in host for part in BLOCKED_HOST_PARTS):
        return False, "blocked_host"
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        return False, "local_host"

    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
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
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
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


def clean_origin(url: str | None) -> str | None:
    if not isinstance(url, str) or not url.strip():
        return None
    try:
        p = urlparse(url.strip())
    except Exception:
        return None
    if not p.hostname:
        return None
    return f"https://{p.hostname.lower()}/"


def compact(value: str | None, limit: int = 500) -> str | None:
    if not value:
        return None
    value = re.sub(r"\s+", " ", html.unescape(value)).strip()
    return value[:limit] if value else None


def wikidata_search(row: dict) -> list[dict]:
    endpoint = "https://www.wikidata.org/w/api.php"
    params = {
        "action": "wbsearchentities",
        "format": "json",
        "language": "en",
        "uselang": "en",
        "type": "item",
        "limit": MAX_WIKIDATA_RESULTS,
        "search": row["provider_name"],
    }
    headers = {
        "User-Agent": "UniMatch-final-provider-discovery/1.0",
        "Accept": "application/json",
    }

    try:
        resp = requests.get(endpoint, params=params, headers=headers, timeout=TIMEOUT)
        resp.raise_for_status()
        hits = resp.json().get("search") or []
    except Exception:
        return []

    qids = [hit.get("id") for hit in hits if hit.get("id")]
    if not qids:
        return []

    try:
        resp = requests.get(
            endpoint,
            params={
                "action": "wbgetentities",
                "format": "json",
                "ids": "|".join(qids),
                "props": "labels|aliases|claims|descriptions",
                "languages": "en|fr|de|es|it|pt|nl|pl|ro|cs|sk",
            },
            headers=headers,
            timeout=TIMEOUT,
        )
        resp.raise_for_status()
        entities = resp.json().get("entities") or {}
    except Exception:
        return []

    out = []
    for hit in hits:
        qid = hit.get("id")
        ent = entities.get(qid) or {}

        labels = [v.get("value") for v in (ent.get("labels") or {}).values() if v.get("value")]
        aliases = []
        for vals in (ent.get("aliases") or {}).values():
            aliases.extend(v.get("value") for v in vals if v.get("value"))

        websites = []
        for claim in (ent.get("claims") or {}).get("P856", []):
            try:
                value = claim["mainsnak"]["datavalue"]["value"]
            except Exception:
                continue
            if isinstance(value, str):
                websites.append(value)

        label_blob = " ".join(labels + aliases + [hit.get("label") or "", hit.get("description") or ""])
        provider_cov = coverage(row["provider_name"], label_blob)
        city_cov = 1.0 if row.get("city") and norm(row["city"]) in norm(label_blob) else 0.0

        for website in websites:
            out.append({
                "source": "wikidata_name_search",
                "source_id": qid,
                "source_label": hit.get("label"),
                "source_description": hit.get("description"),
                "registry_name_blob": label_blob[:3000],
                "registry_provider_coverage": round(provider_cov, 4),
                "registry_city_hint": city_cov,
                "url": website,
            })

    return out


def openalex_search(row: dict) -> list[dict]:
    endpoint = "https://api.openalex.org/institutions"
    params = {
        "search": row["provider_name"],
        "per-page": MAX_OPENALEX_RESULTS,
    }
    headers = {
        "User-Agent": "UniMatch-final-provider-discovery/1.0",
        "Accept": "application/json",
    }

    try:
        resp = requests.get(endpoint, params=params, headers=headers, timeout=TIMEOUT)
        resp.raise_for_status()
        results = resp.json().get("results") or []
    except Exception:
        return []

    out = []
    for item in results:
        homepage = item.get("homepage_url")
        if not homepage:
            continue

        geo = item.get("geo") or {}
        country = (geo.get("country_code") or "").upper()
        display_name = item.get("display_name") or ""
        provider_cov = coverage(row["provider_name"], display_name)

        # Keep country mismatches only if name coverage is extremely high; they will
        # still need strong live-site identity to become strong.
        country_match = country == row["country_code"]
        if not country_match and provider_cov < 0.95:
            continue

        out.append({
            "source": "openalex_name_search",
            "source_id": item.get("id"),
            "source_label": display_name,
            "source_country_code": country or None,
            "registry_provider_coverage": round(provider_cov, 4),
            "registry_country_match": country_match,
            "url": homepage,
        })

    return out


def unwrap_ddg_url(href: str) -> str:
    if not href:
        return ""
    if href.startswith("//"):
        href = "https:" + href

    try:
        p = urlparse(href)
    except Exception:
        return href

    if "duckduckgo.com" in (p.hostname or ""):
        q = parse_qs(p.query)
        uddg = q.get("uddg")
        if uddg:
            return unquote(uddg[0])
    return href


def ddg_search(row: dict) -> list[dict]:
    query_parts = [f'"{row["provider_name"]}"']
    if row.get("city"):
        query_parts.append(row["city"])
    query_parts.append(row["country_code"])
    query_parts.append("official")
    query = " ".join(query_parts)

    endpoint = "https://html.duckduckgo.com/html/"
    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; UniMatch-final-provider-discovery/1.0)",
        "Accept": "text/html,application/xhtml+xml",
    }

    try:
        resp = requests.get(
            endpoint,
            params={"q": query},
            headers=headers,
            timeout=TIMEOUT,
        )
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
    except Exception:
        return []

    out = []
    for result in soup.select(".result"):
        link = result.select_one(".result__a")
        if not link:
            continue

        href = unwrap_ddg_url(link.get("href") or "")
        origin = clean_origin(href)
        if not origin:
            continue

        title = compact(link.get_text(" ", strip=True), 300) or ""
        snippet_tag = result.select_one(".result__snippet")
        snippet = compact(snippet_tag.get_text(" ", strip=True), 700) if snippet_tag else ""

        source_blob = f"{title} {snippet or ''}"
        provider_cov = coverage(row["provider_name"], source_blob)

        out.append({
            "source": "duckduckgo_name_search",
            "source_label": title,
            "source_description": snippet,
            "registry_provider_coverage": round(provider_cov, 4),
            "url": origin,
        })

        if len(out) >= MAX_DDG_RESULTS:
            break

    return out


def extract_page(body: bytes) -> dict:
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

    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()

    body_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))[:220_000]

    return {
        "title": title,
        "h1": h1,
        "meta_site_names": meta_values,
        "body_text": body_text,
    }


def probe_candidate(row: dict, candidate: dict) -> dict:
    origin = clean_origin(candidate.get("url"))
    if not origin:
        return {**candidate, "network_ok": False, "error": "invalid_candidate_url"}

    allowed, reason = safe_url(origin)
    if not allowed:
        return {**candidate, "url": origin, "network_ok": False, "error": reason}

    headers = {
        "User-Agent": "UniMatch-final-provider-discovery/1.0",
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.2",
    }

    try:
        with requests.get(
            origin,
            headers=headers,
            timeout=TIMEOUT,
            allow_redirects=True,
            stream=True,
        ) as resp:
            final_url = resp.url
            final_allowed, final_reason = safe_url(final_url)
            if not final_allowed:
                return {
                    **candidate,
                    "url": origin,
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
                    **candidate,
                    "url": origin,
                    "final_url": final_url,
                    "status": resp.status_code,
                    "network_ok": False,
                    "error": "non_html",
                }

            page = extract_page(body)
            metadata_blob = " ".join([
                page["title"] or "",
                page["h1"] or "",
                *page["meta_site_names"],
            ])
            all_blob = f"{metadata_blob} {page['body_text']}"

            provider_exact_metadata = bool(
                norm(row["provider_name"])
                and norm(row["provider_name"]) in norm(metadata_blob)
            )
            provider_exact_body = bool(
                norm(row["provider_name"])
                and norm(row["provider_name"]) in norm(page["body_text"])
            )

            provider_cov = coverage(row["provider_name"], all_blob)
            ror_cov = coverage(row.get("best_current_ror_name") or "", all_blob)
            city_present = bool(
                row.get("city")
                and norm(row["city"]) in norm(all_blob)
            )

            return {
                **candidate,
                "url": origin,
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
                    "city_present": city_present,
                },
            }

    except Exception as exc:
        return {
            **candidate,
            "url": origin,
            "network_ok": False,
            "error": f"{type(exc).__name__}: {exc}",
        }


def score_probe(row: dict, probe: dict, source_agreement: int) -> int:
    ident = probe.get("identity") or {}
    score = 0

    if ident.get("provider_exact_in_metadata"):
        score += 130
    elif ident.get("provider_exact_in_body"):
        score += 95

    score += int(ident.get("provider_token_coverage", 0) * 35)
    score += int(ident.get("ror_token_coverage", 0) * 20)

    if ident.get("city_present"):
        score += 15

    score += int(float(probe.get("registry_provider_coverage") or 0) * 30)

    if probe.get("registry_country_match") is True:
        score += 15

    if source_agreement >= 2:
        score += 35
    elif source_agreement == 1:
        score += 10

    # Search-engine-only evidence never gets the same trust as registry evidence.
    if probe.get("source") == "duckduckgo_name_search":
        score -= 20

    return score


def classify_one(row: dict) -> dict:
    discovered = []

    # Reuse previous known evidence as a candidate but not as an independent discovery source.
    prev = row.get("previous_best_evidence") or {}
    if prev.get("final_url"):
        discovered.append({
            "source": "previous_best",
            "registry_provider_coverage": 0.0,
            "url": prev["final_url"],
        })

    discovered.extend(wikidata_search(row))
    discovered.extend(openalex_search(row))
    discovered.extend(ddg_search(row))

    # Deduplicate by HTTPS origin, but keep all discovery sources for agreement.
    by_origin = defaultdict(list)
    for item in discovered:
        origin = clean_origin(item.get("url"))
        if not origin:
            continue
        by_origin[origin].append(item)

    candidates = []
    for origin, items in by_origin.items():
        # Prefer the strongest source metadata record for probe display.
        preferred = max(
            items,
            key=lambda x: (
                x.get("source") != "duckduckgo_name_search",
                float(x.get("registry_provider_coverage") or 0),
            ),
        )
        merged = dict(preferred)
        merged["url"] = origin
        merged["all_sources"] = sorted({x["source"] for x in items})
        merged["source_agreement"] = len({
            x["source"] for x in items
            if x["source"] != "previous_best"
        })
        candidates.append(merged)

    # Rank candidates before probing.
    candidates.sort(
        key=lambda x: (
            x.get("source_agreement", 0),
            float(x.get("registry_provider_coverage") or 0),
            x.get("source") != "duckduckgo_name_search",
        ),
        reverse=True,
    )

    probes = []
    for candidate in candidates[:MAX_PROBES]:
        result = probe_candidate(row, candidate)
        if result.get("network_ok"):
            result["final_score"] = score_probe(
                row,
                result,
                candidate.get("source_agreement", 0),
            )
        probes.append(result)

    viable = [p for p in probes if p.get("network_ok")]
    viable.sort(key=lambda p: p.get("final_score", 0), reverse=True)
    best = viable[0] if viable else None

    hard_block = row["provider_name"] in NEVER_AUTO_APPROVE_NAMES

    if not best:
        final_class = "DISCOVERY_UNVERIFIED"

    elif hard_block:
        final_class = "DISCOVERY_MANUAL_BLOCK"

    else:
        ident = best.get("identity") or {}
        score = best.get("final_score", 0)
        source_agreement = best.get("source_agreement", 0)

        if row["family"] == "COLLISION":
            if (
                ident.get("provider_exact_in_metadata")
                and score >= 170
                and source_agreement >= 1
            ):
                final_class = "DISCOVERY_STRONG"
            elif (
                ident.get("provider_exact_in_body")
                and ident.get("provider_token_coverage", 0) >= 0.95
                and score >= 165
                and source_agreement >= 2
            ):
                final_class = "DISCOVERY_STRONG"
            elif score >= 135:
                final_class = "DISCOVERY_MEDIUM"
            else:
                final_class = "DISCOVERY_WEAK"

        else:
            if (
                ident.get("provider_exact_in_metadata")
                and score >= 155
            ):
                final_class = "DISCOVERY_STRONG"
            elif (
                ident.get("provider_exact_in_body")
                and ident.get("provider_token_coverage", 0) >= 0.92
                and score >= 150
                and source_agreement >= 1
            ):
                final_class = "DISCOVERY_STRONG"
            elif score >= 130:
                final_class = "DISCOVERY_MEDIUM"
            else:
                final_class = "DISCOVERY_WEAK"

    return {
        **row,
        "discovered_candidates": candidates,
        "probes": probes,
        "best_evidence": best,
        "discovery_class": final_class,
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
        futures = {executor.submit(classify_one, row): row for row in rows}
        completed = 0

        for future in concurrent.futures.as_completed(futures):
            source = futures[future]

            try:
                result = future.result()
            except Exception as exc:
                result = {
                    **source,
                    "discovery_class": "DISCOVERY_EXCEPTION",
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
                f"{result.get('discovery_class')}"
            )

    order = {row["provider_id"]: i for i, row in enumerate(rows)}
    results.sort(key=lambda row: order[row["provider_id"]])

    counts = Counter(r.get("discovery_class") for r in results)
    family_counts = defaultdict(Counter)

    for row in results:
        family_counts[row["family"]][row.get("discovery_class")] += 1

    strong = [r for r in results if r.get("discovery_class") == "DISCOVERY_STRONG"]
    medium = [r for r in results if r.get("discovery_class") == "DISCOVERY_MEDIUM"]
    remaining = [r for r in results if r not in strong and r not in medium]

    summary = {
        "batch": payload.get("batch"),
        "candidates": EXPECTED,
        "discovery_class_counts": dict(sorted(counts.items())),
        "family_class_counts": {
            family: dict(sorted(counter.items()))
            for family, counter in sorted(family_counts.items())
        },
        "strong_candidates": len(strong),
        "medium_candidates": len(medium),
        "database_access": False,
        "database_writes": 0,
        "ror_requests": 0,
        "wikidata_name_search_used": True,
        "openalex_name_search_used": True,
        "duckduckgo_fallback_used": True,
        "write_approved_rows": 0,
        "tls_verification_bypassed": False,
        "next_gate": "ONE_ARTIFACT_AUDIT_BEFORE_OPTIONAL_SAFE_WRITE_BATCH16",
    }

    out = Path(args.output_dir)
    out.mkdir(parents=True, exist_ok=True)

    (out / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out / "final-name-discovery-results.json").write_text(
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
    print("=== FINAL NAME-BASED DISCOVERY BULK 215 ===")
    print(f"Candidates:          {EXPECTED}")
    for key, value in sorted(counts.items()):
        print(f"{key:24} {value}")
    print(f"Strong candidates:   {len(strong)}")
    print(f"Medium candidates:   {len(medium)}")
    print("Database access:     False")
    print("Database writes:     0")
    print("ROR requests:        0")
    print("Wikidata search:     True")
    print("OpenAlex search:     True")
    print("DuckDuckGo fallback: True")
    print("Write approved:      0")
    print("TLS bypassed:        False")
    print(f"Output:              {out}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
