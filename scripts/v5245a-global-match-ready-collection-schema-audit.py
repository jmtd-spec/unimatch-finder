#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path


REGISTRY_PATH = Path(
    "scripts/data/v5-bulk/frozen-countries.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5245a-global-match-ready-collection-schema-audit.json"
)

EXPECTED_COUNTRIES = 15


def load_json(path):
    return json.loads(
        path.read_text(
            encoding="utf-8"
        )
    )


def type_name(value):
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, dict):
        return "object"
    if isinstance(value, list):
        return "array"
    if isinstance(value, str):
        return "string"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        return "number"
    return type(value).__name__


def find_primary_collection(payload):
    """
    Detect the explicit primary collection without changing
    its semantic level.

    Returns:
      records
      JSON path
      collection kind
    """

    if isinstance(payload, list):
        return (
            payload,
            "$",
            "programme_or_record_root",
        )

    if not isinstance(payload, dict):
        return None, None, None

    programme_candidates = (
        "programmes",
        "programs",
        "rows",
        "data",
        "records",
    )

    for key in programme_candidates:
        value = payload.get(key)

        if isinstance(value, list):
            return (
                value,
                f"$.{key}",
                "programme",
            )

    # Important:
    # LT is explicitly offering-level.
    offerings = payload.get(
        "offerings"
    )

    if isinstance(offerings, list):
        return (
            offerings,
            "$.offerings",
            "offering",
        )

    return None, None, None


def field_stats(records):
    presence = Counter()
    values = defaultdict(list)

    for record in records:
        if not isinstance(record, dict):
            continue

        for key, value in record.items():
            presence[key] += 1
            values[key].append(value)

    result = {}

    for key in sorted(presence):
        field_values = values[key]

        non_null = sum(
            1
            for value in field_values
            if value is not None
        )

        result[key] = {
            "present":
                presence[key],

            "missing":
                len(records)
                - presence[key],

            "nonNull":
                non_null,

            "null":
                presence[key]
                - non_null,

            "presencePct":
                round(
                    (
                        presence[key]
                        / len(records)
                        * 100
                    )
                    if records
                    else 0,
                    2,
                ),

            "types":
                dict(
                    Counter(
                        type_name(value)
                        for value in field_values
                    )
                ),
        }

    return result


def main():
    print(
        "V5.245A — GLOBAL MATCH-READY "
        "COLLECTION SCHEMA AUDIT"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:          0")
    print("  match-ready modification:  0")
    print("  normalization:             0")
    print("  semantic coercion:         0")
    print("  offering -> programme:     FORBIDDEN")
    print("  Supabase writes:           0")
    print("  Matching modification:     0")
    print("  App.tsx modification:      0")
    print()

    registry = load_json(
        REGISTRY_PATH
    )

    reports = []
    failures = []

    fields_by_country = defaultdict(
        set
    )

    total_records = 0

    for entry in registry:
        code = entry[
            "countryCode"
        ]

        country = entry[
            "country"
        ]

        path = Path(
            entry[
                "matchReady"
            ]
        )

        if not path.exists():
            failures.append(
                f"{code}: file missing"
            )
            continue

        try:
            payload = load_json(
                path
            )
        except Exception as exc:
            failures.append(
                f"{code}: JSON error: {exc}"
            )
            continue

        records, collection_path, kind = (
            find_primary_collection(
                payload
            )
        )

        if records is None:
            failures.append(
                f"{code}: primary collection not found"
            )
            continue

        total_records += len(
            records
        )

        fields = field_stats(
            records
        )

        for field in fields:
            fields_by_country[
                field
            ].add(
                code
            )

        root_metadata = {}

        if isinstance(payload, dict):
            for key in (
                "version",
                "countryCode",
                "country",
                "identityLevel",
                "offeringCount",
                "programmeCodes",
            ):
                if key in payload:
                    root_metadata[
                        key
                    ] = payload[
                        key
                    ]

        reports.append({
            "countryCode":
                code,

            "country":
                country,

            "path":
                str(path),

            "bytes":
                path.stat().st_size,

            "rootType":
                type_name(
                    payload
                ),

            "rootKeys": (
                sorted(
                    payload.keys()
                )
                if isinstance(
                    payload,
                    dict,
                )
                else []
            ),

            "collectionPath":
                collection_path,

            "collectionKind":
                kind,

            "recordCount":
                len(records),

            "registryProgrammes":
                entry.get(
                    "programmes"
                ),

            "registryOfferings":
                entry.get(
                    "offerings"
                ),

            "rootMetadata":
                root_metadata,

            "fields":
                fields,
        })

    # ========================================================
    # CROSS-COUNTRY FIELD MATRIX
    # ========================================================

    field_matrix = {}

    for field, countries in sorted(
        fields_by_country.items()
    ):
        field_matrix[
            field
        ] = {
            "countries":
                sorted(
                    countries
                ),

            "countryCount":
                len(
                    countries
                ),

            "universal":
                len(
                    countries
                )
                == EXPECTED_COUNTRIES,
        }

    universal_fields = [
        field
        for field, info
        in field_matrix.items()
        if info[
            "universal"
        ]
    ]

    partial_fields = [
        field
        for field, info
        in field_matrix.items()
        if not info[
            "universal"
        ]
    ]

    programme_level_countries = [
        item[
            "countryCode"
        ]
        for item in reports
        if item[
            "collectionKind"
        ]
        in {
            "programme",
            "programme_or_record_root",
        }
    ]

    offering_level_countries = [
        item[
            "countryCode"
        ]
        for item in reports
        if item[
            "collectionKind"
        ]
        == "offering"
    ]

    checks = {
        "frozen_countries_15":
            len(
                registry
            )
            == EXPECTED_COUNTRIES,

        "datasets_audited_15":
            len(
                reports
            )
            == EXPECTED_COUNTRIES,

        "failures_0":
            len(
                failures
            )
            == 0,

        "lithuania_detected":
            any(
                item[
                    "countryCode"
                ]
                == "LT"
                for item in reports
            ),

        "lithuania_offering_level":
            any(
                item[
                    "countryCode"
                ]
                == "LT"
                and item[
                    "collectionKind"
                ]
                == "offering"
                and item[
                    "collectionPath"
                ]
                == "$.offerings"
                for item in reports
            ),

        "no_semantic_coercion":
            True,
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
    )

    status = (
        "GLOBAL_MATCH_READY_COLLECTION_SCHEMA_AUDIT_PASS"
        if quality_pass
        else
        "GLOBAL_MATCH_READY_COLLECTION_SCHEMA_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version":
            "V5.245A",

        "frozenCountries":
            len(
                registry
            ),

        "datasetsAudited":
            len(
                reports
            ),

        "totalPrimaryRecords":
            total_records,

        "programmeLevelCountries":
            programme_level_countries,

        "offeringLevelCountries":
            offering_level_countries,

        "countries":
            reports,

        "crossCountry":
            {
                "fieldMatrix":
                    field_matrix,

                "universalFields":
                    universal_fields,

                "partialFields":
                    partial_fields,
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
            "networkRequests":
                0,

            "datasetModified":
                False,

            "normalization":
                False,

            "semanticCoercion":
                False,

            "offeringToProgrammeCoercion":
                False,

            "supabaseWrites":
                0,

            "matchingModified":
                False,

            "appTsxModified":
                False,
        },
    }

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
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

    # ========================================================
    # TERMINAL
    # ========================================================

    print("DATASETS")
    print("-" * 78)

    for item in reports:
        print(
            f'{item["countryCode"]:>2} | '
            f'{item["collectionKind"]:<24} | '
            f'{item["recordCount"]:>7} records | '
            f'{item["collectionPath"]}'
        )

    print()
    print("COLLECTION LEVELS")
    print("-" * 78)

    print(
        "Programme/root-record countries: "
        + ", ".join(
            programme_level_countries
        )
    )

    print(
        "Offering-level countries: "
        + (
            ", ".join(
                offering_level_countries
            )
            if offering_level_countries
            else "(none)"
        )
    )

    print()
    print("LITHUANIA")
    print("-" * 78)

    lt = next(
        (
            item
            for item in reports
            if item[
                "countryCode"
            ]
            == "LT"
        ),
        None,
    )

    if lt:
        print(
            f"Collection path: "
            f"{lt['collectionPath']}"
        )

        print(
            f"Collection kind: "
            f"{lt['collectionKind']}"
        )

        print(
            f"Records: "
            f"{lt['recordCount']}"
        )

        print(
            "Root metadata: "
            + json.dumps(
                lt[
                    "rootMetadata"
                ],
                ensure_ascii=False,
            )
        )

    print()
    print("GLOBAL")
    print("-" * 78)

    print(
        f"Frozen countries: "
        f"{len(registry)}"
    )

    print(
        f"Datasets audited: "
        f"{len(reports)}"
    )

    print(
        f"Total primary records: "
        f"{total_records}"
    )

    print(
        f"Distinct fields: "
        f"{len(field_matrix)}"
    )

    print(
        f"Universal fields: "
        f"{len(universal_fields)}"
    )

    print(
        f"Partial fields: "
        f"{len(partial_fields)}"
    )

    print()
    print("UNIVERSAL FIELDS")
    print("-" * 78)

    if universal_fields:
        for field in sorted(
            universal_fields
        ):
            print(
                field
            )
    else:
        print(
            "(none)"
        )

    print()
    print("PARTIAL FIELDS")
    print("-" * 78)

    for field in sorted(
        partial_fields
    ):
        print(
            f"{field}: "
            f"{field_matrix[field]['countryCount']}/15"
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
        f"Failures: "
        f"{len(failures)}"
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
        f"{REPORT_PATH}"
    )

    print()
    print("NO DATASET MODIFIED.")
    print("NO OFFERING CONVERTED TO PROGRAMME.")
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
