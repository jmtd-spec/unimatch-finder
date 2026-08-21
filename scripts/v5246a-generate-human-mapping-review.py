#!/usr/bin/env python3

import json
import sys
from pathlib import Path


INPUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246-global-canonical-mapping-matrix.json"
)

OUTPUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246a-global-canonical-mapping-human-review.json"
)

IMPORTANT_CONCEPTS = [
    "programme_name",
    "provider_name",
    "programme_identity",
    "degree",
    "study_level",
    "study_language",
    "field_of_study",
    "credits",
    "tuition",
    "location",
    "source_url",
]

ALLOWED_STATUSES = [
    "PENDING",
    "APPROVED",
    "APPROVED_NULL_IF_ABSENT",
    "NOT_AVAILABLE",
    "REVIEW_REQUIRED",
]


def main():
    print(
        "V5.246A — GENERATE HUMAN CANONICAL MAPPING REVIEW"
    )
    print("=" * 78)

    data = json.loads(
        INPUT_PATH.read_text(encoding="utf-8")
    )

    if (
        data.get("status")
        != "GLOBAL_CANONICAL_MAPPING_MATRIX_DRAFT_PASS"
    ):
        print("FAIL: V5.246 draft pass not confirmed.")
        return 1

    review = {
        "version": "V5.246A",
        "status": "HUMAN_MAPPING_REVIEW_PENDING",
        "allowedStatuses": ALLOWED_STATUSES,
        "instructions": {
            "APPROVED":
                "Use one explicit source field as canonical mapping.",
            "APPROVED_NULL_IF_ABSENT":
                "Use explicit field when present; preserve null when absent.",
            "NOT_AVAILABLE":
                "No explicit source field available; canonical value remains null.",
            "REVIEW_REQUIRED":
                "Semantic ambiguity remains unresolved.",
            "PENDING":
                "Human decision not yet made.",
        },
        "countries": [],
    }

    for country in data["countries"]:
        item = {
            "countryCode": country["countryCode"],
            "country": country["country"],
            "collectionKind": country["collectionKind"],
            "collectionPath": country["collectionPath"],
            "recordCount": country["recordCount"],
            "concepts": {},
        }

        for concept in IMPORTANT_CONCEPTS:
            source = country["concepts"][concept]

            item["concepts"][concept] = {
                "candidates": [
                    candidate["field"]
                    for candidate in source["candidates"]
                ],
                "approvedField": None,
                "status": "PENDING",
                "notes": None,
            }

        review["countries"].append(item)

    OUTPUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUTPUT_PATH.write_text(
        json.dumps(
            review,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    print("Countries:", len(review["countries"]))
    print("Concepts per country:", len(IMPORTANT_CONCEPTS))
    print("Status:", review["status"])
    print("Saved:", OUTPUT_PATH)

    print()
    print("NO DATASET MODIFIED.")
    print("NO MAPPING APPROVED.")
    print("NO SUPABASE WRITE PERFORMED.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
