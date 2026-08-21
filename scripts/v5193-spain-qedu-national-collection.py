#!/usr/bin/env python3

import hashlib
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

# ============================================================
# V5.193 — SPAIN QEDU NATIONAL COLLECTION
#
# HUMAN GATE:
# SPAIN QEDU SOURCE APPROVED FOR COLLECTION
#
# OFFICIAL SOURCE:
# Ministerio de Ciencia, Innovación y Universidades
# QEDU — Qué Estudiar y Dónde en la Universidad
#
# OFFICIAL ENDPOINT:
# https://www.ciencia.gob.es/home/qedu/main/zona02/0
#
# EXPLICIT QEDU LEVELS:
# GRADO
# GRADOD
# MASTER
# MASTERD
# DOCTOR
#
# HARD GATES:
# - EXACTLY ONE HTTP POST
# - action=tarjeta ONLY
# - offset=0 ONLY
# - explicit QEDU levels ONLY
# - ambitos="" (no invented field filter)
# - ZERO pagination
# - ZERO follow-up requests
# - ZERO detail requests
# - ZERO semantic normalization
# - ZERO programme deduplication
# - ZERO provider inference
# - ZERO study-language inference
# - idiomaextranjero preserved AS SOURCE FLAG ONLY
# - codTitula preserved; uniqueness NOT assumed
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://www.ciencia.gob.es/"
    "home/qedu/main/zona02/0"
)

LEVELS = [
    "GRADO",
    "GRADOD",
    "MASTER",
    "MASTERD",
    "DOCTOR",
]

NIVELES_POST = ",".join(
    f"'{value}'"
    for value in LEVELS
)

RAW_PATH = Path(
    "scripts/data/v5-raw/"
    "spain-qedu-v5193.json"
)

STAGING_PATH = Path(
    "scripts/data/v5-staging/"
    "spain-qedu-programmes-v5193.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5193-spain-qedu-national-collection.json"
)

MAX_BYTES = 100_000_000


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
        # A redirect would generate an extra request.
        return None


def sha256_bytes(data):
    return hashlib.sha256(
        data
    ).hexdigest()


def main():
    print(
        "V5.193 — SPAIN QEDU NATIONAL COLLECTION"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print(
        "Human gate: "
        "SPAIN QEDU SOURCE APPROVED FOR COLLECTION"
    )
    print()
    print("REQUEST:")
    print("  action:   tarjeta")
    print("  offset:   0")
    print("  consulta: ''")
    print(
        f"  niveles:  {NIVELES_POST!r}"
    )
    print("  ambitos:  ''")
    print()
    print("HARD GATE:")
    print("  HTTP POSTs:              1")
    print("  pagination:              0")
    print("  follow-up requests:      0")
    print("  detail requests:         0")
    print("  semantic normalization:  0")
    print("  programme deduplication: 0")
    print("  provider inference:      0")
    print("  language inference:      0")
    print()

    RAW_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    STAGING_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    form = {
        "action": "tarjeta",
        "offset": "0",
        "consulta": "",
        "niveles": NIVELES_POST,
        "ambitos": "",
    }

    encoded = urllib.parse.urlencode(
        form
    ).encode("utf-8")

    request = urllib.request.Request(
        URL,
        data=encoded,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Collection"
            ),
            "Accept": (
                "application/json,"
                "text/plain,*/*"
            ),
            "Content-Type": (
                "application/x-www-form-urlencoded; "
                "charset=UTF-8"
            ),
            "X-Requested-With": (
                "XMLHttpRequest"
            ),
            "Referer": (
                "https://www.ciencia.gob.es/qedu/"
            ),
        },
        method="POST",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    http_status = None
    content_type = None
    raw = b""
    error = None

    # ========================================================
    # THE ONE AND ONLY NETWORK REQUEST
    # ========================================================

    try:
        with opener.open(
            request,
            timeout=180,
        ) as response:
            http_status = response.status
            content_type = response.headers.get(
                "Content-Type"
            )

            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        http_status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )

        try:
            raw = exc.read(
                MAX_BYTES + 1
            )
        except Exception:
            raw = b""

        error = f"HTTPError: {exc}"

    except Exception as exc:
        error = (
            f"{type(exc).__name__}: {exc}"
        )

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: response exceeded hard "
            f"{MAX_BYTES} byte safety limit."
        )
        return 1

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")

    if http_status != 200:
        print(
            "COLLECTION FAILED: "
            "non-200 response."
        )
        return 1

    try:
        payload = json.loads(
            raw.decode("utf-8")
        )
    except Exception as exc:
        print(
            "COLLECTION FAILED: invalid JSON: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if not isinstance(payload, list):
        print(
            "COLLECTION FAILED: "
            "top-level JSON is not an array."
        )
        return 1

    if not payload:
        print(
            "COLLECTION FAILED: "
            "official response is empty."
        )
        return 1

    if any(
        not isinstance(item, dict)
        for item in payload
    ):
        print(
            "COLLECTION FAILED: "
            "non-object rows found."
        )
        return 1

    # ========================================================
    # RAW OFFICIAL SNAPSHOT
    # ========================================================

    RAW_PATH.write_bytes(raw)

    raw_sha256 = sha256_bytes(
        raw
    )

    # ========================================================
    # STRUCTURAL AUDIT ONLY
    # ========================================================

    field_counts = {}

    for row in payload:
        for key in row.keys():
            field_counts[key] = (
                field_counts.get(key, 0)
                + 1
            )

    field_counts = dict(
        sorted(
            field_counts.items(),
            key=lambda item: (
                -item[1],
                item[0],
            ),
        )
    )

    # --------------------------------------------------------
    # Explicit level values only
    # --------------------------------------------------------

    level_counts = {}

    for row in payload:
        value = row.get("nivel")

        key = (
            str(value)
            if value is not None
            else "__NULL__"
        )

        level_counts[key] = (
            level_counts.get(key, 0)
            + 1
        )

    level_counts = dict(
        sorted(
            level_counts.items()
        )
    )

    unexpected_levels = sorted(
        value
        for value in level_counts
        if (
            value != "__NULL__"
            and value not in LEVELS
        )
    )

    missing_level = sum(
        not row.get("nivel")
        for row in payload
    )

    # --------------------------------------------------------
    # Core explicit fields
    # --------------------------------------------------------

    missing_cod_titula = sum(
        not row.get("codTitula")
        for row in payload
    )

    missing_title = sum(
        not row.get("titulacion")
        for row in payload
    )

    missing_university = sum(
        not row.get(
            "nombreUniversidad"
        )
        for row in payload
    )

    missing_university_code = sum(
        not row.get("codUniv")
        for row in payload
    )

    missing_centre = sum(
        not row.get("nombreCentro")
        for row in payload
    )

    missing_centre_code = sum(
        not row.get("codCentro")
        for row in payload
    )

    # --------------------------------------------------------
    # codTitula audit
    #
    # IMPORTANT:
    # repeated codes are NOT treated as duplicates.
    # --------------------------------------------------------

    cod_titula_counts = {}

    for row in payload:
        code = row.get("codTitula")

        if not code:
            continue

        cod_titula_counts[code] = (
            cod_titula_counts.get(code, 0)
            + 1
        )

    repeated_cod_titula = {
        code: count
        for code, count
        in cod_titula_counts.items()
        if count > 1
    }

    # --------------------------------------------------------
    # Offering-like structural signature
    #
    # AUDIT ONLY:
    # codTitula + codUniv + codCentro
    #
    # No rows are deduplicated.
    # --------------------------------------------------------

    structural_keys = []

    for row in payload:
        structural_keys.append(
            (
                row.get("codTitula"),
                row.get("codUniv"),
                row.get("codCentro"),
                row.get("nivel"),
            )
        )

    duplicate_structural_rows = (
        len(structural_keys)
        - len(set(structural_keys))
    )

    # --------------------------------------------------------
    # Universities / centres
    # --------------------------------------------------------

    universities = {
        (
            row.get("codUniv"),
            row.get("nombreUniversidad"),
        )
        for row in payload
        if (
            row.get("codUniv")
            or row.get(
                "nombreUniversidad"
            )
        )
    }

    centres = {
        (
            row.get("codCentro"),
            row.get("nombreCentro"),
        )
        for row in payload
        if (
            row.get("codCentro")
            or row.get(
                "nombreCentro"
            )
        )
    }

    # --------------------------------------------------------
    # Language flag audit
    #
    # idiomaextranjero IS NOT normalized into study language.
    # --------------------------------------------------------

    foreign_language_flag_counts = {}

    for row in payload:
        value = row.get(
            "idiomaextranjero"
        )

        key = (
            str(value)
            if value is not None
            else "__NULL__"
        )

        foreign_language_flag_counts[key] = (
            foreign_language_flag_counts.get(
                key,
                0,
            )
            + 1
        )

    foreign_language_flag_counts = dict(
        sorted(
            foreign_language_flag_counts.items()
        )
    )

    # --------------------------------------------------------
    # Staging:
    # preserve each QEDU row exactly.
    #
    # This is NOT semantic normalization.
    # --------------------------------------------------------

    staging = {
        "version": "V5.193",
        "country": "Spain",
        "countryCode": "ES",
        "status": (
            "STAGING_NOT_NORMALIZED"
        ),

        "source": {
            "name": "QEDU",
            "publisher": (
                "Ministerio de Ciencia, "
                "Innovación y Universidades"
            ),
            "url": (
                "https://www.ciencia.gob.es/qedu/"
            ),
            "dataEndpoint": URL,
            "request": {
                "action": "tarjeta",
                "offset": "0",
                "consulta": "",
                "niveles": NIVELES_POST,
                "ambitos": "",
            },
            "rawSha256": raw_sha256,
        },

        "collection": {
            "humanSourceApproval": True,
            "networkRequests": 1,
            "pagination": 0,
            "detailRequests": 0,
            "recordCount": len(payload),
        },

        "normalization": {
            "performed": False,
            "programmeDeduplication": False,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "codTitulaUniquenessAssumed": False,
        },

        "records": payload,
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

    # ========================================================
    # COLLECTION GATE
    # ========================================================

    collection_pass = (
        len(payload) > 3962
        and missing_cod_titula == 0
        and missing_title == 0
        and missing_level == 0
        and missing_university == 0
        and missing_university_code == 0
        and missing_centre == 0
        and missing_centre_code == 0
        and not unexpected_levels
    )

    status = (
        "SPAIN_QEDU_NATIONAL_COLLECTION_PASS"
        if collection_pass
        else
        "SPAIN_QEDU_NATIONAL_COLLECTION_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.193",
        "country": "Spain",
        "countryCode": "ES",
        "status": status,
        "collectionPass": collection_pass,

        "source": {
            "name": "QEDU",
            "endpoint": URL,
            "httpStatus": http_status,
            "contentType": content_type,
            "bytes": len(raw),
            "sha256": raw_sha256,
        },

        "request": {
            "action": "tarjeta",
            "offset": 0,
            "consulta": "",
            "levels": LEVELS,
            "nivelesPost": (
                NIVELES_POST
            ),
            "ambitos": "",
        },

        "counts": {
            "records": len(payload),
            "levels": level_counts,
            "uniqueCodTitula": len(
                cod_titula_counts
            ),
            "repeatedCodTitulaCodes": len(
                repeated_cod_titula
            ),
            "uniqueUniversityPairs": len(
                universities
            ),
            "uniqueCentrePairs": len(
                centres
            ),
            "duplicateStructuralRows": (
                duplicate_structural_rows
            ),
        },

        "missing": {
            "codTitula": (
                missing_cod_titula
            ),
            "titulacion": missing_title,
            "nivel": missing_level,
            "nombreUniversidad": (
                missing_university
            ),
            "codUniv": (
                missing_university_code
            ),
            "nombreCentro": (
                missing_centre
            ),
            "codCentro": (
                missing_centre_code
            ),
        },

        "unexpectedLevels": (
            unexpected_levels
        ),

        "foreignLanguageFlag": {
            "field": (
                "idiomaextranjero"
            ),
            "values": (
                foreign_language_flag_counts
            ),
            "normalizedAsStudyLanguage": False,
            "studyLanguageInference": False,
        },

        "fieldPresence": (
            field_counts
        ),

        "outputs": {
            "raw": str(RAW_PATH),
            "staging": str(
                STAGING_PATH
            ),
        },

        "constraints": {
            "networkRequests": 1,
            "pagination": 0,
            "followupRequests": 0,
            "detailRequests": 0,
            "semanticNormalization": False,
            "programmeDeduplication": False,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
        },

        "collectedAtUtc": (
            datetime.now(
                timezone.utc
            ).isoformat()
        ),
    }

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
    print("COLLECTION")
    print("-" * 78)
    print(
        f"Records: {len(payload)}"
    )
    print(
        f"Raw SHA256: {raw_sha256}"
    )
    print(
        "Unique codTitula: "
        f"{len(cod_titula_counts)}"
    )
    print(
        "Repeated codTitula codes: "
        f"{len(repeated_cod_titula)}"
    )
    print(
        "Unique university pairs: "
        f"{len(universities)}"
    )
    print(
        "Unique centre pairs: "
        f"{len(centres)}"
    )
    print(
        "Duplicate structural rows "
        "(code+university+centre+level): "
        f"{duplicate_structural_rows}"
    )

    print()
    print("LEVELS")
    print("-" * 78)

    for value, count in (
        level_counts.items()
    ):
        print(
            f"{value}: {count}"
        )

    if unexpected_levels:
        print(
            "Unexpected explicit levels: "
            + ", ".join(
                unexpected_levels
            )
        )
    else:
        print(
            "Unexpected explicit levels: 0"
        )

    print()
    print("CORE QA")
    print("-" * 78)
    print(
        "Missing codTitula: "
        f"{missing_cod_titula}"
    )
    print(
        "Missing titulacion: "
        f"{missing_title}"
    )
    print(
        "Missing nivel: "
        f"{missing_level}"
    )
    print(
        "Missing nombreUniversidad: "
        f"{missing_university}"
    )
    print(
        "Missing codUniv: "
        f"{missing_university_code}"
    )
    print(
        "Missing nombreCentro: "
        f"{missing_centre}"
    )
    print(
        "Missing codCentro: "
        f"{missing_centre_code}"
    )

    print()
    print("IDIOMAEXTRANJERO")
    print("-" * 78)

    for value, count in (
        foreign_language_flag_counts.items()
    ):
        print(
            f"{value}: {count}"
        )

    print(
        "Converted to study language: NO"
    )
    print(
        "Study language inferred: NO"
    )

    print()
    print(
        f"Collection pass: "
        f"{collection_pass}"
    )
    print(f"Status: {status}")
    print(f"Raw: {RAW_PATH}")
    print(
        f"Staging: {STAGING_PATH}"
    )
    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print("NO pagination performed.")
    print("NO detail request performed.")
    print("NO programme deduplication performed.")
    print("NO provider inferred.")
    print("NO study language inferred.")
    print("NO frozen country touched.")

    return 0 if collection_pass else 1


if __name__ == "__main__":
    sys.exit(main())
