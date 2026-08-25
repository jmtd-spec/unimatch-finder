#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path

import psycopg
from psycopg.rows import dict_row


def nonempty(v):
    return isinstance(v, str) and bool(v.strip())


def load_manifest(path: Path):
    data = json.loads(path.read_text(encoding="utf-8"))
    rows = data.get("rows") or []
    expected = int(data.get("expected_rows") or 0)
    if len(rows) != expected:
        raise RuntimeError(f"Manifest row count {len(rows)} != expected_rows {expected}")
    if not rows:
        raise RuntimeError("Manifest contains no rows")
    return data, rows


def check_row(cur, wanted):
    cur.execute(
        """
        select id::text as provider_id, name as provider_name,
               country_code, website
        from public.catalogue_providers
        where id = %s::uuid
        """,
        (wanted["provider_id"],),
    )
    row = cur.fetchone()

    if not row:
        return None, "provider_id_not_found"

    if row["provider_name"] != wanted["provider_name"]:
        return row, "provider_name_mismatch"

    if row["country_code"] != wanted["country_code"]:
        return row, "country_code_mismatch"

    if nonempty(row.get("website")):
        return row, "website_already_nonempty"

    return row, None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--mode", choices=("dry_run", "write"), default="dry_run")
    parser.add_argument(
        "--report",
        default="scripts/data/provider-web-safe-write-batch22/report.json",
    )
    args = parser.parse_args()

    db_url = os.environ.get("SUPABASE_DB_URL")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL is required")

    manifest, wanted_rows = load_manifest(Path(args.manifest))
    report_path = Path(args.report)
    report_path.parent.mkdir(parents=True, exist_ok=True)

    report = {
        "batch": manifest.get("batch"),
        "mode": args.mode,
        "started_at": datetime.now(timezone.utc).isoformat(),
        "expected_rows": len(wanted_rows),
        "deliberately_excluded_ambiguous_rows": len(
            manifest.get("deliberately_excluded") or []
        ),
        "db_rows_found": 0,
        "ready": 0,
        "blockers": 0,
        "written": 0,
        "transaction_committed": False,
        "website_only": True,
        "address_changed": False,
        "source_metadata_changed": False,
        "network_requests": 0,
        "details": [],
    }

    with psycopg.connect(db_url, autocommit=False) as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            if args.mode == "dry_run":
                cur.execute("BEGIN TRANSACTION READ ONLY")
            else:
                cur.execute("BEGIN")

            blockers = []

            for wanted in wanted_rows:
                current, blocker = check_row(cur, wanted)

                if current:
                    report["db_rows_found"] += 1

                detail = {
                    "provider_id": wanted["provider_id"],
                    "provider_name": wanted["provider_name"],
                    "country_code": wanted["country_code"],
                    "desired_website": wanted["website"],
                    "current_website": current.get("website") if current else None,
                    "blocker": blocker,
                }

                if blocker:
                    blockers.append(detail)
                else:
                    report["ready"] += 1

                report["details"].append(detail)

            report["blockers"] = len(blockers)

            if blockers:
                conn.rollback()
                report["status"] = "BLOCKED_NO_WRITES"
            elif args.mode == "dry_run":
                conn.rollback()
                report["status"] = "DRY_RUN_READY_FOR_HUMAN_APPROVAL"
            else:
                for wanted in wanted_rows:
                    cur.execute(
                        """
                        update public.catalogue_providers
                        set website = %s
                        where id = %s::uuid
                          and name = %s
                          and country_code = %s
                          and (website is null or btrim(website) = '')
                        """,
                        (
                            wanted["website"],
                            wanted["provider_id"],
                            wanted["provider_name"],
                            wanted["country_code"],
                        ),
                    )

                    if cur.rowcount != 1:
                        conn.rollback()
                        report["status"] = "WRITE_ROLLED_BACK_ROWCOUNT_MISMATCH"
                        report["blockers"] += 1
                        report["failed_provider_id"] = wanted["provider_id"]
                        break

                    report["written"] += 1
                else:
                    conn.commit()
                    report["transaction_committed"] = True
                    report["status"] = (
                        f"SAFE_WRITE_BATCH22_COMMITTED_{report['written']}_WEBSITES"
                    )

    report["finished_at"] = datetime.now(timezone.utc).isoformat()

    report_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("=== SAFE WRITE PROVIDER WEBSITES — BATCH 22 ===")
    print(f"Mode: {report['mode']}")
    print(f"Expected rows: {report['expected_rows']}")
    print(
        "Deliberately excluded ambiguous rows: "
        f"{report['deliberately_excluded_ambiguous_rows']}"
    )
    print(f"DB rows found: {report['db_rows_found']}")
    print(f"Ready: {report['ready']}")
    print(f"Blockers: {report['blockers']}")
    print(f"Written: {report['written']}")
    print(f"Transaction committed: {report['transaction_committed']}")
    print(f"Status: {report['status']}")
    print("Only website can be written.")
    print("address/source_metadata are never changed.")
    print("Network requests during SAFE_WRITE: 0")

    if report["blockers"]:
        raise SystemExit(2)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
