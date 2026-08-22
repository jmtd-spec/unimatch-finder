#!/usr/bin/env python3
"""
Pinned SAFE_WRITE for catalogue_providers.website.

Safety properties:
- Exactly 703 allowlisted provider UUIDs are accepted.
- Only public.catalogue_providers is queried/updated.
- Only website plus provenance in source_metadata may change.
- address is NEVER changed.
- provider name/country must still exactly match the pinned allowlist.
- existing non-empty websites cause the whole write gate to stop.
- every write is guarded by id + name + country + website-empty predicates.
- all 703 updates are one transaction; any mismatch rolls everything back.
- no ROR requests and no university-site requests are made.
"""

from __future__ import annotations

import argparse
import ipaddress
import json
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import psycopg
from psycopg.rows import dict_row


EXPECTED_COUNT = 703
BLOCKED_HOST_PARTS = {
    "wikipedia.org", "facebook.com", "linkedin.com", "instagram.com",
    "twitter.com", "x.com", "youtube.com", "unirank.org", "4icu.org",
    "free-apply.com", "studyportals.com", "mastersportal.com",
    "bachelorsportal.com", "phdportal.com", "hotcoursesabroad.com",
    "radon.nauka.gov.pl", "polon.nauka.gov.pl",
}
REPORT_DIR = Path("scripts/data/provider-web-safe-write")
REPORT_DIR.mkdir(parents=True, exist_ok=True)


def nonempty(value) -> bool:
    return isinstance(value, str) and bool(value.strip())


def validate_url(url: str) -> list[str]:
    reasons: list[str] = []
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
    if any(blocked in p.hostname.lower() for blocked in BLOCKED_HOST_PARTS):
        reasons.append("blocked_host")

    host = p.hostname.lower()
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        reasons.append("local_host")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            reasons.append("non_public_ip")
    except ValueError:
        pass

    return reasons


def load_allowlist(path: Path) -> tuple[dict, list[dict]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    rows = payload.get("rows")
    if not isinstance(rows, list):
        raise SystemExit("Allowlist rows[] is missing")

    if payload.get("expected_safe_write_count") != EXPECTED_COUNT:
        raise SystemExit(
            f"Allowlist header expected count is not {EXPECTED_COUNT}"
        )
    if len(rows) != EXPECTED_COUNT:
        raise SystemExit(
            f"Allowlist has {len(rows)} rows; expected exactly {EXPECTED_COUNT}"
        )

    ids: set[str] = set()
    for index, row in enumerate(rows, 1):
        required = (
            "provider_id", "provider_name", "country_code",
            "website", "ror_id", "ror_name_similarity", "classification",
        )
        missing = [key for key in required if key not in row]
        if missing:
            raise SystemExit(f"Row {index}: missing {missing}")

        try:
            normalized_id = str(uuid.UUID(str(row["provider_id"])))
        except Exception as exc:
            raise SystemExit(f"Row {index}: invalid provider UUID") from exc

        if normalized_id != row["provider_id"]:
            raise SystemExit(f"Row {index}: provider UUID is not canonical")
        if normalized_id in ids:
            raise SystemExit(f"Row {index}: duplicate provider UUID {normalized_id}")
        ids.add(normalized_id)

        if not nonempty(row["provider_name"]):
            raise SystemExit(f"Row {index}: empty provider name")
        if (
            not isinstance(row["country_code"], str)
            or len(row["country_code"]) != 2
            or row["country_code"] != row["country_code"].upper()
        ):
            raise SystemExit(f"Row {index}: invalid country code")
        if row["classification"] != "SAFE_WRITE":
            raise SystemExit(f"Row {index}: classification is not SAFE_WRITE")
        if row["ror_name_similarity"] != 1.0:
            raise SystemExit(f"Row {index}: ROR similarity is not exactly 1.0")
        if not str(row["ror_id"]).startswith("https://ror.org/"):
            raise SystemExit(f"Row {index}: invalid ROR id")

        url_problems = validate_url(row["website"])
        if url_problems:
            raise SystemExit(
                f"Row {index}: website fails URL gate: {url_problems}"
            )

    return payload, rows


def assert_schema(conn) -> None:
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            select column_name
            from information_schema.columns
            where table_schema = 'public'
              and table_name = 'catalogue_providers'
        """)
        columns = {row["column_name"] for row in cur.fetchall()}

    required = {"id", "name", "country_code", "website", "address", "source_metadata"}
    missing = required - columns
    if missing:
        raise RuntimeError(
            f"catalogue_providers schema missing required columns: {sorted(missing)}"
        )


def load_current_rows(conn, ids: list[uuid.UUID]) -> dict[str, dict]:
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            select
              id::text as id,
              name,
              country_code,
              website,
              address
            from public.catalogue_providers
            where id = any(%s)
        """, (ids,))
        return {row["id"]: row for row in cur.fetchall()}


def make_preflight(allow_rows: list[dict], current: dict[str, dict]) -> dict:
    blockers: list[dict] = []
    ready: list[dict] = []

    for expected in allow_rows:
        provider_id = expected["provider_id"]
        actual = current.get(provider_id)

        if actual is None:
            blockers.append({
                "provider_id": provider_id,
                "provider_name": expected["provider_name"],
                "reason": "provider_id_not_found",
            })
            continue

        reasons: list[str] = []
        if actual["name"] != expected["provider_name"]:
            reasons.append("provider_name_changed")
        if actual["country_code"] != expected["country_code"]:
            reasons.append("country_code_changed")
        if nonempty(actual["website"]):
            reasons.append("website_already_nonempty")

        if reasons:
            blockers.append({
                "provider_id": provider_id,
                "provider_name": expected["provider_name"],
                "reason": ",".join(reasons),
                "current_website": actual["website"],
            })
        else:
            ready.append(expected)

    return {
        "allowlisted": len(allow_rows),
        "database_rows_found": len(current),
        "ready": len(ready),
        "blockers": blockers,
    }


def write_all(conn, rows: list[dict], batch: str) -> int:
    written = 0
    verified_at = datetime.now(timezone.utc).isoformat()

    with conn.cursor() as cur:
        for row in rows:
            metadata = {
                "source": "ROR v2 accepted match; pinned SAFE_WRITE batch",
                "ror_id": row["ror_id"],
                "verified_at": verified_at,
                "website_source": "ROR links[type=website]",
                "provider_name_changed": False,
                "country_code": row["country_code"],
                "safe_write_batch": batch,
                "safe_write_policy": {
                    "name_similarity": 1.0,
                    "address_written": False,
                    "overwrite_existing_website": False,
                },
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


def verify_pending_transaction(conn, rows: list[dict]) -> list[dict]:
    ids = [uuid.UUID(row["provider_id"]) for row in rows]
    current = load_current_rows(conn, ids)
    mismatches: list[dict] = []

    for expected in rows:
        actual = current.get(expected["provider_id"])
        if not actual or actual["website"] != expected["website"]:
            mismatches.append({
                "provider_id": expected["provider_id"],
                "provider_name": expected["provider_name"],
                "expected_website": expected["website"],
                "actual_website": actual["website"] if actual else None,
            })

    return mismatches


def write_report(report: dict, started: datetime) -> Path:
    stamp = started.strftime("%Y%m%dT%H%M%SZ")
    path = REPORT_DIR / f"safe-write-provider-websites-{stamp}.json"
    path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--allowlist", required=True)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()

    started = datetime.now(timezone.utc)
    mode = "write" if args.write else "dry-run"

    payload, allow_rows = load_allowlist(Path(args.allowlist))
    db_url = os.environ.get("SUPABASE_DB_URL") or os.environ.get("DATABASE_URL")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL or DATABASE_URL is required")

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
            "programmes_touched": False,
            "offerings_touched": False,
            "matching_touched": False,
            "app_tsx_touched": False,
            "v5_frozen_country_files_touched": False,
            "ror_requests": 0,
            "university_site_requests": 0,
        },
    }

    exit_code = 0

    try:
        with psycopg.connect(db_url) as conn:
            assert_schema(conn)

            ids = [uuid.UUID(row["provider_id"]) for row in allow_rows]
            current = load_current_rows(conn, ids)
            preflight = make_preflight(allow_rows, current)
            report["preflight"] = preflight

            if (
                preflight["database_rows_found"] != EXPECTED_COUNT
                or preflight["ready"] != EXPECTED_COUNT
                or preflight["blockers"]
            ):
                conn.rollback()
                report["status"] = "BLOCKED_PREFLIGHT"
                exit_code = 2
            elif not args.write:
                conn.rollback()
                report["status"] = "DRY_RUN_READY_FOR_HUMAN_APPROVAL"
            else:
                written = write_all(conn, allow_rows, payload["batch"])
                report["written"] = written

                if written != EXPECTED_COUNT:
                    raise RuntimeError(
                        f"Written count {written} != expected {EXPECTED_COUNT}"
                    )

                mismatches = verify_pending_transaction(conn, allow_rows)
                if mismatches:
                    report["verification_mismatches"] = mismatches
                    raise RuntimeError(
                        f"Post-write verification has {len(mismatches)} mismatches"
                    )

                conn.commit()
                report["transaction_committed"] = True
                report["status"] = "SAFE_WRITE_COMMITTED_703_WEBSITES"

    except Exception as exc:
        report["status"] = "FAILED_ROLLED_BACK"
        report["error"] = f"{type(exc).__name__}: {exc}"
        exit_code = 1

    report["finished_at"] = datetime.now(timezone.utc).isoformat()
    report_path = write_report(report, started)

    print("=== SAFE WRITE PROVIDER WEBSITES ===")
    print(f"Mode:        {mode}")
    print(f"Expected:    {EXPECTED_COUNT}")
    if report.get("preflight"):
        print(f"DB found:    {report['preflight']['database_rows_found']}")
        print(f"Ready:       {report['preflight']['ready']}")
        print(f"Blockers:    {len(report['preflight']['blockers'])}")
    print(f"Written:     {report['written']}")
    print(f"Committed:   {report['transaction_committed']}")
    print(f"Status:      {report['status']}")
    print(f"Report:      {report_path}")

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
