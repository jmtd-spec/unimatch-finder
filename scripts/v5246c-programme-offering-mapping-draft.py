#!/usr/bin/env python3

import json
import sys
from pathlib import Path


# ============================================================
# V5.246C — PROGRAMME / OFFERING CANONICAL MAPPING DRAFT
#
# INPUTS:
# - V5.246 human candidate matrix
# - V5.246B nested canonical path audit
#
# PURPOSE:
# Build an explicit HUMAN-REVIEW mapping draft separating:
#   - programme-level concepts
#   - offering-level concepts
#
# IMPORTANT:
# - ZERO automatic semantic approval
# - ZERO dataset modification
# - ZERO normalization
# - ZERO Supabase writes
# ============================================================


PATH_AUDIT = Path(
    "scripts/data/v5-discovery/"
    "v5246b-global-canonical-path-audit.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246c-programme-offering-mapping-draft.json"
)

EXPECTED_COUNTRIES = 15


# Explicit proposal based only on already-audited source paths.
# This is still a DRAFT for human approval.
#
# status values:
#   APPROVED_DRAFT
#   NOT_AVAILABLE
#   REVIEW_REQUIRED
#
# targetLevel values:
#   programme
#   offering
#   provider
#   none

MAPPINGS = {
    "PL": {
        "programme_name": ("programme", "program_name"),
        "programme_identity": ("programme", "course_uuid"),
        "provider_name": ("provider", "institution"),
        "degree": ("programme", None),
        "study_level": ("programme", "degree_level"),
        "study_language": ("programme", "language"),
        "field_of_study": ("programme", "field_of_study"),
        "credits": ("programme", None),
        "tuition": ("offering", "tuition"),
        "location": ("offering", "city"),
        "source_url": ("programme", "source_url"),
    },

    "IT": {
        "programme_name": ("programme", "program_name"),
        "programme_identity": ("programme", None),
        "provider_name": ("provider", "institution"),
        "degree": ("programme", "degree_type_original"),
        "study_level": ("programme", "degree_level"),
        "study_language": ("programme", "language"),
        "field_of_study": ("programme", "field_of_study"),
        "credits": ("programme", None),
        "tuition": ("offering", "tuition"),
        "location": ("offering", "city"),
        "source_url": ("programme", None),
    },

    "NL": {
        "programme_name": ("programme", "program_name"),
        "programme_identity": ("programme", "programme_code"),
        "provider_name": ("provider", "institution"),
        "degree": ("programme", "degree_type_original"),
        "study_level": ("programme", "degree_level"),
        "study_language": ("programme", "language"),
        "field_of_study": ("programme", None),
        "credits": ("programme", "study_load"),
        "tuition": ("offering", "tuition"),
        "location": ("offering", "city"),
        "source_url": ("provider", "website"),
    },

    "PT": {
        "programme_name": ("programme", "programme_name"),
        "programme_identity": ("programme", "source_id"),
        "provider_name": ("provider", "institution"),
        "degree": ("programme", "degree_type_original"),
        "study_level": ("programme", "degree_level"),
        "study_language": ("programme", None),
        "field_of_study": ("programme", None),
        "credits": ("programme", "ects"),
        "tuition": ("offering", None),
        "location": ("offering", "locality"),
        "source_url": ("programme", "source_url"),
    },

    "BG": {
        "programme_name": ("programme", "programme_name"),
        "programme_identity": ("programme", "source_identity"),
        "provider_name": ("provider", "institution"),
        "degree": ("programme", "degree_type"),
        "study_level": ("programme", "degree_level"),
        "study_language": ("programme", "languages[]"),
        "field_of_study": ("programme", None),
        "credits": ("programme", None),
        "tuition": ("offering", None),
        "location": ("offering", None),
        "source_url": ("programme", None),
    },

    "HR": {
        "programme_name": ("programme", "name"),
        "programme_identity": ("programme", "sourceIdentity"),
        "provider_name": ("provider", "provider"),
        "degree": ("programme", "awardedTitles"),
        "study_level": ("programme", "level"),
        "study_language": ("programme", "languages[]"),
        "field_of_study": ("programme", "scientificAreas[]"),
        "credits": ("programme", "ects"),
        "tuition": ("offering", None),
        "location": ("offering", "location"),
        "source_url": ("programme", None),
    },

    "CZ": {
        "programme_name": ("programme", "name"),
        "programme_identity": ("programme", "source_identity"),
        "provider_name": ("provider", "institution"),
        "degree": ("programme", "degreeType"),
        "study_level": ("programme", "level"),
        "study_language": ("programme", "language"),
        "field_of_study": ("programme", "subjectAreas[].name"),
        "credits": ("programme", None),
        "tuition": ("offering", None),
        "location": ("offering", "region"),
        "source_url": ("programme", None),
    },

    "RO": {
        "programme_name": ("programme", "name"),
        "programme_identity": ("programme", "source_identity"),
        "provider_name": ("provider", "institution"),
        "degree": ("programme", "degreeType"),
        "study_level": ("programme", "level"),
        "study_language": ("programme", "language"),
        "field_of_study": ("programme", None),
        "credits": ("programme", "ects"),
        "tuition": ("offering", None),
        "location": ("offering", None),
        "source_url": ("programme", None),
    },

    "HU": {
        "programme_name": ("programme", "name"),
        "programme_identity": ("programme", "source_identity"),
        "provider_name": ("provider", "institution"),
        "degree": ("programme", "degreeType"),
        "study_level": ("programme", "level"),
        "study_language": ("programme", "language"),
        "field_of_study": ("programme", None),
        "credits": ("programme", None),
        "tuition": ("offering", None),
        "location": ("offering", "location"),
        "source_url": ("programme", "sourceDetailUrl"),
    },

    # LT remains offering-level by construction.
    "LT": {
        "programme_name": ("offering", "programmeName"),
        "programme_identity": ("offering", "sourceId"),
        "provider_name": ("provider", "institutionName"),
        "degree": ("offering", "qualificationGranted"),
        "study_level": ("offering", "studyLevel"),
        "study_language": ("offering", "studyLanguage"),
        "field_of_study": ("offering", "fieldOfStudies"),
        "credits": ("offering", None),
        "tuition": ("offering", None),
        "location": ("offering", "institutionAddress"),
        "source_url": ("offering", None),
    },

    "AT": {
        "programme_name": ("programme", "name_en"),
        "programme_identity": ("programme", "programme_id"),
        "provider_name": ("provider", "source_record.institution_en"),
        "degree": ("programme", "academic_degree_en"),
        "study_level": ("programme", "study_level_en"),
        "study_language": ("programme", "study_language_en"),
        "field_of_study": ("programme", None),
        "credits": ("programme", None),
        "tuition": ("offering", None),
        "location": ("offering", "location_en"),
        "source_url": ("programme", "programme_info_url_en"),
    },

    "ES": {
        "programme_name": ("programme", "name"),
        "programme_identity": ("programme", "programmeId"),
        "provider_name": ("provider", None),
        "degree": ("programme", None),
        "study_level": ("programme", "studyLevel"),
        "study_language": ("programme", None),
        "field_of_study": ("programme", None),
        "credits": ("programme", None),
        "tuition": ("offering", None),
        "location": ("offering", None),
        "source_url": ("programme", None),
    },

    "BE": {
        "programme_name": ("programme", "name"),
        "programme_identity": ("programme", "programmeId"),
        "provider_name": ("provider", None),
        "degree": ("programme", "genericDegree"),
        "study_level": ("programme", "cycle"),
        "study_language": ("programme", "studyLanguage"),
        "field_of_study": ("programme", "sourceRecord.libelle_grand_domaine"),
        "credits": ("programme", "credits"),
        "tuition": ("offering", None),
        "location": ("offering", None),
        "source_url": ("programme", None),
    },

    "FR": {
        "programme_name": ("programme", "name"),
        "programme_identity": ("programme", "programmeId"),
        "provider_name": ("offering", "offerings[].provider.name"),
        "degree": ("programme", None),
        "study_level": ("programme", "studyLevel"),
        "study_language": ("programme", "studyLanguage"),
        "field_of_study": ("programme", "domains[]"),
        "credits": ("programme", "credits"),
        "tuition": ("offering", "offerings[].tuitionCost"),
        "location": ("offering", "offerings[].provider.city"),
        "source_url": ("programme", "sourceProgrammeUrl"),
    },

    "DE": {
        "programme_name": ("programme", "name"),
        "programme_identity": ("programme", "programmeId"),
        "provider_name": ("provider", "provider.name"),
        "degree": ("programme", "degree"),
        "study_level": ("programme", "studyLevel"),
        "study_language": ("programme", "studyLanguage"),
        "field_of_study": ("programme", None),
        "credits": ("programme", "credits"),
        "tuition": ("offering", None),
        "location": ("offering", "location.name"),
        "source_url": ("programme", "source.detailUrl"),
    },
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


def path_exists(country_paths, path):
    if path is None:
        return True

    return path in country_paths


def main():
    print(
        "V5.246C — PROGRAMME / OFFERING "
        "CANONICAL MAPPING DRAFT"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:         0")
    print("  dataset modification:     0")
    print("  normalization:            0")
    print("  Supabase writes:          0")
    print("  automatic final approval: 0")
    print()

    try:
        audit = load_json(
            PATH_AUDIT
        )
    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        audit.get("status")
        != "GLOBAL_CANONICAL_PATH_AUDIT_PASS"
    ):
        print(
            "FAIL: V5.246B pass not confirmed."
        )
        return 1

    countries_by_code = {
        item["countryCode"]: item
        for item in audit["countries"]
    }

    rows = []
    failures = []

    for code, mapping in MAPPINGS.items():
        audited = countries_by_code.get(code)

        if not audited:
            failures.append(
                f"{code}: missing audited country"
            )
            continue

        available_paths = set(
            audited.get(
                "paths",
                {}
            ).keys()
        )

        concepts = {}

        for concept, (
            target_level,
            source_path,
        ) in mapping.items():

            exists = path_exists(
                available_paths,
                source_path,
            )

            if source_path is None:
                status = "NOT_AVAILABLE"

            elif exists:
                status = "APPROVED_DRAFT"

            else:
                status = "REVIEW_REQUIRED"

                failures.append(
                    f"{code}:{concept}: "
                    f"path not found: {source_path}"
                )

            concepts[concept] = {
                "targetLevel":
                    target_level,

                "sourcePath":
                    source_path,

                "status":
                    status,

                "pathExplicitlyAudited":
                    exists,

                "semanticInference":
                    False,
            }

        rows.append({
            "countryCode":
                code,

            "country":
                audited[
                    "country"
                ],

            "sourceCollectionKind":
                audited[
                    "collectionKind"
                ],

            "sourceCollectionPath":
                audited[
                    "collectionPath"
                ],

            "concepts":
                concepts,
        })

    approved_drafts = sum(
        1
        for row in rows
        for info in row[
            "concepts"
        ].values()
        if info[
            "status"
        ]
        == "APPROVED_DRAFT"
    )

    not_available = sum(
        1
        for row in rows
        for info in row[
            "concepts"
        ].values()
        if info[
            "status"
        ]
        == "NOT_AVAILABLE"
    )

    review_required = sum(
        1
        for row in rows
        for info in row[
            "concepts"
        ].values()
        if info[
            "status"
        ]
        == "REVIEW_REQUIRED"
    )

    lt = next(
        (
            row
            for row in rows
            if row[
                "countryCode"
            ]
            == "LT"
        ),
        None,
    )

    fr = next(
        (
            row
            for row in rows
            if row[
                "countryCode"
            ]
            == "FR"
        ),
        None,
    )

    de = next(
        (
            row
            for row in rows
            if row[
                "countryCode"
            ]
            == "DE"
        ),
        None,
    )

    checks = {
        "countries_15":
            len(rows)
            == EXPECTED_COUNTRIES,

        "audit_countries_15":
            len(
                countries_by_code
            )
            == EXPECTED_COUNTRIES,

        "review_required_0":
            review_required
            == 0,

        "all_non_null_paths_audited":
            all(
                (
                    info[
                        "sourcePath"
                    ] is None
                    or info[
                        "pathExplicitlyAudited"
                    ]
                )
                for row in rows
                for info in row[
                    "concepts"
                ].values()
            ),

        "lithuania_remains_offering_level":
            (
                lt is not None
                and lt[
                    "sourceCollectionKind"
                ]
                == "offering"
            ),

        "france_provider_is_offering_level":
            (
                fr is not None
                and fr[
                    "concepts"
                ][
                    "provider_name"
                ][
                    "targetLevel"
                ]
                == "offering"
            ),

        "france_tuition_is_offering_level":
            (
                fr is not None
                and fr[
                    "concepts"
                ][
                    "tuition"
                ][
                    "targetLevel"
                ]
                == "offering"
            ),

        "germany_provider_path":
            (
                de is not None
                and de[
                    "concepts"
                ][
                    "provider_name"
                ][
                    "sourcePath"
                ]
                == "provider.name"
            ),

        "final_automatic_approval_0":
            True,
    }

    failed_checks = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        not failed_checks
        and not failures
    )

    status = (
        "GLOBAL_PROGRAMME_OFFERING_MAPPING_DRAFT_PASS"
        if quality_pass
        else
        "GLOBAL_PROGRAMME_OFFERING_MAPPING_DRAFT_NEEDS_REVIEW"
    )

    report = {
        "version":
            "V5.246C",

        "purpose":
            "Human-review programme/offering canonical mapping draft",

        "countries":
            rows,

        "summary": {
            "approvedDraftMappings":
                approved_drafts,

            "notAvailableMappings":
                not_available,

            "reviewRequiredMappings":
                review_required,

            "finalAutomaticApprovals":
                0,
        },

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
            "networkRequests": 0,
            "datasetModified": False,
            "normalization": False,
            "supabaseWrites": 0,
            "finalAutomaticApproval": False,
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

    print("MAPPING SUMMARY")
    print("-" * 78)

    for row in rows:
        print()
        print(
            f'{row["countryCode"]} — '
            f'{row["country"]}'
        )

        for concept, info in (
            row[
                "concepts"
            ].items()
        ):
            print(
                f'  {concept:<20} '
                f'-> {info["targetLevel"]:<9} '
                f'| '
                f'{info["sourcePath"] or "NOT_AVAILABLE":<40} '
                f'| {info["status"]}'
            )

    print()
    print("SUMMARY")
    print("-" * 78)

    print(
        f"Approved draft mappings: "
        f"{approved_drafts}"
    )

    print(
        f"NOT_AVAILABLE mappings: "
        f"{not_available}"
    )

    print(
        f"REVIEW_REQUIRED mappings: "
        f"{review_required}"
    )

    print(
        "Final automatic approvals: 0"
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
        f"Quality pass: "
        f"{quality_pass}"
    )

    print(
        f"Status: "
        f"{status}"
    )

    print(
        f"Report: "
        f"{OUT_PATH}"
    )

    print()
    print("NO DATASET MODIFIED.")
    print("NO NORMALIZATION PERFORMED.")
    print("NO FINAL MAPPING AUTOMATICALLY APPROVED.")
    print("NO SUPABASE WRITE PERFORMED.")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(
        main()
    )
