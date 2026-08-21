#!/usr/bin/env python3

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


CSV_PATH = Path(
    "scripts/data/v5-import/"
    "v5249f-offerings.csv"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5249g-supabase-offerings-import.json"
)

EXPECTED_OFFERINGS = 52861


def main():
    print(
        "V5.249G — IMPORT OFFERINGS"
    )
    print("=" * 78)

    print()
    print("REAL WRITE SCOPE:")
    print("  catalogue_offerings: YES")

    print()
    print("HARD GATE:")
    print("  psql executions max: 1")
    print("  single transaction:  YES")
    print("  offerings expected:  52861")
    print()

    db_url = (
        os.environ.get("SUPABASE_DB_URL")
        or os.environ.get("DATABASE_URL")
    )

    if not db_url:
        print("FAIL: SUPABASE_DB_URL is not set.")
        return 1

    psql = shutil.which("psql")

    if not psql:
        print("FAIL: psql not available.")
        return 1

    if not CSV_PATH.exists():
        print(
            f"FAIL: CSV missing: {CSV_PATH}"
        )
        return 1

    with tempfile.TemporaryDirectory(
        prefix="v5249g-"
    ) as tmpdir:
        tmp = Path(tmpdir)
        sql_path = tmp / "import.sql"

        sql = f"""
\\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE import_offerings (
    id uuid,
    country_code text,
    programme_id uuid,
    provider_id uuid,
    source_offering_id text,
    location text,
    degree text,
    study_level text,
    study_language jsonb,
    credits_numeric numeric,
    credits_raw text,
    tuition_numeric numeric,
    tuition_raw text,
    source_url text,
    source_metadata jsonb
) ON COMMIT DROP;

\\copy import_offerings(id,country_code,programme_id,provider_id,source_offering_id,location,degree,study_level,study_language,credits_numeric,credits_raw,tuition_numeric,tuition_raw,source_url,source_metadata) FROM '{str(CSV_PATH).replace("'", "''")}' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8');

DO $$
DECLARE
    n bigint;
    d bigint;
BEGIN
    SELECT count(*), count(DISTINCT id)
    INTO n, d
    FROM import_offerings;

    IF n <> {EXPECTED_OFFERINGS} THEN
        RAISE EXCEPTION
            'offering staging count mismatch: %', n;
    END IF;

    IF d <> {EXPECTED_OFFERINGS} THEN
        RAISE EXCEPTION
            'offering UUID collision: %', d;
    END IF;
END
$$;

INSERT INTO public.catalogue_offerings (
    id,
    country_code,
    programme_id,
    provider_id,
    source_offering_id,
    location,
    degree,
    study_level,
    study_language,
    credits_numeric,
    credits_raw,
    tuition_numeric,
    tuition_raw,
    source_url,
    source_metadata
)
SELECT
    id,
    country_code,
    programme_id,
    provider_id,
    source_offering_id,
    NULLIF(location, ''),
    NULLIF(degree, ''),
    NULLIF(study_level, ''),
    study_language,
    credits_numeric,
    NULLIF(credits_raw, ''),
    tuition_numeric,
    NULLIF(tuition_raw, ''),
    NULLIF(source_url, ''),
    source_metadata
FROM import_offerings
ON CONFLICT (id)
DO UPDATE SET
    country_code =
        EXCLUDED.country_code,

    programme_id =
        EXCLUDED.programme_id,

    provider_id =
        EXCLUDED.provider_id,

    source_offering_id =
        EXCLUDED.source_offering_id,

    location =
        EXCLUDED.location,

    degree =
        EXCLUDED.degree,

    study_level =
        EXCLUDED.study_level,

    study_language =
        EXCLUDED.study_language,

    credits_numeric =
        EXCLUDED.credits_numeric,

    credits_raw =
        EXCLUDED.credits_raw,

    tuition_numeric =
        EXCLUDED.tuition_numeric,

    tuition_raw =
        EXCLUDED.tuition_raw,

    source_url =
        EXCLUDED.source_url,

    source_metadata =
        EXCLUDED.source_metadata;

DO $$
DECLARE
    n bigint;
BEGIN
    SELECT count(*)
    INTO n
    FROM public.catalogue_offerings;

    IF n <> {EXPECTED_OFFERINGS} THEN
        RAISE EXCEPTION
            'catalogue offering count mismatch: %', n;
    END IF;
END
$$;

COMMIT;
"""

        sql_path.write_text(
            sql,
            encoding="utf-8",
        )

        print()
        print("EXECUTION")
        print("-" * 78)
        print(
            "Importing 52,861 offerings "
            "in one transaction..."
        )

        result = subprocess.run(
            [
                psql,
                db_url,
                "--no-psqlrc",
                "--set",
                "ON_ERROR_STOP=1",
                "--file",
                str(sql_path),
            ],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=900,
            check=False,
        )

    success = (
        result.returncode == 0
    )

    stdout_tail = (
        result.stdout[-12000:]
        if result.stdout
        else ""
    )

    stderr_tail = (
        result.stderr[-12000:]
        if result.stderr
        else ""
    )

    status = (
        "SUPABASE_OFFERINGS_IMPORT_PASS"
        if success
        else
        "SUPABASE_OFFERINGS_IMPORT_FAILED"
    )

    report = {
        "version":
            "V5.249G",

        "scope": {
            "offerings":
                EXPECTED_OFFERINGS,
        },

        "execution": {
            "returnCode":
                result.returncode,

            "stdoutTail":
                stdout_tail,

            "stderrTail":
                stderr_tail,
        },

        "qualityPass":
            success,

        "status":
            status,
    }

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    REPORT_PATH.write_text(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    print(
        f"psql return code: "
        f"{result.returncode}"
    )

    if stdout_tail.strip():
        print()
        print("PSQL OUTPUT")
        print("-" * 78)
        print(stdout_tail)

    if stderr_tail.strip():
        print()
        print("PSQL STDERR")
        print("-" * 78)
        print(stderr_tail)

    print()
    print("FINAL")
    print("-" * 78)

    print(
        f"Import pass: {success}"
    )

    print(
        f"Status: {status}"
    )

    print(
        f"Report: {REPORT_PATH}"
    )

    return 0 if success else 1


if __name__ == "__main__":
    sys.exit(main())
