#!/usr/bin/env python3
from __future__ import annotations

import argparse
import concurrent.futures
import importlib.util
import json
import os
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import psycopg
import requests
from psycopg.rows import dict_row

TARGET_COUNTRIES = ("PT", "PL", "HR", "DE", "NL")
EXPECTED_MISSING = {"PT": 628, "PL": 409, "HR": 154, "DE": 137, "NL": 65}
OPENALEX = "https://api.openalex.org/institutions"
TIMEOUT = 25
SITE_WORKERS = 8


def load_v4():
    path = Path("scripts/audit-provider-websites-phase2-openalex-v4.py")
    if not path.exists():
        raise RuntimeError(f"Required helper script missing: {path}")
    spec = importlib.util.spec_from_file_location("unimatch_phase2_v4", path)
    if not spec or not spec.loader:
        raise RuntimeError("Could not load phase2 v4 helper module")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_missing(conn):
    placeholders = ",".join(["%s"] * len(TARGET_COUNTRIES))
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("BEGIN TRANSACTION READ ONLY")
        cur.execute("""
            select column_name
            from information_schema.columns
            where table_schema='public' and table_name='catalogue_providers'
        """)
        cols = {r["column_name"] for r in cur.fetchall()}
        required = {"id", "name", "country_code", "website"}
        missing = required - cols
        if missing:
            raise RuntimeError(f"Missing catalogue_providers columns: {sorted(missing)}")
        city_expr = "city" if "city" in cols else "NULL::text AS city"
        cur.execute(f"""
            select id::text as provider_id,
                   name as provider_name,
                   country_code,
                   {city_expr}
            from public.catalogue_providers
            where country_code in ({placeholders})
              and name is not null
              and btrim(name) <> ''
              and (website is null or btrim(website) = '')
            order by country_code, name, id
        """, TARGET_COUNTRIES)
        return cur.fetchall()


def bulk_country(country, api_key):
    session = requests.Session()
    session.headers.update({
        "User-Agent": "UniMatch-phase3-v2-budget-safe/1.0",
        "Accept": "application/json",
    })
    cursor = "*"
    institutions = []
    pages = 0
    last_rate = {}

    while cursor:
        r = session.get(
            OPENALEX,
            params={
                "api_key": api_key,
                "filter": f"country_code:{country}",
                "per_page": 100,
                "cursor": cursor,
                "select": (
                    "id,display_name,display_name_acronyms,"
                    "display_name_alternatives,country_code,homepage_url,"
                    "geo,ids,ror,works_count"
                ),
            },
            timeout=TIMEOUT,
        )

        if r.status_code == 429:
            remaining = r.headers.get("X-RateLimit-Remaining")
            reset = r.headers.get("X-RateLimit-Reset")
            raise RuntimeError(
                f"OPENALEX_BUDGET_EXHAUSTED HTTP 429 remaining={remaining} reset={reset}"
            )

        r.raise_for_status()
        payload = r.json()
        results = payload.get("results") or []
        meta = payload.get("meta") or {}
        pages += 1
        last_rate = {
            "remaining": r.headers.get("X-RateLimit-Remaining"),
            "credits_used": r.headers.get("X-RateLimit-Credits-Used"),
            "reset": r.headers.get("X-RateLimit-Reset"),
        }

        for item in results:
            names = []
            display = str(item.get("display_name") or "").strip()
            if display:
                names.append(display)
            for key in ("display_name_acronyms", "display_name_alternatives"):
                values = item.get(key)
                if isinstance(values, list):
                    names.extend(str(v).strip() for v in values if str(v).strip())

            clean_names, seen = [], set()
            for name in names:
                nn = V4.norm(name)
                if nn and nn not in seen:
                    seen.add(nn)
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
                "works_count": item.get("works_count"),
            })

        nxt = meta.get("next_cursor")
        if not results or not nxt or nxt == cursor:
            break
        cursor = nxt

    return institutions, {"pages": pages, "last_rate": last_rate}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--output-dir",
        default="scripts/data/provider-website-phase3-v2-budget-safe",
    )
    args = parser.parse_args()
    out = Path(args.output_dir)
    out.mkdir(parents=True, exist_ok=True)
    started = datetime.now(timezone.utc)

    db_url = os.environ.get("SUPABASE_DB_URL")
    api_key = os.environ.get("OPENALEX_API_KEY")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL is required")
    if not api_key:
        raise SystemExit("OPENALEX_API_KEY is required")

    with psycopg.connect(db_url, autocommit=False) as conn:
        providers = load_missing(conn)
        conn.rollback()

    current_counts = Counter(r["country_code"] for r in providers)
    institutions, oa_stats = [], {}

    try:
        for cc in TARGET_COUNTRIES:
            rows, stats = bulk_country(cc, api_key)
            institutions.extend(rows)
            oa_stats[cc] = stats
            print(f"{cc}: {len(rows)} institutions / {stats['pages']} bulk requests")
    except Exception as exc:
        if "OPENALEX_BUDGET_EXHAUSTED" not in str(exc):
            raise
        summary = {
            "status": "PAUSED_NO_OPENALEX_BUDGET",
            "message": str(exc),
            "started_at": started.isoformat(),
            "finished_at": datetime.now(timezone.utc).isoformat(),
            "database_transaction": "READ ONLY",
            "database_writes": 0,
            "target_countries": list(TARGET_COUNTRIES),
            "current_missing_counts": dict(current_counts),
            "openalex_stats_before_pause": oa_stats,
            "safe_to_rerun_after_daily_reset": True,
        }
        (out / "summary.json").write_text(
            json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        return 0

    exact, token_idx = V4.build_indexes(institutions)
    results, probe_rows = [], []

    for provider in providers:
        ranked, best, margin = V4.match_provider(
            provider, institutions, exact, token_idx
        )
        row = {
            **provider,
            "openalex_candidates": ranked,
            "best_candidate": best,
            "candidate_margin": round(margin, 4) if margin is not None else None,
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
                and (margin is None or margin >= 0.04)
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

        probe_rows.append(row)

    print(f"Providers scanned locally: {len(providers)}")
    print(f"Website probes scheduled: {len(probe_rows)}")

    with concurrent.futures.ThreadPoolExecutor(max_workers=SITE_WORKERS) as pool:
        futures = {
            pool.submit(V4.probe_site, row, row["best_candidate"]): row
            for row in probe_rows
        }
        done, total = 0, len(futures)
        for future in concurrent.futures.as_completed(futures):
            row = futures[future]
            try:
                row["probe"] = future.result()
            except Exception as exc:
                row["probe"] = {
                    "network_ok": False,
                    "error": f"{type(exc).__name__}: {exc}",
                }
            results.append(V4.classify_probed(row))
            done += 1
            if done % 50 == 0 or done == total:
                print(f"Website probes: {done}/{total}")

    # Rename classes for this phase while preserving evidence.
    mapping = {
        "PHASE2_STRONG": "PRIORITY_STRONG",
        "PHASE2_REVIEW": "PRIORITY_REVIEW",
        "PHASE2_REJECT": "PRIORITY_REJECT",
        "PHASE2_UNVERIFIED": "PRIORITY_UNVERIFIED",
    }
    for row in results:
        row["priority_class"] = mapping.get(
            row.pop("phase2_class", "PHASE2_UNVERIFIED"),
            "PRIORITY_UNVERIFIED",
        )

    results.sort(key=lambda r: (r["country_code"], r["provider_name"], r["provider_id"]))
    counts = Counter(r["priority_class"] for r in results)
    strong = [r for r in results if r["priority_class"] == "PRIORITY_STRONG"]
    review = [r for r in results if r["priority_class"] == "PRIORITY_REVIEW"]
    reject = [r for r in results if r["priority_class"] == "PRIORITY_REJECT"]
    unresolved = [r for r in results if r["priority_class"] == "PRIORITY_UNVERIFIED"]

    total_requests = sum(v["pages"] for v in oa_stats.values())
    per_country = {}
    for cc in TARGET_COUNTRIES:
        subset = [r for r in results if r["country_code"] == cc]
        c = Counter(r["priority_class"] for r in subset)
        per_country[cc] = {
            "scanned": len(subset),
            "strong": c.get("PRIORITY_STRONG", 0),
            "review": c.get("PRIORITY_REVIEW", 0),
            "reject": c.get("PRIORITY_REJECT", 0),
            "unverified": c.get("PRIORITY_UNVERIFIED", 0),
        }

    summary = {
        "status": "SUCCESS",
        "started_at": started.isoformat(),
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "database_transaction": "READ ONLY",
        "database_writes": 0,
        "write_approved_rows": 0,
        "target_countries": list(TARGET_COUNTRIES),
        "providers_scanned": len(providers),
        "current_missing_counts": dict(current_counts),
        "expected_missing_counts": EXPECTED_MISSING,
        "openalex_strategy": "bulk country filter + local matching",
        "openalex_list_requests_total": total_requests,
        "openalex_stats": oa_stats,
        "openalex_institutions_loaded": len(institutions),
        "website_probes": len(probe_rows),
        "class_counts": dict(sorted(counts.items())),
        "priority_strong": len(strong),
        "priority_review": len(review),
        "priority_reject": len(reject),
        "priority_unverified": len(unresolved),
        "per_country": per_country,
        "next_gate": "HUMAN_ARTIFACT_REVIEW_BEFORE_ANY_SAFE_WRITE",
    }

    files = {
        "summary.json": summary,
        "priority-results.json": {"summary": summary, "rows": results},
        "priority-strong-for-review.json": strong,
        "priority-review.json": review,
        "priority-reject.json": reject,
        "priority-unverified.json": unresolved,
    }
    for name, payload in files.items():
        (out / name).write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


V4 = load_v4()

if __name__ == "__main__":
    raise SystemExit(main())
