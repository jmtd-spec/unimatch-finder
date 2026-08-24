#!/usr/bin/env python3
"""
SAFE_WRITE batch 19 — 10 manually resolved websites from the 13 v5 DEEP_REVIEW rows.

Strict safety:
- dry-run by default
- writes ONLY public.catalogue_providers.website
- NEVER writes address
- NEVER writes source_metadata
- exact UUID + name + country guard
- existing website blocks the entire batch
- all-or-nothing transaction
- no network requests during dry-run/write
"""

from __future__ import annotations

import argparse
import ipaddress
import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import psycopg
from psycopg.rows import dict_row


EXPECTED_COUNT = 10
REPORT_DIR = Path("scripts/data/provider-web-safe-write-batch19")
REPORT_DIR.mkdir(parents=True, exist_ok=True)

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "wikidata.org", "facebook.com", "linkedin.com",
    "instagram.com", "twitter.com", "x.com", "youtube.com",
    "unirank.org", "4icu.org", "free-apply.com", "studyportals.com",
    "mastersportal.com", "bachelorsportal.com", "phdportal.com",
    "researchgate.net",
}


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def validate_url(url):
    reasons = []
    try:
        p = urlparse(url)
    except Exception:
        return ["invalid_url"]

    if p.scheme.lower() != "https":
        reasons.append("not_https")
    if not p.hostname:
        reasons.append("missing_hostname")
        return reasons
    if p.username or p.password:
        reasons.append("contains_credentials")
    if p.query:
        reasons.append("contains_query")
    if p.fragment:
        reasons.append("contains_fragment")

    host = p.hostname.lower()

    if any(x in host for x in BLOCKED_HOST_PARTS):
        reasons.append("blocked_host")
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        reasons.append("local_host")

    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            reasons.append("non_public_ip")
    except ValueError:
        pass

    return reasons


def load_allowlist(path):
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    rows = payload.get("rows")

    if not isinstance(rows, list) or len(rows) != EXPECTED_COUNT:
        raise SystemExit(f"Allowlist must contain exactly {EXPECTED_COUNT} rows")
    if payload.get("safe_write_batch19_count") != EXPECTED_COUNT:
        raise SystemExit("Allowlist header count mismatch")

    ids = set()

    for i, row in enumerate(rows, 1):
        pid = str(uuid.UUID(str(row["provider_id"])))
        if pid != row["provider_id"]:
            raise SystemExit(f"Row {i}: UUID not canonical")
        if pid in ids:
            raise SystemExit(f"Row {i}: duplicate UUID")
        ids.add(pid)

        if row.get("classification") != "SAFE_WRITE_BATCH19":
            raise SystemExit(f"Row {i}: wrong classification")
        if row.get("source_class") != "DEEP_REVIEW_MANUALLY_RESOLVED":
            raise SystemExit(f"Row {i}: wrong source class")
        if not nonempty(row.get("provider_name")):
            raise SystemExit(f"Row {i}: provider name missing")
        if (
            not isinstance(row.get("country_code"), str)
            or len(row["country_code"]) != 2
            or row["country_code"] != row["country_code"].upper()
        ):
            raise SystemExit(f"Row {i}: invalid country code")

        problems = validate_url(row["website"])
        if problems:
            raise SystemExit(f"Row {i}: URL gate failed: {problems}")

    return payload, rows


def assert_schema(conn):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            select column_name
            from information_schema.columns
            where table_schema='public'
              and table_name='catalogue_providers'
        """)
        cols = {r["column_name"] for r in cur.fetchall()}

    required = {
        "id", "name", "country_code", "website", "address", "source_metadata"
    }
    missing = required - cols

    if missing:
        raise RuntimeError(f"Missing columns: {sorted(missing)}")


def load_current(conn, rows):
    ids = [uuid.UUID(r["provider_id"]) for r in rows]

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            select id::text as provider_id, name, country_code,
                   website, address, source_metadata
            from public.catalogue_providers
            where id = any(%s)
        """, (ids,))
        return {r["provider_id"]: r for r in cur.fetchall()}


def preflight(rows, current):
    blockers = []
    ready = []

    for expected in rows:
        actual = current.get(expected["provider_id"])

        if actual is None:
            blockers.append({
                "provider_id": expected["provider_id"],
                "provider_name": expected["provider_name"],
                "reason": "provider_not_found",
            })
            continue

        reasons = []

        if actual["name"] != expected["provider_name"]:
            reasons.append("provider_name_changed")
        if actual["country_code"] != expected["country_code"]:
            reasons.append("country_code_changed")
        if nonempty(actual["website"]):
            reasons.append("website_already_nonempty")

        if reasons:
            blockers.append({
                "provider_id": expected["provider_id"],
                "provider_name": expected["provider_name"],
                "reason": ",".join(reasons),
                "current_website": actual["website"],
            })
        else:
            ready.append(expected)

    return {
        "allowlisted": len(rows),
        "database_rows_found": len(current),
        "ready": len(ready),
        "blockers": blockers,
    }


def write_all(conn, rows):
    written = 0

    with conn.cursor() as cur:
        for row in rows:
            cur.execute("""
                update public.catalogue_providers
                set website = %s
                where id = %s::uuid
                  and name = %s
                  and country_code = %s
                  and (website is null or btrim(website) = '')
            """, (
                row["website"],
                row["provider_id"],
                row["provider_name"],
                row["country_code"],
            ))

            if cur.rowcount != 1:
                raise RuntimeError(
                    f"Guarded update affected {cur.rowcount} rows "
                    f"for {row['provider_id']}"
                )

            written += 1

    return written


def verify_pending(conn, rows):
    current = load_current(conn, rows)
    mismatches = []

    for expected in rows:
        actual = current.get(expected["provider_id"])

        if not actual or actual["website"] != expected["website"]:
            mismatches.append({
                "provider_id": expected["provider_id"],
                "expected": expected["website"],
                "actual": actual["website"] if actual else None,
            })

    return mismatches


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--allowlist", required=True)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()

    started = datetime.now(timezone.utc)
    mode = "write" if args.write else "dry-run"
    payload, rows = load_allowlist(args.allowlist)

    db_url = os.environ.get("SUPABASE_DB_URL") or os.environ.get("DATABASE_URL")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL or DATABASE_URL is required")

    report = {
        "batch": payload["batch"],
        "mode": mode,
        "expected": EXPECTED_COUNT,
        "deliberately_excluded": payload.get("deliberately_excluded_count", 0),
        "started_at": started.isoformat(),
        "preflight": None,
        "written": 0,
        "transaction_committed": False,
        "fields_written": ["website"] if args.write else [],
        "address_written": False,
        "source_metadata_written": False,
        "network_requests": 0,
    }

    code = 0

    try:
        with psycopg.connect(db_url) as conn:
            assert_schema(conn)

            current = load_current(conn, rows)
            pf = preflight(rows, current)
            report["preflight"] = pf

            if (
                pf["database_rows_found"] != EXPECTED_COUNT
                or pf["ready"] != EXPECTED_COUNT
                or pf["blockers"]
            ):
                conn.rollback()
                report["status"] = "BLOCKED_PREFLIGHT"
                code = 2

            elif not args.write:
                conn.rollback()
                report["status"] = "DRY_RUN_READY_FOR_HUMAN_APPROVAL"

            else:
                report["written"] = write_all(conn, rows)

                if report["written"] != EXPECTED_COUNT:
                    raise RuntimeError("Written row count mismatch")

                mismatches = verify_pending(conn, rows)

                if mismatches:
                    report["verification_mismatches"] = mismatches
                    raise RuntimeError("Post-write verification failed")

                conn.commit()
                report["transaction_committed"] = True
                report["status"] = "SAFE_WRITE_BATCH19_COMMITTED_10_WEBSITES"

    except Exception as exc:
        report["status"] = "FAILED_ROLLED_BACK"
        report["error"] = f"{type(exc).__name__}: {exc}"
        code = 1

    report["finished_at"] = datetime.now(timezone.utc).isoformat()

    out = REPORT_DIR / (
        "safe-write-batch19-"
        + started.strftime("%Y%m%dT%H%M%SZ")
        + ".json"
    )

    out.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("=== SAFE WRITE PROVIDER WEBSITES BATCH 19 ===")
    print(f"Mode:        {mode}")
    print(f"Expected:    {EXPECTED_COUNT}")
    print(f"Excluded:    {report['deliberately_excluded']}")

    if report.get("preflight"):
        print(f"DB found:    {report['preflight']['database_rows_found']}")
        print(f"Ready:       {report['preflight']['ready']}")
        print(f"Blockers:    {len(report['preflight']['blockers'])}")

    print(f"Written:     {report['written']}")
    print(f"Committed:   {report['transaction_committed']}")
    print(f"Status:      {report['status']}")
    print("Fields:      website ONLY")
    print("Address:     NEVER WRITE")
    print("Metadata:    NEVER WRITE")
    print(f"Report:      {out}")

    return code


if __name__ == "__main__":
    raise SystemExit(main())
