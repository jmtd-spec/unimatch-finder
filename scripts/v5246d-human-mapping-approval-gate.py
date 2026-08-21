#!/usr/bin/env python3

import copy
import json
import sys
from pathlib import Path


# ============================================================
# V5.246D — HUMAN MAPPING APPROVAL GATE
#
# HUMAN GATE:
# User explicitly approved V5.246C mappings.
#
# PURPOSE:
# Promote:
#   APPROVED_DRAFT -> APPROVED_HUMAN
#
# Preserve:
#   NOT_AVAILABLE -> NOT_AVAILABLE
#
# HARD GATES:
# - ZERO network
# - ZERO dataset modification
# - ZERO normalization
# - ZERO semantic inference
# - ZERO Supabase writes
# - ZERO Matching modification
# - ZERO App.tsx modification
# ============================================================


INPUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246c-programme-offering-mapping-draft.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246d-human-approved-canonical-mappings.json"
)

EXPECTED_COUNTRIES = 15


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
        "V5.246D — HUMAN MAPPING APPROVAL GATE"
    )
    print("=" * 78)

    print()
    print("HUMAN GATE:")
    print(
        "  V5.246C mappings approved by user: YES"
    )
    print()

    print("HARD GATE:")
    print("  network requests:        0")
    print("  dataset modification:    0")
    print("  normalization:           0")
    print("  semantic inference:      0")
    print("  Supabase writes:         0")
    print("  Matching modification:   0")
    print("  App.tsx modification:    0")
    print()

    try:
        draft = load_json(
            INPUT_PATH
        )
    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        draft.get("status")
        != "GLOBAL_PROGRAMME_OFFERING_MAPPING_DRAFT_PASS"
    ):
        print(
            "FAIL: V5.246C draft pass not confirmed."
        )
        return 1

    approved = copy.deepcopy(
        draft
    )

    promoted = 0
    preserved_not_available = 0
    invalid_statuses = []

    for country in approved.get(
        "countries",
        []
    ):
        for concept, info in country.get(
            "concepts",
            {}
        ).items():

            status = info.get(
                "status"
            )

            if status == "APPROVED_DRAFT":
                info[
                    "status"
                ] = "APPROVED_HUMAN"

                info[
                    "humanApproved"
                ] = True

                promoted += 1

            elif status == "NOT_AVAILABLE":
                info[
                    "humanApproved"
                ] = True

                info[
                    "canonicalNullPolicy"
                ] = "PRESERVE_NULL"

                preserved_not_available += 1

            else:
                invalid_statuses.append({
                    "countryCode":
                        country.get(
                            "countryCode"
                        ),

                    "concept":
                        concept,

                    "status":
                        status,
                })

    approved[
        "version"
    ] = "V5.246D"

    approved[
        "humanApproval"
    ] = {
        "approved":
            True,

        "source":
            "explicit user approval",

        "statement":
            "J’approuve les mappings V5.246C",

        "approvedDraftMappings":
            promoted,

        "notAvailableMappings":
            preserved_not_available,

        "notAvailablePolicy":
            "PRESERVE_NULL_NO_INFERENCE",
    }

    approved[
        "status"
    ] = (
        "GLOBAL_CANONICAL_MAPPING_HUMAN_APPROVAL_PASS"
        if not invalid_statuses
        else
        "GLOBAL_CANONICAL_MAPPING_HUMAN_APPROVAL_NEEDS_REVIEW"
    )

    approved[
        "qualityPass"
    ] = (
        len(
            invalid_statuses
        )
        == 0
    )

    approved[
        "invalidStatuses"
    ] = (
        invalid_statuses
    )

    checks = {
        "countries_15":
            len(
                approved.get(
                    "countries",
                    []
                )
            )
            == EXPECTED_COUNTRIES,

        "approved_draft_promoted_118":
            promoted
            == 118,

        "not_available_preserved_47":
            preserved_not_available
            == 47,

        "invalid_statuses_0":
            len(
                invalid_statuses
            )
            == 0,

        "all_not_available_preserve_null":
            all(
                (
                    info.get(
                        "status"
                    )
                    != "NOT_AVAILABLE"
                    or info.get(
                        "canonicalNullPolicy"
                    )
                    == "PRESERVE_NULL"
                )
                for country in approved.get(
                    "countries",
                    []
                )
                for info in country.get(
                    "concepts",
                    {}
                ).values()
            ),

        "semantic_inference_0":
            all(
                not info.get(
                    "semanticInference",
                    False,
                )
                for country in approved.get(
                    "countries",
                    []
                )
                for info in country.get(
                    "concepts",
                    {}
                ).values()
            ),
    }

    failed_checks = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(
            failed_checks
        )
        == 0
        and len(
            invalid_statuses
        )
        == 0
    )

    status = (
        "GLOBAL_CANONICAL_MAPPING_HUMAN_APPROVAL_PASS"
        if quality_pass
        else
        "GLOBAL_CANONICAL_MAPPING_HUMAN_APPROVAL_NEEDS_REVIEW"
    )

    approved[
        "checks"
    ] = checks

    approved[
        "failedChecks"
    ] = (
        failed_checks
    )

    approved[
        "qualityPass"
    ] = (
        quality_pass
    )

    approved[
        "status"
    ] = (
        status
    )

    approved[
        "constraints"
    ] = {
        "networkRequests":
            0,

        "datasetModified":
            False,

        "normalization":
            False,

        "semanticInference":
            False,

        "supabaseWrites":
            0,

        "matchingModified":
            False,

        "appTsxModified":
            False,
    }

    OUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT_PATH.write_text(
        json.dumps(
            approved,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    print("APPROVAL")
    print("-" * 78)

    print(
        f"Approved draft mappings promoted: "
        f"{promoted}"
    )

    print(
        f"NOT_AVAILABLE mappings preserved: "
        f"{preserved_not_available}"
    )

    print(
        "NOT_AVAILABLE policy: "
        "PRESERVE_NULL_NO_INFERENCE"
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
        f"Saved: "
        f"{OUT_PATH}"
    )

    print()
    print("NO DATASET MODIFIED.")
    print("NO NORMALIZATION PERFORMED.")
    print("NO SEMANTIC INFERENCE PERFORMED.")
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
