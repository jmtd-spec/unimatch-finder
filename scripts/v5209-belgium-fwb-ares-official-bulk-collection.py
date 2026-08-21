#!/usr/bin/env python3

import csv
import hashlib
import io
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

# ============================================================
# V5.209 — BELGIUM FWB ARES OFFICIAL BULK COLLECTION
#
# HUMAN GATE:
# BELGIUM FWB ARES SOURCE APPROVED FOR COLLECTION
#
# OFFICIAL SOURCE:
# ARES Open Data / Digital Wallonia / Opendatasoft
#
# DATASETS:
# 1. ares-referentiel-des-etudes
# 2. ares-referentiel-des-habilitations-decretales
#
# DISCOVERY VALIDATED:
#
# V5.207 STUDIES
# - total_count: 1089
# - explicit identity: code_etudes
#
# V5.208 HABILITATIONS
# - total_count: 4070
# - code_etudes explicit
# - code_habilitation_decretale explicit
# - ndeg_fase_etablissement_co_habilite explicit
# - nom_de_l_etablissement_co_habilite explicit
#
# COLLECTION STRATEGY:
# Official Opendatasoft CSV EXPORTS.
# Exactly ONE request per dataset.
# ZERO pagination.
#
# HARD GATES:
# - EXACTLY TWO HTTP GETs total
# - ONE full export per approved dataset
# - ZERO redirects
# - ZERO pagination
# - ZERO follow-ups
# - ZERO detail calls
# - ZERO normalization
# - ZERO programme merge
# - ZERO offering merge
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - source values preserved verbatim
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

BASE = (
    "https://ares-digitalwallonia.opendatasoft.com/"
    "api/explore/v2.1/catalog/datasets/"
)

STUDIES_DATASET = (
    "ares-referentiel-des-etudes"
)

HABILITATIONS_DATASET = (
    "ares-referentiel-des-habilitations-decretales"
)

EXPORT_QUERY = urllib.parse.urlencode({
    "delimiter": ";",
    "with_bom": "false",
    "use_labels_in_exports": "false",
})

STUDIES_URL = (
    BASE
    + STUDIES_DATASET
    + "/exports/csv?"
    + EXPORT_QUERY
)

HABILITATIONS_URL = (
    BASE
    + HABILITATIONS_DATASET
    + "/exports/csv?"
    + EXPORT_QUERY
)

RAW_STUDIES_PATH = Path(
    "scripts/data/v5-raw/"
    "belgium-fwb-ares-studies-v5209.csv"
)

RAW_HABILITATIONS_PATH = Path(
    "scripts/data/v5-raw/"
    "belgium-fwb-ares-habilitations-v5209.csv"
)

STAGING_STUDIES_PATH = Path(
    "scripts/data/v5-staging/"
    "belgium-fwb-ares-studies-v5209.json"
)

STAGING_HABILITATIONS_PATH = Path(
    "scripts/data/v5-staging/"
    "belgium-fwb-ares-habilitations-v5209.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5209-belgium-fwb-ares-official-bulk-collection.json"
)

EXPECTED_STUDIES = 1089
EXPECTED_HABILITATIONS = 4070

MAX_STUDIES_BYTES = 25_000_000
MAX_HABILITATIONS_BYTES = 75_000_000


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
        # Prevent redirect from becoming an extra HTTP request.
        return None


def sha256_bytes(value):
    return hashlib.sha256(
        value
    ).hexdigest()


def fetch_once(
    opener,
    url,
    max_bytes,
):
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Collection"
            ),
            "Accept": (
                "text/csv,"
                "text/plain,*/*"
            ),
        },
        method="GET",
    )

    try:
        with opener.open(
            request,
            timeout=180,
        ) as response:
            status = response.status
            content_type = response.headers.get(
                "Content-Type"
            )

            raw = response.read(
                max_bytes + 1
            )

    except urllib.error.HTTPError as exc:
        status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )

        try:
            raw = exc.read(
                max_bytes + 1
            )
        except Exception:
            raw = b""

    except Exception as exc:
        raise RuntimeError(
            f"{type(exc).__name__}: {exc}"
        )

    if len(raw) > max_bytes:
        raise RuntimeError(
            "response exceeded hard byte limit"
        )

    return {
        "status": status,
        "contentType": content_type,
        "raw": raw,
    }


def parse_csv(raw):
    # utf-8-sig is safe even though with_bom=false;
    # it removes a BOM only if one is unexpectedly present.
    text = raw.decode(
        "utf-8-sig",
        errors="strict",
    )

    reader = csv.DictReader(
        io.StringIO(text),
        delimiter=";",
    )

    if reader.fieldnames is None:
        raise RuntimeError(
            "CSV header missing"
        )

    rows = list(reader)

    return {
        "fields": list(
            reader.fieldnames
        ),
        "rows": rows,
    }


def count_missing(rows, field):
    return sum(
        1
        for row in rows
        if not row.get(field)
    )


def unique_nonempty(rows, field):
    return {
        row.get(field)
        for row in rows
        if row.get(field)
    }


def main():
    print(
        "V5.209 — BELGIUM FWB "
        "ARES OFFICIAL BULK COLLECTION"
    )
    print("=" * 78)
    print(
        "Human gate: "
        "BELGIUM FWB ARES SOURCE APPROVED FOR COLLECTION"
    )
    print()

    print("HARD GATE:")
    print("  HTTP GETs total:          2")
    print("  studies exports:          1")
    print("  habilitation exports:     1")
    print("  redirects:                0")
    print("  pagination:               0")
    print("  follow-ups:               0")
    print("  normalization:            0")
    print("  programme merge:          0")
    print("  provider inference:       0")
    print("  study-level inference:    0")
    print("  study-language inference: 0")
    print()

    print("STUDIES URL:")
    print(STUDIES_URL)
    print()
    print("HABILITATIONS URL:")
    print(HABILITATIONS_URL)
    print()

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    # ========================================================
    # REQUEST 1 / 2 — STUDIES
    # ========================================================

    try:
        studies_response = fetch_once(
            opener,
            STUDIES_URL,
            MAX_STUDIES_BYTES,
        )
    except Exception as exc:
        print(
            "FAIL STUDIES REQUEST: "
            f"{exc}"
        )
        return 1

    # ========================================================
    # REQUEST 2 / 2 — HABILITATIONS
    # ========================================================

    try:
        habilitations_response = fetch_once(
            opener,
            HABILITATIONS_URL,
            MAX_HABILITATIONS_BYTES,
        )
    except Exception as exc:
        print(
            "FAIL HABILITATIONS REQUEST: "
            f"{exc}"
        )
        return 1

    print("HTTP")
    print("-" * 78)
    print(
        "Studies: "
        f"HTTP {studies_response['status']} | "
        f"bytes={len(studies_response['raw'])} | "
        f"{studies_response['contentType']}"
    )

    print(
        "Habilitations: "
        f"HTTP {habilitations_response['status']} | "
        f"bytes={len(habilitations_response['raw'])} | "
        f"{habilitations_response['contentType']}"
    )

    if (
        studies_response["status"]
        != 200
    ):
        print(
            "FAIL: studies export "
            "did not return HTTP 200"
        )
        return 1

    if (
        habilitations_response["status"]
        != 200
    ):
        print(
            "FAIL: habilitations export "
            "did not return HTTP 200"
        )
        return 1

    # ========================================================
    # RAW PERSISTENCE BEFORE PARSING
    # ========================================================

    RAW_STUDIES_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    RAW_HABILITATIONS_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    RAW_STUDIES_PATH.write_bytes(
        studies_response["raw"]
    )

    RAW_HABILITATIONS_PATH.write_bytes(
        habilitations_response["raw"]
    )

    studies_sha256 = sha256_bytes(
        studies_response["raw"]
    )

    habilitations_sha256 = sha256_bytes(
        habilitations_response["raw"]
    )

    # ========================================================
    # STRUCTURAL PARSING ONLY
    # ========================================================

    try:
        studies_parsed = parse_csv(
            studies_response["raw"]
        )

        habilitations_parsed = parse_csv(
            habilitations_response["raw"]
        )

    except Exception as exc:
        print(
            "FAIL CSV PARSE: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    studies = studies_parsed["rows"]
    habilitations = (
        habilitations_parsed["rows"]
    )

    studies_fields = set(
        studies_parsed["fields"]
    )

    habilitations_fields = set(
        habilitations_parsed["fields"]
    )

    # ========================================================
    # REQUIRED EXPLICIT SOURCE FIELDS
    # ========================================================

    required_studies_fields = {
        "code_etudes",
        "intitule_des_etudes",
        "forme_d_etudes",
        "type_d_etudes",
        "cycle",
        "grade_generique",
        "nombre_de_credits",
    }

    required_habilitations_fields = {
        "code_habilitation_decretale",
        "code_etudes",
        "intitule_des_etudes",
        "nom_de_l_etablissement_co_habilite",
        "ndeg_fase_etablissement_co_habilite",
        "forme_d_enseignement",
        "nombre_de_credits",
        "annee_academique_de_debut_de_l_habilitation",
        "annee_academique_de_cloture_de_l_habilitation",
        "habilitation_individuelle",
        "habilitation_conditionnelle",
    }

    missing_studies_columns = sorted(
        required_studies_fields
        - studies_fields
    )

    missing_habilitations_columns = sorted(
        required_habilitations_fields
        - habilitations_fields
    )

    # ========================================================
    # STUDIES QA — NO NORMALIZATION
    # ========================================================

    studies_codes = [
        row.get("code_etudes")
        for row in studies
        if row.get("code_etudes")
    ]

    unique_studies_codes = set(
        studies_codes
    )

    duplicate_study_codes = (
        len(studies_codes)
        - len(unique_studies_codes)
    )

    missing_study_code = count_missing(
        studies,
        "code_etudes",
    )

    missing_study_title = count_missing(
        studies,
        "intitule_des_etudes",
    )

    missing_cycle = count_missing(
        studies,
        "cycle",
    )

    # ========================================================
    # HABILITATIONS QA — NO PROVIDER INFERENCE
    # ========================================================

    habilitation_codes = [
        row.get(
            "code_habilitation_decretale"
        )
        for row in habilitations
        if row.get(
            "code_habilitation_decretale"
        )
    ]

    unique_habilitation_codes = set(
        habilitation_codes
    )

    duplicate_habilitation_codes = (
        len(habilitation_codes)
        - len(
            unique_habilitation_codes
        )
    )

    missing_habilitation_code = (
        count_missing(
            habilitations,
            "code_habilitation_decretale",
        )
    )

    missing_habilitation_study_code = (
        count_missing(
            habilitations,
            "code_etudes",
        )
    )

    missing_provider_name = count_missing(
        habilitations,
        "nom_de_l_etablissement_co_habilite",
    )

    missing_provider_fase = count_missing(
        habilitations,
        "ndeg_fase_etablissement_co_habilite",
    )

    provider_pairs = {
        (
            row.get(
                "ndeg_fase_etablissement_co_habilite"
            ),
            row.get(
                "nom_de_l_etablissement_co_habilite"
            ),
        )
        for row in habilitations
        if (
            row.get(
                "ndeg_fase_etablissement_co_habilite"
            )
            or row.get(
                "nom_de_l_etablissement_co_habilite"
            )
        )
    }

    # ========================================================
    # CROSS-DATASET COVERAGE AUDIT ONLY
    # ========================================================

    habilitation_study_codes = (
        unique_nonempty(
            habilitations,
            "code_etudes",
        )
    )

    habilitation_codes_not_in_studies = (
        habilitation_study_codes
        - unique_studies_codes
    )

    studies_without_habilitation = (
        unique_studies_codes
        - habilitation_study_codes
    )

    # No inference / no resolution performed here.

    # ========================================================
    # STAGING — VERBATIM SOURCE ROW DICTS
    # ========================================================

    STAGING_STUDIES_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    STAGING_HABILITATIONS_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    studies_staging = {
        "version": "V5.209",
        "country": "Belgium",
        "countryCode": "BE",
        "community": (
            "Federation Wallonie-Bruxelles"
        ),
        "source": {
            "authority": "ARES",
            "system": "ARES Open Data",
            "dataset": STUDIES_DATASET,
            "exportUrl": STUDIES_URL,
            "rawSha256": (
                studies_sha256
            ),
        },
        "status": (
            "STAGING_NOT_NORMALIZED"
        ),
        "normalizationPerformed": False,
        "records": studies,
    }

    habilitations_staging = {
        "version": "V5.209",
        "country": "Belgium",
        "countryCode": "BE",
        "community": (
            "Federation Wallonie-Bruxelles"
        ),
        "source": {
            "authority": "ARES",
            "system": "ARES Open Data",
            "dataset": (
                HABILITATIONS_DATASET
            ),
            "exportUrl": (
                HABILITATIONS_URL
            ),
            "rawSha256": (
                habilitations_sha256
            ),
        },
        "status": (
            "STAGING_NOT_NORMALIZED"
        ),
        "normalizationPerformed": False,
        "records": habilitations,
    }

    STAGING_STUDIES_PATH.write_text(
        json.dumps(
            studies_staging,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    STAGING_HABILITATIONS_PATH.write_text(
        json.dumps(
            habilitations_staging,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    # ========================================================
    # COLLECTION QUALITY GATE
    # ========================================================

    checks = {
        "studies_http_200": (
            studies_response["status"]
            == 200
        ),

        "habilitations_http_200": (
            habilitations_response[
                "status"
            ]
            == 200
        ),

        "studies_rows_expected_1089": (
            len(studies)
            == EXPECTED_STUDIES
        ),

        "habilitations_rows_expected_4070": (
            len(habilitations)
            == EXPECTED_HABILITATIONS
        ),

        "studies_required_columns_present": (
            len(
                missing_studies_columns
            )
            == 0
        ),

        "habilitations_required_columns_present": (
            len(
                missing_habilitations_columns
            )
            == 0
        ),

        "studies_missing_code_0": (
            missing_study_code == 0
        ),

        "studies_duplicate_code_0": (
            duplicate_study_codes == 0
        ),

        "studies_missing_title_0": (
            missing_study_title == 0
        ),

        "habilitations_missing_code_0": (
            missing_habilitation_code
            == 0
        ),

        "habilitations_missing_study_code_0": (
            missing_habilitation_study_code
            == 0
        ),

        "providers_missing_name_0": (
            missing_provider_name == 0
        ),

        "providers_missing_fase_0": (
            missing_provider_fase == 0
        ),

        "habilitation_codes_all_in_studies": (
            len(
                habilitation_codes_not_in_studies
            )
            == 0
        ),
    }

    failed_checks = [
        key
        for key, value
        in checks.items()
        if not value
    ]

    collection_pass = (
        len(failed_checks) == 0
    )

    status = (
        "BELGIUM_FWB_ARES_OFFICIAL_BULK_COLLECTION_PASS"
        if collection_pass
        else
        "BELGIUM_FWB_ARES_OFFICIAL_BULK_COLLECTION_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.209",
        "country": "Belgium",
        "countryCode": "BE",
        "community": (
            "Federation Wallonie-Bruxelles"
        ),
        "source": "ARES Open Data",

        "humanGate": (
            "BELGIUM FWB ARES SOURCE "
            "APPROVED FOR COLLECTION"
        ),

        "status": status,
        "collectionPass": (
            collection_pass
        ),

        "network": {
            "requests": 2,
            "redirects": 0,
            "pagination": 0,
            "followups": 0,
        },

        "studies": {
            "dataset": (
                STUDIES_DATASET
            ),
            "records": len(studies),
            "expectedRecords": (
                EXPECTED_STUDIES
            ),
            "rawBytes": len(
                studies_response["raw"]
            ),
            "rawSha256": (
                studies_sha256
            ),
            "fieldCount": len(
                studies_parsed[
                    "fields"
                ]
            ),
            "uniqueCodes": len(
                unique_studies_codes
            ),
            "missingCode": (
                missing_study_code
            ),
            "duplicateCodes": (
                duplicate_study_codes
            ),
            "missingTitle": (
                missing_study_title
            ),
            "missingCycle": (
                missing_cycle
            ),
            "missingRequiredColumns": (
                missing_studies_columns
            ),
        },

        "habilitations": {
            "dataset": (
                HABILITATIONS_DATASET
            ),
            "records": len(
                habilitations
            ),
            "expectedRecords": (
                EXPECTED_HABILITATIONS
            ),
            "rawBytes": len(
                habilitations_response[
                    "raw"
                ]
            ),
            "rawSha256": (
                habilitations_sha256
            ),
            "fieldCount": len(
                habilitations_parsed[
                    "fields"
                ]
            ),
            "uniqueHabilitationCodes": len(
                unique_habilitation_codes
            ),
            "duplicateHabilitationCodes": (
                duplicate_habilitation_codes
            ),
            "missingHabilitationCode": (
                missing_habilitation_code
            ),
            "missingStudyCode": (
                missing_habilitation_study_code
            ),
            "uniqueProviderPairs": len(
                provider_pairs
            ),
            "missingProviderName": (
                missing_provider_name
            ),
            "missingProviderFase": (
                missing_provider_fase
            ),
            "missingRequiredColumns": (
                missing_habilitations_columns
            ),
        },

        "crossDataset": {
            "habilitationStudyCodes": len(
                habilitation_study_codes
            ),
            "habilitationCodesNotInStudies": (
                len(
                    habilitation_codes_not_in_studies
                )
            ),
            "studiesWithoutHabilitation": (
                len(
                    studies_without_habilitation
                )
            ),
            "unexpectedHabilitationStudyCodes": (
                sorted(
                    habilitation_codes_not_in_studies
                )
            ),
            "studiesWithoutHabilitationCodes": (
                sorted(
                    studies_without_habilitation
                )
            ),
        },

        "checks": checks,
        "failedChecks": (
            failed_checks
        ),

        "outputs": {
            "rawStudies": str(
                RAW_STUDIES_PATH
            ),
            "rawHabilitations": str(
                RAW_HABILITATIONS_PATH
            ),
            "stagingStudies": str(
                STAGING_STUDIES_PATH
            ),
            "stagingHabilitations": str(
                STAGING_HABILITATIONS_PATH
            ),
            "report": str(
                REPORT_PATH
            ),
        },

        "policy": {
            "normalizationPerformed": False,
            "programmeMergePerformed": False,
            "offeringMergePerformed": False,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "sourceValuesPreserved": True,
        },

        "collectedAtUtc": (
            datetime.now(
                timezone.utc
            ).isoformat()
        ),

        "constraints": {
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

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print()
    print("STUDIES")
    print("-" * 78)
    print(
        f"Records: {len(studies)}"
    )
    print(
        f"Raw SHA256: {studies_sha256}"
    )
    print(
        "Unique code_etudes: "
        f"{len(unique_studies_codes)}"
    )
    print(
        "Missing code_etudes: "
        f"{missing_study_code}"
    )
    print(
        "Duplicate code_etudes: "
        f"{duplicate_study_codes}"
    )
    print(
        "Missing titles: "
        f"{missing_study_title}"
    )
    print(
        "Missing cycle: "
        f"{missing_cycle}"
    )

    print()
    print("HABILITATIONS")
    print("-" * 78)
    print(
        f"Records: {len(habilitations)}"
    )
    print(
        "Raw SHA256: "
        f"{habilitations_sha256}"
    )
    print(
        "Unique habilitation codes: "
        f"{len(unique_habilitation_codes)}"
    )
    print(
        "Duplicate habilitation codes: "
        f"{duplicate_habilitation_codes}"
    )
    print(
        "Missing habilitation code: "
        f"{missing_habilitation_code}"
    )
    print(
        "Missing code_etudes: "
        f"{missing_habilitation_study_code}"
    )
    print(
        "Unique provider pairs "
        "(FASE + name): "
        f"{len(provider_pairs)}"
    )
    print(
        "Missing provider name: "
        f"{missing_provider_name}"
    )
    print(
        "Missing provider FASE: "
        f"{missing_provider_fase}"
    )

    print()
    print("CROSS-DATASET")
    print("-" * 78)
    print(
        "Study codes represented "
        "in habilitations: "
        f"{len(habilitation_study_codes)}"
    )
    print(
        "Habilitation study codes "
        "missing from studies: "
        f"{len(habilitation_codes_not_in_studies)}"
    )
    print(
        "Studies without habilitation: "
        f"{len(studies_without_habilitation)}"
    )

    if (
        habilitation_codes_not_in_studies
    ):
        print(
            "Unexpected habilitation codes:"
        )

        for value in sorted(
            habilitation_codes_not_in_studies
        ):
            print(
                f"  {value}"
            )

    if studies_without_habilitation:
        print(
            "Studies without habilitation:"
        )

        for value in sorted(
            studies_without_habilitation
        ):
            print(
                f"  {value}"
            )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for key, value in checks.items():
        print(
            f"{'PASS' if value else 'FAIL'} | {key}"
        )

    print()
    print(
        f"Failed checks: "
        f"{len(failed_checks)}"
    )
    print(
        f"Collection pass: "
        f"{collection_pass}"
    )
    print(f"Status: {status}")

    print()
    print(
        f"Raw studies: {RAW_STUDIES_PATH}"
    )
    print(
        "Raw habilitations: "
        f"{RAW_HABILITATIONS_PATH}"
    )
    print(
        "Staging studies: "
        f"{STAGING_STUDIES_PATH}"
    )
    print(
        "Staging habilitations: "
        f"{STAGING_HABILITATIONS_PATH}"
    )
    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print("NO pagination performed.")
    print("NO programme merge performed.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO frozen country touched.")

    return (
        0
        if collection_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
