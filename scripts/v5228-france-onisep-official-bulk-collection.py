#!/usr/bin/env python3

import csv
import hashlib
import io
import json
import sys
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path


# ============================================================
# V5.228 — FRANCE ONISEP OFFICIAL BULK COLLECTION
#
# HUMAN GATE:
# FRANCE ONISEP SOURCE APPROVED FOR COLLECTION
#
# PRECONDITION:
# V5.227 =
# FRANCE_ONISEP_HIGHERED_FINAL_CSV_STRUCTURE_PASS
#
# OFFICIAL DATASET:
# Idéo-Actions de formation initiale-
# Univers enseignement supérieur
#
# PRODUCER:
# ONISEP
#
# DATASET CODE:
# 605344579a7d7
#
# EXPLICIT FINAL CSV URL:
# Returned by the official ONISEP export process in V5.226C.
#
# EXPECTED V5.227 STRUCTURE:
# - rows: 28580
# - fields: 32
# - explicit AF identity
# - explicit FOR identity
# - explicit ENS/provider identity
#
# IMPORTANT:
# - repeated AF identifiers MUST be preserved
# - ZERO deduplication
# - ZERO normalization
# - ZERO semantic inference
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - exact previously resolved CSV URL ONLY
# - ZERO redirects
# - ZERO retries
# - ZERO export-process creation
# - ZERO API follow-ups
# - ZERO pagination
# - ZERO normalization
# - ZERO row deletion
# - ZERO deduplication
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO credits inference
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
#
# OUTPUT:
# raw:
# scripts/data/v5-raw/france-onisep-v5228.csv
#
# staging:
# scripts/data/v5-staging/
# france-onisep-programmes-v5228.json
#
# report:
# scripts/data/v5-discovery/
# v5228-france-onisep-official-bulk-collection.json
# ============================================================


DATASET_CODE = "605344579a7d7"

URL = (
    "https://api.opendata.onisep.fr/"
    "tmp/57/34/9511ed5b5b735f43e007c4d6fc62/"
    "ideo-actions_de_formation_initiale-"
    "univers_enseignement_superieur.csv"
)

RAW_PATH = Path(
    "scripts/data/v5-raw/"
    "france-onisep-v5228.csv"
)

STAGING_PATH = Path(
    "scripts/data/v5-staging/"
    "france-onisep-programmes-v5228.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5228-france-onisep-official-bulk-collection.json"
)

MAX_BYTES = 60_000_000

EXPECTED_ROWS = 28580
EXPECTED_FIELDS = 32

AF_ID = (
    "Action de Formation (AF) identifiant Onisep"
)

FOR_NAME = (
    "Formation (FOR) libellé"
)

FOR_ID = (
    "FOR URL et ID Onisep"
)

FOR_TYPE = (
    "FOR type"
)

FOR_LEVEL = (
    "FOR niveau de sortie"
)

ENS_NAME = (
    "Lieu d'enseignement (ENS) libellé"
)

ENS_ID = (
    "ENS URL et ID Onisep"
)

ENS_UAI = (
    "ENS code UAI"
)

AF_DURATION = (
    "AF durée cycle standard"
)


REQUIRED_FIELDS = (
    AF_ID,
    FOR_NAME,
    FOR_ID,
    FOR_TYPE,
    FOR_LEVEL,
    ENS_NAME,
    ENS_ID,
    ENS_UAI,
    AF_DURATION,
)


class NoRedirectHandler(
    urllib.request.HTTPRedirectHandler
):
    def redirect_request(
        self,
        req,
        fp,
        code,
        msg,
        headers,
        newurl,
    ):
        return None


def nonempty(value):
    return (
        value is not None
        and str(value).strip() != ""
    )


def decode_csv(raw):
    for encoding in (
        "utf-8-sig",
        "utf-8",
        "cp1252",
        "latin-1",
    ):
        try:
            return (
                raw.decode(
                    encoding,
                    errors="strict",
                ),
                encoding,
            )
        except Exception:
            pass

    raise RuntimeError(
        "Unable to decode CSV"
    )


def main():
    print(
        "V5.228 — FRANCE ONISEP "
        "OFFICIAL BULK COLLECTION"
    )
    print("=" * 78)

    print(
        "Human gate: "
        "FRANCE ONISEP SOURCE APPROVED FOR COLLECTION"
    )
    print()

    print(f"Dataset code: {DATASET_CODE}")
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs total:          1")
    print("  explicit CSV URL:         ONLY")
    print("  redirects:                0")
    print("  retries:                  0")
    print("  export-process creation:  0")
    print("  API follow-ups:           0")
    print("  pagination:               0")
    print("  normalization:            0")
    print("  row deletion:             0")
    print("  deduplication:            0")
    print("  provider inference:       0")
    print("  study-level inference:    0")
    print("  study-language inference: 0")
    print("  credits inference:        0")
    print()

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Collection"
            ),
            "Accept": (
                "text/csv,"
                "application/octet-stream,"
                "text/plain,*/*"
            ),
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    try:
        with opener.open(
            request,
            timeout=180,
        ) as response:
            status = response.status

            content_type = (
                response.headers.get(
                    "Content-Type"
                )
            )

            content_disposition = (
                response.headers.get(
                    "Content-Disposition"
                )
            )

            location = (
                response.headers.get(
                    "Location"
                )
            )

            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        print(
            f"HTTP: {exc.code}"
        )
        print(
            "FAIL: explicit ONISEP CSV distribution "
            "is unavailable or expired."
        )
        print()
        print(
            "NO replacement export process created."
        )
        print("NO retry performed.")
        print("NO fallback performed.")
        return 1

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        print()
        print("NO retry performed.")
        print("NO fallback performed.")
        return 1

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: response exceeded hard byte limit."
        )
        return 1

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(
        f"Content-Type: {content_type}"
    )
    print(
        "Content-Disposition: "
        f"{content_disposition!r}"
    )
    print(
        f"Location: {location!r}"
    )

    if status != 200:
        print(
            "FAIL: expected HTTP 200."
        )
        return 1

    # --------------------------------------------------------
    # Decode + parse
    # --------------------------------------------------------

    try:
        text, encoding = decode_csv(
            raw
        )
    except Exception as exc:
        print(
            f"FAIL: {exc}"
        )
        return 1

    prefix = text.lstrip()[:500].lower()

    if (
        "<html" in prefix
        or "<!doctype html" in prefix
    ):
        print(
            "FAIL: distribution returned HTML."
        )
        return 1

    try:
        reader = csv.DictReader(
            io.StringIO(text),
            delimiter=";",
        )

        fields = (
            list(reader.fieldnames)
            if reader.fieldnames
            else []
        )

        rows = list(reader)

    except Exception as exc:
        print(
            "FAIL: CSV parsing error: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    raw_sha256 = hashlib.sha256(
        raw
    ).hexdigest()

    print()
    print("CSV")
    print("-" * 78)

    print(
        f"Encoding: {encoding}"
    )
    print(
        "Delimiter: ';'"
    )
    print(
        f"Records: {len(rows)}"
    )
    print(
        f"Fields: {len(fields)}"
    )
    print(
        f"Raw SHA256: {raw_sha256}"
    )

    # --------------------------------------------------------
    # Required structure
    # --------------------------------------------------------

    missing_required_fields = [
        field
        for field in REQUIRED_FIELDS
        if field not in fields
    ]

    # --------------------------------------------------------
    # Explicit identities
    # --------------------------------------------------------

    af_values = [
        str(row.get(AF_ID, "")).strip()
        for row in rows
        if nonempty(
            row.get(AF_ID)
        )
    ]

    for_values = [
        str(row.get(FOR_ID, "")).strip()
        for row in rows
        if nonempty(
            row.get(FOR_ID)
        )
    ]

    ens_values = [
        str(row.get(ENS_ID, "")).strip()
        for row in rows
        if nonempty(
            row.get(ENS_ID)
        )
    ]

    uai_values = [
        str(row.get(ENS_UAI, "")).strip()
        for row in rows
        if nonempty(
            row.get(ENS_UAI)
        )
    ]

    af_counter = Counter(
        af_values
    )

    for_counter = Counter(
        for_values
    )

    ens_counter = Counter(
        ens_values
    )

    uai_counter = Counter(
        uai_values
    )

    repeated_af = {
        key: count
        for key, count
        in af_counter.items()
        if count > 1
    }

    af_duplicate_excess = sum(
        count - 1
        for count in repeated_af.values()
    )

    # --------------------------------------------------------
    # Missing explicit values
    # --------------------------------------------------------

    missing = {
        "afId": sum(
            1
            for row in rows
            if not nonempty(
                row.get(AF_ID)
            )
        ),

        "formationName": sum(
            1
            for row in rows
            if not nonempty(
                row.get(FOR_NAME)
            )
        ),

        "formationId": sum(
            1
            for row in rows
            if not nonempty(
                row.get(FOR_ID)
            )
        ),

        "formationType": sum(
            1
            for row in rows
            if not nonempty(
                row.get(FOR_TYPE)
            )
        ),

        "level": sum(
            1
            for row in rows
            if not nonempty(
                row.get(FOR_LEVEL)
            )
        ),

        "providerName": sum(
            1
            for row in rows
            if not nonempty(
                row.get(ENS_NAME)
            )
        ),

        "providerId": sum(
            1
            for row in rows
            if not nonempty(
                row.get(ENS_ID)
            )
        ),

        "providerUai": sum(
            1
            for row in rows
            if not nonempty(
                row.get(ENS_UAI)
            )
        ),

        "duration": sum(
            1
            for row in rows
            if not nonempty(
                row.get(AF_DURATION)
            )
        ),
    }

    print()
    print("IDENTITY")
    print("-" * 78)

    print(
        f"Rows: {len(rows)}"
    )
    print(
        f"Unique AF IDs: {len(af_counter)}"
    )
    print(
        "Repeated AF ID groups: "
        f"{len(repeated_af)}"
    )
    print(
        "AF duplicate excess rows: "
        f"{af_duplicate_excess}"
    )
    print(
        f"Unique FOR IDs: {len(for_counter)}"
    )
    print(
        f"Unique ENS IDs: {len(ens_counter)}"
    )
    print(
        f"Unique UAI codes: {len(uai_counter)}"
    )

    print()
    print("CORE QA")
    print("-" * 78)

    print(
        "Missing AF ID: "
        f"{missing['afId']}"
    )
    print(
        "Missing formation name: "
        f"{missing['formationName']}"
    )
    print(
        "Missing FOR ID: "
        f"{missing['formationId']}"
    )
    print(
        "Missing formation type: "
        f"{missing['formationType']}"
    )
    print(
        "Missing explicit level: "
        f"{missing['level']}"
    )
    print(
        "Missing provider name: "
        f"{missing['providerName']}"
    )
    print(
        "Missing ENS ID: "
        f"{missing['providerId']}"
    )
    print(
        "Missing UAI: "
        f"{missing['providerUai']}"
    )
    print(
        "Missing duration: "
        f"{missing['duration']}"
    )

    print()
    print("REPEATED AF IDS")
    print("-" * 78)

    for af_id, count in sorted(
        repeated_af.items(),
        key=lambda item: (
            -item[1],
            item[0],
        ),
    )[:20]:
        print(
            f"{af_id}: {count}"
        )

    if not repeated_af:
        print("(none)")

    # --------------------------------------------------------
    # Hard QA
    # --------------------------------------------------------

    checks = {
        "http_200": (
            status == 200
        ),

        "rows_expected_28580": (
            len(rows)
            == EXPECTED_ROWS
        ),

        "fields_expected_32": (
            len(fields)
            == EXPECTED_FIELDS
        ),

        "required_fields_present": (
            len(
                missing_required_fields
            )
            == 0
        ),

        "missing_af_id_0": (
            missing["afId"] == 0
        ),

        "missing_formation_name_0": (
            missing[
                "formationName"
            ]
            == 0
        ),

        "missing_for_id_0": (
            missing[
                "formationId"
            ]
            == 0
        ),

        "missing_level_0": (
            missing["level"] == 0
        ),

        "missing_provider_name_0": (
            missing[
                "providerName"
            ]
            == 0
        ),

        "missing_ens_id_0": (
            missing[
                "providerId"
            ]
            == 0
        ),

        # V5.227 established 313 missing UAI values.
        # Missing UAI is therefore explicitly preserved and
        # is NOT a collection failure.
        "uai_missing_preserved": (
            missing[
                "providerUai"
            ]
            == 313
        ),

        # V5.227 established:
        # 28444 unique AF IDs,
        # 113 repeated groups,
        # 136 duplicate excess rows.
        "unique_af_expected_28444": (
            len(af_counter)
            == 28444
        ),

        "repeated_af_groups_expected_113": (
            len(repeated_af)
            == 113
        ),

        "af_duplicate_excess_expected_136": (
            af_duplicate_excess
            == 136
        ),
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    collection_pass = (
        len(failed) == 0
    )

    result_status = (
        "FRANCE_ONISEP_OFFICIAL_BULK_COLLECTION_PASS"
        if collection_pass
        else
        "FRANCE_ONISEP_OFFICIAL_BULK_COLLECTION_FAILED"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in (
        checks.items()
    ):
        print(
            f"{'PASS' if passed else 'FAIL'} | {name}"
        )

    print()
    print(
        f"Failed checks: {len(failed)}"
    )
    print(
        f"Collection pass: {collection_pass}"
    )

    # --------------------------------------------------------
    # WRITE ONLY AFTER QA
    # --------------------------------------------------------

    if collection_pass:
        RAW_PATH.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        STAGING_PATH.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        # Exact downloaded bytes.
        RAW_PATH.write_bytes(
            raw
        )

        # Lossless row-level staging.
        staging = {
            "version": "V5.228",

            "country": "France",
            "countryCode": "FR",

            "source": {
                "producer": "ONISEP",
                "datasetCode": (
                    DATASET_CODE
                ),
                "dataset": (
                    "Idéo-Actions de formation initiale-"
                    "Univers enseignement supérieur"
                ),
                "format": "CSV",
                "url": URL,
                "sha256": (
                    raw_sha256
                ),
            },

            "schema": {
                "fields": fields,
            },

            "rows": rows,
        }

        STAGING_PATH.write_text(
            json.dumps(
                staging,
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

    report = {
        "version": "V5.228",

        "country": "France",
        "countryCode": "FR",

        "humanGate": (
            "FRANCE ONISEP SOURCE "
            "APPROVED FOR COLLECTION"
        ),

        "source": {
            "producer": "ONISEP",
            "datasetCode": (
                DATASET_CODE
            ),
            "dataset": (
                "Idéo-Actions de formation initiale-"
                "Univers enseignement supérieur"
            ),
            "url": URL,
        },

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "contentDisposition": (
                content_disposition
            ),
            "location": (
                location
            ),
            "sha256": (
                raw_sha256
            ),
        },

        "csv": {
            "encoding": encoding,
            "delimiter": ";",
            "rows": len(rows),
            "fields": len(fields),
            "fieldNames": fields,
        },

        "identity": {
            "uniqueAfIds": (
                len(af_counter)
            ),
            "repeatedAfGroups": (
                len(repeated_af)
            ),
            "afDuplicateExcessRows": (
                af_duplicate_excess
            ),
            "uniqueForIds": (
                len(for_counter)
            ),
            "uniqueEnsIds": (
                len(ens_counter)
            ),
            "uniqueUaiCodes": (
                len(uai_counter)
            ),
        },

        "missing": missing,

        "checks": checks,
        "failedChecks": failed,
        "collectionPass": (
            collection_pass
        ),
        "status": result_status,

        "outputs": {
            "raw": (
                str(RAW_PATH)
                if collection_pass
                else None
            ),
            "staging": (
                str(STAGING_PATH)
                if collection_pass
                else None
            ),
        },

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "retries": 0,
            "newExportProcesses": 0,
            "apiFollowups": 0,
            "pagination": 0,
            "normalization": 0,
            "rowDeletion": 0,
            "deduplication": 0,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "creditsInference": False,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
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
        )
        + "\n",
        encoding="utf-8",
    )

    print()
    print(
        f"Status: {result_status}"
    )

    if collection_pass:
        print(
            f"Raw: {RAW_PATH}"
        )
        print(
            f"Staging: {STAGING_PATH}"
        )

    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print("NO retry performed.")
    print("NO export process created.")
    print("NO pagination performed.")
    print("NO row deleted.")
    print("NO AF identifier deduplicated.")
    print("NO normalization performed.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO credits inferred.")
    print("NO frozen country touched.")

    return (
        0
        if collection_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
