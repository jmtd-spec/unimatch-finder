#!/usr/bin/env python3
"""
Phase 2 bulk audit for catalogue_providers that still have no official website.

Goal
----
Scan the previously unexhausted missing-website population in one read-only run.
The first source is OpenAlex institution name search, which is intentionally
different from the original ROR-affiliation enrichment.

Safety
------
- Database transaction is READ ONLY.
- ZERO database writes.
- Existing websites are never touched.
- Address is never read for writing and is never changed.
- No ROR API requests.
- TLS verification is never bypassed.
- Only public HTTP(S) targets are probed.
- Nothing is write-approved by this workflow.
- Previously exhausted 213 REVIEW rows are skipped by exact UUID.

Classification
--------------
PHASE2_STRONG:
  exact country + high/unique OpenAlex identity + live HTTPS official candidate
  + strong identity evidence on the site itself.

PHASE2_REVIEW:
  plausible candidate but not safe enough for automatic write.

PHASE2_REJECT:
  OpenAlex results exist but fail identity/country/website gates.

PHASE2_UNVERIFIED:
  no usable candidate or network/API failure.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import difflib
import html
import ipaddress
import json
import os
import re
import socket
import time
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse, urlunparse

import psycopg
import requests
from bs4 import BeautifulSoup
from psycopg.rows import dict_row


OPENALEX = "https://api.openalex.org/institutions"
TIMEOUT = 18
WORKERS = 8
OPENALEX_RESULTS = 6
MAX_BYTES = 1_500_000
MAX_RETRIES = 3

REPORT_DIR = Path("scripts/data/provider-website-phase2-openalex")
REPORT_DIR.mkdir(parents=True, exist_ok=True)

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


def similarity(a: str | None, b: str | None) -> float:
    return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()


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
    hay = norm(text)
    return sum(1 for t in tokens if t in hay) / len(tokens)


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
        # DNS will be tested again by the actual HTTPS request.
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


def safe_url(url: str | None) -> tuple[bool, str | None]:
    if not isinstance(url, str) or not url.strip():
        return False, "missing_url"

    try:
        p = urlparse(url.strip())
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


def load_skip_ids(path: Path) -> set[str]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    rows = payload.get("rows")
    if not isinstance(rows, list):
        raise SystemExit("Skip manifest rows[] missing")
    ids = {str(row["provider_id"]) for row in rows}
    if len(ids) != payload.get("count"):
        raise SystemExit("Skip manifest count mismatch")
    return ids


def assert_schema(conn):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            select column_name
            from information_schema.columns
            where table_schema = 'public'
              and table_name = 'catalogue_providers'
        """)
        cols = {r["column_name"] for r in cur.fetchall()}

    required = {"id", "name", "country_code", "city", "website"}
    missing = required - cols
    if missing:
        raise RuntimeError(f"Missing catalogue_providers columns: {sorted(missing)}")


def load_missing_rows(conn, skip_ids: set[str], limit: int | None):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("begin transaction read only")
        assert_schema(conn)

        sql = """
            select
              id::text as id,
              name,
              country_code,
              city,
              website
            from public.catalogue_providers
            where name is not null
              and btrim(name) <> ''
              and (website is null or btrim(website) = '')
            order by country_code, name, id
        """
        cur.execute(sql)
        rows = cur.fetchall()

    filtered = [r for r in rows if r["id"] not in skip_ids]
    if limit:
        filtered = filtered[:limit]

    return rows, filtered


def request_json(url: str, *, params: dict, headers: dict) -> dict:
    last_error = None

    for attempt in range(MAX_RETRIES):
        try:
            r = requests.get(
                url,
                params=params,
                headers=headers,
                timeout=TIMEOUT,
            )

            if r.status_code == 429:
                wait = min(8.0, 1.5 * (2 ** attempt))
                time.sleep(wait)
                last_error = RuntimeError("HTTP 429")
                continue

            r.raise_for_status()
            return r.json()

        except Exception as exc:
            last_error = exc
            if attempt + 1 < MAX_RETRIES:
                time.sleep(0.75 * (2 ** attempt))

    raise last_error or RuntimeError("request failed")


def openalex_search(row: dict) -> list[dict]:
    headers = {
        "User-Agent": "UniMatch-provider-phase2/1.0",
        "Accept": "application/json",
    }
    params = {
        "search": row["provider_name"],
        "per-page": OPENALEX_RESULTS,
    }

    payload = request_json(OPENALEX, params=params, headers=headers)
    results = payload.get("results") or []

    candidates = []

    for item in results:
        geo = item.get("geo") or {}
        country = str(geo.get("country_code") or "").upper()
        display_name = str(item.get("display_name") or "").strip()
        homepage = item.get("homepage_url")

        aliases = []
        for key in (
            "display_name_acronyms",
            "display_name_alternatives",
        ):
            value = item.get(key)
            if isinstance(value, list):
                aliases.extend(str(x) for x in value if x)

        names = [display_name, *aliases]
        best_sim = max((similarity(row["provider_name"], x) for x in names if x), default=0.0)
        exact_name = any(norm(row["provider_name"]) == norm(x) for x in names if x)

        candidates.append({
            "openalex_id": item.get("id"),
            "display_name": display_name,
            "aliases": aliases[:20],
            "country_code": country or None,
            "country_match": country == row["country_code"],
            "city": geo.get("city"),
            "homepage_url": homepage,
            "name_similarity": round(best_sim, 4),
            "exact_name": exact_name,
            "works_count": item.get("works_count"),
        })

    return candidates


def rank_candidates(row: dict, candidates: list[dict]) -> list[dict]:
    ranked = []

    for c in candidates:
        score = 0.0

        if c["country_match"]:
            score += 1.0
        else:
            score -= 2.0

        score += c["name_similarity"] * 2.0

        if c["exact_name"]:
            score += 1.0

        if c.get("homepage_url"):
            score += 0.35

        if row.get("city") and c.get("city"):
            city_sim = similarity(row["city"], c["city"])
            c = {**c, "city_similarity": round(city_sim, 4)}
            if city_sim >= 0.90:
                score += 0.45
            elif city_sim < 0.45:
                score -= 0.15
        else:
            c = {**c, "city_similarity": None}

        ranked.append({**c, "candidate_score": round(score, 4)})

    ranked.sort(
        key=lambda x: (
            x["candidate_score"],
            x["name_similarity"],
            bool(x.get("homepage_url")),
        ),
        reverse=True,
    )
    return ranked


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

    jsonld_names = []
    for tag in soup.find_all("script", attrs={"type": "application/ld+json"}):
        raw = tag.string or tag.get_text(" ", strip=True)
        if not raw:
            continue
        try:
            payload = json.loads(raw)
        except Exception:
            continue

        stack = [payload]
        while stack:
            node = stack.pop()
            if isinstance(node, dict):
                node_type = node.get("@type")
                types = node_type if isinstance(node_type, list) else [node_type]
                types = {str(x).lower() for x in types if x}
                if types.intersection({
                    "organization",
                    "educationalorganization",
                    "collegeoruniversity",
                    "school",
                }):
                    name = node.get("name")
                    if isinstance(name, str):
                        name = compact(name)
                        if name and name not in jsonld_names:
                            jsonld_names.append(name)
                stack.extend(node.values())
            elif isinstance(node, list):
                stack.extend(node)

    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()

    body_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))[:250_000]

    return {
        "title": title,
        "h1": h1,
        "meta_site_names": meta_values,
        "jsonld_org_names": jsonld_names[:20],
        "body_text": body_text,
    }


def probe_homepage(row: dict, candidate: dict) -> dict:
    requested = candidate.get("homepage_url")
    origin = clean_origin(requested)

    if not origin:
        return {
            "requested_url": requested,
            "network_ok": False,
            "error": "no_clean_origin",
        }

    allowed, reason = safe_url(origin)
    if not allowed:
        return {
            "requested_url": requested,
            "origin": origin,
            "network_ok": False,
            "error": reason,
        }

    headers = {
        "User-Agent": "UniMatch-provider-phase2/1.0",
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.2",
    }

    try:
        with requests.get(
            origin,
            headers=headers,
            timeout=TIMEOUT,
            allow_redirects=True,
            stream=True,
        ) as r:
            final_url = r.url
            final_allowed, final_reason = safe_url(final_url)

            if not final_allowed:
                return {
                    "requested_url": requested,
                    "origin": origin,
                    "final_url": final_url,
                    "network_ok": False,
                    "error": f"unsafe_final:{final_reason}",
                }

            chunks = []
            total = 0

            for chunk in r.iter_content(chunk_size=65536):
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
            content_type = (r.headers.get("content-type") or "").lower()
            is_html = (
                "text/html" in content_type
                or "application/xhtml+xml" in content_type
                or b"<html" in body[:1000].lower()
            )

            if not is_html:
                return {
                    "requested_url": requested,
                    "origin": origin,
                    "final_url": final_url,
                    "status": r.status_code,
                    "network_ok": False,
                    "error": "non_html",
                }

            page = extract_page(body)
            metadata = " ".join(
                x for x in [
                    page["title"] or "",
                    page["h1"] or "",
                    *page["meta_site_names"],
                    *page["jsonld_org_names"],
                ]
                if x
            )
            combined = f"{metadata} {page['body_text']}"

            exact_metadata = (
                bool(norm(row["provider_name"]))
                and norm(row["provider_name"]) in norm(metadata)
            )
            exact_body = (
                bool(norm(row["provider_name"]))
                and norm(row["provider_name"]) in norm(page["body_text"])
            )

            provider_cov = token_coverage(row["provider_name"], combined)
            registry_cov = token_coverage(candidate["display_name"], combined)

            city_present = bool(
                row.get("city")
                and norm(row["city"]) in norm(combined)
            )

            return {
                "requested_url": requested,
                "origin": origin,
                "final_url": final_url,
                "clean_final_origin": clean_origin(final_url),
                "status": r.status_code,
                "network_ok": (
                    200 <= r.status_code < 400
                    and urlparse(final_url).scheme.lower() == "https"
                    and len(body) >= 500
                ),
                "signals": {
                    "title": page["title"],
                    "h1": page["h1"],
                    "meta_site_names": page["meta_site_names"],
                    "jsonld_org_names": page["jsonld_org_names"],
                },
                "identity": {
                    "provider_exact_in_metadata": exact_metadata,
                    "provider_exact_in_body": exact_body,
                    "provider_token_coverage": round(provider_cov, 4),
                    "registry_token_coverage": round(registry_cov, 4),
                    "city_present": city_present,
                },
            }

    except Exception as exc:
        return {
            "requested_url": requested,
            "origin": origin,
            "network_ok": False,
            "error": f"{type(exc).__name__}: {exc}",
        }


def classify(row: dict) -> dict:
    try:
        raw = openalex_search(row)
    except Exception as exc:
        return {
            **row,
            "phase2_class": "PHASE2_UNVERIFIED",
            "error": f"OpenAlex: {type(exc).__name__}: {exc}",
            "write_approved": False,
        }

    ranked = rank_candidates(row, raw)
    country_matches = [c for c in ranked if c["country_match"]]

    if not country_matches:
        return {
            **row,
            "openalex_candidates": ranked,
            "phase2_class": "PHASE2_REJECT" if ranked else "PHASE2_UNVERIFIED",
            "reason": "no_same_country_candidate",
            "write_approved": False,
        }

    best = country_matches[0]
    second = country_matches[1] if len(country_matches) > 1 else None
    margin = (
        best["name_similarity"] - second["name_similarity"]
        if second else 1.0
    )

    identity_gate = (
        best["exact_name"]
        or best["name_similarity"] >= 0.82
    )

    if not identity_gate or not best.get("homepage_url"):
        return {
            **row,
            "openalex_candidates": ranked,
            "best_candidate": best,
            "candidate_margin": round(margin, 4),
            "phase2_class": "PHASE2_REJECT",
            "reason": (
                "weak_name_identity"
                if not identity_gate
                else "same_country_candidate_has_no_homepage"
            ),
            "write_approved": False,
        }

    probe = probe_homepage(row, best)

    if not probe.get("network_ok"):
        phase = (
            "PHASE2_REVIEW"
            if best["name_similarity"] >= 0.90 or best["exact_name"]
            else "PHASE2_UNVERIFIED"
        )
        return {
            **row,
            "openalex_candidates": ranked,
            "best_candidate": best,
            "candidate_margin": round(margin, 4),
            "probe": probe,
            "phase2_class": phase,
            "reason": "candidate_site_not_live_verified",
            "write_approved": False,
        }

    ident = probe.get("identity") or {}
    provider_cov = float(ident.get("provider_token_coverage") or 0)
    registry_cov = float(ident.get("registry_token_coverage") or 0)

    # Strong is intentionally conservative.
    strong_registry = (
        best["exact_name"]
        or best["name_similarity"] >= 0.93
    )
    unique_enough = (
        best["exact_name"]
        or margin >= 0.08
        or best["name_similarity"] >= 0.98
    )
    strong_site = (
        ident.get("provider_exact_in_metadata")
        or (
            ident.get("provider_exact_in_body")
            and provider_cov >= 0.95
        )
        or (
            provider_cov >= 0.95
            and registry_cov >= 0.95
            and ident.get("city_present")
        )
    )

    if strong_registry and unique_enough and strong_site:
        phase = "PHASE2_STRONG"
        reason = "same_country_unique_registry_and_live_site_identity"
    elif (
        best["name_similarity"] >= 0.85
        and (
            ident.get("provider_exact_in_body")
            or provider_cov >= 0.75
            or registry_cov >= 0.85
        )
    ):
        phase = "PHASE2_REVIEW"
        reason = "plausible_but_not_safe_auto"
    else:
        phase = "PHASE2_REJECT"
        reason = "live_site_identity_too_weak"

    return {
        **row,
        "openalex_candidates": ranked,
        "best_candidate": best,
        "candidate_margin": round(margin, 4),
        "probe": probe,
        "proposed_website": (
            probe.get("clean_final_origin")
            if phase in {"PHASE2_STRONG", "PHASE2_REVIEW"}
            else None
        ),
        "phase2_class": phase,
        "reason": reason,
        "write_approved": False,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-manifest", required=True)
    ap.add_argument("--limit", type=int)
    ap.add_argument(
        "--output-dir",
        default="scripts/data/provider-website-phase2-openalex-v2",
    )
    args = ap.parse_args()

    db_url = os.environ.get("SUPABASE_DB_URL") or os.environ.get("DATABASE_URL")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL or DATABASE_URL is required")

    skip_ids = load_skip_ids(Path(args.skip_manifest))
    report_dir = Path(args.output_dir)
    report_dir.mkdir(parents=True, exist_ok=True)
    started = datetime.now(timezone.utc)

    with psycopg.connect(db_url, autocommit=False) as conn:
        all_missing, rows = load_missing_rows(conn, skip_ids, args.limit)
        conn.rollback()

    initial_missing = len(all_missing)
    skipped_reviewed = sum(1 for r in all_missing if r["id"] in skip_ids)

    results = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as executor:
        futures = {
            executor.submit(
                classify,
                {
                    "provider_id": row["id"],
                    "provider_name": row["name"],
                    "country_code": row["country_code"],
                    "city": row.get("city"),
                },
            ): row
            for row in rows
        }

        completed = 0
        total = len(futures)

        for future in concurrent.futures.as_completed(futures):
            source = futures[future]

            try:
                result = future.result()
            except Exception as exc:
                result = {
                    "provider_id": source["id"],
                    "provider_name": source["name"],
                    "country_code": source["country_code"],
                    "city": source.get("city"),
                    "phase2_class": "PHASE2_EXCEPTION",
                    "error": f"{type(exc).__name__}: {exc}",
                    "write_approved": False,
                }

            results.append(result)
            completed += 1

            if completed % 25 == 0 or completed == total:
                print(
                    f"[{completed}/{total}] "
                    f"strong={sum(r.get('phase2_class') == 'PHASE2_STRONG' for r in results)} "
                    f"review={sum(r.get('phase2_class') == 'PHASE2_REVIEW' for r in results)}"
                )

    order = {
        row["id"]: i
        for i, row in enumerate(rows)
    }
    results.sort(key=lambda r: order.get(r["provider_id"], 10**9))

    counts = Counter(r.get("phase2_class") for r in results)
    strong = [r for r in results if r.get("phase2_class") == "PHASE2_STRONG"]
    review = [r for r in results if r.get("phase2_class") == "PHASE2_REVIEW"]
    unresolved = [
        r for r in results
        if r.get("phase2_class") not in {"PHASE2_STRONG", "PHASE2_REVIEW"}
    ]

    country_counts = defaultdict(Counter)
    for r in results:
        country_counts[r["country_code"]][r.get("phase2_class")] += 1

    technical_errors = Counter(
        r.get("error")
        for r in results
        if r.get("error")
    )

    summary = {
        "started_at": started.isoformat(),
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "database_transaction": "READ ONLY",
        "database_writes": 0,
        "write_approved_rows": 0,
        "ror_requests": 0,
        "source_strategy": "OpenAlex institution name search + live HTTPS official-site identity verification",
        "db_missing_website_rows": initial_missing,
        "known_review_rows_skipped": skipped_reviewed,
        "phase2_candidates_scanned": len(rows),
        "class_counts": dict(sorted(counts.items())),
        "strong_candidates": len(strong),
        "review_candidates": len(review),
        "technical_error_rows": sum(technical_errors.values()),
        "technical_error_counts": dict(technical_errors.most_common(20)),
        "country_class_counts": {
            country: dict(sorted(counter.items()))
            for country, counter in sorted(country_counts.items())
        },
        "next_gate": "HUMAN_ARTIFACT_AUDIT_BEFORE_ANY_SAFE_WRITE",
    }

    (report_dir / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (report_dir / "phase2-results.json").write_text(
        json.dumps(
            {"summary": summary, "rows": results},
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )
    (report_dir / "strong-for-review.json").write_text(
        json.dumps(strong, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (report_dir / "review.json").write_text(
        json.dumps(review, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (report_dir / "unresolved.json").write_text(
        json.dumps(unresolved, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== PROVIDER WEBSITE PHASE 2 V2 / OPENALEX BULK ===")
    print(f"DB missing websites:       {initial_missing}")
    print(f"Known reviewed skipped:    {skipped_reviewed}")
    print(f"Phase-2 candidates:        {len(rows)}")
    for key, value in sorted(counts.items()):
        print(f"{key:26} {value}")
    print(f"Strong candidates:         {len(strong)}")
    print(f"Review candidates:         {len(review)}")
    print("Database transaction:      READ ONLY")
    print("Database writes:           0")
    print("Write-approved rows:       0")
    print("ROR requests:              0")
    print(f"Output:                    {report_dir}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
