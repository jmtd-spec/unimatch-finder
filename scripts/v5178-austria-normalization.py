#!/usr/bin/env python3

import json
import sys
from pathlib import Path

# ============================================================
# V5.178 — AUSTRIA NORMALIZATION
#
# INPUT:
# scripts/data/v5-raw/austria-studien-v5174.json
#
# VALIDATED RULES:
# - canonical programme identity = studium_id
# - kennzahl1 is NOT a programme identity
# - NO programme deduplication
# - NO duplicate-signature deduplication
# - comma provider split authorized ONLY because V5.177 showed
#   19/19 comma values have all components explicitly attested
#   as standalone providers in the same official source
# - slash is NOT a provider separator
# - duplicate providers inside one comma value are collapsed
#   only at offering level
# - missing provider => pending
# - NO study language inference
# - programme type copied from explicit typ_de / typ_en only
# - multidisciplinary source metadata preserved
# - frozen countries untouched
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

RAW_PATH = Path(
    "scripts/data/v5-raw/"
    "austria-studien-v5174.json"
)

OUT_PATH = Path(
    "scripts/data/v5-normalized/"
    "austria-programmes-v5178.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5178-austria-normalization-report.json"
)


def split_explicit_providers(value):
    """
    Authorized by V5.177 only for comma-containing provider values.

    No slash split.
    No semicolon split.
    No free-text inference.

    Duplicate provider components are collapsed while preserving order.
    """

    if value is None or value == "":
        return []

    if "," not in value:
        return [value]

    raw_parts = [
        part.strip()
        for part in value.split(",")
        if part.strip()
    ]

    seen = set()
    result = []

    for part in raw_parts:
        if part not in seen:
            seen.add(part)
            result.append(part)

    return result


def semicolon_values(value):
    """
    Preserve explicit multi-valued classification metadata.

    This is a structural split of an explicit source list.
    No semantic inference.
    """

    if value is None or value == "":
        return []

    if not isinstance(value, str):
        return [value]

    return [
        part.strip()
        for part in value.split(";")
        if part.strip()
    ]


def main():
    print("V5.178 — AUSTRIA NORMALIZATION")
    print("=" * 74)
    print(f"Input: {RAW_PATH}")
    print()
    print("NORMALIZATION RULES:")
    print("  canonical programme key: studium_id")
    print("  kennzahl1 deduplication: FORBIDDEN")
    print("  signature deduplication: FORBIDDEN")
    print("  comma provider split:    AUTHORIZED BY V5.177")
    print("  slash provider split:    FORBIDDEN")
    print("  provider inference:      FORBIDDEN")
    print("  study language inference:FORBIDDEN")
    print()

    if not RAW_PATH.exists():
        print("FAIL: raw input missing.")
        return 1

    try:
        payload = json.loads(
            RAW_PATH.read_text(encoding="utf-8")
        )
    except Exception as exc:
        print(
            "FAIL: cannot read raw JSON: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    records = payload.get("items")

    if not isinstance(records, list):
        print("FAIL: $.items is not an array.")
        return 1

    if any(not isinstance(r, dict) for r in records):
        print("FAIL: non-object source record found.")
        return 1

    # --------------------------------------------------------
    # Hard identity gate
    # --------------------------------------------------------

    ids = [
        record.get("studium_id")
        for record in records
    ]

    if any(value is None for value in ids):
        print("FAIL: missing studium_id.")
        return 1

    if len(set(ids)) != len(ids):
        print("FAIL: duplicate studium_id.")
        return 1

    # --------------------------------------------------------
    # Normalize programme objects + offerings
    # --------------------------------------------------------

    programmes = []
    offerings = []
    pending = []

    provider_values_used = set()

    multi_provider_programmes = 0
    multidisciplinary_group_programmes = 0
    multidisciplinary_subgroup_programmes = 0

    collapsed_duplicate_provider_components = 0

    for record in records:
        programme_id = record.get("studium_id")

        groups_de = semicolon_values(
            record.get("gruppe_de")
        )
        groups_en = semicolon_values(
            record.get("gruppe_en")
        )

        subgroups_de = semicolon_values(
            record.get("subgruppe_de")
        )
        subgroups_en = semicolon_values(
            record.get("subgruppe_en")
        )

        if len(groups_de) > 1:
            multidisciplinary_group_programmes += 1

        if len(subgroups_de) > 1:
            multidisciplinary_subgroup_programmes += 1

        raw_provider = record.get(
            "institution_de"
        )

        raw_parts = (
            [
                part.strip()
                for part in raw_provider.split(",")
                if part.strip()
            ]
            if isinstance(raw_provider, str)
            and "," in raw_provider
            else (
                [raw_provider]
                if raw_provider
                else []
            )
        )

        providers = split_explicit_providers(
            raw_provider
        )

        collapsed_duplicate_provider_components += (
            len(raw_parts) - len(providers)
        )

        if len(providers) > 1:
            multi_provider_programmes += 1

        programme = {
            "country": "AT",
            "programme_id": programme_id,

            "name_de": record.get("studium_de"),
            "name_en": record.get("studium_en"),

            "kennzahl1": record.get("kennzahl1"),
            "kennzahl2": record.get("kennzahl2"),
            "kennzahl3": record.get("kennzahl3"),

            "programme_type_de": record.get(
                "typ_de"
            ),
            "programme_type_en": record.get(
                "typ_en"
            ),

            # Explicit source values only.
            # No inferred study level.
            "study_level_de": record.get(
                "typ_de"
            ),
            "study_level_en": record.get(
                "typ_en"
            ),

            # Explicit source language fields only.
            # These are expected to remain null.
            "study_language_de": record.get(
                "sprache_de"
            ),
            "study_language_en": record.get(
                "sprache_en"
            ),

            "academic_degree_de": record.get(
                "akadgrad_de"
            ),
            "academic_degree_en": record.get(
                "akadgrad_en"
            ),

            "duration_de": record.get(
                "studiendauer_de"
            ),
            "duration_en": record.get(
                "studiendauer_en"
            ),

            "location_de": record.get("ort_de"),
            "location_en": record.get("ort_en"),

            "higher_education_type_de": record.get(
                "hochschule_de"
            ),
            "higher_education_type_en": record.get(
                "hochschule_en"
            ),

            "direction_de": record.get(
                "richtung_de"
            ),
            "direction_en": record.get(
                "richtung_en"
            ),
            "subdirection_de": record.get(
                "subrichtung_de"
            ),
            "subdirection_en": record.get(
                "subrichtung_en"
            ),

            # Preserve raw source strings AND explicit split arrays.
            "group_de_raw": record.get(
                "gruppe_de"
            ),
            "group_en_raw": record.get(
                "gruppe_en"
            ),
            "groups_de": groups_de,
            "groups_en": groups_en,

            "subgroup_de_raw": record.get(
                "subgruppe_de"
            ),
            "subgroup_en_raw": record.get(
                "subgruppe_en"
            ),
            "subgroups_de": subgroups_de,
            "subgroups_en": subgroups_en,

            "programme_info_url_de": record.get(
                "studieninfourl_de"
            ),
            "programme_info_url_en": record.get(
                "studieninfourl_en"
            ),
            "curriculum_url_de": record.get(
                "studienplanurl_de"
            ),
            "curriculum_url_en": record.get(
                "studienplanurl_en"
            ),

            "raw_provider_value_de": record.get(
                "institution_de"
            ),
            "raw_provider_value_en": record.get(
                "institution_en"
            ),

            "provider_count": len(providers),

            "source_last_updated": record.get(
                "lastupdated"
            ),

            # Keep full original source record for traceability.
            "source_record": record,
        }

        programmes.append(programme)

        if not providers:
            pending.append(
                {
                    "programme_id": programme_id,
                    "name_de": record.get(
                        "studium_de"
                    ),
                    "name_en": record.get(
                        "studium_en"
                    ),
                    "kennzahl1": record.get(
                        "kennzahl1"
                    ),
                    "reason": (
                        "SOURCE_PROVIDER_MISSING"
                    ),
                }
            )
            continue

        for provider in providers:
            provider_values_used.add(provider)

            offerings.append(
                {
                    "programme_id": programme_id,
                    "provider": provider,

                    # Preserve raw registry representation.
                    "raw_provider_value_de": record.get(
                        "institution_de"
                    ),
                    "raw_provider_value_en": record.get(
                        "institution_en"
                    ),
                }
            )

    # --------------------------------------------------------
    # Offering uniqueness gate
    # --------------------------------------------------------

    offering_keys = [
        (
            offering["programme_id"],
            offering["provider"],
        )
        for offering in offerings
    ]

    duplicate_offerings = (
        len(offering_keys)
        - len(set(offering_keys))
    )

    # --------------------------------------------------------
    # QA
    # --------------------------------------------------------

    missing_names = sum(
        not programme.get("name_de")
        for programme in programmes
    )

    missing_types = sum(
        not programme.get(
            "programme_type_de"
        )
        for programme in programmes
    )

    language_non_null = sum(
        bool(programme.get("study_language_de"))
        or bool(programme.get("study_language_en"))
        for programme in programmes
    )

    programme_count = len(programmes)
    resolved_programmes = (
        programme_count - len(pending)
    )

    quality_pass = (
        programme_count == 2546
        and len(set(
            p["programme_id"]
            for p in programmes
        )) == 2546
        and len(pending) == 5
        and missing_names == 0
        and missing_types == 0
        and duplicate_offerings == 0
        and language_non_null == 0
    )

    status = (
        "AUSTRIA_NORMALIZATION_PASS"
        if quality_pass
        else
        "AUSTRIA_NORMALIZATION_NEEDS_REVIEW"
    )

    document = {
        "version": "V5.178",
        "country": "Austria",
        "country_code": "AT",
        "status": status,

        "source": {
            "dataset_uuid": (
                "ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1"
            ),
            "distribution": (
                "Studiengänge (mit allen Details)"
            ),
            "url": (
                "https://extapp.noc-science.at/"
                "apex/shibb/api/v1/studien"
            ),
        },

        "normalization_policy": {
            "canonical_programme_identity": (
                "studium_id"
            ),
            "kennzahl1_deduplication": False,
            "duplicate_signature_deduplication": False,
            "comma_provider_split": True,
            "comma_provider_split_basis": (
                "V5.177: all 19 comma-containing "
                "provider values had every component "
                "explicitly attested as a standalone "
                "provider in the same official source."
            ),
            "slash_provider_split": False,
            "provider_inference": False,
            "study_level_inference": False,
            "study_language_inference": False,
            "missing_provider_policy": "pending",
        },

        "counts": {
            "programmes": programme_count,
            "resolved_programmes": resolved_programmes,
            "pending_programmes": len(pending),
            "offerings": len(offerings),
            "unique_offering_keys": len(
                set(offering_keys)
            ),
            "unique_normalized_providers": len(
                provider_values_used
            ),
            "multi_provider_programmes": (
                multi_provider_programmes
            ),
            "multi_group_programmes": (
                multidisciplinary_group_programmes
            ),
            "multi_subgroup_programmes": (
                multidisciplinary_subgroup_programmes
            ),
        },

        "programmes": programmes,
        "offerings": offerings,
        "pending": pending,
    }

    OUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT_PATH.write_text(
        json.dumps(
            document,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    report = {
        "version": "V5.178",
        "country": "Austria",
        "status": status,
        "quality_pass": quality_pass,

        "programmes": programme_count,
        "resolved_programmes": resolved_programmes,
        "pending_programmes": len(pending),

        "offerings": len(offerings),
        "duplicate_offerings": duplicate_offerings,

        "unique_normalized_providers": len(
            provider_values_used
        ),

        "multi_provider_programmes": (
            multi_provider_programmes
        ),

        "multi_group_programmes": (
            multidisciplinary_group_programmes
        ),

        "multi_subgroup_programmes": (
            multidisciplinary_subgroup_programmes
        ),

        "collapsed_duplicate_provider_components": (
            collapsed_duplicate_provider_components
        ),

        "missing_names": missing_names,
        "missing_types": missing_types,

        "study_language_non_null": (
            language_non_null
        ),
        "study_language_inference": False,

        "pending": pending,

        "constraints": {
            "network_requests": 0,
            "provider_inference": False,
            "study_level_inference": False,
            "study_language_inference": False,
            "programme_deduplication": False,
            "kennzahl1_deduplication": False,
            "frozen_countries_touched": False,
            "supabase_touched": False,
            "app_tsx_touched": False,
            "matching_touched": False,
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

    # --------------------------------------------------------
    # Terminal output
    # --------------------------------------------------------

    print("NORMALIZATION")
    print("-" * 74)
    print(
        f"Programmes: {programme_count}"
    )
    print(
        f"Resolved programmes: {resolved_programmes}"
    )
    print(
        f"Pending programmes: {len(pending)}"
    )
    print(
        f"Programme × provider offerings: "
        f"{len(offerings)}"
    )
    print(
        f"Unique normalized providers: "
        f"{len(provider_values_used)}"
    )
    print(
        f"Multi-provider programmes: "
        f"{multi_provider_programmes}"
    )

    print()
    print("MULTIDISCIPLINARY")
    print("-" * 74)
    print(
        "Multiple groups: "
        f"{multidisciplinary_group_programmes}"
    )
    print(
        "Multiple subgroups: "
        f"{multidisciplinary_subgroup_programmes}"
    )

    print()
    print("QUALITY")
    print("-" * 74)
    print(
        f"Missing names: {missing_names}"
    )
    print(
        f"Missing explicit programme types: "
        f"{missing_types}"
    )
    print(
        "Study language non-null: "
        f"{language_non_null}"
    )
    print(
        f"Duplicate offerings: "
        f"{duplicate_offerings}"
    )
    print(
        "Collapsed duplicate provider components: "
        f"{collapsed_duplicate_provider_components}"
    )

    print()
    print("PENDING")
    print("-" * 74)

    for item in pending:
        print(
            f"id={item['programme_id']} | "
            f"{item['name_de']!r} | "
            f"kennzahl1={item['kennzahl1']!r} | "
            f"{item['reason']}"
        )

    print()
    print(f"Quality pass: {quality_pass}")
    print(f"Status: {status}")
    print(f"Normalized: {OUT_PATH}")
    print(f"Report: {REPORT_PATH}")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
