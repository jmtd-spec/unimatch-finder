#!/usr/bin/env python3

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path


# ============================================================
# V5.249A — APPLY SUPABASE SCHEMA
#
# HUMAN GATE:
# User explicitly approved execution of V5.249A.
#
# PURPOSE:
# Execute ONLY the approved V5.247A schema against Supabase.
#
# REAL WRITE:
# - YES: schema objects
# - NO: catalogue data
#
# HARD GATES:
# - exactly one psql execution
# - transactional execution
# - ON_ERROR_STOP
# - ZERO INSERT
# - ZERO UPDATE
# - ZERO DELETE
# - ZERO TRUNCATE
# - ZERO DROP TABLE
# - ZERO catalogue import
# - frozen datasets untouched
# - Matching untouched
# - App.tsx untouched
# ============================================================


SQL_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5247a-supabase-revised-identity-schema.sql"
)

SCHEMA_REPORT = Path(
    "scripts/data/v5-discovery/"
    "v5247a-supabase-revised-identity-schema-report.json"
)

FINAL_PROJECTION_GATE = Path(
    "scripts/data/v5-discovery/"
    "v5248e-final-projection-integrity-gate.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5249a-supabase-schema-apply.json"
)


FORBIDDEN_PATTERNS = {
    # Detect DATA statements only when they begin a SQL
    # statement/line. This deliberately does NOT match:
    #   ON UPDATE CASCADE
    #   BEFORE UPDATE
    "insert": r"(?im)^\\s*insert\\s+into\\b",
    "update": r"(?im)^\\s*update\\s+[a-zA-Z_]",
    "delete": r"(?im)^\\s*delete\\s+from\\b",
    "truncate": r"(?im)^\\s*truncate\\b",
    "drop_table": r"(?im)^\\s*drop\\s+table\\b",
    "copy": r"(?im)^\\s*copy\\s+",
}


EXPECTED_TABLES = [
    "countries",
    "providers",
    "programmes",
    "offerings",
    "programme_enrichment",
    "dataset_imports",
]


def load_json(path):
    if not path.exists():
        raise RuntimeError(
            f"missing required file: {path}"
        )

    return json.loads(
        path.read_text(encoding="utf-8")
    )


def sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def main():
    print("V5.249A — APPLY SUPABASE SCHEMA")
    print("=" * 78)

    print()
    print("HUMAN GATE:")
    print("  Supabase schema execution approved: YES")

    print()
    print("REAL WRITE SCOPE:")
    print("  schema creation:          YES")
    print("  countries import:        NO")
    print("  providers import:        NO")
    print("  programmes import:       NO")
    print("  offerings import:        NO")

    print()
    print("HARD GATE:")
    print("  psql executions max:      1")
    print("  transactional:            YES")
    print("  INSERT:                   0")
    print("  UPDATE data:              0")
    print("  DELETE:                   0")
    print("  TRUNCATE:                 0")
    print("  DROP TABLE:               0")
    print("  frozen modification:      0")
    print("  Matching modification:    0")
    print("  App.tsx modification:     0")
    print()

    try:
        schema_report = load_json(
            SCHEMA_REPORT
        )

        projection_gate = load_json(
            FINAL_PROJECTION_GATE
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        schema_report.get("status")
        !=
        "SUPABASE_REVISED_IDENTITY_SCHEMA_GENERATION_PASS"
    ):
        print(
            "FAIL: V5.247A schema generation PASS "
            "not confirmed."
        )
        return 1

    if (
        projection_gate.get("status")
        !=
        "SUPABASE_FINAL_PROJECTION_INTEGRITY_PASS"
    ):
        print(
            "FAIL: V5.248E final projection PASS "
            "not confirmed."
        )
        return 1

    if not SQL_PATH.exists():
        print(
            f"FAIL: SQL file missing: {SQL_PATH}"
        )
        return 1

    psql = shutil.which("psql")

    if not psql:
        print(
            "FAIL: psql is not installed or not "
            "available in PATH."
        )
        return 1

    db_url = (
        os.environ.get("SUPABASE_DB_URL")
        or os.environ.get("DATABASE_URL")
    )

    if not db_url:
        print(
            "FAIL: no database connection string found."
        )
        print()
        print(
            "Set SUPABASE_DB_URL to the Supabase "
            "Postgres connection string, then rerun."
        )
        return 1

    sql_bytes = SQL_PATH.read_bytes()

    sql_text = sql_bytes.decode(
        "utf-8"
    )

    sql_hash = sha256_bytes(
        sql_bytes
    )

    # --------------------------------------------------------
    # SAFETY AUDIT
    # --------------------------------------------------------

    forbidden_hits = {}

    for name, pattern in (
        FORBIDDEN_PATTERNS.items()
    ):
        hits = re.findall(
            pattern,
            sql_text,
            flags=re.I,
        )

        if hits:
            forbidden_hits[
                name
            ] = len(hits)

    expected_table_presence = {
        table: bool(
            re.search(
                rf"create\s+table\s+if\s+not\s+exists\s+"
                rf"public\.{re.escape(table)}\b",
                sql_text,
                flags=re.I,
            )
        )
        for table in EXPECTED_TABLES
    }

    checks = {
        "schema_generation_pass":
            schema_report.get("qualityPass")
            is True,

        "projection_integrity_pass":
            projection_gate.get("qualityPass")
            is True,

        "sql_file_present":
            SQL_PATH.exists(),

        "forbidden_sql_0":
            len(forbidden_hits)
            == 0,

        "expected_tables_6":
            all(
                expected_table_presence.values()
            ),
    }

    failed_pre = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    print("PRE-EXECUTION CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f'{"PASS" if passed else "FAIL"} | {name}'
        )

    print()
    print(f"SQL SHA256: {sql_hash}")

    if forbidden_hits:
        print(
            "Forbidden SQL detected:",
            forbidden_hits,
        )

    if failed_pre:
        print()
        print(
            f"FAIL: {len(failed_pre)} pre-execution "
            "check(s) failed."
        )
        print("NO DATABASE WRITE PERFORMED.")
        return 1

    # --------------------------------------------------------
    # EXACTLY ONE REAL DATABASE EXECUTION
    # --------------------------------------------------------

    print()
    print("EXECUTION")
    print("-" * 78)
    print(
        "Applying approved schema in one transaction..."
    )

    command = [
        psql,
        db_url,
        "--no-psqlrc",
        "--set",
        "ON_ERROR_STOP=1",
        "--single-transaction",
        "--file",
        str(SQL_PATH),
    ]

    try:
        result = subprocess.run(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=180,
            check=False,
        )

    except Exception as exc:
        print(
            f"FAIL: execution error: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    success = (
        result.returncode
        == 0
    )

    # Avoid persisting or printing credentials.
    stdout_tail = (
        result.stdout[-8000:]
        if result.stdout
        else ""
    )

    stderr_tail = (
        result.stderr[-8000:]
        if result.stderr
        else ""
    )

    status = (
        "SUPABASE_SCHEMA_APPLY_PASS"
        if success
        else
        "SUPABASE_SCHEMA_APPLY_FAILED"
    )

    report = {
        "version": "V5.249A",

        "humanApproval": {
            "approved": True,
            "scope":
                "schema execution only",
        },

        "sql": {
            "path":
                str(SQL_PATH),

            "sha256":
                sql_hash,

            "expectedTables":
                EXPECTED_TABLES,
        },

        "execution": {
            "psqlExecutions":
                1,

            "transactional":
                True,

            "onErrorStop":
                True,

            "returnCode":
                result.returncode,

            "stdoutTail":
                stdout_tail,

            "stderrTail":
                stderr_tail,
        },

        "checks":
            checks,

        "qualityPass":
            success,

        "status":
            status,

        "constraints": {
            "catalogueRowsImported":
                0,

            "countriesImported":
                0,

            "providersImported":
                0,

            "programmesImported":
                0,

            "offeringsImported":
                0,

            "frozenDatasetsModified":
                False,

            "matchingModified":
                False,

            "appTsxModified":
                False,
        },
    }

    OUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT_PATH.write_text(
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
        f"Schema apply pass: {success}"
    )
    print(
        f"Status: {status}"
    )
    print(
        f"Report: {OUT_PATH}"
    )

    print()
    print("CATALOGUE DATA IMPORTED: 0")
    print("FROZEN DATASETS: NOT TOUCHED")
    print("MATCHING: NOT TOUCHED")
    print("APP.TSX: NOT TOUCHED")

    return 0 if success else 1


if __name__ == "__main__":
    sys.exit(main())
