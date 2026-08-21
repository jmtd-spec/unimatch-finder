#!/usr/bin/env python3

import csv
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path


SRC = Path(
    "scripts/data/v5-discovery/"
    "v5251b-matching-level-projection.json"
)

EXPECTED_TOTAL = 97861
EXPECTED_MAPPED = 94139
EXPECTED_NULL = 3722


def main():
    data = json.loads(
        SRC.read_text(encoding="utf-8")
    )

    rows = data["rows"]

    if len(rows) != EXPECTED_TOTAL:
        raise SystemExit("FAIL: unexpected projection row count")

    db_url = (
        os.environ.get("SUPABASE_DB_URL")
        or os.environ.get("DATABASE_URL")
    )

    if not db_url:
        raise SystemExit("FAIL: SUPABASE_DB_URL not set")

    psql = shutil.which("psql")

    if not psql:
        raise SystemExit("FAIL: psql not found")

    mapped = sum(
        1
        for row in rows
        if row.get("matchingLevel") is not None
    )

    nulls = len(rows) - mapped

    checks = {
        "rows_97861":
            len(rows) == EXPECTED_TOTAL,

        "mapped_94139":
            mapped == EXPECTED_MAPPED,

        "null_3722":
            nulls == EXPECTED_NULL,

        "values_valid":
            all(
                row.get("matchingLevel")
                in (
                    None,
                    "undergraduate",
                    "postgraduate",
                )
                for row in rows
            ),
    }

    print("V5.251C — APPLY MATCHING LEVELS")
    print("=" * 78)

    print()
    print("PRE-WRITE CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f'{"PASS" if passed else "FAIL"} | {name}'
        )

    if not all(checks.values()):
        print("NO SUPABASE WRITE PERFORMED.")
        return 1

    with tempfile.TemporaryDirectory(
        prefix="v5251c-"
    ) as tmpdir:

        tmp = Path(tmpdir)

        csv_path = tmp / "matching-levels.csv"
        sql_path = tmp / "apply.sql"

        with csv_path.open(
            "w",
            newline="",
            encoding="utf-8",
        ) as f:
            writer = csv.writer(f)

            writer.writerow([
                "projection_key",
                "matching_level",
            ])

            for row in rows:
                writer.writerow([
                    row["projectionKey"],
                    row.get("matchingLevel") or "",
                ])

        sql = f"""
\\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE import_matching_levels (
    projection_key text,
    matching_level text
) ON COMMIT DROP;

\\copy import_matching_levels(projection_key,matching_level) FROM '{str(csv_path).replace("'", "''")}' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8');

DO $$
DECLARE
    n bigint;
BEGIN
    SELECT count(*)
    INTO n
    FROM import_matching_levels;

    IF n <> {EXPECTED_TOTAL} THEN
        RAISE EXCEPTION
            'matching level staging count mismatch: %',
            n;
    END IF;
END
$$;

UPDATE public.catalogue_programmes p
SET matching_level =
    NULLIF(i.matching_level, '')
FROM import_matching_levels i
WHERE
    p.source_metadata->>'projectionKey'
    = i.projection_key;

DO $$
DECLARE
    total_count bigint;
    mapped_count bigint;
    null_count bigint;
BEGIN
    SELECT count(*)
    INTO total_count
    FROM public.catalogue_programmes;

    SELECT count(*)
    INTO mapped_count
    FROM public.catalogue_programmes
    WHERE matching_level IS NOT NULL;

    SELECT count(*)
    INTO null_count
    FROM public.catalogue_programmes
    WHERE matching_level IS NULL;

    IF total_count <> {EXPECTED_TOTAL} THEN
        RAISE EXCEPTION
            'total count mismatch: %',
            total_count;
    END IF;

    IF mapped_count <> {EXPECTED_MAPPED} THEN
        RAISE EXCEPTION
            'mapped count mismatch: %',
            mapped_count;
    END IF;

    IF null_count <> {EXPECTED_NULL} THEN
        RAISE EXCEPTION
            'null count mismatch: %',
            null_count;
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
            "Applying 97,861 matching-level rows "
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
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=900,
            check=False,
        )

    print(
        "psql return code:",
        result.returncode
    )

    if result.stdout.strip():
        print()
        print("PSQL OUTPUT")
        print("-" * 78)
        print(result.stdout)

    if result.stderr.strip():
        print()
        print("PSQL STDERR")
        print("-" * 78)
        print(result.stderr)

    success = (
        result.returncode == 0
    )

    print()
    print("FINAL")
    print("-" * 78)
    print("Apply pass:", success)

    print(
        "Status:",
        (
            "MATCHING_LEVEL_APPLY_PASS"
            if success
            else
            "MATCHING_LEVEL_APPLY_FAILED"
        )
    )

    print()
    print("study_level: NOT MODIFIED")
    print("FROZEN DATASETS: NOT TOUCHED")
    print("APP.TSX: NOT TOUCHED")

    return 0 if success else 1


if __name__ == "__main__":
    raise SystemExit(main())
