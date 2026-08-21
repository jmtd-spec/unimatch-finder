#!/usr/bin/env python3

import hashlib
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path


# ============================================================
# V5.248 — SUPABASE CANONICAL PROJECTION DRY-RUN
#
# PRECONDITIONS:
# V5.246D =
# GLOBAL_CANONICAL_MAPPING_HUMAN_APPROVAL_PASS
#
# V5.247 =
# SUPABASE_TARGET_SCHEMA_GENERATION_PASS
#
# PURPOSE:
# Simulate the projection of the 15 frozen match-ready
# datasets into the future Supabase canonical model.
#
# THIS SCRIPT DOES NOT:
# - connect to Supabase
# - execute SQL
# - modify frozen datasets
# - invent identities
# - infer providers
# - infer levels/languages/credits/tuition
# - force LT offerings into programmes
#
# IMPORTANT:
# Incompatibilities between approved mappings and the target
# SQL schema MUST be reported, not hidden.
# ============================================================


REGISTRY_PATH = Path(
    "scripts/data/v5-bulk/"
    "frozen-countries.json"
)

MAPPING_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246d-human-approved-canonical-mappings.json"
)

SCHEMA_REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5247-supabase-target-schema-report.json"
)

OUT_DIR = Path(
    "scripts/data/v5-dry-run/"
    "v5248"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5248-supabase-canonical-projection-dry-run.json"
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
        return (
            payload,
            "$",
            "root",
        )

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
            return (
                value,
                f"$.{key}",
                "programme",
            )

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
    """
    Read an explicitly approved source path.

    Supported examples:
      name
      provider.name
      source_record.institution_en
      languages[]
      subjectAreas[].name
      offerings[].provider.name

    Arrays are preserved as arrays.

    ZERO semantic conversion is performed.
    """

    if path is None:
        return None

    parts = split_path(path)

    current = [value]

    for part in parts:
        is_array = (
            part.endswith("[]")
        )

        key = (
            part[:-2]
            if is_array
            else part
        )

        next_values = []

        for item in current:
            if not isinstance(
                item,
                dict,
            ):
                continue

            child = item.get(
                key
            )

            if is_array:
                if isinstance(
                    child,
                    list,
                ):
                    next_values.extend(
                        child
                    )

            else:
                if child is not None:
                    next_values.append(
                        child
                    )

        current = (
            next_values
        )

        if not current:
            return None

    if len(current) == 1:
        return current[0]

    return current


def missing(value):
    if value is None:
        return True

    if isinstance(
        value,
        str,
    ):
        return not value.strip()

    if isinstance(
        value,
        list,
    ):
        return len(value) == 0

    return False


def stable_hash(value):
    serialized = json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
        default=str,
    )

    return hashlib.sha256(
        serialized.encode(
            "utf-8"
        )
    ).hexdigest()


def json_safe_value(value):
    if value is None:
        return None

    if isinstance(
        value,
        (
            str,
            int,
            float,
            bool,
            list,
            dict,
        ),
    ):
        return value

    return str(value)


def mapping_for(
    mapping_country,
    concept,
):
    info = (
        mapping_country[
            "concepts"
        ][concept]
    )

    status = info.get(
        "status"
    )

    if status == "NOT_AVAILABLE":
        return {
            "targetLevel":
                info.get(
                    "targetLevel"
                ),

            "sourcePath":
                None,

            "status":
                status,
        }

    if status != "APPROVED_HUMAN":
        raise RuntimeError(
            f"mapping not human-approved: "
            f"{mapping_country['countryCode']}:"
            f"{concept}:{status}"
        )

    return info


def get_concept_value(
    source_record,
    mapping_country,
    concept,
):
    info = mapping_for(
        mapping_country,
        concept,
    )

    path = info.get(
        "sourcePath"
    )

    if path is None:
        return None

    return extract_path(
        source_record,
        path,
    )


def make_provider_key(
    country_code,
    provider_name,
):
    """
    Exact explicit-value grouping only.

    This is a DRY-RUN projection key,
    NOT an inferred source provider ID.
    """

    if missing(
        provider_name
    ):
        return None

    return stable_hash({
        "countryCode":
            country_code,

        "explicitProviderName":
            provider_name,
    })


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
        )
        + "\n",
        encoding="utf-8",
    )


def main():
    print(
        "V5.248 — SUPABASE CANONICAL "
        "PROJECTION DRY-RUN"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:           0")
    print("  Supabase connections:       0")
    print("  SQL execution:              0")
    print("  frozen dataset modification:0")
    print("  mapping modification:       0")
    print("  programme identity inference:0")
    print("  provider inference:         0")
    print("  study-level inference:      0")
    print("  language inference:         0")
    print("  credits inference:          0")
    print("  tuition inference:          0")
    print("  LT programme invention:     0")
    print()

    try:
        registry = load_json(
            REGISTRY_PATH
        )

        mappings = load_json(
            MAPPING_PATH
        )

        schema_report = load_json(
            SCHEMA_REPORT_PATH
        )

    except Exception as exc:
        print(
            f"FAIL: "
            f"{type(exc).__name__}: "
            f"{exc}"
        )
        return 1

    if (
        mappings.get(
            "status"
        )
        !=
        "GLOBAL_CANONICAL_MAPPING_HUMAN_APPROVAL_PASS"
    ):
        print(
            "FAIL: V5.246D human approval "
            "not confirmed."
        )
        return 1

    if (
        schema_report.get(
            "status"
        )
        !=
        "SUPABASE_TARGET_SCHEMA_GENERATION_PASS"
    ):
        print(
            "FAIL: V5.247 schema generation "
            "not confirmed."
        )
        return 1

    mapping_by_country = {
        country[
            "countryCode"
        ]: country
        for country
        in mappings[
            "countries"
        ]
    }

    # ========================================================
    # TARGET COLLECTIONS
    # ========================================================

    projected_countries = []

    projected_providers = {}

    projected_programmes = []

    projected_offerings = []

    country_reports = []

    global_blockers = []

    global_warnings = []

    # ========================================================
    # COUNTRY LOOP
    # ========================================================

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

        mapping = mapping_by_country.get(
            code
        )

        if mapping is None:
            global_blockers.append(
                f"{code}: approved mapping missing"
            )
            continue

        try:
            payload = load_json(
                source_path
            )
        except Exception as exc:
            global_blockers.append(
                f"{code}: dataset load failed: "
                f"{exc}"
            )
            continue

        records, collection_path, kind = (
            find_primary_collection(
                payload
            )
        )

        if records is None:
            global_blockers.append(
                f"{code}: primary collection missing"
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
                str(
                    source_path
                ),

            "source_metadata": {
                "registry":
                    registry_entry,
            },
        })

        programme_count = 0
        offering_count = 0
        provider_mentions = 0

        missing_programme_identity = 0
        duplicate_programme_identity = 0

        missing_programme_name = 0
        missing_provider_name = 0

        source_programme_ids = []

        local_programmes = []
        local_offerings = []

        # ====================================================
        # OFFERING-LEVEL SOURCE
        # ====================================================

        if (
            mapping[
                "sourceCollectionKind"
            ]
            == "offering"
        ):
            if code != "LT":
                global_warnings.append(
                    f"{code}: offering-level source "
                    "encountered"
                )

            for index, record in enumerate(
                records
            ):
                offering_identity = (
                    get_concept_value(
                        record,
                        mapping,
                        "programme_identity",
                    )
                )

                provider_name = (
                    get_concept_value(
                        record,
                        mapping,
                        "provider_name",
                    )
                )

                programme_name = (
                    get_concept_value(
                        record,
                        mapping,
                        "programme_name",
                    )
                )

                provider_key = (
                    make_provider_key(
                        code,
                        provider_name,
                    )
                )

                if provider_key:
                    provider_mentions += 1

                    projected_providers[
                        provider_key
                    ] = {
                        "projectionKey":
                            provider_key,

                        "country_code":
                            code,

                        # Deliberately NULL.
                        "source_provider_id":
                            None,

                        "name":
                            provider_name,

                        "source_metadata": {
                            "identityPolicy":
                                "exact explicit provider name "
                                "for dry-run grouping only",
                        },
                    }

                if missing(
                    provider_name
                ):
                    missing_provider_name += 1

                if missing(
                    programme_name
                ):
                    missing_programme_name += 1

                if missing(
                    offering_identity
                ):
                    global_blockers.append(
                        f"{code}: offering record "
                        f"{index + 1} has no approved "
                        "explicit identity"
                    )
                    continue

                offering_row = {
                    "country_code":
                        code,

                    "programme_projection_key":
                        None,

                    "provider_projection_key":
                        provider_key,

                    "source_offering_id":
                        str(
                            offering_identity
                        ),

                    "programme_name":
                        programme_name,

                    "degree":
                        get_concept_value(
                            record,
                            mapping,
                            "degree",
                        ),

                    "study_level":
                        get_concept_value(
                            record,
                            mapping,
                            "study_level",
                        ),

                    "study_language":
                        get_concept_value(
                            record,
                            mapping,
                            "study_language",
                        ),

                    "field_of_study":
                        get_concept_value(
                            record,
                            mapping,
                            "field_of_study",
                        ),

                    "credits":
                        get_concept_value(
                            record,
                            mapping,
                            "credits",
                        ),

                    "tuition":
                        get_concept_value(
                            record,
                            mapping,
                            "tuition",
                        ),

                    "location":
                        get_concept_value(
                            record,
                            mapping,
                            "location",
                        ),

                    "source_url":
                        get_concept_value(
                            record,
                            mapping,
                            "source_url",
                        ),

                    "source_metadata": {
                        "sourceRecordHash":
                            stable_hash(
                                record
                            ),

                        "sourceCollectionKind":
                            "offering",
                    },
                }

                local_offerings.append(
                    offering_row
                )

            offering_count = len(
                local_offerings
            )

        # ====================================================
        # PROGRAMME / ROOT-RECORD SOURCE
        # ====================================================

        else:
            identity_mapping = (
                mapping[
                    "concepts"
                ][
                    "programme_identity"
                ]
            )

            identity_available = (
                identity_mapping.get(
                    "status"
                )
                == "APPROVED_HUMAN"
                and identity_mapping.get(
                    "sourcePath"
                )
                is not None
            )

            # Critical schema compatibility gate.
            if not identity_available:
                global_blockers.append(
                    f"{code}: programme_identity "
                    "NOT_AVAILABLE but target schema "
                    "requires programmes."
                    "source_programme_id NOT NULL"
                )

            for index, record in enumerate(
                records
            ):
                programme_identity = (
                    get_concept_value(
                        record,
                        mapping,
                        "programme_identity",
                    )
                )

                programme_name = (
                    get_concept_value(
                        record,
                        mapping,
                        "programme_name",
                    )
                )

                provider_name = (
                    get_concept_value(
                        record,
                        mapping,
                        "provider_name",
                    )
                )

                if missing(
                    programme_identity
                ):
                    missing_programme_identity += 1

                else:
                    source_programme_ids.append(
                        str(
                            programme_identity
                        )
                    )

                if missing(
                    programme_name
                ):
                    missing_programme_name += 1

                if missing(
                    provider_name
                ):
                    missing_provider_name += 1

                provider_key = (
                    make_provider_key(
                        code,
                        provider_name,
                    )
                )

                if provider_key:
                    provider_mentions += 1

                    projected_providers[
                        provider_key
                    ] = {
                        "projectionKey":
                            provider_key,

                        "country_code":
                            code,

                        "source_provider_id":
                            None,

                        "name":
                            provider_name,

                        "source_metadata": {
                            "identityPolicy":
                                "exact explicit provider name "
                                "for dry-run grouping only",
                        },
                    }

                if missing(
                    programme_identity
                ):
                    # Do NOT create programme with invented ID.
                    continue

                programme_projection_key = (
                    stable_hash({
                        "countryCode":
                            code,

                        "sourceProgrammeId":
                            str(
                                programme_identity
                            ),
                    })
                )

                programme_row = {
                    "projectionKey":
                        programme_projection_key,

                    "country_code":
                        code,

                    "source_programme_id":
                        str(
                            programme_identity
                        ),

                    "primary_provider_projection_key":
                        provider_key,

                    "name":
                        programme_name,

                    "degree":
                        get_concept_value(
                            record,
                            mapping,
                            "degree",
                        ),

                    "study_level":
                        get_concept_value(
                            record,
                            mapping,
                            "study_level",
                        ),

                    "field_of_study":
                        get_concept_value(
                            record,
                            mapping,
                            "field_of_study",
                        ),

                    "credits":
                        get_concept_value(
                            record,
                            mapping,
                            "credits",
                        ),

                    "study_language":
                        get_concept_value(
                            record,
                            mapping,
                            "study_language",
                        ),

                    "source_url":
                        get_concept_value(
                            record,
                            mapping,
                            "source_url",
                        ),

                    "source_metadata": {
                        "sourceRecordHash":
                            stable_hash(
                                record
                            ),

                        "sourceCollectionPath":
                            collection_path,
                    },
                }

                local_programmes.append(
                    programme_row
                )

                # --------------------------------------------
                # Explicit source offerings[] if present.
                # --------------------------------------------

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
                    for offering_index, source_offering in enumerate(
                        explicit_offerings
                    ):
                        if not isinstance(
                            source_offering,
                            dict,
                        ):
                            continue

                        explicit_offering_id = (
                            source_offering.get(
                                "offeringId"
                            )
                        )

                        # If source has no explicit offering ID,
                        # do NOT fabricate one.
                        if missing(
                            explicit_offering_id
                        ):
                            global_warnings.append(
                                f"{code}: programme "
                                f"{programme_identity} has "
                                "offering without explicit "
                                "offeringId; skipped"
                            )
                            continue

                        offering_provider_name = None

                        provider_obj = (
                            source_offering.get(
                                "provider"
                            )
                        )

                        if isinstance(
                            provider_obj,
                            dict,
                        ):
                            offering_provider_name = (
                                provider_obj.get(
                                    "name"
                                )
                            )

                        offering_provider_key = (
                            make_provider_key(
                                code,
                                offering_provider_name,
                            )
                        )

                        if offering_provider_key:
                            projected_providers[
                                offering_provider_key
                            ] = {
                                "projectionKey":
                                    offering_provider_key,

                                "country_code":
                                    code,

                                "source_provider_id":
                                    (
                                        provider_obj.get(
                                            "id"
                                        )
                                        if isinstance(
                                            provider_obj,
                                            dict,
                                        )
                                        else None
                                    ),

                                "name":
                                    offering_provider_name,

                                "source_metadata": {
                                    "source":
                                        "explicit offering provider",
                                },
                            }

                        location_value = None

                        location_obj = (
                            source_offering.get(
                                "location"
                            )
                        )

                        if isinstance(
                            location_obj,
                            dict,
                        ):
                            location_value = (
                                location_obj.get(
                                    "name"
                                )
                            )

                        if (
                            location_value is None
                            and isinstance(
                                provider_obj,
                                dict,
                            )
                        ):
                            location_value = (
                                provider_obj.get(
                                    "city"
                                )
                            )

                        source_meta = (
                            source_offering.get(
                                "source"
                            )
                        )

                        offering_url = None

                        if isinstance(
                            source_meta,
                            dict,
                        ):
                            offering_url = (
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
                                offering_provider_key,

                            "source_offering_id":
                                str(
                                    explicit_offering_id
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
                                location_value,

                            "source_url":
                                offering_url,

                            "source_metadata": {
                                "sourceRecordHash":
                                    stable_hash(
                                        source_offering
                                    ),

                                "source":
                                    "explicit nested offering",
                            },
                        })

            programme_count = len(
                local_programmes
            )

            offering_count = len(
                local_offerings
            )

            duplicate_programme_identity = (
                len(
                    source_programme_ids
                )
                - len(
                    set(
                        source_programme_ids
                    )
                )
            )

            if (
                duplicate_programme_identity
                > 0
            ):
                global_blockers.append(
                    f"{code}: "
                    f"{duplicate_programme_identity} "
                    "duplicate approved programme "
                    "identity rows"
                )

        projected_programmes.extend(
            local_programmes
        )

        projected_offerings.extend(
            local_offerings
        )

        country_report = {
            "countryCode":
                code,

            "country":
                country_name,

            "sourceCollectionKind":
                mapping[
                    "sourceCollectionKind"
                ],

            "sourceRecords":
                len(
                    records
                ),

            "projectedProgrammes":
                programme_count,

            "projectedOfferings":
                offering_count,

            "providerMentions":
                provider_mentions,

            "missingProgrammeIdentity":
                missing_programme_identity,

            "duplicateProgrammeIdentity":
                duplicate_programme_identity,

            "missingProgrammeName":
                missing_programme_name,

            "missingProviderName":
                missing_provider_name,
        }

        country_reports.append(
            country_report
        )

        print(
            f"{code} | "
            f"source={len(records):>6} | "
            f"programmes={programme_count:>6} | "
            f"offerings={offering_count:>6} | "
            f"missing_id="
            f"{missing_programme_identity:>6}"
        )

    # ========================================================
    # GLOBAL IDENTITY AUDIT
    # ========================================================

    programme_identity_pairs = [
        (
            row[
                "country_code"
            ],
            row[
                "source_programme_id"
            ],
        )
        for row in projected_programmes
    ]

    offering_identity_pairs = [
        (
            row[
                "country_code"
            ],
            row[
                "source_offering_id"
            ],
        )
        for row in projected_offerings
    ]

    duplicate_projected_programmes = (
        len(
            programme_identity_pairs
        )
        - len(
            set(
                programme_identity_pairs
            )
        )
    )

    duplicate_projected_offerings = (
        len(
            offering_identity_pairs
        )
        - len(
            set(
                offering_identity_pairs
            )
        )
    )

    if duplicate_projected_programmes:
        global_blockers.append(
            "GLOBAL: duplicate projected "
            f"programme identities="
            f"{duplicate_projected_programmes}"
        )

    if duplicate_projected_offerings:
        global_blockers.append(
            "GLOBAL: duplicate projected "
            f"offering identities="
            f"{duplicate_projected_offerings}"
        )

    # ========================================================
    # NULL PROFILE
    # ========================================================

    programme_nulls = {}

    programme_fields = (
        "name",
        "degree",
        "study_level",
        "field_of_study",
        "credits",
        "study_language",
        "source_url",
        "primary_provider_projection_key",
    )

    for field in programme_fields:
        programme_nulls[
            field
        ] = sum(
            1
            for row in projected_programmes
            if missing(
                row.get(
                    field
                )
            )
        )

    offering_nulls = {}

    offering_fields = (
        "programme_projection_key",
        "provider_projection_key",
        "programme_name",
        "degree",
        "study_level",
        "study_language",
        "credits",
        "tuition",
        "location",
        "source_url",
    )

    for field in offering_fields:
        offering_nulls[
            field
        ] = sum(
            1
            for row in projected_offerings
            if missing(
                row.get(
                    field
                )
            )
        )

    # ========================================================
    # WRITE DRY-RUN ARTIFACTS
    # ========================================================

    OUT_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    write_json(
        OUT_DIR /
        "countries.json",
        projected_countries,
    )

    write_json(
        OUT_DIR /
        "providers.json",
        list(
            projected_providers.values()
        ),
    )

    write_json(
        OUT_DIR /
        "programmes.json",
        projected_programmes,
    )

    write_json(
        OUT_DIR /
        "offerings.json",
        projected_offerings,
    )

    # ========================================================
    # SCHEMA COMPATIBILITY
    # ========================================================

    italy = next(
        (
            item
            for item
            in country_reports
            if item[
                "countryCode"
            ]
            == "IT"
        ),
        None,
    )

    lithuania = next(
        (
            item
            for item
            in country_reports
            if item[
                "countryCode"
            ]
            == "LT"
        ),
        None,
    )

    italy_identity_blocker = any(
        blocker.startswith(
            "IT: programme_identity "
        )
        for blocker in global_blockers
    )

    checks = {
        "countries_15":
            len(
                projected_countries
            )
            == EXPECTED_COUNTRIES,

        "country_reports_15":
            len(
                country_reports
            )
            == EXPECTED_COUNTRIES,

        "duplicate_projected_programmes_0":
            duplicate_projected_programmes
            == 0,

        "duplicate_projected_offerings_0":
            duplicate_projected_offerings
            == 0,

        "lithuania_programmes_0":
            (
                lithuania is not None
                and lithuania[
                    "projectedProgrammes"
                ]
                == 0
            ),

        "lithuania_offerings_nonzero":
            (
                lithuania is not None
                and lithuania[
                    "projectedOfferings"
                ]
                > 0
            ),

        # This SHOULD currently fail / be blocked
        # unless the schema or Italy mapping is revised.
        "italy_programme_identity_schema_compatible":
            not italy_identity_blocker,
    }

    failed_checks = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    # Dry-run execution itself is successful if all source
    # datasets were projected and blockers are reported
    # faithfully. Import readiness is a separate result.
    dry_run_pass = (
        len(
            projected_countries
        )
        == EXPECTED_COUNTRIES
        and len(
            country_reports
        )
        == EXPECTED_COUNTRIES
    )

    import_ready = (
        len(
            global_blockers
        )
        == 0
        and len(
            failed_checks
        )
        == 0
    )

    status = (
        "SUPABASE_CANONICAL_PROJECTION_DRY_RUN_PASS_IMPORT_READY"
        if import_ready
        else
        "SUPABASE_CANONICAL_PROJECTION_DRY_RUN_PASS_WITH_BLOCKERS"
        if dry_run_pass
        else
        "SUPABASE_CANONICAL_PROJECTION_DRY_RUN_FAILED"
    )

    report = {
        "version":
            "V5.248",

        "countries":
            country_reports,

        "global": {
            "projectedCountries":
                len(
                    projected_countries
                ),

            "projectedProviders":
                len(
                    projected_providers
                ),

            "projectedProgrammes":
                len(
                    projected_programmes
                ),

            "projectedOfferings":
                len(
                    projected_offerings
                ),

            "duplicateProgrammeIdentities":
                duplicate_projected_programmes,

            "duplicateOfferingIdentities":
                duplicate_projected_offerings,
        },

        "nullProfile": {
            "programmes":
                programme_nulls,

            "offerings":
                offering_nulls,
        },

        "blockers":
            global_blockers,

        "warnings":
            global_warnings,

        "checks":
            checks,

        "failedChecks":
            failed_checks,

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
            "networkRequests":
                0,

            "supabaseConnections":
                0,

            "sqlExecution":
                0,

            "frozenDatasetModified":
                False,

            "identityInference":
                False,

            "providerInference":
                False,

            "studyLevelInference":
                False,

            "studyLanguageInference":
                False,

            "creditsInference":
                False,

            "tuitionInference":
                False,

            "lithuaniaProgrammeInvention":
                False,
        },
    }

    write_json(
        REPORT_PATH,
        report,
    )

    # ========================================================
    # TERMINAL
    # ========================================================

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
        f"{duplicate_projected_programmes}"
    )

    print(
        "Duplicate offering identities: "
        f"{duplicate_projected_offerings}"
    )

    print()
    print("SCHEMA / IMPORT BLOCKERS")
    print("-" * 78)

    if global_blockers:
        for blocker in global_blockers:
            print(
                f"BLOCKER | {blocker}"
            )
    else:
        print(
            "(none)"
        )

    print()
    print("PROGRAMME NULL PROFILE")
    print("-" * 78)

    for field, count in (
        programme_nulls.items()
    ):
        print(
            f"{field:<36} "
            f"{count}"
        )

    print()
    print("OFFERING NULL PROFILE")
    print("-" * 78)

    for field, count in (
        offering_nulls.items()
    ):
        print(
            f"{field:<36} "
            f"{count}"
        )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in (
        checks.items()
    ):
        print(
            f'{"PASS" if passed else "FAIL"} '
            f'| {name}'
        )

    print()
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
        f"{len(global_blockers)}"
    )

    print(
        f"Warnings: "
        f"{len(global_warnings)}"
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
    print("NO PROVIDER INFERRED.")
    print("NO STUDY LEVEL INFERRED.")
    print("NO STUDY LANGUAGE INFERRED.")
    print("NO CREDITS INFERRED.")
    print("NO TUITION INFERRED.")
    print("NO LT PROGRAMME INVENTED.")

    # A blocker is an expected dry-run discovery,
    # not a script execution failure.
    return (
        0
        if dry_run_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(
        main()
    )
