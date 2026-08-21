#!/usr/bin/env python3

import hashlib
import json
import sys
from pathlib import Path


REGISTRY_PATH = Path(
    "scripts/data/v5-bulk/frozen-countries.json"
)

MAPPING_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246d-human-approved-canonical-mappings.json"
)

IDENTITY_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5248c-human-approved-identity-remediation.json"
)

SCHEMA_REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5247a-supabase-revised-identity-schema-report.json"
)

OUT_DIR = Path(
    "scripts/data/v5-dry-run/v5248d"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5248d-revised-supabase-canonical-projection-dry-run.json"
)

EXPECTED_COUNTRIES = 15


def load_json(path):
    if not path.exists():
        raise RuntimeError(
            f"missing required file: {path}"
        )

    return json.loads(
        path.read_text(encoding="utf-8")
    )


def write_json(path, payload):
    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    path.write_text(
        json.dumps(
            payload,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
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


def split_path(path):
    if path is None:
        return []

    return [
        part
        for part in path.split(".")
        if part
    ]


def extract_path(value, path):
    if path is None:
        return None

    current = [value]

    for part in split_path(path):
        is_array = part.endswith("[]")

        key = (
            part[:-2]
            if is_array
            else part
        )

        next_values = []

        for item in current:
            if not isinstance(item, dict):
                continue

            child = item.get(key)

            if is_array:
                if isinstance(child, list):
                    next_values.extend(child)

            elif child is not None:
                next_values.append(child)

        current = next_values

        if not current:
            return None

    if len(current) == 1:
        return current[0]

    return current


def missing(value):
    if value is None:
        return True

    if isinstance(value, str):
        return not value.strip()

    if isinstance(value, list):
        return len(value) == 0

    if isinstance(value, dict):
        return len(value) == 0

    return False


def stable_hash(value):
    payload = json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
        default=str,
    )

    return hashlib.sha256(
        payload.encode("utf-8")
    ).hexdigest()


def mapping_value(
    source_record,
    mapping_country,
    concept,
):
    info = mapping_country[
        "concepts"
    ][concept]

    status = info.get("status")

    if status == "NOT_AVAILABLE":
        return None

    if status != "APPROVED_HUMAN":
        raise RuntimeError(
            f"mapping not approved: "
            f"{mapping_country['countryCode']}:"
            f"{concept}:{status}"
        )

    return extract_path(
        source_record,
        info.get("sourcePath"),
    )


def provider_key(
    country_code,
    provider_name,
):
    if missing(provider_name):
        return None

    return stable_hash({
        "countryCode":
            country_code,
        "providerName":
            provider_name,
    })


def explicit_identity_for_record(
    code,
    record,
    mapping_country,
    remediation,
):
    """
    Returns:
      source_programme_id
      source_identity_type
      source_identity
    """

    if code == "NL":
        value = record.get(
            "source_record_id"
        )

        if missing(value):
            return None, None, None

        return (
            str(value),
            "explicit_single",
            {
                "source_record_id":
                    value,
            },
        )

    if code == "IT":
        fields = remediation[
            "countries"
        ][
            "IT"
        ][
            "sourceFields"
        ]

        identity = {
            field: record.get(field)
            for field in fields
        }

        if any(
            missing(value)
            for value
            in identity.values()
        ):
            return None, None, None

        return (
            None,
            "explicit_composite",
            identity,
        )

    source_value = mapping_value(
        record,
        mapping_country,
        "programme_identity",
    )

    if missing(source_value):
        return None, None, None

    return (
        str(source_value),
        "explicit_single",
        {
            "source_programme_id":
                source_value,
        },
    )


def main():
    print(
        "V5.248D — REVISED SUPABASE "
        "CANONICAL PROJECTION DRY-RUN"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:            0")
    print("  Supabase connections:        0")
    print("  SQL execution:               0")
    print("  frozen dataset modification: 0")
    print("  identity invention:          0")
    print("  deduplication:               0")
    print("  provider inference:          0")
    print("  LT programme invention:      0")
    print()

    try:
        registry = load_json(
            REGISTRY_PATH
        )

        mappings = load_json(
            MAPPING_PATH
        )

        remediation = load_json(
            IDENTITY_PATH
        )

        schema_report = load_json(
            SCHEMA_REPORT_PATH
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        mappings.get("status")
        !=
        "GLOBAL_CANONICAL_MAPPING_HUMAN_APPROVAL_PASS"
    ):
        print(
            "FAIL: mapping approval missing."
        )
        return 1

    if (
        remediation.get("status")
        !=
        "NL_IT_IDENTITY_REMEDIATION_HUMAN_APPROVAL_PASS"
    ):
        print(
            "FAIL: identity remediation approval missing."
        )
        return 1

    if (
        schema_report.get("status")
        !=
        "SUPABASE_REVISED_IDENTITY_SCHEMA_GENERATION_PASS"
    ):
        print(
            "FAIL: revised schema generation pass missing."
        )
        return 1

    mapping_by_country = {
        country["countryCode"]:
            country
        for country in mappings[
            "countries"
        ]
    }

    projected_countries = []
    projected_providers = {}
    projected_programmes = []
    projected_offerings = []

    country_reports = []
    blockers = []
    warnings = []

    for registry_entry in registry:
        code = registry_entry[
            "countryCode"
        ]

        country_name = registry_entry[
            "country"
        ]

        source_path = Path(
            registry_entry[
                "matchReady"
            ]
        )

        mapping = mapping_by_country[
            code
        ]

        payload = load_json(
            source_path
        )

        records, collection_path, kind = (
            find_primary_collection(
                payload
            )
        )

        if records is None:
            blockers.append(
                f"{code}: collection missing"
            )
            continue

        projected_countries.append({
            "code":
                code,
            "name":
                country_name,
            "dataset_status":
                "FROZEN",
            "match_ready_path":
                str(source_path),
        })

        local_programmes = []
        local_offerings = []

        missing_identity = 0
        missing_name = 0
        missing_provider = 0

        identity_keys = []

        # ====================================================
        # LT — native offering-level
        # ====================================================

        if mapping[
            "sourceCollectionKind"
        ] == "offering":

            for index, record in enumerate(
                records
            ):
                offering_id = mapping_value(
                    record,
                    mapping,
                    "programme_identity",
                )

                if missing(offering_id):
                    blockers.append(
                        f"{code}: offering "
                        f"{index + 1} missing explicit identity"
                    )
                    continue

                provider_name = mapping_value(
                    record,
                    mapping,
                    "provider_name",
                )

                pkey = provider_key(
                    code,
                    provider_name,
                )

                if pkey:
                    projected_providers[
                        pkey
                    ] = {
                        "projectionKey":
                            pkey,
                        "country_code":
                            code,
                        "source_provider_id":
                            None,
                        "name":
                            provider_name,
                    }

                if missing(provider_name):
                    missing_provider += 1

                programme_name = mapping_value(
                    record,
                    mapping,
                    "programme_name",
                )

                if missing(programme_name):
                    missing_name += 1

                local_offerings.append({
                    "country_code":
                        code,
                    "programme_projection_key":
                        None,
                    "provider_projection_key":
                        pkey,
                    "source_offering_id":
                        str(offering_id),
                    "programme_name":
                        programme_name,
                    "degree":
                        mapping_value(
                            record,
                            mapping,
                            "degree",
                        ),
                    "study_level":
                        mapping_value(
                            record,
                            mapping,
                            "study_level",
                        ),
                    "study_language":
                        mapping_value(
                            record,
                            mapping,
                            "study_language",
                        ),
                    "credits":
                        mapping_value(
                            record,
                            mapping,
                            "credits",
                        ),
                    "tuition":
                        mapping_value(
                            record,
                            mapping,
                            "tuition",
                        ),
                    "location":
                        mapping_value(
                            record,
                            mapping,
                            "location",
                        ),
                    "source_url":
                        mapping_value(
                            record,
                            mapping,
                            "source_url",
                        ),
                })

        # ====================================================
        # PROGRAMME-LEVEL SOURCES
        # ====================================================

        else:
            for index, record in enumerate(
                records
            ):
                (
                    source_programme_id,
                    identity_type,
                    identity_json,
                ) = explicit_identity_for_record(
                    code,
                    record,
                    mapping,
                    remediation,
                )

                if (
                    identity_type is None
                    or missing(identity_json)
                ):
                    missing_identity += 1

                    blockers.append(
                        f"{code}: record "
                        f"{index + 1} missing approved "
                        "explicit identity"
                    )

                    continue

                identity_key = json.dumps(
                    {
                        "countryCode":
                            code,
                        "type":
                            identity_type,
                        "identity":
                            identity_json,
                    },
                    ensure_ascii=False,
                    sort_keys=True,
                    separators=(",", ":"),
                )

                identity_keys.append(
                    identity_key
                )

                programme_name = mapping_value(
                    record,
                    mapping,
                    "programme_name",
                )

                if missing(programme_name):
                    missing_name += 1

                provider_mapping = (
                    mapping[
                        "concepts"
                    ][
                        "provider_name"
                    ]
                )

                if (
                    provider_mapping.get(
                        "targetLevel"
                    )
                    == "offering"
                ):
                    provider_name = None
                    pkey = None

                else:
                    provider_name = mapping_value(
                        record,
                        mapping,
                        "provider_name",
                    )

                    if missing(provider_name):
                        missing_provider += 1

                    pkey = provider_key(
                        code,
                        provider_name,
                    )

                    if pkey:
                        projected_providers[
                            pkey
                        ] = {
                            "projectionKey":
                                pkey,
                            "country_code":
                                code,
                            "source_provider_id":
                                None,
                            "name":
                                provider_name,
                        }

                programme_projection_key = (
                    stable_hash({
                        "countryCode":
                            code,
                        "sourceIdentityType":
                            identity_type,
                        "sourceIdentity":
                            identity_json,
                    })
                )

                local_programmes.append({
                    "projectionKey":
                        programme_projection_key,

                    "country_code":
                        code,

                    "source_programme_id":
                        source_programme_id,

                    "source_identity_type":
                        identity_type,

                    "source_identity":
                        identity_json,

                    "primary_provider_projection_key":
                        pkey,

                    "name":
                        programme_name,

                    "degree":
                        mapping_value(
                            record,
                            mapping,
                            "degree",
                        ),

                    "study_level":
                        mapping_value(
                            record,
                            mapping,
                            "study_level",
                        ),

                    "field_of_study":
                        mapping_value(
                            record,
                            mapping,
                            "field_of_study",
                        ),

                    "credits":
                        mapping_value(
                            record,
                            mapping,
                            "credits",
                        ),

                    "study_language":
                        mapping_value(
                            record,
                            mapping,
                            "study_language",
                        ),

                    "source_url":
                        mapping_value(
                            record,
                            mapping,
                            "source_url",
                        ),
                })

                explicit_offerings = (
                    record.get(
                        "offerings"
                    )
                    if isinstance(
                        record,
                        dict,
                    )
                    else None
                )

                if isinstance(
                    explicit_offerings,
                    list,
                ):
                    for source_offering in (
                        explicit_offerings
                    ):
                        if not isinstance(
                            source_offering,
                            dict,
                        ):
                            continue

                        offering_id = (
                            source_offering.get(
                                "offeringId"
                            )
                        )

                        if missing(
                            offering_id
                        ):
                            warnings.append(
                                f"{code}: nested offering "
                                "without explicit offeringId skipped"
                            )
                            continue

                        provider_obj = (
                            source_offering.get(
                                "provider"
                            )
                        )

                        offering_provider = None
                        source_provider_id = None

                        if isinstance(
                            provider_obj,
                            dict,
                        ):
                            offering_provider = (
                                provider_obj.get(
                                    "name"
                                )
                            )

                            source_provider_id = (
                                provider_obj.get(
                                    "id"
                                )
                            )

                        offering_pkey = (
                            provider_key(
                                code,
                                offering_provider,
                            )
                        )

                        if offering_pkey:
                            projected_providers[
                                offering_pkey
                            ] = {
                                "projectionKey":
                                    offering_pkey,
                                "country_code":
                                    code,
                                "source_provider_id":
                                    source_provider_id,
                                "name":
                                    offering_provider,
                            }

                        location = None

                        location_obj = (
                            source_offering.get(
                                "location"
                            )
                        )

                        if isinstance(
                            location_obj,
                            dict,
                        ):
                            location = (
                                location_obj.get(
                                    "name"
                                )
                            )

                        if (
                            location is None
                            and isinstance(
                                provider_obj,
                                dict,
                            )
                        ):
                            location = (
                                provider_obj.get(
                                    "city"
                                )
                            )

                        source_meta = (
                            source_offering.get(
                                "source"
                            )
                        )

                        source_url = None

                        if isinstance(
                            source_meta,
                            dict,
                        ):
                            source_url = (
                                source_meta.get(
                                    "detailUrl"
                                )
                            )

                        local_offerings.append({
                            "country_code":
                                code,
                            "programme_projection_key":
                                programme_projection_key,
                            "provider_projection_key":
                                offering_pkey,
                            "source_offering_id":
                                str(
                                    offering_id
                                ),
                            "programme_name":
                                programme_name,
                            "degree":
                                source_offering.get(
                                    "degree"
                                ),
                            "study_level":
                                source_offering.get(
                                    "studyLevel"
                                ),
                            "study_language":
                                source_offering.get(
                                    "studyLanguage"
                                ),
                            "credits":
                                source_offering.get(
                                    "credits"
                                ),
                            "tuition":
                                source_offering.get(
                                    "tuitionCost"
                                ),
                            "location":
                                location,
                            "source_url":
                                source_url,
                        })

            duplicate_identity_excess = (
                len(identity_keys)
                - len(
                    set(
                        identity_keys
                    )
                )
            )

            if duplicate_identity_excess:
                blockers.append(
                    f"{code}: "
                    f"{duplicate_identity_excess} "
                    "duplicate revised programme identities"
                )

        projected_programmes.extend(
            local_programmes
        )

        projected_offerings.extend(
            local_offerings
        )

        country_reports.append({
            "countryCode":
                code,
            "country":
                country_name,
            "sourceRecords":
                len(records),
            "projectedProgrammes":
                len(local_programmes),
            "projectedOfferings":
                len(local_offerings),
            "missingIdentity":
                missing_identity,
            "missingProgrammeName":
                missing_name,
            "missingProviderName":
                missing_provider,
        })

        print(
            f"{code} | "
            f"source={len(records):>6} | "
            f"programmes={len(local_programmes):>6} | "
            f"offerings={len(local_offerings):>6} | "
            f"missing_id={missing_identity:>5}"
        )

    # ========================================================
    # GLOBAL UNIQUENESS
    # ========================================================

    programme_identity_keys = [
        json.dumps(
            {
                "countryCode":
                    row[
                        "country_code"
                    ],
                "type":
                    row[
                        "source_identity_type"
                    ],
                "identity":
                    row[
                        "source_identity"
                    ],
            },
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        )
        for row in projected_programmes
    ]

    offering_identity_keys = [
        (
            row["country_code"],
            row["source_offering_id"],
        )
        for row in projected_offerings
    ]

    duplicate_programmes = (
        len(programme_identity_keys)
        - len(
            set(
                programme_identity_keys
            )
        )
    )

    duplicate_offerings = (
        len(offering_identity_keys)
        - len(
            set(
                offering_identity_keys
            )
        )
    )

    if duplicate_programmes:
        blockers.append(
            "GLOBAL: duplicate revised "
            f"programme identities="
            f"{duplicate_programmes}"
        )

    if duplicate_offerings:
        blockers.append(
            "GLOBAL: duplicate offering "
            f"identities={duplicate_offerings}"
        )

    # ========================================================
    # COUNTRY EXPECTATIONS
    # ========================================================

    by_code = {
        item["countryCode"]:
            item
        for item in country_reports
    }

    checks = {
        "countries_15":
            len(projected_countries)
            == EXPECTED_COUNTRIES,

        "country_reports_15":
            len(country_reports)
            == EXPECTED_COUNTRIES,

        "italy_programmes_5826":
            by_code.get(
                "IT",
                {},
            ).get(
                "projectedProgrammes"
            )
            == 5826,

        "italy_missing_identity_0":
            by_code.get(
                "IT",
                {},
            ).get(
                "missingIdentity"
            )
            == 0,

        "netherlands_programmes_6729":
            by_code.get(
                "NL",
                {},
            ).get(
                "projectedProgrammes"
            )
            == 6729,

        "netherlands_missing_identity_0":
            by_code.get(
                "NL",
                {},
            ).get(
                "missingIdentity"
            )
            == 0,

        "lithuania_programmes_0":
            by_code.get(
                "LT",
                {},
            ).get(
                "projectedProgrammes"
            )
            == 0,

        "lithuania_offerings_1595":
            by_code.get(
                "LT",
                {},
            ).get(
                "projectedOfferings"
            )
            == 1595,

        "duplicate_programme_identities_0":
            duplicate_programmes
            == 0,

        "duplicate_offering_identities_0":
            duplicate_offerings
            == 0,

        "blockers_0":
            len(blockers)
            == 0,
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    import_ready = (
        len(failed) == 0
        and len(blockers) == 0
    )

    dry_run_pass = (
        len(projected_countries)
        == EXPECTED_COUNTRIES
        and len(country_reports)
        == EXPECTED_COUNTRIES
    )

    status = (
        "SUPABASE_REVISED_CANONICAL_PROJECTION_DRY_RUN_PASS_IMPORT_READY"
        if import_ready
        else
        "SUPABASE_REVISED_CANONICAL_PROJECTION_DRY_RUN_PASS_WITH_BLOCKERS"
        if dry_run_pass
        else
        "SUPABASE_REVISED_CANONICAL_PROJECTION_DRY_RUN_FAILED"
    )

    OUT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    write_json(
        OUT_DIR / "countries.json",
        projected_countries,
    )

    write_json(
        OUT_DIR / "providers.json",
        list(
            projected_providers.values()
        ),
    )

    write_json(
        OUT_DIR / "programmes.json",
        projected_programmes,
    )

    write_json(
        OUT_DIR / "offerings.json",
        projected_offerings,
    )

    report = {
        "version":
            "V5.248D",

        "countries":
            country_reports,

        "global": {
            "countries":
                len(
                    projected_countries
                ),
            "providers":
                len(
                    projected_providers
                ),
            "programmes":
                len(
                    projected_programmes
                ),
            "offerings":
                len(
                    projected_offerings
                ),
            "duplicateProgrammeIdentities":
                duplicate_programmes,
            "duplicateOfferingIdentities":
                duplicate_offerings,
        },

        "blockers":
            blockers,

        "warnings":
            warnings,

        "checks":
            checks,

        "failedChecks":
            failed,

        "dryRunPass":
            dry_run_pass,

        "importReady":
            import_ready,

        "status":
            status,

        "outputs": {
            "countries":
                str(
                    OUT_DIR /
                    "countries.json"
                ),
            "providers":
                str(
                    OUT_DIR /
                    "providers.json"
                ),
            "programmes":
                str(
                    OUT_DIR /
                    "programmes.json"
                ),
            "offerings":
                str(
                    OUT_DIR /
                    "offerings.json"
                ),
        },

        "constraints": {
            "networkRequests": 0,
            "supabaseConnections": 0,
            "sqlExecution": 0,
            "frozenDatasetModification": 0,
            "identityInvention": 0,
            "deduplication": 0,
            "providerInference": 0,
            "lithuaniaProgrammeInvention": 0,
        },
    }

    write_json(
        REPORT_PATH,
        report,
    )

    print()
    print("GLOBAL PROJECTION")
    print("-" * 78)

    print(
        f"Countries: "
        f"{len(projected_countries)}"
    )
    print(
        f"Providers: "
        f"{len(projected_providers)}"
    )
    print(
        f"Programmes: "
        f"{len(projected_programmes)}"
    )
    print(
        f"Offerings: "
        f"{len(projected_offerings)}"
    )
    print(
        "Duplicate programme identities: "
        f"{duplicate_programmes}"
    )
    print(
        "Duplicate offering identities: "
        f"{duplicate_offerings}"
    )

    print()
    print("BLOCKERS")
    print("-" * 78)

    if blockers:
        for blocker in blockers:
            print(
                f"BLOCKER | {blocker}"
            )
    else:
        print("(none)")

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
        f"{len(failed)}"
    )
    print(
        f"Dry-run pass: "
        f"{dry_run_pass}"
    )
    print(
        f"Import ready: "
        f"{import_ready}"
    )
    print(
        f"Blockers: "
        f"{len(blockers)}"
    )
    print(
        f"Warnings: "
        f"{len(warnings)}"
    )
    print(
        f"Status: "
        f"{status}"
    )
    print(
        f"Report: "
        f"{REPORT_PATH}"
    )
    print(
        f"Projection directory: "
        f"{OUT_DIR}"
    )

    print()
    print("NO SUPABASE CONNECTION PERFORMED.")
    print("NO SQL EXECUTED.")
    print("NO FROZEN DATASET MODIFIED.")
    print("NO IDENTITY INVENTED.")
    print("NO DUPLICATE COLLAPSED.")
    print("NO PROVIDER INFERRED.")
    print("NO LT PROGRAMME INVENTED.")

    return 0 if dry_run_pass else 1


if __name__ == "__main__":
    sys.exit(main())
