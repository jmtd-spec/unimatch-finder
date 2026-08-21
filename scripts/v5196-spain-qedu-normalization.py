#!/usr/bin/env python3

import json
import sys
from collections import defaultdict
from pathlib import Path

# ============================================================
# V5.196 — SPAIN QEDU NORMALIZATION
#
# PRECONDITIONS:
# V5.193 = SPAIN_QEDU_NATIONAL_COLLECTION_PASS
# V5.194 = SPAIN_QEDU_PRE_NORMALIZATION_AUDIT_PASS
# V5.195 = SPAIN_QEDU_NAME_CONFLICT_AUDIT_PASS
#
# POLICY:
# - canonical programme identity = codTitula
# - one programme object per codTitula
# - ALL 12,726 explicit source rows preserved as offerings
# - offering identity =
#   codTitula + codUniv + codCentro + nivel
# - no offering deduplication
# - no programme identity split
# - no arbitrary canonical-name selection
# - conflicting programme names preserved in sourceNames
# - ambiguous programme name => name = null
# - explicit nivel preserved exactly
# - GRADOD / MASTERD preserved exactly
# - idiomaextranjero preserved as source metadata only
# - NO study-language inference
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO provider inference
# - ZERO study-language inference
# - ZERO programme identity inference
# - ZERO offering deduplication
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

RAW_PATH = Path(
    "scripts/data/v5-raw/"
    "spain-qedu-v5193.json"
)

AUDIT_194_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5194-spain-qedu-pre-normalization-audit.json"
)

AUDIT_195_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5195-spain-qedu-name-conflict-audit.json"
)

OUT_PATH = Path(
    "scripts/data/v5-normalized/"
    "spain-programmes-v5196.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5196-spain-qedu-normalization-report.json"
)


EXPECTED_LEVELS = {
    "DOCTOR",
    "GRADO",
    "GRADOD",
    "MASTER",
    "MASTERD",
}


def load_json(path):
    if not path.exists():
        raise RuntimeError(
            f"missing required file: {path}"
        )

    return json.loads(
        path.read_text(
            encoding="utf-8"
        )
    )


def unique_preserve(values):
    result = []
    seen = set()

    for value in values:
        if value in seen:
            continue

        seen.add(value)
        result.append(value)

    return result


def main():
    print(
        "V5.196 — SPAIN QEDU NORMALIZATION"
    )
    print("=" * 78)
    print(f"Input: {RAW_PATH}")
    print()
    print("NORMALIZATION RULES:")
    print("  programme identity:       codTitula")
    print("  offering identity:        codTitula+codUniv+codCentro+nivel")
    print("  programme deduplication:  BY EXPLICIT codTitula ONLY")
    print("  offering deduplication:   FORBIDDEN")
    print("  canonical-name invention: FORBIDDEN")
    print("  provider inference:       FORBIDDEN")
    print("  study-language inference: FORBIDDEN")
    print("  GRADOD / MASTERD:         PRESERVED")
    print()

    try:
        rows = load_json(RAW_PATH)
        audit_194 = load_json(
            AUDIT_194_PATH
        )
        audit_195 = load_json(
            AUDIT_195_PATH
        )
    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if not isinstance(rows, list):
        print(
            "FAIL: raw input is not an array."
        )
        return 1

    if (
        audit_194.get("status")
        != "SPAIN_QEDU_PRE_NORMALIZATION_AUDIT_PASS"
    ):
        print(
            "FAIL: V5.194 pass not confirmed."
        )
        return 1

    if (
        audit_195.get("status")
        != "SPAIN_QEDU_NAME_CONFLICT_AUDIT_PASS"
    ):
        print(
            "FAIL: V5.195 pass not confirmed."
        )
        return 1

    # --------------------------------------------------------
    # Group explicit source rows by national title code.
    # --------------------------------------------------------

    by_code = defaultdict(list)

    for row in rows:
        code = row.get("codTitula")

        if code is None:
            print(
                "FAIL: missing codTitula."
            )
            return 1

        by_code[code].append(row)

    programmes = []
    offerings = []

    ambiguous_name_programmes = 0
    multi_university_programmes = 0
    multi_centre_programmes = 0

    # --------------------------------------------------------
    # Programmes
    # --------------------------------------------------------

    for code, group in sorted(
        by_code.items(),
        key=lambda item: str(item[0]),
    ):
        names = unique_preserve([
            row.get("titulacion")
            for row in group
        ])

        levels = unique_preserve([
            row.get("nivel")
            for row in group
        ])

        if len(levels) != 1:
            print(
                "FAIL: multiple levels for "
                f"codTitula={code!r}: {levels}"
            )
            return 1

        level = levels[0]

        if level not in EXPECTED_LEVELS:
            print(
                "FAIL: unexpected level "
                f"{level!r}"
            )
            return 1

        university_keys = {
            (
                row.get("codUniv"),
                row.get(
                    "nombreUniversidad"
                ),
            )
            for row in group
        }

        centre_keys = {
            (
                row.get("codCentro"),
                row.get(
                    "nombreCentro"
                ),
            )
            for row in group
        }

        if len(university_keys) > 1:
            multi_university_programmes += 1

        if len(centre_keys) > 1:
            multi_centre_programmes += 1

        if len(names) == 1:
            canonical_name = names[0]
            name_status = "UNAMBIGUOUS_SOURCE_NAME"
        else:
            canonical_name = None
            name_status = "MULTIPLE_SOURCE_NAMES"
            ambiguous_name_programmes += 1

        programmes.append(
            {
                "programmeId": code,
                "name": canonical_name,
                "sourceNames": names,
                "nameStatus": name_status,
                "studyLevel": level,
                "offeringCount": len(group),
                "universityCount": len(
                    university_keys
                ),
                "centreCount": len(
                    centre_keys
                ),
            }
        )

    # --------------------------------------------------------
    # Offerings
    #
    # One normalized offering for EVERY source row.
    # No deduplication.
    # --------------------------------------------------------

    offering_signatures = set()
    duplicate_offerings = []

    for row in rows:
        signature = (
            row.get("codTitula"),
            row.get("codUniv"),
            row.get("codCentro"),
            row.get("nivel"),
        )

        if signature in offering_signatures:
            duplicate_offerings.append(
                signature
            )

        offering_signatures.add(
            signature
        )

        offerings.append(
            {
                "programmeId": row.get(
                    "codTitula"
                ),

                "sourceProgrammeName": row.get(
                    "titulacion"
                ),

                "studyLevel": row.get(
                    "nivel"
                ),

                "providerCode": row.get(
                    "codUniv"
                ),

                "providerName": row.get(
                    "nombreUniversidad"
                ),

                "centreCode": row.get(
                    "codCentro"
                ),

                "centreName": row.get(
                    "nombreCentro"
                ),

                "providerType": row.get(
                    "tipoUniversidad"
                ),

                "centreType": row.get(
                    "tipoCentro"
                ),

                "autonomousRegion": row.get(
                    "ccaa"
                ),

                "province": row.get(
                    "provincia"
                ),

                "provinceCode": row.get(
                    "codProvi"
                ),

                "modality": row.get(
                    "modalidad"
                ),

                # Explicit source flag preserved verbatim.
                # NOT converted into study language.
                "foreignLanguageFlag": row.get(
                    "idiomaextranjero"
                ),

                "studyLanguage": None,

                "academicYear": row.get(
                    "anio"
                ),

                "cutoffGrade": row.get(
                    "notaCorte"
                ),

                "cutoffGradeFilter": row.get(
                    "notaCorteFiltro"
                ),

                "universityTypeFilter": row.get(
                    "tipoUniversidadFiltro"
                ),
            }
        )

    # --------------------------------------------------------
    # QA
    # --------------------------------------------------------

    programme_ids = [
        item["programmeId"]
        for item in programmes
    ]

    missing_programme_names = sum(
        1
        for item in programmes
        if item["name"] is None
    )

    offering_missing_provider = sum(
        1
        for item in offerings
        if not item["providerName"]
    )

    offering_missing_centre = sum(
        1
        for item in offerings
        if not item["centreName"]
    )

    populated_languages = sum(
        1
        for item in offerings
        if item["studyLanguage"] is not None
    )

    quality_pass = (
        len(programmes) == 10402
        and len(set(programme_ids)) == 10402
        and len(offerings) == 12726
        and len(duplicate_offerings) == 0
        and ambiguous_name_programmes == 16
        and multi_university_programmes == 547
        and multi_centre_programmes == 1439
        and offering_missing_provider == 0
        and offering_missing_centre == 0
        and populated_languages == 0
    )

    output = {
        "country": "Spain",
        "countryCode": "ES",

        "source": {
            "system": "QEDU",
            "authority": (
                "Ministerio de Ciencia, "
                "Innovación y Universidades"
            ),
            "collectionVersion": "V5.193",
        },

        "normalizationVersion": "V5.196",

        "programmeIdentity": {
            "field": "codTitula",
            "sourceExplicit": True,
        },

        "programmes": programmes,
        "offerings": offerings,
    }

    report = {
        "version": "V5.196",
        "country": "Spain",
        "countryCode": "ES",

        "programmeCount": len(
            programmes
        ),

        "offeringCount": len(
            offerings
        ),

        "ambiguousNameProgrammes": (
            ambiguous_name_programmes
        ),

        "multiUniversityProgrammes": (
            multi_university_programmes
        ),

        "multiCentreProgrammes": (
            multi_centre_programmes
        ),

        "duplicateOfferings": len(
            duplicate_offerings
        ),

        "missingOfferingProviders": (
            offering_missing_provider
        ),

        "missingOfferingCentres": (
            offering_missing_centre
        ),

        "studyLanguagesPopulated": (
            populated_languages
        ),

        "qualityPass": quality_pass,

        "status": (
            "SPAIN_QEDU_NORMALIZATION_PASS"
            if quality_pass
            else
            "SPAIN_QEDU_NORMALIZATION_NEEDS_REVIEW"
        ),

        "policy": {
            "programmeIdentity": (
                "codTitula"
            ),
            "programmeIdentitySplit": False,
            "offeringDeduplication": False,
            "canonicalNameInvented": False,
            "multipleSourceNamesPreserved": True,
            "providerInference": False,
            "studyLanguageInference": False,
            "foreignLanguageFlagMappedToLanguage": False,
            "doubleDegreeLevelsPreserved": True,
        },
    }

    if not quality_pass:
        print(
            "FAIL: normalization QA did not pass."
        )
        print(
            json.dumps(
                report,
                ensure_ascii=False,
                indent=2,
            )
        )
        return 1

    OUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT_PATH.write_text(
        json.dumps(
            output,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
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

    print("NORMALIZATION")
    print("-" * 78)
    print(
        f"Programmes: {len(programmes)}"
    )
    print(
        f"Offerings: {len(offerings)}"
    )
    print(
        "Ambiguous-name programmes: "
        f"{ambiguous_name_programmes}"
    )
    print(
        "Multi-university programmes: "
        f"{multi_university_programmes}"
    )
    print(
        "Multi-centre programmes: "
        f"{multi_centre_programmes}"
    )

    print()
    print("QUALITY")
    print("-" * 78)
    print(
        "Duplicate offerings: "
        f"{len(duplicate_offerings)}"
    )
    print(
        "Missing offering providers: "
        f"{offering_missing_provider}"
    )
    print(
        "Missing offering centres: "
        f"{offering_missing_centre}"
    )
    print(
        "Study languages populated: "
        f"{populated_languages}"
    )

    print()
    print("NAME POLICY")
    print("-" * 78)
    print(
        "Single source name => name preserved"
    )
    print(
        "Multiple source names => name=null"
    )
    print(
        "All source name variants preserved: YES"
    )
    print(
        "Canonical name invented: NO"
    )

    print()
    print(f"Quality pass: {quality_pass}")
    print(
        "Status: "
        f"{report['status']}"
    )
    print(f"Normalized: {OUT_PATH}")
    print(f"Report: {REPORT_PATH}")

    print()
    print("NO source dataset modified.")
    print("NO provider inferred.")
    print("NO study language inferred.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
