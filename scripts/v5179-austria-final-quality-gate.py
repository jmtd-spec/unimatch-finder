#!/usr/bin/env python3

import json
import sys
from collections import Counter
from pathlib import Path

# ============================================================
# V5.179 — AUSTRIA FINAL QUALITY GATE
#
# INPUTS:
# - V5.174 raw official source
# - V5.178 normalized dataset
#
# PURPOSE:
# Final local audit before freeze.
#
# HARD GATES:
# - ZERO network requests
# - ZERO source modification
# - ZERO normalized dataset modification
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO programme deduplication
# - ZERO frozen-country modification
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

RAW_PATH = Path(
    "scripts/data/v5-raw/"
    "austria-studien-v5174.json"
)

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "austria-programmes-v5178.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5179-austria-final-quality-gate.json"
)

EXPECTED_PENDING_IDS = {
    3523,
    3824,
    3825,
    3842,
    3992,
}


def fail(message):
    print(f"FAIL: {message}")
    return 1


def main():
    print("V5.179 — AUSTRIA FINAL QUALITY GATE")
    print("=" * 76)
    print(f"Raw:        {RAW_PATH}")
    print(f"Normalized: {NORMALIZED_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:              0")
    print("  source modification:           0")
    print("  normalized modification:       0")
    print("  provider inference:            0")
    print("  study-level inference:         0")
    print("  study-language inference:      0")
    print("  programme deduplication:       0")
    print()

    if not RAW_PATH.exists():
        return fail("raw V5.174 file missing")

    if not NORMALIZED_PATH.exists():
        return fail("normalized V5.178 file missing")

    try:
        raw = json.loads(
            RAW_PATH.read_text(encoding="utf-8")
        )
    except Exception as exc:
        return fail(
            f"cannot read raw JSON: "
            f"{type(exc).__name__}: {exc}"
        )

    try:
        normalized = json.loads(
            NORMALIZED_PATH.read_text(
                encoding="utf-8"
            )
        )
    except Exception as exc:
        return fail(
            f"cannot read normalized JSON: "
            f"{type(exc).__name__}: {exc}"
        )

    raw_records = raw.get("items")

    programmes = normalized.get("programmes")
    offerings = normalized.get("offerings")
    pending = normalized.get("pending")

    if not isinstance(raw_records, list):
        return fail("$.items missing in raw")

    if not isinstance(programmes, list):
        return fail("programmes missing in normalized")

    if not isinstance(offerings, list):
        return fail("offerings missing in normalized")

    if not isinstance(pending, list):
        return fail("pending missing in normalized")

    # ========================================================
    # 1. SOURCE IDENTITY
    # ========================================================

    raw_ids = [
        record.get("studium_id")
        for record in raw_records
    ]

    normalized_ids = [
        programme.get("programme_id")
        for programme in programmes
    ]

    raw_id_set = set(raw_ids)
    normalized_id_set = set(normalized_ids)

    raw_missing_ids = sum(
        value is None
        for value in raw_ids
    )

    raw_duplicate_ids = (
        len(raw_ids) - len(raw_id_set)
    )

    normalized_missing_ids = sum(
        value is None
        for value in normalized_ids
    )

    normalized_duplicate_ids = (
        len(normalized_ids)
        - len(normalized_id_set)
    )

    missing_from_normalized = sorted(
        raw_id_set - normalized_id_set
    )

    unexpected_normalized_ids = sorted(
        normalized_id_set - raw_id_set
    )

    # ========================================================
    # 2. SOURCE RECORD PRESERVATION
    # ========================================================

    raw_by_id = {
        record.get("studium_id"): record
        for record in raw_records
    }

    source_record_mismatches = []

    for programme in programmes:
        programme_id = programme.get(
            "programme_id"
        )

        original = raw_by_id.get(programme_id)
        embedded = programme.get(
            "source_record"
        )

        if embedded != original:
            source_record_mismatches.append(
                programme_id
            )

    # ========================================================
    # 3. PROGRAMME FIELD CONSISTENCY
    # ========================================================

    name_mismatches = []
    type_mismatches = []
    code_mismatches = []
    language_mismatches = []

    for programme in programmes:
        programme_id = programme.get(
            "programme_id"
        )

        source = raw_by_id.get(programme_id)

        if source is None:
            continue

        if (
            programme.get("name_de")
            != source.get("studium_de")
            or
            programme.get("name_en")
            != source.get("studium_en")
        ):
            name_mismatches.append(
                programme_id
            )

        if (
            programme.get("programme_type_de")
            != source.get("typ_de")
            or
            programme.get("programme_type_en")
            != source.get("typ_en")
        ):
            type_mismatches.append(
                programme_id
            )

        if (
            programme.get("kennzahl1")
            != source.get("kennzahl1")
            or
            programme.get("kennzahl2")
            != source.get("kennzahl2")
            or
            programme.get("kennzahl3")
            != source.get("kennzahl3")
        ):
            code_mismatches.append(
                programme_id
            )

        if (
            programme.get("study_language_de")
            != source.get("sprache_de")
            or
            programme.get("study_language_en")
            != source.get("sprache_en")
        ):
            language_mismatches.append(
                programme_id
            )

    # ========================================================
    # 4. PENDING PROVIDER AUDIT
    # ========================================================

    pending_ids = {
        item.get("programme_id")
        for item in pending
    }

    source_missing_provider_ids = {
        record.get("studium_id")
        for record in raw_records
        if not record.get("institution_de")
    }

    pending_match_source = (
        pending_ids
        == source_missing_provider_ids
        == EXPECTED_PENDING_IDS
    )

    # ========================================================
    # 5. OFFERING AUDIT
    # ========================================================

    offering_keys = [
        (
            item.get("programme_id"),
            item.get("provider"),
        )
        for item in offerings
    ]

    duplicate_offering_count = (
        len(offering_keys)
        - len(set(offering_keys))
    )

    offering_ids = {
        item.get("programme_id")
        for item in offerings
    }

    resolved_ids = (
        normalized_id_set - pending_ids
    )

    resolved_without_offering = sorted(
        resolved_ids - offering_ids
    )

    pending_with_offering = sorted(
        pending_ids & offering_ids
    )

    offering_unknown_programmes = sorted(
        offering_ids - normalized_id_set
    )

    null_provider_offerings = sum(
        not item.get("provider")
        for item in offerings
    )

    # ========================================================
    # 6. PROVIDER SPLIT AUDIT
    # ========================================================

    offerings_by_programme = {}

    for item in offerings:
        offerings_by_programme.setdefault(
            item.get("programme_id"),
            []
        ).append(item.get("provider"))

    provider_split_mismatches = []

    multi_provider_count = 0

    for record in raw_records:
        programme_id = record.get(
            "studium_id"
        )

        raw_provider = record.get(
            "institution_de"
        )

        if not raw_provider:
            expected = []
        elif "," in raw_provider:
            expected = []

            for part in raw_provider.split(","):
                part = part.strip()

                if (
                    part
                    and part not in expected
                ):
                    expected.append(part)
        else:
            expected = [raw_provider]

        actual = offerings_by_programme.get(
            programme_id,
            [],
        )

        if len(expected) > 1:
            multi_provider_count += 1

        if actual != expected:
            provider_split_mismatches.append(
                {
                    "programme_id": programme_id,
                    "raw_provider": raw_provider,
                    "expected": expected,
                    "actual": actual,
                }
            )

    # ========================================================
    # 7. MULTIDISCIPLINARY PRESERVATION
    # ========================================================

    source_multi_group_ids = set()
    source_multi_subgroup_ids = set()

    for record in raw_records:
        groups = [
            part.strip()
            for part in (
                record.get("gruppe_de") or ""
            ).split(";")
            if part.strip()
        ]

        subgroups = [
            part.strip()
            for part in (
                record.get("subgruppe_de") or ""
            ).split(";")
            if part.strip()
        ]

        if len(groups) > 1:
            source_multi_group_ids.add(
                record.get("studium_id")
            )

        if len(subgroups) > 1:
            source_multi_subgroup_ids.add(
                record.get("studium_id")
            )

    normalized_multi_group_ids = {
        programme.get("programme_id")
        for programme in programmes
        if len(
            programme.get("groups_de") or []
        ) > 1
    }

    normalized_multi_subgroup_ids = {
        programme.get("programme_id")
        for programme in programmes
        if len(
            programme.get("subgroups_de") or []
        ) > 1
    }

    multi_group_preserved = (
        source_multi_group_ids
        == normalized_multi_group_ids
    )

    multi_subgroup_preserved = (
        source_multi_subgroup_ids
        == normalized_multi_subgroup_ids
    )

    # ========================================================
    # 8. LANGUAGE AUDIT
    # ========================================================

    source_language_non_null = sum(
        bool(record.get("sprache_de"))
        or bool(record.get("sprache_en"))
        for record in raw_records
    )

    normalized_language_non_null = sum(
        bool(programme.get(
            "study_language_de"
        ))
        or bool(programme.get(
            "study_language_en"
        ))
        for programme in programmes
    )

    # ========================================================
    # 9. KENNZAHL REUSE PRESERVATION
    # ========================================================

    raw_codes = [
        record.get("kennzahl1")
        for record in raw_records
        if record.get("kennzahl1")
    ]

    code_counts = Counter(raw_codes)

    repeated_code_count = sum(
        1
        for count in code_counts.values()
        if count > 1
    )

    # ========================================================
    # 10. FINAL GATE
    # ========================================================

    checks = {
        "raw_record_count_2546": (
            len(raw_records) == 2546
        ),
        "normalized_programme_count_2546": (
            len(programmes) == 2546
        ),
        "raw_missing_ids_0": (
            raw_missing_ids == 0
        ),
        "raw_duplicate_ids_0": (
            raw_duplicate_ids == 0
        ),
        "normalized_missing_ids_0": (
            normalized_missing_ids == 0
        ),
        "normalized_duplicate_ids_0": (
            normalized_duplicate_ids == 0
        ),
        "same_programme_id_set": (
            not missing_from_normalized
            and not unexpected_normalized_ids
        ),
        "source_record_mismatches_0": (
            len(source_record_mismatches) == 0
        ),
        "name_mismatches_0": (
            len(name_mismatches) == 0
        ),
        "type_mismatches_0": (
            len(type_mismatches) == 0
        ),
        "code_mismatches_0": (
            len(code_mismatches) == 0
        ),
        "language_mismatches_0": (
            len(language_mismatches) == 0
        ),
        "pending_exactly_5": (
            len(pending) == 5
        ),
        "pending_matches_source": (
            pending_match_source
        ),
        "offerings_2573": (
            len(offerings) == 2573
        ),
        "duplicate_offerings_0": (
            duplicate_offering_count == 0
        ),
        "null_provider_offerings_0": (
            null_provider_offerings == 0
        ),
        "resolved_without_offering_0": (
            len(resolved_without_offering) == 0
        ),
        "pending_with_offering_0": (
            len(pending_with_offering) == 0
        ),
        "unknown_offering_programmes_0": (
            len(offering_unknown_programmes) == 0
        ),
        "provider_split_mismatches_0": (
            len(provider_split_mismatches) == 0
        ),
        "multi_provider_programmes_26": (
            multi_provider_count == 26
        ),
        "multi_group_count_362": (
            len(source_multi_group_ids) == 362
        ),
        "multi_group_preserved": (
            multi_group_preserved
        ),
        "multi_subgroup_count_522": (
            len(source_multi_subgroup_ids) == 522
        ),
        "multi_subgroup_preserved": (
            multi_subgroup_preserved
        ),
        "source_language_non_null_0": (
            source_language_non_null == 0
        ),
        "normalized_language_non_null_0": (
            normalized_language_non_null == 0
        ),
        "repeated_kennzahl1_count_328": (
            repeated_code_count == 328
        ),
    }

    failed_checks = [
        key
        for key, value in checks.items()
        if not value
    ]

    quality_pass = not failed_checks

    status = (
        "AUSTRIA_FINAL_QUALITY_PASS"
        if quality_pass
        else
        "AUSTRIA_FINAL_QUALITY_FAIL"
    )

    report = {
        "version": "V5.179",
        "country": "Austria",
        "status": status,
        "quality_pass": quality_pass,
        "checks": checks,
        "failed_checks": failed_checks,
        "counts": {
            "raw_records": len(
                raw_records
            ),
            "normalized_programmes": len(
                programmes
            ),
            "resolved_programmes": (
                len(programmes) - len(pending)
            ),
            "pending_programmes": len(
                pending
            ),
            "offerings": len(
                offerings
            ),
            "multi_provider_programmes": (
                multi_provider_count
            ),
            "multi_group_programmes": len(
                source_multi_group_ids
            ),
            "multi_subgroup_programmes": len(
                source_multi_subgroup_ids
            ),
            "repeated_kennzahl1_codes": (
                repeated_code_count
            ),
        },
        "identity": {
            "missing_from_normalized": (
                missing_from_normalized
            ),
            "unexpected_normalized_ids": (
                unexpected_normalized_ids
            ),
            "source_record_mismatches": (
                source_record_mismatches
            ),
        },
        "field_integrity": {
            "name_mismatches": (
                name_mismatches
            ),
            "type_mismatches": (
                type_mismatches
            ),
            "code_mismatches": (
                code_mismatches
            ),
            "language_mismatches": (
                language_mismatches
            ),
        },
        "providers": {
            "pending_ids": sorted(
                pending_ids
            ),
            "source_missing_provider_ids": sorted(
                source_missing_provider_ids
            ),
            "duplicate_offerings": (
                duplicate_offering_count
            ),
            "null_provider_offerings": (
                null_provider_offerings
            ),
            "resolved_without_offering": (
                resolved_without_offering
            ),
            "pending_with_offering": (
                pending_with_offering
            ),
            "offering_unknown_programmes": (
                offering_unknown_programmes
            ),
            "provider_split_mismatches": (
                provider_split_mismatches
            ),
        },
        "multidisciplinary": {
            "source_multi_group_count": len(
                source_multi_group_ids
            ),
            "normalized_multi_group_count": len(
                normalized_multi_group_ids
            ),
            "multi_group_preserved": (
                multi_group_preserved
            ),
            "source_multi_subgroup_count": len(
                source_multi_subgroup_ids
            ),
            "normalized_multi_subgroup_count": len(
                normalized_multi_subgroup_ids
            ),
            "multi_subgroup_preserved": (
                multi_subgroup_preserved
            ),
        },
        "language": {
            "source_non_null": (
                source_language_non_null
            ),
            "normalized_non_null": (
                normalized_language_non_null
            ),
            "inference_allowed": False,
        },
        "constraints": {
            "network_requests": 0,
            "source_modified": False,
            "normalized_modified": False,
            "provider_inference": False,
            "study_level_inference": False,
            "study_language_inference": False,
            "programme_deduplication": False,
            "frozen_countries_touched": False,
            "supabase_touched": False,
            "app_tsx_touched": False,
            "matching_touched": False,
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
        )
        + "\n",
        encoding="utf-8",
    )

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print("IDENTITY")
    print("-" * 76)
    print(
        f"Raw programmes: {len(raw_records)}"
    )
    print(
        "Normalized programmes: "
        f"{len(programmes)}"
    )
    print(
        "Missing normalized IDs: "
        f"{len(missing_from_normalized)}"
    )
    print(
        "Unexpected normalized IDs: "
        f"{len(unexpected_normalized_ids)}"
    )
    print(
        "Source record mismatches: "
        f"{len(source_record_mismatches)}"
    )

    print()
    print("PROVIDERS / OFFERINGS")
    print("-" * 76)
    print(
        f"Resolved programmes: "
        f"{len(programmes) - len(pending)}"
    )
    print(
        f"Pending programmes: {len(pending)}"
    )
    print(
        f"Offerings: {len(offerings)}"
    )
    print(
        "Duplicate offerings: "
        f"{duplicate_offering_count}"
    )
    print(
        "Provider split mismatches: "
        f"{len(provider_split_mismatches)}"
    )
    print(
        "Multi-provider programmes: "
        f"{multi_provider_count}"
    )

    print()
    print("FIELD INTEGRITY")
    print("-" * 76)
    print(
        f"Name mismatches: "
        f"{len(name_mismatches)}"
    )
    print(
        f"Type mismatches: "
        f"{len(type_mismatches)}"
    )
    print(
        f"Code mismatches: "
        f"{len(code_mismatches)}"
    )
    print(
        f"Language mismatches: "
        f"{len(language_mismatches)}"
    )

    print()
    print("MULTIDISCIPLINARY")
    print("-" * 76)
    print(
        "Multiple groups: "
        f"{len(source_multi_group_ids)}"
    )
    print(
        "Multiple groups preserved: "
        f"{multi_group_preserved}"
    )
    print(
        "Multiple subgroups: "
        f"{len(source_multi_subgroup_ids)}"
    )
    print(
        "Multiple subgroups preserved: "
        f"{multi_subgroup_preserved}"
    )

    print()
    print("LANGUAGE")
    print("-" * 76)
    print(
        "Source non-null study languages: "
        f"{source_language_non_null}"
    )
    print(
        "Normalized non-null study languages: "
        f"{normalized_language_non_null}"
    )
    print(
        "Language inference: FORBIDDEN"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 76)

    for key, value in checks.items():
        print(
            f"{'PASS' if value else 'FAIL'} | {key}"
        )

    print()
    print(
        f"Failed checks: {len(failed_checks)}"
    )
    print(
        f"Quality pass: {quality_pass}"
    )
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO DATASET MODIFIED.")
    print("NO PROVIDER INFERRED.")
    print("NO STUDY LANGUAGE INFERRED.")
    print("NO FROZEN COUNTRY TOUCHED.")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
