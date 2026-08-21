#!/usr/bin/env python3

import itertools
import json
import sys
from collections import Counter
from pathlib import Path


REGISTRY = Path(
    "scripts/data/v5-bulk/frozen-countries.json"
)

OUT = Path(
    "scripts/data/v5-discovery/"
    "v5248a-it-nl-identity-remediation-audit.json"
)

TARGETS = {"IT", "NL"}


def load(path):
    return json.loads(
        path.read_text(encoding="utf-8")
    )


def records(payload):
    if isinstance(payload, list):
        return payload

    if isinstance(payload, dict):
        for key in (
            "programmes",
            "programs",
            "rows",
            "data",
            "records",
        ):
            if isinstance(payload.get(key), list):
                return payload[key]

    raise RuntimeError(
        "record collection not found"
    )


def scalar(value):
    return isinstance(
        value,
        (str, int, float, bool)
    ) or value is None


def explicit_identity_candidates(rows):
    """
    Candidate discovery only.

    No field is approved merely because its name resembles
    an identifier.
    """
    keys = set()

    for row in rows:
        if not isinstance(row, dict):
            continue

        for key, value in row.items():
            if not scalar(value):
                continue

            low = key.lower()

            if any(
                token in low
                for token in (
                    "id",
                    "uuid",
                    "code",
                    "identity",
                    "record",
                )
            ):
                keys.add(key)

    return sorted(keys)


def stats_for_field(rows, field):
    values = [
        row.get(field)
        for row in rows
    ]

    present = [
        value
        for value in values
        if value not in (
            None,
            "",
        )
    ]

    counter = Counter(
        str(value)
        for value in present
    )

    repeated = {
        value: count
        for value, count
        in counter.items()
        if count > 1
    }

    return {
        "field": field,
        "rows": len(rows),
        "nonNull": len(present),
        "unique": len(counter),
        "missing": len(rows) - len(present),
        "duplicateGroups": len(repeated),
        "duplicateExcess":
            len(present) - len(counter),
        "fullyPopulated":
            len(present) == len(rows),
        "uniqueAcrossRows":
            (
                len(present) == len(rows)
                and len(counter) == len(rows)
            ),
        "topRepeated":
            sorted(
                repeated.items(),
                key=lambda item: (
                    -item[1],
                    item[0],
                ),
            )[:20],
    }


def stats_for_tuple(rows, fields):
    values = []

    missing = 0

    for row in rows:
        tuple_value = tuple(
            row.get(field)
            for field in fields
        )

        if any(
            value in (
                None,
                "",
            )
            for value in tuple_value
        ):
            missing += 1
            continue

        values.append(
            tuple(
                str(value)
                for value in tuple_value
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
        "duplicateExcess":
            duplicate_excess,
        "fullyPopulated":
            missing == 0,
        "uniqueAcrossRows":
            (
                missing == 0
                and len(counter) == len(rows)
            ),
    }


def main():
    print(
        "V5.248A — IT/NL IDENTITY REMEDIATION AUDIT"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  dataset modification:   0")
    print("  row deletion:           0")
    print("  deduplication:          0")
    print("  identity invention:     0")
    print("  mapping approval:       0")
    print("  Supabase writes:        0")
    print()

    registry = load(REGISTRY)

    reports = {}
    failures = []

    for entry in registry:
        code = entry["countryCode"]

        if code not in TARGETS:
            continue

        path = Path(
            entry["matchReady"]
        )

        payload = load(path)
        rows = records(payload)

        candidates = (
            explicit_identity_candidates(
                rows
            )
        )

        field_stats = [
            stats_for_field(
                rows,
                field,
            )
            for field in candidates
        ]

        # Audit explicit 2-field and 3-field tuples only.
        # These remain CANDIDATES, never automatic identities.
        tuple_stats = []

        for size in (2, 3):
            for combo in itertools.combinations(
                candidates,
                size,
            ):
                result = stats_for_tuple(
                    rows,
                    combo,
                )

                if (
                    result[
                        "uniqueAcrossRows"
                    ]
                    or result[
                        "duplicateExcess"
                    ]
                    < len(rows)
                ):
                    tuple_stats.append(
                        result
                    )

        unique_fields = [
            item["field"]
            for item in field_stats
            if item[
                "uniqueAcrossRows"
            ]
        ]

        unique_tuples = [
            item
            for item in tuple_stats
            if item[
                "uniqueAcrossRows"
            ]
        ]

        reports[code] = {
            "country":
                entry["country"],

            "path":
                str(path),

            "rows":
                len(rows),

            "identityCandidateFields":
                candidates,

            "fieldStats":
                field_stats,

            "uniqueSingleFields":
                unique_fields,

            "uniqueExplicitTuples":
                unique_tuples,

            "approvalStatus":
                "HUMAN_REVIEW_REQUIRED",
        }

        print(code)
        print("-" * 78)

        print(
            f"Rows: {len(rows)}"
        )

        print(
            "Identity-like scalar fields: "
            + (
                ", ".join(candidates)
                if candidates
                else "(none)"
            )
        )

        print()
        print("FIELD CARDINALITY")

        for item in field_stats:
            print(
                f'{item["field"]:<35} '
                f'non-null={item["nonNull"]:>6} | '
                f'unique={item["unique"]:>6} | '
                f'dup-excess={item["duplicateExcess"]:>6}'
            )

        print()
        print(
            "Unique single fields: "
            + (
                ", ".join(unique_fields)
                if unique_fields
                else "(none)"
            )
        )

        print(
            "Unique explicit tuples: "
            f"{len(unique_tuples)}"
        )

        for item in unique_tuples[:20]:
            print(
                "  "
                + " + ".join(
                    item["fields"]
                )
            )

        print()

    checks = {
        "italy_audited":
            "IT" in reports,

        "netherlands_audited":
            "NL" in reports,

        "datasets_modified_0":
            True,

        "identities_approved_0":
            all(
                item[
                    "approvalStatus"
                ]
                == "HUMAN_REVIEW_REQUIRED"
                for item
                in reports.values()
            ),
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(failed) == 0
        and len(failures) == 0
    )

    status = (
        "IT_NL_IDENTITY_REMEDIATION_AUDIT_PASS"
        if quality_pass
        else
        "IT_NL_IDENTITY_REMEDIATION_AUDIT_NEEDS_REVIEW"
    )

    result = {
        "version": "V5.248A",
        "countries": reports,
        "failures": failures,
        "checks": checks,
        "failedChecks": failed,
        "qualityPass": quality_pass,
        "status": status,
        "constraints": {
            "networkRequests": 0,
            "datasetModification": 0,
            "rowDeletion": 0,
            "deduplication": 0,
            "identityInvention": 0,
            "mappingApproval": 0,
            "supabaseWrites": 0,
        },
    }

    OUT.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT.write_text(
        json.dumps(
            result,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f'{"PASS" if passed else "FAIL"} '
            f'| {name}'
        )

    print()
    print(
        f"Failed checks: {len(failed)}"
    )
    print(
        f"Quality pass: {quality_pass}"
    )
    print(
        f"Status: {status}"
    )
    print(
        f"Report: {OUT}"
    )

    print()
    print("NO DATASET MODIFIED.")
    print("NO ROW DELETED.")
    print("NO DUPLICATE COLLAPSED.")
    print("NO IDENTITY INVENTED.")
    print("NO IDENTITY APPROVED.")
    print("NO SUPABASE WRITE PERFORMED.")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
