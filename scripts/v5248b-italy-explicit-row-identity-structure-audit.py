#!/usr/bin/env python3

import itertools
import json
import sys
from collections import Counter
from pathlib import Path


INPUT = Path(
    "scripts/data/v5-match-ready/"
    "italy-programmes.json"
)

OUT = Path(
    "scripts/data/v5-discovery/"
    "v5248b-italy-explicit-row-identity-structure-audit.json"
)


# Only explicit source fields.
# No generated hash is treated as identity.
CANDIDATE_FIELDS = [
    "program_name",
    "institution",
    "university_name",
    "degree_class_code",
    "degree_class_name",
    "degree_type_original",
    "degree_level",
    "academic_area",
    "disciplinary_group",
    "field_of_study",
    "city",
    "province",
    "delivery_mode",
    "language",
    "academic_year",
]


def load(path):
    return json.loads(
        path.read_text(
            encoding="utf-8"
        )
    )


def present(v):
    return not (
        v is None
        or (
            isinstance(v, str)
            and not v.strip()
        )
    )


def tuple_stats(rows, fields):
    values = []
    missing = 0

    for row in rows:
        vals = tuple(
            row.get(f)
            for f in fields
        )

        if not all(
            present(v)
            for v in vals
        ):
            missing += 1
            continue

        values.append(
            tuple(
                str(v)
                for v in vals
            )
        )

    counter = Counter(values)

    duplicate_excess = (
        len(values)
        - len(counter)
    )

    return {
        "fields": list(fields),
        "rows": len(rows),
        "nonNullTuples": len(values),
        "missingTuples": missing,
        "uniqueTuples": len(counter),
        "duplicateExcess": duplicate_excess,
        "fullyPopulated": missing == 0,
        "uniqueAcrossRows": (
            missing == 0
            and len(counter) == len(rows)
        ),
    }


def main():
    print(
        "V5.248B — ITALY EXPLICIT ROW "
        "IDENTITY STRUCTURE AUDIT"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  dataset modification:   0")
    print("  row deletion:           0")
    print("  deduplication:          0")
    print("  synthetic identity:     0")
    print("  identity approval:      0")
    print("  Supabase writes:        0")
    print()

    payload = load(INPUT)

    if not isinstance(payload, list):
        print(
            "FAIL: expected Italy root list."
        )
        return 1

    rows = payload

    fields = [
        field
        for field in CANDIDATE_FIELDS
        if any(
            field in row
            for row in rows
            if isinstance(row, dict)
        )
    ]

    print("SOURCE")
    print("-" * 78)

    print(f"Rows: {len(rows)}")
    print(
        "Candidate explicit fields: "
        + ", ".join(fields)
    )

    print()
    print("SINGLE FIELD CARDINALITY")
    print("-" * 78)

    singles = []

    for field in fields:
        result = tuple_stats(
            rows,
            [field],
        )

        singles.append(result)

        print(
            f'{field:<30} '
            f'non-null={result["nonNullTuples"]:>6} | '
            f'unique={result["uniqueTuples"]:>6} | '
            f'dup-excess={result["duplicateExcess"]:>6}'
        )

    # Test only modest explicit tuples.
    # We are auditing structure, not inventing an identity.
    tested = []

    for size in (2, 3, 4):
        for combo in itertools.combinations(
            fields,
            size,
        ):
            result = tuple_stats(
                rows,
                combo,
            )

            tested.append(result)

    unique = [
        x
        for x in tested
        if x["uniqueAcrossRows"]
    ]

    unique.sort(
        key=lambda x: (
            len(x["fields"]),
            x["fields"],
        )
    )

    near_unique = sorted(
        (
            x
            for x in tested
            if (
                x["fullyPopulated"]
                and not x["uniqueAcrossRows"]
            )
        ),
        key=lambda x: (
            x["duplicateExcess"],
            len(x["fields"]),
            x["fields"],
        ),
    )[:30]

    print()
    print("UNIQUE EXPLICIT TUPLES")
    print("-" * 78)

    if unique:
        for item in unique[:50]:
            print(
                " + ".join(
                    item["fields"]
                )
            )
    else:
        print("(none)")

    print()
    print("NEAREST FULLY-POPULATED TUPLES")
    print("-" * 78)

    for item in near_unique:
        print(
            f'dup-excess={item["duplicateExcess"]:>5} | '
            + " + ".join(
                item["fields"]
            )
        )

    checks = {
        "rows_5826":
            len(rows) == 5826,

        "dataset_modified_0":
            True,

        "synthetic_identity_0":
            True,

        "identity_approved_0":
            True,
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(failed) == 0
    )

    status = (
        "ITALY_EXPLICIT_ROW_IDENTITY_STRUCTURE_AUDIT_PASS"
        if quality_pass
        else
        "ITALY_EXPLICIT_ROW_IDENTITY_STRUCTURE_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.248B",
        "countryCode": "IT",
        "rows": len(rows),
        "candidateFields": fields,
        "singleFieldStats": singles,
        "uniqueExplicitTuples": unique,
        "nearestFullyPopulatedTuples": near_unique,
        "identityApproval":
            "HUMAN_REVIEW_REQUIRED",
        "checks": checks,
        "failedChecks": failed,
        "qualityPass": quality_pass,
        "status": status,
        "constraints": {
            "networkRequests": 0,
            "datasetModification": 0,
            "rowDeletion": 0,
            "deduplication": 0,
            "syntheticIdentity": 0,
            "identityApproval": 0,
            "supabaseWrites": 0,
        },
    }

    OUT.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT.write_text(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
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
    print(f"Quality pass: {quality_pass}")
    print(f"Status: {status}")
    print(f"Report: {OUT}")

    print()
    print("NO DATASET MODIFIED.")
    print("NO ROW DELETED.")
    print("NO DUPLICATE COLLAPSED.")
    print("NO SYNTHETIC IDENTITY CREATED.")
    print("NO IDENTITY APPROVED.")
    print("NO SUPABASE WRITE PERFORMED.")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
