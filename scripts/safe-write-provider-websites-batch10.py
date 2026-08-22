#!/usr/bin/env python3
"""
Tenth pinned SAFE_WRITE batch for provider websites.

Exactly 43 providers:
- ROR audit class UNIQUE_MEDIUM_CURRENT_NAME
- current ROR name similarity in [0.80, 0.90)
- strong independent website identity evidence

Safety:
- dry-run by default
- only public.catalogue_providers.website may be populated
- address is NEVER changed
- exact UUID + name + country must still match
- existing non-empty website blocks the entire batch
- no network requests during dry-run/write
- all 43 writes occur in one transaction
- any mismatch rolls back the whole batch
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


EXPECTED_COUNT = 43
MIN_NAME_SIMILARITY = 0.80
MAX_NAME_SIMILARITY = 0.90
REPORT_DIR = Path("scripts/data/provider-web-safe-write-batch10")
REPORT_DIR.mkdir(parents=True, exist_ok=True)

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "facebook.com", "linkedin.com", "instagram.com",
    "twitter.com", "x.com", "youtube.com", "unirank.org", "4icu.org",
    "free-apply.com", "studyportals.com", "mastersportal.com",
    "bachelorsportal.com", "phdportal.com", "hotcoursesabroad.com",
    "radon.nauka.gov.pl", "polon.nauka.gov.pl",
}


def nonempty(value) -> bool:
    return isinstance(value, str) and bool(value.strip())


def validate_url(url: str) -> list[str]:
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

    if p.path not in {"", "/"}:
        reasons.append("website_not_clean_origin")

    host = p.hostname.lower()

    if any(x in host for x in BLOCKED_HOST_PARTS):
        reasons.append("blocked_host")

    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        reasons.append("local_host")

    try:
        ip = ipaddress.ip_address(host)
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
        ):
            reasons.append("non_public_ip")
    except ValueError:
        pass

    return reasons


def load_allowlist(path: Path):
    payload = json.loads(path.read_text(encoding="utf-8"))
    rows = payload.get("rows")

    if not isinstance(rows, list):
        raise SystemExit("Allowlist rows[] missing")

    if payload.get("safe_write_batch10_count") != EXPECTED_COUNT:
        raise SystemExit("Allowlist header count mismatch")

    if len(rows) != EXPECTED_COUNT:
        raise SystemExit(
            f"Allowlist has {len(rows)} rows; expected {EXPECTED_COUNT}"
        )

    ids = set()

    for i, row in enumerate(rows, 1):
        try:
            pid = str(uuid.UUID(str(row["provider_id"])))
        except Exception as exc:
            raise SystemExit(f"Row {i}: invalid provider UUID") from exc

        if pid != row["provider_id"]:
            raise SystemExit(f"Row {i}: provider UUID is not canonical")

        if pid in ids:
            raise SystemExit(f"Row {i}: duplicate provider UUID")

        ids.add(pid)

        if row.get("classification") != "SAFE_WRITE_BATCH10":
            raise SystemExit(f"Row {i}: wrong classification")

        if row.get("audit_class") != "UNIQUE_MEDIUM_CURRENT_NAME":
            raise SystemExit(f"Row {i}: unsafe ROR audit class")

        score = float(row.get("current_name_similarity") or 0.0)
        if not (MIN_NAME_SIMILARITY <= score < MAX_NAME_SIMILARITY):
            raise SystemExit(
                f"Row {i}: ROR name similarity outside [0.80, 0.90)"
            )

        if row.get("verification_class") != "UNIQUE_MEDIUM_SITE_STRONG":
            raise SystemExit(f"Row {i}: site verification class is not strong")

        if not str(row.get("site_identity_level") or "").startswith("STRONG_"):
            raise SystemExit(f"Row {i}: site identity level is not STRONG")

        if not str(row.get("ror_id", "")).startswith("https://ror.org/"):
            raise SystemExit(f"Row {i}: invalid ROR id")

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
            raise SystemExit(
                f"Row {i}: website gate failed: {problems}"
            )

    return payload, rows


def assert_schema(conn):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            select column_name
            from information_schema.columns
            where table_schema = 'public'
              and table_name = 'catalogue_providers'
        """)

        columns = {
            row["column_name"]
            for row in cur.fetchall()
        }

    required = {
        "id",
        "name",
        "country_code",
        "website",
        "address",
        "source_metadata",
    }

    missing = required - columns

    if missing:
        raise RuntimeError(
            f"Missing catalogue_providers columns: {sorted(missing)}"
        )


def load_current_rows(conn, ids):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            select id::text as id,
                   name,
                   country_code,
                   website,
                   address
            from public.catalogue_providers
            where id = any(%s)
        """, (ids,))

        return {
            row["id"]: row
            for row in cur.fetchall()
        }


def make_preflight(rows, current):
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


def write_all(conn, rows, batch):
    verified_at = datetime.now(timezone.utc).isoformat()
    written = 0

    with conn.cursor() as cur:
        for row in rows:
            metadata = {
                "source": (
                    "unique medium ROR identity audit + "
                    "strict current-site identity verification"
                ),
                "ror_id": row["ror_id"],
                "verified_at": verified_at,
                "ror_audit_class": row["audit_class"],
                "ror_name_similarity": row["current_name_similarity"],
                "site_identity_level": row["site_identity_level"],
                "verified_final_url": row["verified_final_url"],
                "provider_name_changed": False,
                "country_code": row["country_code"],
                "safe_write_batch": batch,
                "address_written": False,
            }

            cur.execute("""
                update public.catalogue_providers
                set
                  website = %s,
                  source_metadata =
                    coalesce(source_metadata, '{}'::jsonb)
                    || jsonb_build_object(
                        'officialWebEnrichment',
                        %s::jsonb
                    )
                where id = %s::uuid
                  and name = %s
                  and country_code = %s
                  and (website is null or btrim(website) = '')
            """, (
                row["website"],
                json.dumps(metadata, ensure_ascii=False),
                row["provider_id"],
                row["provider_name"],
                row["country_code"],
            ))

            if cur.rowcount != 1:
                raise RuntimeError(
                    f"Guarded update affected {cur.rowcount} rows for "
                    f"{row['provider_id']} {row['provider_name']}"
                )

            written += 1

    return written


def verify_pending_transaction(conn, rows):
    ids = [
        uuid.UUID(row["provider_id"])
        for row in rows
    ]

    current = load_current_rows(conn, ids)
    mismatches = []

    for expected in rows:
        actual = current.get(expected["provider_id"])

        if not actual or actual["website"] != expected["website"]:
            mismatches.append({
                "provider_id": expected["provider_id"],
                "provider_name": expected["provider_name"],
                "expected_website": expected["website"],
                "actual_website": (
                    actual["website"] if actual else None
                ),
            })

    return mismatches


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--allowlist", required=True)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()

    started = datetime.now(timezone.utc)
    mode = "write" if args.write else "dry-run"

    payload, rows = load_allowlist(
        Path(args.allowlist)
    )

    db_url = (
        os.environ.get("SUPABASE_DB_URL")
        or os.environ.get("DATABASE_URL")
    )

    if not db_url:
        raise SystemExit(
            "SUPABASE_DB_URL or DATABASE_URL is required"
        )

    report = {
        "mode": mode,
        "batch": payload.get("batch"),
        "started_at": started.isoformat(),
        "expected": EXPECTED_COUNT,
        "preflight": None,
        "written": 0,
        "transaction_committed": False,
        "locks": {
            "table": "public.catalogue_providers",
            "website_only_data_field": True,
            "address_written": False,
            "provider_name_written": False,
            "network_requests": 0,
            "programmes_touched": False,
            "offerings_touched": False,
            "matching_touched": False,
            "app_tsx_touched": False,
        },
    }

    exit_code = 0

    try:
        with psycopg.connect(db_url) as conn:
            assert_schema(conn)

            ids = [
                uuid.UUID(row["provider_id"])
                for row in rows
            ]

            current = load_current_rows(
                conn,
                ids,
            )

            pf = make_preflight(
                rows,
                current,
            )

            report["preflight"] = pf

            if (
                pf["database_rows_found"] != EXPECTED_COUNT
                or pf["ready"] != EXPECTED_COUNT
                or pf["blockers"]
            ):
                conn.rollback()
                report["status"] = "BLOCKED_PREFLIGHT"
                exit_code = 2

            elif not args.write:
                conn.rollback()
                report["status"] = (
                    "DRY_RUN_READY_FOR_HUMAN_APPROVAL"
                )

            else:
                written = write_all(
                    conn,
                    rows,
                    payload["batch"],
                )

                report["written"] = written

                if written != EXPECTED_COUNT:
                    raise RuntimeError(
                        f"Written count {written} "
                        f"!= expected {EXPECTED_COUNT}"
                    )

                mismatches = verify_pending_transaction(
                    conn,
                    rows,
                )

                if mismatches:
                    report["verification_mismatches"] = (
                        mismatches
                    )

                    raise RuntimeError(
                        "Post-write verification has "
                        f"{len(mismatches)} mismatches"
                    )

                conn.commit()

                report["transaction_committed"] = True
                report["status"] = (
                    "SAFE_WRITE_BATCH10_COMMITTED_43_WEBSITES"
                )

    except Exception as exc:
        report["status"] = "FAILED_ROLLED_BACK"
        report["error"] = (
            f"{type(exc).__name__}: {exc}"
        )
        exit_code = 1

    report["finished_at"] = (
        datetime.now(timezone.utc).isoformat()
    )

    stamp = started.strftime("%Y%m%dT%H%M%SZ")
    out = (
        REPORT_DIR
        / f"safe-write-batch10-{stamp}.json"
    )

    out.write_text(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    print(
        "=== SAFE WRITE PROVIDER WEBSITES BATCH 10 ==="
    )
    print(f"Mode:        {mode}")
    print(f"Expected:    {EXPECTED_COUNT}")

    if report.get("preflight"):
        print(
            "DB found:    "
            f"{report['preflight']['database_rows_found']}"
        )
        print(
            "Ready:       "
            f"{report['preflight']['ready']}"
        )
        print(
            "Blockers:    "
            f"{len(report['preflight']['blockers'])}"
        )

    print(f"Written:     {report['written']}")
    print(
        "Committed:   "
        f"{report['transaction_committed']}"
    )
    print(f"Status:      {report['status']}")
    print(f"Report:      {out}")

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
