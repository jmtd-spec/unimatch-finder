#!/usr/bin/env python3

import json
import sys
from collections import Counter
from pathlib import Path


REGISTRY_PATH = Path(
    "scripts/data/v5-bulk/frozen-countries.json"
)

AUDIT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5245a-global-match-ready-collection-schema-audit.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246b-global-canonical-path-audit.json"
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


def find_primary_collection(payload):
    if isinstance(payload, list):
        return payload, "$", "root"

    if not isinstance(payload, dict):
        return None, None, None

    for key in (
        "programmes",
        "programs",
        "rows",
        "data",
        "records",
    ):
        value = payload.get(key)

        if isinstance(value, list):
            return value, f"$.{key}", "programme"

    if isinstance(
        payload.get("offerings"),
        list,
    ):
        return (
            payload["offerings"],
            "$.offerings",
            "offering",
        )

    return None, None, None


def scalar(value):
    return isinstance(
        value,
        (
            str,
            int,
            float,
            bool,
        ),
    ) or value is None


def walk_value(
    value,
    prefix,
    output,
    max_depth=4,
    depth=0,
):
    if depth > max_depth:
        return

    if isinstance(value, dict):
        for key, child in value.items():
            path = (
                f"{prefix}.{key}"
                if prefix
                else key
            )

            if scalar(child):
                output[path] += 1

            elif isinstance(child, dict):
                walk_value(
                    child,
                    path,
                    output,
                    max_depth,
                    depth + 1,
                )

            elif isinstance(child, list):
                list_path = (
                    path + "[]"
                )

                if child:
                    sample = child[0]

                    if isinstance(
                        sample,
                        dict,
                    ):
                        walk_value(
                            sample,
                            list_path,
                            output,
                            max_depth,
                            depth + 1,
                        )
                    else:
                        output[
                            list_path
                        ] += 1

    elif isinstance(value, list):
        if value:
            walk_value(
                value[0],
                prefix + "[]",
                output,
                max_depth,
                depth + 1,
            )


def path_presence(records):
    counts = Counter()

    # Walk every record because nested schemas can differ.
    for record in records:
        if not isinstance(
            record,
            dict,
        ):
            continue

        local = Counter()

        def collect(
            value,
            prefix="",
            depth=0,
        ):
            if depth > 4:
                return

            if not isinstance(
                value,
                dict,
            ):
                return

            for key, child in value.items():
                path = (
                    f"{prefix}.{key}"
                    if prefix
                    else key
                )

                if scalar(child):
                    local[path] = 1

                elif isinstance(
                    child,
                    dict,
                ):
                    collect(
                        child,
                        path,
                        depth + 1,
                    )

                elif isinstance(
                    child,
                    list,
                ):
                    list_path = (
                        path + "[]"
                    )

                    if not child:
                        continue

                    if any(
                        isinstance(
                            item,
                            dict,
                        )
                        for item in child
                    ):
                        # Inspect all object shapes in the array,
                        # but no semantic flattening.
                        for item in child:
                            if isinstance(
                                item,
                                dict,
                            ):
                                collect(
                                    item,
                                    list_path,
                                    depth + 1,
                                )
                    else:
                        local[
                            list_path
                        ] = 1

        collect(record)

        for path in local:
            counts[path] += 1

    return counts


KEYWORDS = {
    "programme_name": (
        "name",
        "program",
        "programme",
        "title",
    ),

    "provider": (
        "provider",
        "institution",
        "university",
    ),

    "identity": (
        "id",
        "identity",
        "code",
        "uuid",
    ),

    "degree": (
        "degree",
        "qualification",
        "diploma",
        "title",
    ),

    "level": (
        "level",
        "cycle",
        "eqf",
        "hko",
    ),

    "language": (
        "language",
        "languages",
    ),

    "field": (
        "field",
        "discipline",
        "domain",
        "area",
        "subject",
    ),

    "credits": (
        "credit",
        "ects",
        "study_load",
    ),

    "tuition": (
        "tuition",
        "fee",
        "cost",
    ),

    "location": (
        "location",
        "city",
        "locality",
        "region",
        "province",
        "address",
    ),

    "url": (
        "url",
        "website",
        "href",
    ),
}


def relevant_paths(
    counts,
    record_count,
):
    result = {}

    for concept, words in (
        KEYWORDS.items()
    ):
        candidates = []

        for path, present in (
            counts.items()
        ):
            low = path.lower()

            if not any(
                word in low
                for word in words
            ):
                continue

            candidates.append({
                "path":
                    path,

                "present":
                    present,

                "missing":
                    record_count
                    - present,

                "presencePct":
                    round(
                        (
                            present
                            / record_count
                            * 100
                        )
                        if record_count
                        else 0,
                        2,
                    ),

                "status":
                    "CANDIDATE_ONLY",
            })

        candidates.sort(
            key=lambda item: (
                -item[
                    "presencePct"
                ],
                item[
                    "path"
                ],
            )
        )

        result[
            concept
        ] = candidates

    return result


def main():
    print(
        "V5.246B — GLOBAL CANONICAL PATH AUDIT"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:          0")
    print("  dataset modification:      0")
    print("  mapping approval:          0")
    print("  flattening/coercion:       0")
    print("  normalization:             0")
    print("  Supabase writes:           0")
    print()

    try:
        registry = load_json(
            REGISTRY_PATH
        )

        previous = load_json(
            AUDIT_PATH
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        previous.get("status")
        !=
        "GLOBAL_MATCH_READY_COLLECTION_SCHEMA_AUDIT_PASS"
    ):
        print(
            "FAIL: V5.245A pass not confirmed."
        )
        return 1

    countries = []
    failures = []

    for entry in registry:
        code = entry[
            "countryCode"
        ]

        path = Path(
            entry[
                "matchReady"
            ]
        )

        try:
            payload = load_json(
                path
            )

            records, collection_path, kind = (
                find_primary_collection(
                    payload
                )
            )

        except Exception as exc:
            failures.append(
                f"{code}: {exc}"
            )
            continue

        if records is None:
            failures.append(
                f"{code}: collection not found"
            )
            continue

        counts = path_presence(
            records
        )

        candidates = relevant_paths(
            counts,
            len(records),
        )

        countries.append({
            "countryCode":
                code,

            "country":
                entry[
                    "country"
                ],

            "collectionKind":
                kind,

            "collectionPath":
                collection_path,

            "recordCount":
                len(records),

            "paths":
                {
                    path: {
                        "present":
                            count,

                        "missing":
                            len(records)
                            - count,

                        "presencePct":
                            round(
                                (
                                    count
                                    / len(records)
                                    * 100
                                )
                                if records
                                else 0,
                                2,
                            ),
                    }
                    for path, count
                    in sorted(
                        counts.items()
                    )
                },

            "canonicalCandidates":
                candidates,

            "approvedMappings":
                {},
        })

    automatic_approvals = sum(
        len(
            item[
                "approvedMappings"
            ]
        )
        for item in countries
    )

    checks = {
        "registry_countries_15":
            len(registry)
            == EXPECTED_COUNTRIES,

        "countries_audited_15":
            len(countries)
            == EXPECTED_COUNTRIES,

        "failures_0":
            len(failures)
            == 0,

        "automatic_approvals_0":
            automatic_approvals
            == 0,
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
        "GLOBAL_CANONICAL_PATH_AUDIT_PASS"
        if quality_pass
        else
        "GLOBAL_CANONICAL_PATH_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version":
            "V5.246B",

        "countries":
            countries,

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

            "mappingApproval":
                False,

            "semanticCoercion":
                False,

            "normalization":
                False,

            "supabaseWrites":
                0,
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

    print("IMPORTANT COUNTRY PATHS")
    print("-" * 78)

    for item in countries:
        print()
        print(
            f'{item["countryCode"]} — '
            f'{item["country"]}'
        )

        for concept in (
            "programme_name",
            "provider",
            "identity",
            "degree",
            "level",
            "language",
            "field",
            "credits",
            "tuition",
            "location",
            "url",
        ):
            candidates = (
                item[
                    "canonicalCandidates"
                ][concept]
            )

            print(
                f"  {concept:<16}:"
            )

            if not candidates:
                print(
                    "    (none)"
                )
                continue

            for candidate in (
                candidates[:12]
            ):
                print(
                    "    "
                    f'{candidate["path"]:<45} '
                    f'{candidate["presencePct"]:>6}%'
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
        f"Automatic approvals: "
        f"{automatic_approvals}"
    )

    print(
        f"Quality pass: "
        f"{quality_pass}"
    )

    print(
        f"Status: {status}"
    )

    print(
        f"Report: {OUT_PATH}"
    )

    print()
    print("NO DATASET MODIFIED.")
    print("NO NESTED FIELD FLATTENED.")
    print("NO MAPPING APPROVED.")
    print("NO NORMALIZATION PERFORMED.")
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
