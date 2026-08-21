#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

# ============================================================
# V5.197 — SPAIN FINAL QUALITY GATE
#
# INPUTS:
# - V5.193 official QEDU raw
# - V5.196 normalized Spain dataset
#
# PURPOSE:
# Final local integrity audit before match-ready / freeze.
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO normalized modification
# - ZERO programme merge
# - ZERO offering deduplication
# - ZERO provider inference
# - ZERO study-language inference
# - ZERO canonical-name invention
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

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "spain-programmes-v5196.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5197-spain-final-quality-gate.json"
)

EXPECTED_LEVEL_COUNTS = {
    "DOCTOR": 1679,
    "GRADO": 3962,
    "GRADOD": 1524,
    "MASTER": 5354,
    "MASTERD": 207,
}


def fail(message):
    print(f"FAIL: {message}")
    return 1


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


def main():
    print(
        "V5.197 — SPAIN FINAL QUALITY GATE"
    )
    print("=" * 78)
    print(f"Raw:        {RAW_PATH}")
    print(f"Normalized: {NORMALIZED_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:          0")
    print("  source modification:       0")
    print("  normalized modification:   0")
    print("  programme merge:           0")
    print("  offering deduplication:    0")
    print("  provider inference:        0")
    print("  study-language inference:  0")
    print("  canonical-name invention:  0")
    print()

    try:
        raw = load_json(
            RAW_PATH
        )
        normalized = load_json(
            NORMALIZED_PATH
        )
    except Exception as exc:
        return fail(
            f"{type(exc).__name__}: {exc}"
        )

    if not isinstance(raw, list):
        return fail(
            "raw top-level is not an array"
        )

    programmes = normalized.get(
        "programmes"
    )
    offerings = normalized.get(
        "offerings"
    )

    if not isinstance(programmes, list):
        return fail(
            "normalized programmes missing"
        )

    if not isinstance(offerings, list):
        return fail(
            "normalized offerings missing"
        )

    # ========================================================
    # 1. RAW IDENTITY
    # ========================================================

    raw_by_code = defaultdict(list)

    for row in raw:
        raw_by_code[
            row.get("codTitula")
        ].append(row)

    raw_codes = set(
        raw_by_code.keys()
    )

    programme_ids = [
        item.get("programmeId")
        for item in programmes
    ]

    programme_id_set = set(
        programme_ids
    )

    missing_programme_ids = sorted(
        raw_codes - programme_id_set
    )

    unexpected_programme_ids = sorted(
        programme_id_set - raw_codes
    )

    duplicate_programme_ids = (
        len(programme_ids)
        - len(programme_id_set)
    )

    # ========================================================
    # 2. RAW NAME / LEVEL STRUCTURE
    # ========================================================

    raw_name_conflicts = {}
    raw_level_conflicts = {}

    for code, rows in raw_by_code.items():
        names = {
            row.get("titulacion")
            for row in rows
        }

        levels = {
            row.get("nivel")
            for row in rows
        }

        if len(names) > 1:
            raw_name_conflicts[
                code
            ] = names

        if len(levels) > 1:
            raw_level_conflicts[
                code
            ] = levels

    # ========================================================
    # 3. PROGRAMME PRESERVATION
    # ========================================================

    programme_name_mismatches = []
    programme_level_mismatches = []
    source_name_mismatches = []
    ambiguous_name_policy_mismatches = []

    programme_by_id = {
        item.get("programmeId"): item
        for item in programmes
    }

    for code, rows in raw_by_code.items():
        programme = programme_by_id.get(
            code
        )

        if programme is None:
            continue

        raw_names = []

        seen_names = set()

        for row in rows:
            name = row.get("titulacion")

            if name not in seen_names:
                seen_names.add(name)
                raw_names.append(name)

        raw_levels = {
            row.get("nivel")
            for row in rows
        }

        normalized_names = programme.get(
            "sourceNames"
        )

        if normalized_names != raw_names:
            source_name_mismatches.append(
                code
            )

        if len(raw_levels) != 1:
            programme_level_mismatches.append(
                code
            )
        else:
            raw_level = next(
                iter(raw_levels)
            )

            if (
                programme.get(
                    "studyLevel"
                )
                != raw_level
            ):
                programme_level_mismatches.append(
                    code
                )

        if len(raw_names) == 1:
            if (
                programme.get("name")
                != raw_names[0]
            ):
                programme_name_mismatches.append(
                    code
                )

            if (
                programme.get(
                    "nameStatus"
                )
                != "UNAMBIGUOUS_SOURCE_NAME"
            ):
                ambiguous_name_policy_mismatches.append(
                    code
                )

        else:
            if programme.get("name") is not None:
                programme_name_mismatches.append(
                    code
                )

            if (
                programme.get(
                    "nameStatus"
                )
                != "MULTIPLE_SOURCE_NAMES"
            ):
                ambiguous_name_policy_mismatches.append(
                    code
                )

    # ========================================================
    # 4. OFFERING PRESERVATION
    # ========================================================

    raw_signatures = [
        (
            row.get("codTitula"),
            row.get("codUniv"),
            row.get("codCentro"),
            row.get("nivel"),
        )
        for row in raw
    ]

    normalized_signatures = [
        (
            item.get("programmeId"),
            item.get("providerCode"),
            item.get("centreCode"),
            item.get("studyLevel"),
        )
        for item in offerings
    ]

    duplicate_raw_signatures = (
        len(raw_signatures)
        - len(set(raw_signatures))
    )

    duplicate_normalized_signatures = (
        len(normalized_signatures)
        - len(set(normalized_signatures))
    )

    missing_offerings = sorted(
        set(raw_signatures)
        - set(normalized_signatures)
    )

    unexpected_offerings = sorted(
        set(normalized_signatures)
        - set(raw_signatures)
    )

    # ========================================================
    # 5. FIELD-BY-FIELD OFFERING INTEGRITY
    # ========================================================

    raw_by_signature = {
        (
            row.get("codTitula"),
            row.get("codUniv"),
            row.get("codCentro"),
            row.get("nivel"),
        ): row
        for row in raw
    }

    offering_field_mismatches = []

    for item in offerings:
        signature = (
            item.get("programmeId"),
            item.get("providerCode"),
            item.get("centreCode"),
            item.get("studyLevel"),
        )

        source = raw_by_signature.get(
            signature
        )

        if source is None:
            continue

        expected = {
            "sourceProgrammeName": (
                source.get("titulacion")
            ),
            "providerName": (
                source.get(
                    "nombreUniversidad"
                )
            ),
            "centreName": (
                source.get(
                    "nombreCentro"
                )
            ),
            "providerType": (
                source.get(
                    "tipoUniversidad"
                )
            ),
            "centreType": (
                source.get(
                    "tipoCentro"
                )
            ),
            "autonomousRegion": (
                source.get("ccaa")
            ),
            "province": (
                source.get("provincia")
            ),
            "provinceCode": (
                source.get("codProvi")
            ),
            "modality": (
                source.get("modalidad")
            ),
            "foreignLanguageFlag": (
                source.get(
                    "idiomaextranjero"
                )
            ),
            "academicYear": (
                source.get("anio")
            ),
            "cutoffGrade": (
                source.get("notaCorte")
            ),
            "cutoffGradeFilter": (
                source.get(
                    "notaCorteFiltro"
                )
            ),
            "universityTypeFilter": (
                source.get(
                    "tipoUniversidadFiltro"
                )
            ),
        }

        mismatched_fields = []

        for key, expected_value in (
            expected.items()
        ):
            if (
                item.get(key)
                != expected_value
            ):
                mismatched_fields.append(
                    key
                )

        if item.get(
            "studyLanguage"
        ) is not None:
            mismatched_fields.append(
                "studyLanguage"
            )

        if mismatched_fields:
            offering_field_mismatches.append(
                {
                    "signature": signature,
                    "fields": mismatched_fields,
                }
            )

    # ========================================================
    # 6. LEVEL COUNTS
    # ========================================================

    raw_level_counts = Counter(
        row.get("nivel")
        for row in raw
    )

    normalized_level_counts = Counter(
        item.get("studyLevel")
        for item in offerings
    )

    # ========================================================
    # 7. MULTI-UNIVERSITY / MULTI-CENTRE
    # ========================================================

    raw_multi_university = 0
    raw_multi_centre = 0

    for code, rows in raw_by_code.items():
        universities = {
            (
                row.get("codUniv"),
                row.get(
                    "nombreUniversidad"
                ),
            )
            for row in rows
        }

        centres = {
            (
                row.get("codCentro"),
                row.get(
                    "nombreCentro"
                ),
            )
            for row in rows
        }

        if len(universities) > 1:
            raw_multi_university += 1

        if len(centres) > 1:
            raw_multi_centre += 1

    normalized_multi_university = sum(
        1
        for item in programmes
        if (
            item.get(
                "universityCount"
            )
            or 0
        ) > 1
    )

    normalized_multi_centre = sum(
        1
        for item in programmes
        if (
            item.get(
                "centreCount"
            )
            or 0
        ) > 1
    )

    # ========================================================
    # 8. DOUBLE-DEGREE PRESERVATION
    # ========================================================

    raw_double_degree_rows = sum(
        1
        for row in raw
        if row.get("nivel")
        in {
            "GRADOD",
            "MASTERD",
        }
    )

    normalized_double_degree_rows = sum(
        1
        for item in offerings
        if item.get("studyLevel")
        in {
            "GRADOD",
            "MASTERD",
        }
    )

    # ========================================================
    # 9. LANGUAGE SAFETY
    # ========================================================

    study_language_populated = sum(
        1
        for item in offerings
        if item.get(
            "studyLanguage"
        ) is not None
    )

    foreign_language_flag_counts_raw = Counter(
        str(
            row.get(
                "idiomaextranjero"
            )
        )
        for row in raw
    )

    foreign_language_flag_counts_normalized = Counter(
        str(
            item.get(
                "foreignLanguageFlag"
            )
        )
        for item in offerings
    )

    # ========================================================
    # 10. FINAL CHECKS
    # ========================================================

    checks = {
        "raw_rows_12726": (
            len(raw) == 12726
        ),

        "programmes_10402": (
            len(programmes) == 10402
        ),

        "programme_ids_unique": (
            duplicate_programme_ids == 0
        ),

        "same_programme_id_set": (
            not missing_programme_ids
            and not unexpected_programme_ids
        ),

        "raw_name_conflicts_16": (
            len(raw_name_conflicts) == 16
        ),

        "raw_level_conflicts_0": (
            len(raw_level_conflicts) == 0
        ),

        "source_name_mismatches_0": (
            len(source_name_mismatches) == 0
        ),

        "programme_name_mismatches_0": (
            len(programme_name_mismatches) == 0
        ),

        "programme_level_mismatches_0": (
            len(programme_level_mismatches) == 0
        ),

        "ambiguous_name_policy_mismatches_0": (
            len(
                ambiguous_name_policy_mismatches
            )
            == 0
        ),

        "offerings_12726": (
            len(offerings) == 12726
        ),

        "raw_duplicate_structural_rows_0": (
            duplicate_raw_signatures == 0
        ),

        "normalized_duplicate_offerings_0": (
            duplicate_normalized_signatures == 0
        ),

        "missing_offerings_0": (
            len(missing_offerings) == 0
        ),

        "unexpected_offerings_0": (
            len(unexpected_offerings) == 0
        ),

        "offering_field_mismatches_0": (
            len(
                offering_field_mismatches
            )
            == 0
        ),

        "level_counts_preserved": (
            dict(raw_level_counts)
            == dict(
                normalized_level_counts
            )
            == EXPECTED_LEVEL_COUNTS
        ),

        "multi_university_547": (
            raw_multi_university == 547
            and
            normalized_multi_university == 547
        ),

        "multi_centre_1439": (
            raw_multi_centre == 1439
            and
            normalized_multi_centre == 1439
        ),

        "double_degree_rows_1731": (
            raw_double_degree_rows == 1731
            and
            normalized_double_degree_rows
            == 1731
        ),

        "study_languages_populated_0": (
            study_language_populated == 0
        ),

        "foreign_language_flags_preserved": (
            foreign_language_flag_counts_raw
            ==
            foreign_language_flag_counts_normalized
        ),
    }

    failed_checks = [
        key
        for key, value in checks.items()
        if not value
    ]

    quality_pass = (
        len(failed_checks) == 0
    )

    status = (
        "SPAIN_FINAL_QUALITY_PASS"
        if quality_pass
        else
        "SPAIN_FINAL_QUALITY_FAIL"
    )

    report = {
        "version": "V5.197",
        "country": "Spain",
        "countryCode": "ES",

        "status": status,
        "qualityPass": quality_pass,

        "checks": checks,
        "failedChecks": failed_checks,

        "counts": {
            "rawRows": len(raw),
            "programmes": len(
                programmes
            ),
            "offerings": len(
                offerings
            ),
            "nameConflictProgrammes": len(
                raw_name_conflicts
            ),
            "multiUniversityProgrammes": (
                raw_multi_university
            ),
            "multiCentreProgrammes": (
                raw_multi_centre
            ),
            "doubleDegreeOfferings": (
                raw_double_degree_rows
            ),
            "studyLanguagesPopulated": (
                study_language_populated
            ),
        },

        "levels": {
            "raw": dict(
                sorted(
                    raw_level_counts.items()
                )
            ),
            "normalized": dict(
                sorted(
                    normalized_level_counts.items()
                )
            ),
        },

        "identity": {
            "missingProgrammeIds": (
                missing_programme_ids
            ),
            "unexpectedProgrammeIds": (
                unexpected_programme_ids
            ),
            "duplicateProgrammeIds": (
                duplicate_programme_ids
            ),
        },

        "programmeIntegrity": {
            "sourceNameMismatches": (
                source_name_mismatches
            ),
            "programmeNameMismatches": (
                programme_name_mismatches
            ),
            "programmeLevelMismatches": (
                programme_level_mismatches
            ),
            "ambiguousNamePolicyMismatches": (
                ambiguous_name_policy_mismatches
            ),
        },

        "offeringIntegrity": {
            "duplicateRawSignatures": (
                duplicate_raw_signatures
            ),
            "duplicateNormalizedSignatures": (
                duplicate_normalized_signatures
            ),
            "missingOfferings": (
                missing_offerings
            ),
            "unexpectedOfferings": (
                unexpected_offerings
            ),
            "fieldMismatches": (
                offering_field_mismatches
            ),
        },

        "language": {
            "studyLanguagesPopulated": (
                study_language_populated
            ),
            "foreignLanguageFlagRaw": dict(
                sorted(
                    foreign_language_flag_counts_raw.items()
                )
            ),
            "foreignLanguageFlagNormalized": dict(
                sorted(
                    foreign_language_flag_counts_normalized.items()
                )
            ),
            "studyLanguageInference": False,
        },

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "normalizedModified": False,
            "programmeMerge": False,
            "offeringDeduplication": False,
            "providerInference": False,
            "studyLanguageInference": False,
            "canonicalNameInvention": False,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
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
        )
        + "\n",
        encoding="utf-8",
    )

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print("IDENTITY")
    print("-" * 78)
    print(
        f"Raw rows: {len(raw)}"
    )
    print(
        f"Programmes: {len(programmes)}"
    )
    print(
        "Missing programme IDs: "
        f"{len(missing_programme_ids)}"
    )
    print(
        "Unexpected programme IDs: "
        f"{len(unexpected_programme_ids)}"
    )
    print(
        "Duplicate programme IDs: "
        f"{duplicate_programme_ids}"
    )

    print()
    print("PROGRAMME INTEGRITY")
    print("-" * 78)
    print(
        "Source-name mismatches: "
        f"{len(source_name_mismatches)}"
    )
    print(
        "Programme-name mismatches: "
        f"{len(programme_name_mismatches)}"
    )
    print(
        "Programme-level mismatches: "
        f"{len(programme_level_mismatches)}"
    )
    print(
        "Ambiguous-name policy mismatches: "
        f"{len(ambiguous_name_policy_mismatches)}"
    )

    print()
    print("OFFERING INTEGRITY")
    print("-" * 78)
    print(
        f"Offerings: {len(offerings)}"
    )
    print(
        "Raw duplicate structural rows: "
        f"{duplicate_raw_signatures}"
    )
    print(
        "Normalized duplicate offerings: "
        f"{duplicate_normalized_signatures}"
    )
    print(
        "Missing offerings: "
        f"{len(missing_offerings)}"
    )
    print(
        "Unexpected offerings: "
        f"{len(unexpected_offerings)}"
    )
    print(
        "Offering field mismatches: "
        f"{len(offering_field_mismatches)}"
    )

    print()
    print("LEVELS")
    print("-" * 78)

    for level in (
        "DOCTOR",
        "GRADO",
        "GRADOD",
        "MASTER",
        "MASTERD",
    ):
        print(
            f"{level}: "
            f"raw={raw_level_counts.get(level, 0)} | "
            f"normalized="
            f"{normalized_level_counts.get(level, 0)}"
        )

    print()
    print("MULTI-PROVIDER / MULTI-CENTRE")
    print("-" * 78)
    print(
        "Multi-university programmes: "
        f"raw={raw_multi_university} | "
        f"normalized={normalized_multi_university}"
    )
    print(
        "Multi-centre programmes: "
        f"raw={raw_multi_centre} | "
        f"normalized={normalized_multi_centre}"
    )
    print(
        "Double-degree offerings: "
        f"raw={raw_double_degree_rows} | "
        f"normalized={normalized_double_degree_rows}"
    )

    print()
    print("LANGUAGE SAFETY")
    print("-" * 78)
    print(
        "Study languages populated: "
        f"{study_language_populated}"
    )
    print(
        "Foreign-language flags preserved: "
        f"{foreign_language_flag_counts_raw == foreign_language_flag_counts_normalized}"
    )
    print(
        "Study-language inference: FORBIDDEN"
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
        f"Failed checks: {len(failed_checks)}"
    )
    print(
        f"Quality pass: {quality_pass}"
    )
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO DATASET MODIFIED.")
    print("NO PROVIDER INFERRED.")
    print("NO STUDY LANGUAGE INFERRED.")
    print("NO FROZEN COUNTRY TOUCHED.")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
