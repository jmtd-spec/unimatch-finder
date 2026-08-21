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
    "v5245-global-match-ready-schema-audit.json"
)

EXPECTED_COUNTRIES = 15


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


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


def find_programmes(payload):
    """
    Locate the programme array without modifying or normalizing
    the source dataset.
    """

    if isinstance(payload, list):
        return payload, "$"

    if not isinstance(payload, dict):
        return None, None

    candidates = (
        "programmes",
        "programs",
        "rows",
        "data",
        "records",
    )

    for key in candidates:
        value = payload.get(key)
        if isinstance(value, list):
            return value, f"$.{key}"

    return None, None


def analyse_field(values):
    non_null = [
        value for value in values
        if value is not None
    ]

    types = Counter(
        type_name(value)
        for value in values
    )

    return {
        "present": len(values),
        "nonNull": len(non_null),
        "null": len(values) - len(non_null),
        "types": dict(types),
    }


def main():
    print(
        "V5.245 — GLOBAL MATCH-READY SCHEMA AUDIT"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:          0")
    print("  source modification:       0")
    print("  match-ready modification:  0")
    print("  normalization:             0")
    print("  Supabase writes:           0")
    print("  matching modification:     0")
    print("  App.tsx modification:      0")
    print()

    if not REGISTRY_PATH.exists():
        print("FAIL: frozen registry missing.")
        return 1

    registry = load_json(REGISTRY_PATH)

    if not isinstance(registry, list):
        print("FAIL: frozen registry is not a list.")
        return 1

    country_reports = []
    all_top_fields = defaultdict(set)

    total_programmes = 0
    failures = []

    for entry in registry:
        code = entry.get("countryCode")
        country = entry.get("country")
        path = Path(entry.get("matchReady", ""))

        if not path.exists():
            failures.append(
                f"{code}: match-ready file missing"
            )
            continue

        try:
            payload = load_json(path)
        except Exception as exc:
            failures.append(
                f"{code}: JSON load failed: {exc}"
            )
            continue

        programmes, programme_path = (
            find_programmes(payload)
        )

        if programmes is None:
            failures.append(
                f"{code}: programme array not found"
            )
            continue

        programme_count = len(programmes)
        total_programmes += programme_count

        root_type = type_name(payload)

        if isinstance(payload, dict):
            root_keys = sorted(payload.keys())
        else:
            root_keys = []

        field_values = defaultdict(list)
        field_presence = Counter()

        for programme in programmes:
            if not isinstance(programme, dict):
                continue

            for key in programme:
                field_presence[key] += 1

            for key, value in programme.items():
                field_values[key].append(value)
                all_top_fields[key].add(code)

        fields = {}

        for key in sorted(field_presence):
            values = field_values[key]

            stats = analyse_field(values)

            stats["missing"] = (
                programme_count
                - field_presence[key]
            )

            stats["presencePct"] = round(
                (
                    field_presence[key]
                    / programme_count
                    * 100
                )
                if programme_count
                else 0,
                2,
            )

            fields[key] = stats

        # Explicitly inspect nested structures where present.
        nested = {}

        for candidate in (
            "provider",
            "location",
            "source",
            "offerings",
        ):
            values = [
                programme.get(candidate)
                for programme in programmes
                if isinstance(programme, dict)
                and candidate in programme
            ]

            if not values:
                continue

            nested[candidate] = {
                "present":
                    len(values),

                "types":
                    dict(
                        Counter(
                            type_name(value)
                            for value in values
                        )
                    ),
            }

            if candidate == "offerings":
                arrays = [
                    value
                    for value in values
                    if isinstance(value, list)
                ]

                nested[candidate][
                    "totalItems"
                ] = sum(
                    len(value)
                    for value in arrays
                )

                nested[candidate][
                    "programmesWithMultiple"
                ] = sum(
                    1
                    for value in arrays
                    if len(value) > 1
                )

        country_reports.append({
            "countryCode": code,
            "country": country,
            "path": str(path),
            "bytes": path.stat().st_size,
            "rootType": root_type,
            "rootKeys": root_keys,
            "programmeArrayPath":
                programme_path,
            "programmeCount":
                programme_count,
            "registryProgrammeCount":
                entry.get("programmes"),
            "registryOfferingCount":
                entry.get("offerings"),
            "fields": fields,
            "nested": nested,
        })

    # --------------------------------------------------------
    # Cross-country field matrix
    # --------------------------------------------------------

    field_matrix = {}

    for field, countries in sorted(
        all_top_fields.items()
    ):
        field_matrix[field] = {
            "countries":
                sorted(countries),

            "countryCount":
                len(countries),

            "universal":
                len(countries)
                == EXPECTED_COUNTRIES,
        }

    universal_fields = sorted(
        field
        for field, info
        in field_matrix.items()
        if info["universal"]
    )

    partial_fields = sorted(
        field
        for field, info
        in field_matrix.items()
        if not info["universal"]
    )

    checks = {
        "frozen_countries_15":
            len(registry)
            == EXPECTED_COUNTRIES,

        "datasets_audited_15":
            len(country_reports)
            == EXPECTED_COUNTRIES,

        "all_match_ready_files_present":
            not any(
                "file missing" in failure
                for failure in failures
            ),

        "all_json_valid":
            not any(
                "JSON load failed" in failure
                for failure in failures
            ),

        "programme_array_found_all":
            not any(
                "programme array not found"
                in failure
                for failure in failures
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
        "GLOBAL_MATCH_READY_SCHEMA_AUDIT_PASS"
        if quality_pass
        else
        "GLOBAL_MATCH_READY_SCHEMA_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.245",
        "frozenCountries":
            len(registry),
        "datasetsAudited":
            len(country_reports),
        "totalProgrammes":
            total_programmes,
        "countries":
            country_reports,
        "crossCountry": {
            "allTopLevelProgrammeFields":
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
        ) + "\n",
        encoding="utf-8",
    )

    # --------------------------------------------------------
    # Terminal summary
    # --------------------------------------------------------

    print("DATASETS")
    print("-" * 78)

    for item in country_reports:
        print(
            f'{item["countryCode"]:>2} | '
            f'{item["programmeCount"]:>7} programmes | '
            f'{item["programmeArrayPath"]:<15} | '
            f'{len(item["fields"]):>3} fields'
        )

    print()
    print("GLOBAL")
    print("-" * 78)

    print(
        f"Frozen countries: {len(registry)}"
    )

    print(
        f"Datasets audited: {len(country_reports)}"
    )

    print(
        f"Total programme objects: {total_programmes}"
    )

    print(
        f"Distinct top-level fields: "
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
        for field in universal_fields:
            print(field)
    else:
        print("(none)")

    print()
    print("PARTIAL FIELDS")
    print("-" * 78)

    for field in partial_fields:
        info = field_matrix[field]

        print(
            f'{field}: '
            f'{info["countryCount"]}/15'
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
        f"Failed checks: {len(failed_checks)}"
    )
    print(
        f"Quality pass: {quality_pass}"
    )
    print(
        f"Status: {status}"
    )
    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print("NO DATASET MODIFIED.")
    print("NO NORMALIZATION PERFORMED.")
    print("NO SUPABASE WRITE PERFORMED.")
    print("NO MATCHING MODIFIED.")
    print("NO APP.TSX MODIFIED.")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
