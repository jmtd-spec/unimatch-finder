#!/usr/bin/env python3
"""
Read-only reconciliation of the provider website-enrichment campaign after batch 11.

Purpose:
- verify the live database state against the pinned 1,199 accepted-candidate manifest
- confirm all 930 known committed SAFE_WRITE rows still have a website
- calculate the exact number of REVIEW rows that still have no website
- classify those remaining REVIEW rows by their latest audit bucket
- identify unexpected drift (missing committed rows or unexpected external/manual fills)

Safety:
- database transaction is explicitly READ ONLY
- no UPDATE/INSERT/DELETE statements
- no network requests except the database connection itself
"""

from __future__ import annotations

import argparse
import json
import os
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import psycopg
from psycopg.rows import dict_row


def nonempty(value) -> bool:
    return isinstance(value, str) and bool(value.strip())


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    manifest = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    rows = manifest.get("rows") or []

    if len(rows) != 1199:
        raise SystemExit(f"Expected 1199 manifest rows, found {len(rows)}")

    ids = [row["provider_id"] for row in rows]
    if len(set(ids)) != len(ids):
        raise SystemExit("Duplicate provider IDs in manifest")

    db_url = os.environ.get("SUPABASE_DB_URL") or os.environ.get("DATABASE_URL")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL or DATABASE_URL is required")

    started = datetime.now(timezone.utc)

    conn = psycopg.connect(db_url, autocommit=True)
    try:
        with conn.cursor(row_factory=dict_row) as cur:
            # Explicitly open a read-only transaction. This prevents accidental writes.
            cur.execute("BEGIN TRANSACTION READ ONLY")

            cur.execute("""
                select
                    count(*)::int as total_providers,
                    count(*) filter (
                        where website is not null and btrim(website) <> ''
                    )::int as providers_with_website
                from public.catalogue_providers
            """)
            global_counts = cur.fetchone()

            cur.execute("""
                select
                    id::text as id,
                    name,
                    country_code,
                    website
                from public.catalogue_providers
                where id::text = any(%s)
            """, (ids,))
            db_rows = {row["id"]: row for row in cur.fetchall()}

            cur.execute("ROLLBACK")

    finally:
        conn.close()

    current = []
    committed_missing = []
    unexpected_filled = []
    missing_review = []
    missing_safe_auto = []
    manifest_missing_from_db = []

    for expected in rows:
        pid = expected["provider_id"]
        actual = db_rows.get(pid)

        if actual is None:
            manifest_missing_from_db.append(expected)
            current.append({
                **expected,
                "db_found": False,
                "db_website": None,
                "db_has_website": False,
            })
            continue

        has_website = nonempty(actual["website"])

        item = {
            **expected,
            "db_found": True,
            "db_name": actual["name"],
            "db_country_code": actual["country_code"],
            "db_website": actual["website"],
            "db_has_website": has_website,
            "name_still_matches": actual["name"] == expected["provider_name"],
            "country_still_matches": actual["country_code"] == expected["country_code"],
        }
        current.append(item)

        if expected.get("known_committed_batch") and not has_website:
            committed_missing.append(item)

        if not expected.get("known_committed_batch") and has_website:
            unexpected_filled.append(item)

        if not has_website:
            if expected["source_classification"] == "REVIEW":
                missing_review.append(item)
            elif expected["source_classification"] == "SAFE_AUTO":
                missing_safe_auto.append(item)

    review_rows = [
        item for item in current
        if item["source_classification"] == "REVIEW"
    ]
    safe_rows = [
        item for item in current
        if item["source_classification"] == "SAFE_AUTO"
    ]

    review_filled = sum(1 for item in review_rows if item.get("db_has_website"))
    safe_filled = sum(1 for item in safe_rows if item.get("db_has_website"))

    missing_bucket_counts = Counter(
        item["latest_bucket"]
        for item in missing_review
    )

    missing_audit_class_counts = Counter()
    for item in missing_review:
        bucket = item["latest_bucket"]
        if bucket.startswith("COLLISION_"):
            family = "COLLISION"
        elif bucket.startswith("UNIQUE_"):
            family = "UNIQUE_ROR"
        elif bucket.startswith("DEEP_"):
            family = "UNIQUE_ROR"
        elif bucket == "NO_LIVE_HTML_UNRECOVERED":
            family = "NO_LIVE_HTML"
        else:
            family = "OTHER"
        missing_audit_class_counts[family] += 1

    summary = {
        "campaign": manifest.get("campaign"),
        "started_at": started.isoformat(),
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "database_transaction_read_only": True,
        "database_writes": 0,
        "global_database": {
            "total_providers": global_counts["total_providers"],
            "providers_with_website": global_counts["providers_with_website"],
        },
        "manifest": {
            "accepted_rows": len(rows),
            "safe_auto_rows": len(safe_rows),
            "review_rows": len(review_rows),
            "database_rows_found": len(db_rows),
            "manifest_rows_missing_from_db": len(manifest_missing_from_db),
        },
        "live_campaign_state": {
            "safe_auto_with_website": safe_filled,
            "safe_auto_without_website": len(missing_safe_auto),
            "review_with_website": review_filled,
            "review_without_website": len(missing_review),
            "accepted_with_website": safe_filled + review_filled,
            "accepted_without_website": len(missing_safe_auto) + len(missing_review),
        },
        "drift_checks": {
            "known_committed_rows_missing_website": len(committed_missing),
            "non_batch_rows_now_filled": len(unexpected_filled),
        },
        "remaining_review_family_counts": dict(sorted(missing_audit_class_counts.items())),
        "remaining_review_bucket_counts": dict(sorted(missing_bucket_counts.items())),
    }

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    (output_dir / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "remaining-review.json").write_text(
        json.dumps(missing_review, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "committed-missing-website.json").write_text(
        json.dumps(committed_missing, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "unexpected-filled.json").write_text(
        json.dumps(unexpected_filled, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "manifest-missing-from-db.json").write_text(
        json.dumps(manifest_missing_from_db, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("=== PROVIDER WEB ENRICHMENT STATE RECONCILIATION ===")
    print(f"DB total providers:                {summary['global_database']['total_providers']}")
    print(f"DB providers with website:         {summary['global_database']['providers_with_website']}")
    print(f"Manifest accepted rows:            {summary['manifest']['accepted_rows']}")
    print(f"SAFE_AUTO with website:            {summary['live_campaign_state']['safe_auto_with_website']}")
    print(f"SAFE_AUTO without website:         {summary['live_campaign_state']['safe_auto_without_website']}")
    print(f"REVIEW with website:               {summary['live_campaign_state']['review_with_website']}")
    print(f"REVIEW without website:            {summary['live_campaign_state']['review_without_website']}")
    print(f"Known committed missing website:   {summary['drift_checks']['known_committed_rows_missing_website']}")
    print(f"Unexpected non-batch fills:        {summary['drift_checks']['non_batch_rows_now_filled']}")
    print("")
    print("Remaining REVIEW families:")
    for key, value in sorted(summary["remaining_review_family_counts"].items()):
        print(f"  {key}: {value}")
    print("")
    print("Database writes:                   0")
    print("Transaction read-only:             True")

    # Reconciliation failure conditions:
    # - a manifest provider disappeared
    # - a known committed batch row lost its website
    # We intentionally do NOT fail for unexpected external/manual fills.
    if manifest_missing_from_db or committed_missing:
        return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
