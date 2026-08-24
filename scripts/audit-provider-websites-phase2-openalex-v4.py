#!/usr/bin/env python3
"""
UniMatch provider website audit — Phase 2 v4.

Purpose
-------
Audit every catalogue provider that still has no website, while skipping the
213 rows already exhausted by previous deep/manual review.

The v3 failure mode was one OpenAlex text-search request per provider. OpenAlex
search calls are comparatively expensive and hit the daily rate budget.

v4 instead:
1. Reads the current missing-website population from Supabase in READ ONLY mode.
2. Downloads the OpenAlex institution catalogue with cursor paging
   (100 institutions/request) using OPENALEX_API_KEY.
3. Matches locally by country + exact/alternative names + distinctive tokens.
4. Probes only plausible official homepage candidates.
5. Produces audit artifacts only. ZERO database writes.

No provider is write-approved by this script.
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
from urllib.parse import urlparse

import psycopg
import requests
from bs4 import BeautifulSoup
from psycopg.rows import dict_row


OPENALEX_URL = "https://api.openalex.org/institutions"
TIMEOUT = 25
MAX_BYTES = 1_500_000
SITE_WORKERS = 8
MAX_SITE_PROBES = 4000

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


def norm(value):
    if not value:
        return ""
    value = unicodedata.normalize("NFD", str(value))
    value = "".join(c for c in value if unicodedata.category(c) != "Mn")
    value = value.casefold().replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def similarity(a, b):
    return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()


def distinctive_tokens(name):
    tokens = []
    for token in norm(name).split():
        if len(token) >= 3 and token not in GENERIC_TOKENS and token not in tokens:
            tokens.append(token)
    return tokens


def token_coverage(name, text):
    tokens = distinctive_tokens(name)
    if not tokens:
        return 0.0
    hay = norm(text)
    return sum(1 for t in tokens if t in hay) / len(tokens)


def load_skip_ids(path: Path):
    payload = json.loads(path.read_text(encoding="utf-8"))
    rows = payload.get("rows")
    if not isinstance(rows, list):
        raise RuntimeError("Skip manifest rows[] missing")
    ids = {str(r["provider_id"]) for r in rows}
    if len(ids) != int(payload.get("count", -1)):
        raise RuntimeError("Skip-manifest count mismatch")
    return ids


def load_missing_rows(conn, skip_ids):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("BEGIN TRANSACTION READ ONLY")

        cur.execute("""
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema='public'
              AND table_name='catalogue_providers'
        """)
        cols = {r["column_name"] for r in cur.fetchall()}
        required = {"id", "name", "country_code", "website"}
        missing = required - cols
        if missing:
            raise RuntimeError(
                f"catalogue_providers missing columns: {sorted(missing)}"
            )

        city_expr = "city" if "city" in cols else "NULL::text AS city"

        cur.execute(f"""
            SELECT
                id::text AS provider_id,
                name AS provider_name,
                country_code,
                {city_expr}
            FROM public.catalogue_providers
            WHERE name IS NOT NULL
              AND btrim(name) <> ''
              AND (website IS NULL OR btrim(website) = '')
            ORDER BY country_code, name, id
        """)
        all_rows = cur.fetchall()

    phase2_rows = [r for r in all_rows if r["provider_id"] not in skip_ids]
    return all_rows, phase2_rows


def openalex_get(session, params, *, retries=7):
    last = None
    for attempt in range(retries):
        try:
            response = session.get(
                OPENALEX_URL,
                params=params,
                timeout=TIMEOUT,
            )

            if response.status_code == 429:
                reset = response.headers.get("X-RateLimit-Reset")
                remaining = response.headers.get("X-RateLimit-Remaining")
                wait = min(90, 2 ** (attempt + 1))
                print(
                    f"OpenAlex HTTP 429; remaining={remaining}; "
                    f"reset={reset}; retry in {wait}s"
                )
                time.sleep(wait)
                last = RuntimeError("HTTP 429")
                continue

            response.raise_for_status()
            return response

        except Exception as exc:
            last = exc
            if attempt + 1 < retries:
                time.sleep(min(30, 2 ** attempt))

    raise last or RuntimeError("OpenAlex request failed")


def fetch_openalex_institutions(api_key):
    session = requests.Session()
    session.headers.update({
        "User-Agent": "UniMatch-provider-website-audit-v4/1.0",
        "Accept": "application/json",
    })

    cursor = "*"
    institutions = []
    page_no = 0
    estimated_count = None
    last_rate = {}

    while cursor:
        params = {
            "api_key": api_key,
            "per_page": 100,
            "cursor": cursor,
            "select": (
                "id,display_name,display_name_acronyms,"
                "display_name_alternatives,country_code,homepage_url,"
                "type,geo,ror,works_count"
            ),
        }

        response = openalex_get(session, params)
        payload = response.json()
        meta = payload.get("meta") or {}
        rows = payload.get("results") or []

        if estimated_count is None:
            estimated_count = meta.get("count")
            print(
                "OpenAlex preflight OK. "
                f"Institutions reported: {estimated_count}; "
                f"rate remaining: {response.headers.get('X-RateLimit-Remaining')}"
            )

        page_no += 1
        last_rate = {
            "limit": response.headers.get("X-RateLimit-Limit"),
            "remaining": response.headers.get("X-RateLimit-Remaining"),
            "credits_used": response.headers.get("X-RateLimit-Credits-Used"),
            "reset": response.headers.get("X-RateLimit-Reset"),
        }

        for item in rows:
            country = str(item.get("country_code") or "").upper().strip()
            if not country:
                geo = item.get("geo") or {}
                country = str(geo.get("country_code") or "").upper().strip()
            if not country:
                continue

            names = []
            display = str(item.get("display_name") or "").strip()
            if display:
                names.append(display)

            for key in ("display_name_acronyms", "display_name_alternatives"):
                values = item.get(key)
                if isinstance(values, list):
                    names.extend(
                        str(v).strip()
                        for v in values
                        if str(v).strip()
                    )

            clean_names = []
            seen = set()
            for name in names:
                n = norm(name)
                if n and n not in seen:
                    seen.add(n)
                    clean_names.append(name)

            geo = item.get("geo") or {}
            institutions.append({
                "openalex_id": item.get("id"),
                "ror": item.get("ror"),
                "display_name": display,
                "names": clean_names,
                "country_code": country,
                "city": geo.get("city"),
                "homepage_url": item.get("homepage_url"),
                "type": item.get("type"),
                "works_count": item.get("works_count"),
            })

        if page_no % 100 == 0:
            print(
                f"OpenAlex pages: {page_no}; "
                f"institutions loaded: {len(institutions)}; "
                f"remaining: {last_rate.get('remaining')}"
            )

        next_cursor = meta.get("next_cursor")
        if not rows or not next_cursor or next_cursor == cursor:
            break
        cursor = next_cursor

    return institutions, {
        "reported_count": estimated_count,
        "pages": page_no,
        "last_rate_headers": last_rate,
    }


def build_indexes(institutions):
    exact = defaultdict(lambda: defaultdict(list))
    token_idx = defaultdict(lambda: defaultdict(set))

    for idx, inst in enumerate(institutions):
        country = inst["country_code"]

        for name in inst["names"]:
            nn = norm(name)
            if nn:
                exact[country][nn].append(idx)

            for token in distinctive_tokens(name):
                token_idx[country][token].add(idx)

    return exact, token_idx


def score_candidate(provider, inst):
    best_name = ""
    best_sim = 0.0
    exact_name = False

    for name in inst["names"]:
        sim = similarity(provider["provider_name"], name)
        if sim > best_sim:
            best_sim = sim
            best_name = name
        if norm(provider["provider_name"]) == norm(name):
            exact_name = True

    city_sim = None
    if provider.get("city") and inst.get("city"):
        city_sim = similarity(provider["city"], inst["city"])

    score = best_sim * 2.0
    if exact_name:
        score += 1.0
    if inst.get("homepage_url"):
        score += 0.25
    if city_sim is not None:
        if city_sim >= 0.90:
            score += 0.40
        elif city_sim < 0.45:
            score -= 0.10

    return {
        **inst,
        "best_registry_name": best_name,
        "name_similarity": round(best_sim, 4),
        "exact_name": exact_name,
        "city_similarity": (
            round(city_sim, 4) if city_sim is not None else None
        ),
        "candidate_score": round(score, 4),
    }


def match_provider(provider, institutions, exact, token_idx):
    country = str(provider.get("country_code") or "").upper()
    pnorm = norm(provider["provider_name"])

    candidate_ids = set(exact[country].get(pnorm, []))

    if not candidate_ids:
        tokens = distinctive_tokens(provider["provider_name"])
        token_sets = [
            token_idx[country].get(token, set())
            for token in tokens
            if token_idx[country].get(token)
        ]

        if token_sets:
            intersection = set(token_sets[0])
            for s in token_sets[1:]:
                intersection &= s

            if intersection:
                candidate_ids = intersection
            else:
                # A bounded union preserves recall for translated/variant names.
                union = set()
                for s in token_sets:
                    union |= s
                if len(union) <= 500:
                    candidate_ids = union

    if len(candidate_ids) > 500:
        candidate_ids = set()

    ranked = [
        score_candidate(provider, institutions[idx])
        for idx in candidate_ids
    ]
    ranked.sort(
        key=lambda c: (
            c["candidate_score"],
            c["name_similarity"],
            bool(c.get("homepage_url")),
        ),
        reverse=True,
    )

    best = ranked[0] if ranked else None
    second = ranked[1] if len(ranked) > 1 else None

    if not best:
        margin = None
    elif not second:
        margin = 1.0
    else:
        margin = best["name_similarity"] - second["name_similarity"]

    return ranked[:12], best, margin


def host_is_public(host):
    host = host.lower().rstrip(".")

    if any(part in host for part in BLOCKED_HOST_PARTS):
        return False, "blocked_host"

    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        return False, "local_host"

    try:
        ip = ipaddress.ip_address(host)
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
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
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
        ):
            return False, "resolves_to_non_public_ip"

    return True, None


def clean_https_origin(url):
    if not isinstance(url, str) or not url.strip():
        return None

    try:
        parsed = urlparse(url.strip())
    except Exception:
        return None

    if not parsed.hostname:
        return None

    return f"https://{parsed.hostname.lower()}/"


def probe_site(provider, candidate):
    origin = clean_https_origin(candidate.get("homepage_url"))

    if not origin:
        return {
            "network_ok": False,
            "error": "no_https_origin",
        }

    parsed = urlparse(origin)
    allowed, reason = host_is_public(parsed.hostname)
    if not allowed:
        return {
            "network_ok": False,
            "origin": origin,
            "error": reason,
        }

    try:
        with requests.get(
            origin,
            headers={
                "User-Agent": "UniMatch-provider-website-audit-v4/1.0",
                "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.2",
            },
            timeout=TIMEOUT,
            allow_redirects=True,
            stream=True,
        ) as response:
            final_url = response.url
            fp = urlparse(final_url)

            if fp.scheme.lower() != "https" or not fp.hostname:
                return {
                    "network_ok": False,
                    "origin": origin,
                    "final_url": final_url,
                    "error": "final_not_https",
                }

            allowed, reason = host_is_public(fp.hostname)
            if not allowed:
                return {
                    "network_ok": False,
                    "origin": origin,
                    "final_url": final_url,
                    "error": f"unsafe_final:{reason}",
                }

            chunks = []
            total = 0
            for chunk in response.iter_content(65536):
                if not chunk:
                    continue
                remaining = MAX_BYTES - total
                if remaining <= 0:
                    break
                chunks.append(chunk[:remaining])
                total += min(len(chunk), remaining)

            body = b"".join(chunks)
            ctype = (response.headers.get("content-type") or "").lower()

            is_html = (
                "text/html" in ctype
                or "application/xhtml+xml" in ctype
                or b"<html" in body[:1500].lower()
            )
            if not is_html:
                return {
                    "network_ok": False,
                    "status": response.status_code,
                    "origin": origin,
                    "final_url": final_url,
                    "error": "non_html",
                }

            soup = BeautifulSoup(
                body.decode("utf-8", errors="replace"),
                "html.parser",
            )

            title = (
                soup.title.get_text(" ", strip=True)
                if soup.title else ""
            )
            h1_tag = soup.find("h1")
            h1 = (
                h1_tag.get_text(" ", strip=True)
                if h1_tag else ""
            )

            site_names = []
            for attrs in (
                {"property": "og:site_name"},
                {"name": "application-name"},
                {"name": "apple-mobile-web-app-title"},
            ):
                tag = soup.find("meta", attrs=attrs)
                if tag and tag.get("content"):
                    site_names.append(str(tag["content"]))

            for tag in soup(["script", "style", "noscript", "svg"]):
                tag.decompose()

            visible = re.sub(
                r"\s+",
                " ",
                soup.get_text(" ", strip=True),
            )[:200_000]

            metadata = " ".join([title, h1, *site_names])
            combined = metadata + " " + visible

            provider_name = provider["provider_name"]
            registry_name = (
                candidate.get("best_registry_name")
                or candidate.get("display_name")
                or ""
            )

            identity = {
                "provider_exact_metadata": (
                    bool(norm(provider_name))
                    and norm(provider_name) in norm(metadata)
                ),
                "provider_exact_body": (
                    bool(norm(provider_name))
                    and norm(provider_name) in norm(visible)
                ),
                "provider_token_coverage": round(
                    token_coverage(provider_name, combined),
                    4,
                ),
                "registry_token_coverage": round(
                    token_coverage(registry_name, combined),
                    4,
                ),
                "city_present": bool(
                    provider.get("city")
                    and norm(provider["city"]) in norm(combined)
                ),
            }

            return {
                "network_ok": (
                    200 <= response.status_code < 400
                    and len(body) >= 500
                ),
                "status": response.status_code,
                "origin": origin,
                "final_url": final_url,
                "clean_final_origin": clean_https_origin(final_url),
                "signals": {
                    "title": re.sub(
                        r"\s+",
                        " ",
                        html.unescape(title),
                    )[:500],
                    "h1": re.sub(
                        r"\s+",
                        " ",
                        html.unescape(h1),
                    )[:500],
                    "site_names": site_names[:10],
                },
                "identity": identity,
            }

    except Exception as exc:
        return {
            "network_ok": False,
            "origin": origin,
            "error": f"{type(exc).__name__}: {exc}",
        }


def classify_probed(row):
    best = row["best_candidate"]
    probe = row.get("probe") or {}
    margin = row.get("candidate_margin")

    if not probe.get("network_ok"):
        row["phase2_class"] = "PHASE2_REVIEW"
        row["reason"] = "strong_registry_match_but_site_not_verified"
        return row

    ident = probe.get("identity") or {}
    provider_cov = float(ident.get("provider_token_coverage") or 0.0)
    registry_cov = float(ident.get("registry_token_coverage") or 0.0)

    strong_registry = (
        best["exact_name"]
        or best["name_similarity"] >= 0.94
    )
    unique_enough = (
        best["exact_name"]
        or (
            margin is not None
            and margin >= 0.08
        )
        or best["name_similarity"] >= 0.985
    )
    strong_site = (
        ident.get("provider_exact_metadata")
        or (
            ident.get("provider_exact_body")
            and provider_cov >= 0.90
        )
        or (
            provider_cov >= 0.90
            and registry_cov >= 0.90
            and ident.get("city_present")
        )
    )

    if strong_registry and unique_enough and strong_site:
        row["phase2_class"] = "PHASE2_STRONG"
        row["reason"] = (
            "bulk_registry_identity_plus_live_site_identity"
        )
        row["proposed_website"] = probe.get("clean_final_origin")

    elif (
        best["name_similarity"] >= 0.86
        and (
            ident.get("provider_exact_body")
            or provider_cov >= 0.72
            or registry_cov >= 0.82
        )
    ):
        row["phase2_class"] = "PHASE2_REVIEW"
        row["reason"] = "plausible_bulk_match_but_not_safe_auto"
        row["proposed_website"] = probe.get("clean_final_origin")

    else:
        row["phase2_class"] = "PHASE2_REJECT"
        row["reason"] = "site_identity_too_weak"

    return row


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-manifest", required=True)
    parser.add_argument(
        "--output-dir",
        default="scripts/data/provider-website-phase2-openalex-v4",
    )
    args = parser.parse_args()

    db_url = os.environ.get("SUPABASE_DB_URL")
    api_key = os.environ.get("OPENALEX_API_KEY")

    if not db_url:
        raise SystemExit("SUPABASE_DB_URL is required")
    if not api_key:
        raise SystemExit("OPENALEX_API_KEY is required")

    output = Path(args.output_dir)
    output.mkdir(parents=True, exist_ok=True)

    started = datetime.now(timezone.utc)

    try:
        skip_ids = load_skip_ids(Path(args.skip_manifest))

        with psycopg.connect(db_url, autocommit=False) as conn:
            all_missing, providers = load_missing_rows(conn, skip_ids)
            conn.rollback()

        print(f"DB missing website rows: {len(all_missing)}")
        print(
            "Previously exhausted rows skipped: "
            f"{len(all_missing) - len(providers)}"
        )
        print(f"Phase-2 candidates: {len(providers)}")

        institutions, oa_meta = fetch_openalex_institutions(api_key)
        print(
            f"OpenAlex institutions loaded: {len(institutions)} "
            f"in {oa_meta['pages']} list calls"
        )

        exact, token_idx = build_indexes(institutions)

        results = []
        to_probe = []

        for provider in providers:
            ranked, best, margin = match_provider(
                provider,
                institutions,
                exact,
                token_idx,
            )

            row = {
                **provider,
                "openalex_candidates": ranked,
                "best_candidate": best,
                "candidate_margin": (
                    round(margin, 4)
                    if margin is not None
                    else None
                ),
                "write_approved": False,
            }

            if not best:
                row["phase2_class"] = "PHASE2_UNVERIFIED"
                row["reason"] = "no_local_openalex_candidate"
                results.append(row)
                continue

            registry_gate = (
                best["exact_name"]
                or (
                    best["name_similarity"] >= 0.88
                    and (
                        margin is None
                        or margin >= 0.04
                    )
                )
            )

            if not registry_gate:
                row["phase2_class"] = "PHASE2_REJECT"
                row["reason"] = "local_registry_identity_too_weak"
                results.append(row)
                continue

            if not best.get("homepage_url"):
                row["phase2_class"] = "PHASE2_REJECT"
                row["reason"] = "matched_institution_has_no_homepage"
                results.append(row)
                continue

            to_probe.append(row)

        to_probe.sort(
            key=lambda r: (
                bool(r["best_candidate"]["exact_name"]),
                r["best_candidate"]["name_similarity"],
                r["best_candidate"]["candidate_score"],
            ),
            reverse=True,
        )

        overflow = to_probe[MAX_SITE_PROBES:]
        to_probe = to_probe[:MAX_SITE_PROBES]

        for row in overflow:
            row["phase2_class"] = "PHASE2_REVIEW"
            row["reason"] = "site_probe_cap_reached"
            results.append(row)

        print(f"Official homepage probes scheduled: {len(to_probe)}")

        with concurrent.futures.ThreadPoolExecutor(
            max_workers=SITE_WORKERS
        ) as pool:
            future_map = {
                pool.submit(
                    probe_site,
                    row,
                    row["best_candidate"],
                ): row
                for row in to_probe
            }

            done = 0
            total = len(future_map)

            for future in concurrent.futures.as_completed(future_map):
                row = future_map[future]

                try:
                    row["probe"] = future.result()
                except Exception as exc:
                    row["probe"] = {
                        "network_ok": False,
                        "error": f"{type(exc).__name__}: {exc}",
                    }

                results.append(classify_probed(row))
                done += 1

                if done % 50 == 0 or done == total:
                    print(f"Website probes: {done}/{total}")

        results.sort(
            key=lambda r: (
                str(r.get("country_code") or ""),
                str(r.get("provider_name") or ""),
                r["provider_id"],
            )
        )

        counts = Counter(
            r.get("phase2_class")
            for r in results
        )
        strong = [
            r for r in results
            if r.get("phase2_class") == "PHASE2_STRONG"
        ]
        review = [
            r for r in results
            if r.get("phase2_class") == "PHASE2_REVIEW"
        ]
        unresolved = [
            r for r in results
            if r.get("phase2_class")
            not in {"PHASE2_STRONG", "PHASE2_REVIEW"}
        ]

        summary = {
            "started_at": started.isoformat(),
            "finished_at": datetime.now(timezone.utc).isoformat(),
            "database_transaction": "READ ONLY",
            "database_writes": 0,
            "write_approved_rows": 0,
            "db_missing_website_rows": len(all_missing),
            "known_review_rows_skipped": (
                len(all_missing) - len(providers)
            ),
            "phase2_candidates_scanned": len(providers),
            "openalex_strategy": (
                "bulk institution list + local matching"
            ),
            "openalex_reported_institutions": (
                oa_meta["reported_count"]
            ),
            "openalex_institutions_loaded": len(institutions),
            "openalex_list_requests": oa_meta["pages"],
            "openalex_rate_headers_last": (
                oa_meta["last_rate_headers"]
            ),
            "site_probes": len(to_probe),
            "class_counts": dict(sorted(counts.items())),
            "strong_candidates": len(strong),
            "review_candidates": len(review),
            "next_gate": (
                "HUMAN_ARTIFACT_REVIEW_BEFORE_ANY_SAFE_WRITE"
            ),
        }

        (output / "summary.json").write_text(
            json.dumps(
                summary,
                ensure_ascii=False,
                indent=2,
            ) + "\n",
            encoding="utf-8",
        )
        (output / "phase2-v4-results.json").write_text(
            json.dumps(
                {"summary": summary, "rows": results},
                ensure_ascii=False,
                indent=2,
            ) + "\n",
            encoding="utf-8",
        )
        (output / "strong-for-review.json").write_text(
            json.dumps(
                strong,
                ensure_ascii=False,
                indent=2,
            ) + "\n",
            encoding="utf-8",
        )
        (output / "review.json").write_text(
            json.dumps(
                review,
                ensure_ascii=False,
                indent=2,
            ) + "\n",
            encoding="utf-8",
        )
        (output / "unresolved.json").write_text(
            json.dumps(
                unresolved,
                ensure_ascii=False,
                indent=2,
            ) + "\n",
            encoding="utf-8",
        )

        print("")
        print("=== PHASE 2 V4 SUMMARY ===")
        print(
            json.dumps(
                summary,
                ensure_ascii=False,
                indent=2,
            )
        )

        return 0

    except Exception as exc:
        failure = {
            "started_at": started.isoformat(),
            "failed_at": datetime.now(timezone.utc).isoformat(),
            "database_writes": 0,
            "write_approved_rows": 0,
            "error": f"{type(exc).__name__}: {exc}",
        }
        (output / "failure.json").write_text(
            json.dumps(
                failure,
                ensure_ascii=False,
                indent=2,
            ) + "\n",
            encoding="utf-8",
        )
        raise


if __name__ == "__main__":
    raise SystemExit(main())
