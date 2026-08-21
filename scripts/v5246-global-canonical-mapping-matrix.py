#!/usr/bin/env python3

import json
import sys
from pathlib import Path


# ============================================================
# V5.246 — GLOBAL CANONICAL MAPPING MATRIX
#
# PURPOSE:
# Build a HUMAN-REVIEW mapping matrix for the 15 frozen
# match-ready datasets.
#
# IMPORTANT:
# - field-name matching creates CANDIDATES only
# - ZERO mapping is automatically approved
# - ZERO semantic equivalence is inferred
# - ZERO source data is modified
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO match-ready modification
# - ZERO normalization
# - ZERO semantic coercion
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO tuition inference
# - ZERO Supabase write
# - ZERO matching modification
# - ZERO App.tsx modification
# ============================================================


REGISTRY_PATH = Path(
    "scripts/data/v5-bulk/frozen-countries.json"
)

AUDIT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5245a-global-match-ready-collection-schema-audit.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246-global-canonical-mapping-matrix.json"
)

EXPECTED_COUNTRIES = 15


# These are candidate field names only.
# Presence DOES NOT mean semantic approval.
CANDIDATE_NAMES = {
    "programme_name": [
        "name",
        "program_name",
        "programme_name",
        "programmeName",
        "programme_name_en",
        "programme_name_local",
        "international_program_name",
        "combinedName",
        "name_en",
        "name_de",
    ],

    "provider_name": [
        "provider",
        "institution",
        "institutionName",
        "university_name",
        "institution_en",
        "institution_local",
        "raw_provider_value_en",
        "raw_provider_value_de",
    ],

    "programme_identity": [
        "programmeId",
        "programme_id",
        "programme_code",
        "course_uuid",
        "course_code",
        "nationalCode",
        "sourceId",
        "source_id",
        "source_identity",
        "sourceIdentity",
        "sourceRecordId",
        "source_record_id",
        "registration_code",
        "registerCode",
        "speciality_id",
    ],

    "degree": [
        "degree",
        "degreeType",
        "degree_type",
        "degree_type_original",
        "degree_award",
        "degree_or_diploma",
        "qualificationGranted",
        "genericDegree",
        "awardedTitles",
        "awardedTitleAbbreviation",
        "academic_degree_en",
        "academic_degree_de",
    ],

    "study_level": [
        "studyLevel",
        "level",
        "levelCode",
        "degree_level",
        "study_level_en",
        "study_level_de",
        "raw_level_name",
        "cycle",
        "hkoLevel",
        "eqf",
        "nlqf",
    ],

    "study_language": [
        "studyLanguage",
        "language",
        "languages",
        "languageRaw",
        "study_language_en",
        "study_language_de",
        "partialLanguages",
    ],

    "field_of_study": [
        "fieldOfStudies",
        "fieldsOfStudies",
        "field_of_study",
        "discipline",
        "academic_area",
        "subjectAreas",
        "scientificAreas",
        "scientificFields",
        "direction_en",
        "direction_de",
        "groupOfStudyField",
        "groupOfStudyFields",
    ],

    "credits": [
        "credits",
        "ects",
        "study_load",
    ],

    "tuition": [
        "tuition",
    ],

    "duration": [
        "durationYears",
        "duration_years",
        "duration_en",
        "duration_de",
    ],

    "location": [
        "location",
        "locations",
        "city",
        "locality",
        "location_en",
        "location_de",
        "province",
        "region",
    ],

    "study_form": [
        "studyForm",
        "studyForms",
        "studySchedule",
        "delivery_mode",
        "deliveryModes",
        "studyType",
        "study_load_unit",
    ],

    "source_url": [
        "sourceDetailUrl",
        "sourceProgrammeUrl",
        "sourceComparisonUrl",
        "source_url",
        "referenceUrl",
        "website",
        "programme_info_url_en",
        "programme_info_url_de",
        "curriculum_url_en",
        "curriculum_url_de",
    ],

    "admission_requirements": [
        "admission_requirements",
        "requirements",
        "work_requirements",
        "access_type",
    ],

    "intake": [
        "intake",
        "first_intake_date",
        "last_intake_date",
        "programme_start_date",
        "programme_end_date",
        "offering_start_date",
        "offering_end_date",
        "admissionsCycle",
    ],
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


def candidate_info(fields, names):
    result = []

    for priority, name in enumerate(names, start=1):
        if name not in fields:
            continue

        stats = fields[name]

        result.append({
            "field": name,
            "candidatePriority": priority,
            "present": stats.get("present"),
            "missing": stats.get("missing"),
            "nonNull": stats.get("nonNull"),
            "null": stats.get("null"),
            "presencePct": stats.get("presencePct"),
            "types": stats.get("types"),
            "status": "CANDIDATE_ONLY",
        })

    return result


def main():
    print(
        "V5.246 — GLOBAL CANONICAL MAPPING MATRIX"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:          0")
    print("  dataset modification:      0")
    print("  normalization:             0")
    print("  semantic coercion:         0")
    print("  automatic mapping approval:0")
    print("  provider inference:        0")
    print("  study-level inference:     0")
    print("  study-language inference:  0")
    print("  tuition inference:         0")
    print("  Supabase writes:           0")
    print()

    try:
        registry = load_json(
            REGISTRY_PATH
        )

        audit = load_json(
            AUDIT_PATH
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        audit.get("status")
        != "GLOBAL_MATCH_READY_COLLECTION_SCHEMA_AUDIT_PASS"
    ):
        print(
            "FAIL: V5.245A pass not confirmed."
        )
        return 1

    audit_countries = {
        item["countryCode"]: item
        for item in audit.get("countries", [])
    }

    matrix = []
    failures = []

    for entry in registry:
        code = entry["countryCode"]
        country = entry["country"]

        audited = audit_countries.get(code)

        if not audited:
            failures.append(
                f"{code}: missing V5.245A audit"
            )
            continue

        fields = audited.get(
            "fields",
            {}
        )

        concepts = {}

        for concept, candidate_names in (
            CANDIDATE_NAMES.items()
        ):
            candidates = candidate_info(
                fields,
                candidate_names,
            )

            concepts[concept] = {
                "candidates": candidates,
                "candidateCount": len(candidates),

                # Deliberately NOT auto-approved.
                "approvedField": None,
                "approvalStatus":
                    "HUMAN_REVIEW_REQUIRED",

                "semanticInferencePerformed":
                    False,
            }

        matrix.append({
            "countryCode":
                code,

            "country":
                country,

            "collectionKind":
                audited.get(
                    "collectionKind"
                ),

            "collectionPath":
                audited.get(
                    "collectionPath"
                ),

            "recordCount":
                audited.get(
                    "recordCount"
                ),

            "matchReadyPath":
                entry.get(
                    "matchReady"
                ),

            "concepts":
                concepts,
        })

    # ========================================================
    # COVERAGE SUMMARY
    # ========================================================

    coverage = {}

    for concept in CANDIDATE_NAMES:
        countries_with_candidate = []
        countries_without_candidate = []
        ambiguous = []

        for country in matrix:
            info = country[
                "concepts"
            ][concept]

            count = info[
                "candidateCount"
            ]

            if count:
                countries_with_candidate.append(
                    country["countryCode"]
                )
            else:
                countries_without_candidate.append(
                    country["countryCode"]
                )

            if count > 1:
                ambiguous.append(
                    country["countryCode"]
                )

        coverage[concept] = {
            "countriesWithCandidate":
                countries_with_candidate,

            "countriesWithoutCandidate":
                countries_without_candidate,

            "candidateCoverage":
                len(countries_with_candidate),

            "ambiguousCountries":
                ambiguous,

            "automaticApprovals":
                0,
        }

    # ========================================================
    # SAFETY CHECKS
    # ========================================================

    automatic_approvals = sum(
        1
        for country in matrix
        for concept in country[
            "concepts"
        ].values()
        if concept[
            "approvedField"
        ] is not None
    )

    lt = next(
        (
            item
            for item in matrix
            if item[
                "countryCode"
            ]
            == "LT"
        ),
        None,
    )

    checks = {
        "registry_countries_15":
            len(registry)
            == EXPECTED_COUNTRIES,

        "audit_countries_15":
            len(audit_countries)
            == EXPECTED_COUNTRIES,

        "mapping_rows_15":
            len(matrix)
            == EXPECTED_COUNTRIES,

        "failures_0":
            len(failures)
            == 0,

        "automatic_approvals_0":
            automatic_approvals
            == 0,

        "all_mappings_human_review":
            all(
                concept[
                    "approvalStatus"
                ]
                == "HUMAN_REVIEW_REQUIRED"
                for country in matrix
                for concept in country[
                    "concepts"
                ].values()
            ),

        "lithuania_preserved_offering_level":
            (
                lt is not None
                and lt[
                    "collectionKind"
                ]
                == "offering"
                and lt[
                    "collectionPath"
                ]
                == "$.offerings"
            ),
    }

    failed_checks = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(failed_checks) == 0
        and len(failures) == 0
    )

    status = (
        "GLOBAL_CANONICAL_MAPPING_MATRIX_DRAFT_PASS"
        if quality_pass
        else
        "GLOBAL_CANONICAL_MAPPING_MATRIX_NEEDS_REVIEW"
    )

    report = {
        "version":
            "V5.246",

        "purpose":
            "Human-review canonical mapping candidate matrix",

        "countries":
            matrix,

        "coverage":
            coverage,

        "automaticApprovals":
            automatic_approvals,

        "failures":
            failures,

        "checks":
            checks,

        "failedChecks":
            failed_checks,

        "qualityPass":
            quality_pass,

        "status":
            status,

        "constraints": {
            "networkRequests":
                0,

            "datasetModified":
                False,

            "normalizationPerformed":
                False,

            "semanticCoercion":
                False,

            "automaticMappingApproval":
                False,

            "providerInference":
                False,

            "studyLevelInference":
                False,

            "studyLanguageInference":
                False,

            "tuitionInference":
                False,

            "supabaseWrites":
                0,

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

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print("COUNTRY MATRIX")
    print("-" * 78)

    important = (
        "programme_name",
        "provider_name",
        "programme_identity",
        "degree",
        "study_level",
        "study_language",
        "tuition",
        "source_url",
    )

    for country in matrix:
        print()
        print(
            f'{country["countryCode"]} — '
            f'{country["country"]} | '
            f'{country["collectionKind"]} | '
            f'{country["recordCount"]} records'
        )

        for concept in important:
            candidates = country[
                "concepts"
            ][concept][
                "candidates"
            ]

            names = [
                item["field"]
                for item in candidates
            ]

            print(
                f"  {concept:<20}: "
                + (
                    ", ".join(names)
                    if names
                    else "NO CANDIDATE"
                )
            )

    print()
    print("COVERAGE")
    print("-" * 78)

    for concept, info in coverage.items():
        print(
            f'{concept:<24} '
            f'{info["candidateCoverage"]:>2}/15 '
            f'| ambiguous='
            f'{len(info["ambiguousCountries"])}'
        )

    print()
    print("IMPORTANT SAFETY")
    print("-" * 78)

    print(
        "Automatic mapping approvals: "
        f"{automatic_approvals}"
    )

    print(
        "All candidates remain: "
        "HUMAN_REVIEW_REQUIRED"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f'{"PASS" if passed else "FAIL"} '
            f'| {name}'
        )

    print()
    print(
        f"Failures: {len(failures)}"
    )

    print(
        f"Failed checks: "
        f"{len(failed_checks)}"
    )

    print(
        f"Quality pass: {quality_pass}"
    )

    print(
        f"Status: {status}"
    )

    print(
        f"Report: {OUT_PATH}"
    )

    print()
    print("NO DATASET MODIFIED.")
    print("NO MAPPING AUTOMATICALLY APPROVED.")
    print("NO SEMANTIC EQUIVALENCE INFERRED.")
    print("NO NORMALIZATION PERFORMED.")
    print("NO SUPABASE WRITE PERFORMED.")
    print("NO MATCHING MODIFIED.")
    print("NO APP.TSX MODIFIED.")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(
        main()
    )
