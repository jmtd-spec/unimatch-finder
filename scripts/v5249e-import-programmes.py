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
    "v5249d-programmes.csv"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5249e-supabase-programmes-import.json"
)

EXPECTED_PROGRAMMES = 97861


def main():
    print(
        "V5.249E — IMPORT PROGRAMMES"
    )
    print("=" * 78)

    print()
    print("REAL WRITE SCOPE:")
    print("  catalogue_programmes: YES")
    print("  catalogue_offerings:  NO")

    print()
    print("HARD GATE:")
    print("  psql executions max:   1")
    print("  single transaction:    YES")
    print("  programmes expected:   97861")
    print("  offering inserts:      0")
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
        prefix="v5249e-"
    ) as tmpdir:
        tmp = Path(tmpdir)
        sql_path = tmp / "import.sql"

        sql = f"""
\\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE import_programmes (
    id uuid,
    country_code text,
    source_programme_id text,
    source_identity_type text,
    source_identity jsonb,
    primary_provider_id uuid,
    name text,
    degree text,
    study_level text,
    field_of_study jsonb,
    credits_numeric numeric,
    credits_raw text,
    study_language jsonb,
    source_url text,
    source_metadata jsonb
) ON COMMIT DROP;

\\copy import_programmes(id,country_code,source_programme_id,source_identity_type,source_identity,primary_provider_id,name,degree,study_level,field_of_study,credits_numeric,credits_raw,study_language,source_url,source_metadata) FROM '{str(CSV_PATH).replace("'", "''")}' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8');

DO $$
DECLARE
    n bigint;
    d bigint;
BEGIN
    SELECT count(*), count(DISTINCT id)
    INTO n, d
    FROM import_programmes;

    IF n <> {EXPECTED_PROGRAMMES} THEN
        RAISE EXCEPTION
            'programme staging count mismatch: %', n;
    END IF;

    IF d <> {EXPECTED_PROGRAMMES} THEN
        RAISE EXCEPTION
            'programme UUID collision: %', d;
    END IF;
END
$$;

INSERT INTO public.catalogue_programmes (
    id,
    country_code,
    source_programme_id,
    source_identity_type,
    source_identity,
    primary_provider_id,
    name,
    degree,
    study_level,
    field_of_study,
    credits_numeric,
    credits_raw,
    study_language,
    source_url,
    source_metadata
)
SELECT
    id,
    country_code,
    NULLIF(source_programme_id, ''),
    source_identity_type,
    source_identity,
    primary_provider_id,
    NULLIF(name, ''),
    NULLIF(degree, ''),
    NULLIF(study_level, ''),
    field_of_study,
    credits_numeric,
    credits_raw,
    study_language,
    NULLIF(source_url, ''),
    source_metadata
FROM import_programmes
ON CONFLICT (id)
DO UPDATE SET
    country_code =
        EXCLUDED.country_code,

    source_programme_id =
        EXCLUDED.source_programme_id,

    source_identity_type =
        EXCLUDED.source_identity_type,

    source_identity =
        EXCLUDED.source_identity,

    primary_provider_id =
        EXCLUDED.primary_provider_id,

    name =
        EXCLUDED.name,

    degree =
        EXCLUDED.degree,

    study_level =
        EXCLUDED.study_level,

    field_of_study =
        EXCLUDED.field_of_study,

    credits_numeric =
        EXCLUDED.credits_numeric,

    credits_raw =
        EXCLUDED.credits_raw,

    study_language =
        EXCLUDED.study_language,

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
    FROM public.catalogue_programmes;

    IF n <> {EXPECTED_PROGRAMMES} THEN
        RAISE EXCEPTION
            'catalogue programme count mismatch: %', n;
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
            "Importing 97,861 programmes "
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
        "SUPABASE_PROGRAMMES_IMPORT_PASS"
        if success
        else
        "SUPABASE_PROGRAMMES_IMPORT_FAILED"
    )

    report = {
        "version":
            "V5.249E",

        "scope": {
            "programmes":
                EXPECTED_PROGRAMMES,

            "offerings":
                0,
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

    print()
    print("OFFERINGS IMPORTED: 0")
    print("FROZEN DATASETS: NOT TOUCHED")
    print("MATCHING: NOT TOUCHED")
    print("APP.TSX: NOT TOUCHED")

    return 0 if success else 1


if __name__ == "__main__":
    sys.exit(main())
