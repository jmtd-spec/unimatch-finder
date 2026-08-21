#!/usr/bin/env python3

import csv
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path


COUNTRIES_JSON = Path(
    "scripts/data/v5-dry-run/v5248d/countries.json"
)

PROVIDERS_JSON = Path(
    "scripts/data/v5-dry-run/v5248d/providers.json"
)

FINAL_GATE = Path(
    "scripts/data/v5-discovery/"
    "v5248e-final-projection-integrity-gate.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5249c-supabase-countries-providers-import.json"
)

EXPECTED_COUNTRIES = 15
EXPECTED_PROVIDERS = 8172

PROVIDER_NAMESPACE = uuid.uuid5(
    uuid.NAMESPACE_URL,
    "unimatch-dai/catalogue/provider/v1"
)


def load_json(path):
    if not path.exists():
        raise RuntimeError(
            f"missing required file: {path}"
        )

    return json.loads(
        path.read_text(encoding="utf-8")
    )


def provider_uuid(projection_key):
    return str(
        uuid.uuid5(
            PROVIDER_NAMESPACE,
            projection_key
        )
    )


def sql_literal_path(path):
    # Used only inside generated local psql meta-command.
    return str(path).replace("'", "''")


def main():
    print(
        "V5.249C — IMPORT COUNTRIES + PROVIDERS"
    )
    print("=" * 78)

    print()
    print("REAL WRITE SCOPE:")
    print("  catalogue_countries:   YES")
    print("  catalogue_providers:   YES")
    print("  catalogue_programmes:  NO")
    print("  catalogue_offerings:   NO")
    print()

    print("HARD GATE:")
    print("  psql executions max:       1")
    print("  single transaction:        YES")
    print("  countries expected:        15")
    print("  providers expected:        8172")
    print("  programme inserts:         0")
    print("  offering inserts:          0")
    print("  frozen modification:       0")
    print("  source identity invention: 0")
    print("  deduplication:              0")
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

    try:
        gate = load_json(FINAL_GATE)
        countries = load_json(COUNTRIES_JSON)
        providers = load_json(PROVIDERS_JSON)

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    # --------------------------------------------------------
    # PRECONDITION
    # --------------------------------------------------------

    if (
        gate.get("status")
        != "SUPABASE_FINAL_PROJECTION_INTEGRITY_PASS"
    ):
        print(
            "FAIL: V5.248E integrity PASS not confirmed."
        )
        return 1

    country_codes = [
        row.get("code")
        for row in countries
    ]

    provider_projection_keys = [
        row.get("projectionKey")
        for row in providers
    ]

    generated_provider_ids = [
        provider_uuid(key)
        for key in provider_projection_keys
        if key
    ]

    checks = {
        "countries_15":
            len(countries) == EXPECTED_COUNTRIES,

        "country_codes_unique":
            len(set(country_codes))
            == EXPECTED_COUNTRIES,

        "providers_8172":
            len(providers) == EXPECTED_PROVIDERS,

        "provider_projection_keys_unique":
            len(set(provider_projection_keys))
            == EXPECTED_PROVIDERS,

        "provider_internal_uuids_unique":
            len(set(generated_provider_ids))
            == EXPECTED_PROVIDERS,

        "provider_country_refs_valid":
            all(
                row.get("country_code")
                in set(country_codes)
                for row in providers
            ),

        "integrity_gate_pass":
            gate.get("qualityPass") is True,
    }

    failed_pre = [
        name
        for name, passed in checks.items()
        if not passed
    ]

    print("PRE-IMPORT CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f'{"PASS" if passed else "FAIL"} | {name}'
        )

    if failed_pre:
        print()
        print(
            f"FAIL: {len(failed_pre)} pre-import check(s)."
        )
        print("NO SUPABASE WRITE PERFORMED.")
        return 1

    # --------------------------------------------------------
    # LOCAL TEMP FILES
    # --------------------------------------------------------

    with tempfile.TemporaryDirectory(
        prefix="v5249c-"
    ) as tmpdir:

        tmp = Path(tmpdir)

        countries_csv = (
            tmp / "countries.csv"
        )

        providers_csv = (
            tmp / "providers.csv"
        )

        sql_path = (
            tmp / "import.sql"
        )

        # Countries CSV
        with countries_csv.open(
            "w",
            newline="",
            encoding="utf-8",
        ) as f:
            writer = csv.writer(f)

            writer.writerow([
                "code",
                "name",
                "dataset_status",
                "match_ready_path",
            ])

            for row in countries:
                writer.writerow([
                    row.get("code"),
                    row.get("name"),
                    row.get(
                        "dataset_status",
                        "FROZEN"
                    ),
                    row.get("match_ready_path"),
                ])

        # Providers CSV
        with providers_csv.open(
            "w",
            newline="",
            encoding="utf-8",
        ) as f:
            writer = csv.writer(f)

            writer.writerow([
                "id",
                "country_code",
                "source_provider_id",
                "name",
                "source_metadata",
            ])

            for row in providers:

                projection_key = row[
                    "projectionKey"
                ]

                metadata = {
                    "projectionKey":
                        projection_key,

                    "projectionVersion":
                        "V5.248D",

                    "identityPolicy":
                        "technical deterministic UUID only",
                }

                source_provider_id = (
                    row.get(
                        "source_provider_id"
                    )
                )

                writer.writerow([
                    provider_uuid(
                        projection_key
                    ),
                    row.get(
                        "country_code"
                    ),
                    (
                        source_provider_id
                        if source_provider_id
                        is not None
                        else ""
                    ),
                    row.get("name") or "",
                    json.dumps(
                        metadata,
                        ensure_ascii=False,
                        separators=(",", ":"),
                    ),
                ])

        sql = f"""
\\set ON_ERROR_STOP on

BEGIN;

-- ============================================================
-- SAFETY: target tables must already exist
-- ============================================================

DO $$
BEGIN
    IF to_regclass('public.catalogue_countries') IS NULL THEN
        RAISE EXCEPTION 'catalogue_countries missing';
    END IF;

    IF to_regclass('public.catalogue_providers') IS NULL THEN
        RAISE EXCEPTION 'catalogue_providers missing';
    END IF;
END
$$;

-- ============================================================
-- COUNTRIES
-- ============================================================

CREATE TEMP TABLE import_countries (
    code text,
    name text,
    dataset_status text,
    match_ready_path text
) ON COMMIT DROP;

\\copy import_countries(code,name,dataset_status,match_ready_path) FROM '{sql_literal_path(countries_csv)}' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8');

DO $$
DECLARE
    n bigint;
BEGIN
    SELECT count(*) INTO n
    FROM import_countries;

    IF n <> {EXPECTED_COUNTRIES} THEN
        RAISE EXCEPTION
            'country staging count mismatch: %', n;
    END IF;
END
$$;

INSERT INTO public.catalogue_countries (
    code,
    name,
    dataset_status,
    match_ready_path
)
SELECT
    code,
    name,
    dataset_status,
    match_ready_path
FROM import_countries
ON CONFLICT (code)
DO UPDATE SET
    name = EXCLUDED.name,
    dataset_status = EXCLUDED.dataset_status,
    match_ready_path = EXCLUDED.match_ready_path;


-- ============================================================
-- PROVIDERS
-- ============================================================

CREATE TEMP TABLE import_providers (
    id uuid,
    country_code text,
    source_provider_id text,
    name text,
    source_metadata jsonb
) ON COMMIT DROP;

\\copy import_providers(id,country_code,source_provider_id,name,source_metadata) FROM '{sql_literal_path(providers_csv)}' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8');

DO $$
DECLARE
    n bigint;
    distinct_ids bigint;
BEGIN
    SELECT
        count(*),
        count(DISTINCT id)
    INTO
        n,
        distinct_ids
    FROM import_providers;

    IF n <> {EXPECTED_PROVIDERS} THEN
        RAISE EXCEPTION
            'provider staging count mismatch: %', n;
    END IF;

    IF distinct_ids <> {EXPECTED_PROVIDERS} THEN
        RAISE EXCEPTION
            'provider UUID collision: %', distinct_ids;
    END IF;
END
$$;

INSERT INTO public.catalogue_providers (
    id,
    country_code,
    source_provider_id,
    name,
    source_metadata
)
SELECT
    id,
    country_code,
    NULLIF(
        source_provider_id,
        ''
    ),
    NULLIF(
        name,
        ''
    ),
    source_metadata
FROM import_providers
ON CONFLICT (id)
DO UPDATE SET
    country_code =
        EXCLUDED.country_code,

    source_provider_id =
        EXCLUDED.source_provider_id,

    name =
        EXCLUDED.name,

    source_metadata =
        EXCLUDED.source_metadata;


-- ============================================================
-- POST-WRITE TRANSACTIONAL ASSERTIONS
-- ============================================================

DO $$
DECLARE
    c bigint;
    p bigint;
BEGIN

    SELECT count(*)
    INTO c
    FROM public.catalogue_countries;

    IF c <> {EXPECTED_COUNTRIES} THEN
        RAISE EXCEPTION
            'catalogue country count mismatch: %', c;
    END IF;

    SELECT count(*)
    INTO p
    FROM public.catalogue_providers;

    IF p <> {EXPECTED_PROVIDERS} THEN
        RAISE EXCEPTION
            'catalogue provider count mismatch: %', p;
    END IF;

END
$$;

COMMIT;
"""

        sql_path.write_text(
            sql,
            encoding="utf-8",
        )

        sql_hash = hashlib.sha256(
            sql.encode("utf-8")
        ).hexdigest()

        # ----------------------------------------------------
        # ONE REAL PSQL EXECUTION
        # ----------------------------------------------------

        print()
        print("EXECUTION")
        print("-" * 78)
        print(
            "Importing 15 countries + "
            "8,172 providers in one transaction..."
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
            timeout=300,
            check=False,
        )

        success = (
            result.returncode == 0
        )

        stdout_tail = (
            result.stdout[-10000:]
            if result.stdout
            else ""
        )

        stderr_tail = (
            result.stderr[-10000:]
            if result.stderr
            else ""
        )

    status = (
        "SUPABASE_COUNTRIES_PROVIDERS_IMPORT_PASS"
        if success
        else
        "SUPABASE_COUNTRIES_PROVIDERS_IMPORT_FAILED"
    )

    report = {
        "version":
            "V5.249C",

        "scope": {
            "countries":
                EXPECTED_COUNTRIES,

            "providers":
                EXPECTED_PROVIDERS,

            "programmes":
                0,

            "offerings":
                0,
        },

        "identity": {
            "providerInternalId":
                "UUIDv5 from V5.248D projectionKey",

            "sourceIdentityInvented":
                False,
        },

        "preChecks":
            checks,

        "execution": {
            "psqlExecutions":
                1,

            "singleTransaction":
                True,

            "returnCode":
                result.returncode,

            "sqlSha256":
                sql_hash,

            "stdoutTail":
                stdout_tail,

            "stderrTail":
                stderr_tail,
        },

        "qualityPass":
            success,

        "status":
            status,

        "constraints": {
            "frozenDatasetsModified":
                False,

            "programmesImported":
                0,

            "offeringsImported":
                0,

            "sourceIdentityInvented":
                False,

            "deduplication":
                False,

            "matchingModified":
                False,

            "appTsxModified":
                False,
        },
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
    print(
        "PROGRAMMES IMPORTED: 0"
    )
    print(
        "OFFERINGS IMPORTED: 0"
    )
    print(
        "FROZEN DATASETS: NOT TOUCHED"
    )
    print(
        "MATCHING: NOT TOUCHED"
    )
    print(
        "APP.TSX: NOT TOUCHED"
    )

    return 0 if success else 1


if __name__ == "__main__":
    sys.exit(main())
