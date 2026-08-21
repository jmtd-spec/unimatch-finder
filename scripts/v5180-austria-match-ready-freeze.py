#!/usr/bin/env python3

import json
import sys
from pathlib import Path

# ============================================================
# V5.180 — AUSTRIA MATCH-READY + FREEZE
#
# PRECONDITION:
# V5.179 = AUSTRIA_FINAL_QUALITY_PASS
#
# HARD GATES:
# - ZERO network requests
# - ZERO source modification
# - ZERO normalized dataset modification
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO programme deduplication
# - existing frozen countries preserved
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
#
# OUTPUT:
# scripts/data/v5-match-ready/austria-programmes.json
#
# FREEZE:
# Austria / AT appended to frozen-countries.json
# without removing/reordering existing frozen countries.
# ============================================================

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "austria-programmes-v5178.json"
)

QUALITY_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5179-austria-final-quality-gate.json"
)

MATCH_READY_PATH = Path(
    "scripts/data/v5-match-ready/"
    "austria-programmes.json"
)

FREEZE_REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5180-austria-freeze.json"
)

FROZEN_PATH = Path(
    "scripts/data/v5-bulk/"
    "frozen-countries.json"
)

EXPECTED_EXISTING_FROZEN = [
    "PL",
    "IT",
    "NL",
    "PT",
    "BG",
    "HR",
    "CZ",
    "RO",
    "HU",
    "LT",
]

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


def load_json(path):
    return json.loads(
        path.read_text(encoding="utf-8")
    )


def save_json(path, value):
    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    path.write_text(
        json.dumps(
            value,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


def find_frozen_list(document):
    """
    Support common frozen-countries.json shapes without
    rewriting unrelated structure.

    Accepted:
    - ["PL", "IT", ...]
    - {"countries": ["PL", ...]}
    - {"frozenCountries": ["PL", ...]}
    - {"frozen_countries": ["PL", ...]}
    """

    if isinstance(document, list):
        return document, None

    if isinstance(document, dict):
        for key in (
            "countries",
            "frozenCountries",
            "frozen_countries",
        ):
            value = document.get(key)

            if isinstance(value, list):
                return value, key

    return None, None


def main():
    print("V5.180 — AUSTRIA MATCH-READY + FREEZE")
    print("=" * 76)
    print(f"Normalized: {NORMALIZED_PATH}")
    print(f"Quality:    {QUALITY_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:          0")
    print("  source modification:       0")
    print("  normalized modification:   0")
    print("  provider inference:        0")
    print("  study-level inference:     0")
    print("  study-language inference:  0")
    print("  programme deduplication:   0")
    print("  existing frozen datasets:  untouched")
    print()

    # ========================================================
    # INPUT GATES
    # ========================================================

    if not NORMALIZED_PATH.exists():
        return fail(
            "V5.178 normalized dataset missing"
        )

    if not QUALITY_PATH.exists():
        return fail(
            "V5.179 quality report missing"
        )

    if not FROZEN_PATH.exists():
        return fail(
            "frozen-countries.json missing"
        )

    try:
        normalized = load_json(
            NORMALIZED_PATH
        )
        quality = load_json(
            QUALITY_PATH
        )
        frozen_document = load_json(
            FROZEN_PATH
        )
    except Exception as exc:
        return fail(
            "JSON read error: "
            f"{type(exc).__name__}: {exc}"
        )

    # ========================================================
    # QUALITY PASS MUST BE EXPLICIT
    # ========================================================

    if quality.get("quality_pass") is not True:
        return fail(
            "V5.179 quality_pass is not true"
        )

    if quality.get("status") != (
        "AUSTRIA_FINAL_QUALITY_PASS"
    ):
        return fail(
            "V5.179 status is not "
            "AUSTRIA_FINAL_QUALITY_PASS"
        )

    # ========================================================
    # NORMALIZED STRUCTURE
    # ========================================================

    programmes = normalized.get(
        "programmes"
    )
    offerings = normalized.get(
        "offerings"
    )
    pending = normalized.get(
        "pending"
    )

    if not isinstance(programmes, list):
        return fail(
            "normalized programmes missing"
        )

    if not isinstance(offerings, list):
        return fail(
            "normalized offerings missing"
        )

    if not isinstance(pending, list):
        return fail(
            "normalized pending missing"
        )

    # ========================================================
    # FINAL IMMUTABLE EXPECTATIONS
    # ========================================================

    programme_ids = [
        item.get("programme_id")
        for item in programmes
    ]

    pending_ids = {
        item.get("programme_id")
        for item in pending
    }

    offering_keys = [
        (
            item.get("programme_id"),
            item.get("provider"),
        )
        for item in offerings
    ]

    multi_provider_programmes = sum(
        1
        for item in programmes
        if item.get("provider_count", 0) > 1
    )

    multi_group_programmes = sum(
        1
        for item in programmes
        if len(item.get("groups_de") or []) > 1
    )

    multi_subgroup_programmes = sum(
        1
        for item in programmes
        if len(item.get("subgroups_de") or []) > 1
    )

    language_non_null = sum(
        bool(item.get("study_language_de"))
        or bool(item.get("study_language_en"))
        for item in programmes
    )

    checks = {
        "programmes_2546": (
            len(programmes) == 2546
        ),
        "unique_programme_ids_2546": (
            len(set(programme_ids)) == 2546
        ),
        "missing_programme_ids_0": (
            all(
                value is not None
                for value in programme_ids
            )
        ),
        "pending_5": (
            len(pending) == 5
        ),
        "pending_ids_exact": (
            pending_ids == EXPECTED_PENDING_IDS
        ),
        "resolved_2541": (
            len(programmes) - len(pending)
            == 2541
        ),
        "offerings_2573": (
            len(offerings) == 2573
        ),
        "duplicate_offerings_0": (
            len(offering_keys)
            == len(set(offering_keys))
        ),
        "multi_provider_26": (
            multi_provider_programmes == 26
        ),
        "multi_group_362": (
            multi_group_programmes == 362
        ),
        "multi_subgroup_522": (
            multi_subgroup_programmes == 522
        ),
        "study_language_non_null_0": (
            language_non_null == 0
        ),
    }

    failed_checks = [
        name
        for name, passed in checks.items()
        if not passed
    ]

    if failed_checks:
        print("FREEZE BLOCKED")
        print("-" * 76)

        for item in failed_checks:
            print(f"FAIL | {item}")

        return 1

    # ========================================================
    # FROZEN COUNTRIES SAFETY GATE
    # ========================================================

    frozen_list, frozen_key = find_frozen_list(
        frozen_document
    )

    if frozen_list is None:
        return fail(
            "unsupported frozen-countries.json structure"
        )

    if any(
        not isinstance(code, str)
        for code in frozen_list
    ):
        return fail(
            "frozen country list contains non-string values"
        )

    # Existing frozen countries must all still exist.
    missing_existing = [
        code
        for code in EXPECTED_EXISTING_FROZEN
        if code not in frozen_list
    ]

    if missing_existing:
        return fail(
            "existing frozen countries missing: "
            + ", ".join(missing_existing)
        )

    original_frozen_list = list(
        frozen_list
    )

    # AT may already be present if script is re-run.
    if "AT" not in frozen_list:
        frozen_list.append("AT")

    # Verify that all previous values remain in same order.
    prior_after_write = [
        code
        for code in frozen_list
        if code != "AT"
    ]

    original_without_at = [
        code
        for code in original_frozen_list
        if code != "AT"
    ]

    if prior_after_write != original_without_at:
        return fail(
            "existing frozen-country ordering changed"
        )

    # ========================================================
    # MATCH-READY
    #
    # This is a stable projection of already normalized data.
    # It does NOT run matching and does NOT infer metadata.
    # ========================================================

    match_ready = {
        "version": "V5.180",
        "country": "Austria",
        "country_code": "AT",
        "status": "AUSTRIA_FROZEN",

        "source": normalized.get(
            "source"
        ),

        "quality": {
            "source_quality_gate": (
                "V5.179"
            ),
            "quality_pass": True,
        },

        "normalization_policy": normalized.get(
            "normalization_policy"
        ),

        "counts": {
            "programmes": 2546,
            "resolved_programmes": 2541,
            "pending_programmes": 5,
            "offerings": 2573,
            "multi_provider_programmes": 26,
            "multi_group_programmes": 362,
            "multi_subgroup_programmes": 522,
        },

        "programmes": programmes,
        "offerings": offerings,
        "pending": pending,
    }

    # ========================================================
    # WRITE MATCH-READY
    # ========================================================

    save_json(
        MATCH_READY_PATH,
        match_ready,
    )

    # ========================================================
    # WRITE frozen-countries.json
    #
    # Only the existing list is extended with AT.
    # ========================================================

    save_json(
        FROZEN_PATH,
        frozen_document,
    )

    # ========================================================
    # POST-WRITE VALIDATION
    # ========================================================

    try:
        frozen_after = load_json(
            FROZEN_PATH
        )

        match_ready_after = load_json(
            MATCH_READY_PATH
        )
    except Exception as exc:
        return fail(
            "post-write validation failed: "
            f"{type(exc).__name__}: {exc}"
        )

    frozen_after_list, _ = find_frozen_list(
        frozen_after
    )

    if frozen_after_list is None:
        return fail(
            "frozen file invalid after write"
        )

    if "AT" not in frozen_after_list:
        return fail(
            "AT missing from frozen-countries.json"
        )

    if match_ready_after.get(
        "status"
    ) != "AUSTRIA_FROZEN":
        return fail(
            "match-ready freeze status missing"
        )

    if len(
        match_ready_after.get(
            "programmes",
            [],
        )
    ) != 2546:
        return fail(
            "match-ready programme count mismatch"
        )

    if len(
        match_ready_after.get(
            "offerings",
            [],
        )
    ) != 2573:
        return fail(
            "match-ready offering count mismatch"
        )

    # ========================================================
    # FREEZE REPORT
    # ========================================================

    freeze_report = {
        "version": "V5.180",
        "country": "Austria",
        "country_code": "AT",
        "status": "AUSTRIA_FROZEN",
        "quality_gate": {
            "version": "V5.179",
            "status": (
                "AUSTRIA_FINAL_QUALITY_PASS"
            ),
            "quality_pass": True,
            "failed_checks": 0,
        },
        "counts": {
            "programmes": 2546,
            "resolved_programmes": 2541,
            "pending_programmes": 5,
            "offerings": 2573,
            "multi_provider_programmes": 26,
            "multi_group_programmes": 362,
            "multi_subgroup_programmes": 522,
            "study_language_non_null": 0,
        },
        "pending_ids": sorted(
            EXPECTED_PENDING_IDS
        ),
        "outputs": {
            "match_ready": str(
                MATCH_READY_PATH
            ),
            "frozen_countries": str(
                FROZEN_PATH
            ),
        },
        "constraints": {
            "network_requests": 0,
            "source_modified": False,
            "normalized_modified": False,
            "provider_inference": False,
            "study_level_inference": False,
            "study_language_inference": False,
            "programme_deduplication": False,
            "supabase_touched": False,
            "app_tsx_touched": False,
            "matching_touched": False,
            "previous_frozen_country_datasets_touched": False,
        },
    }

    save_json(
        FREEZE_REPORT_PATH,
        freeze_report,
    )

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print("MATCH-READY")
    print("-" * 76)
    print("Programmes: 2546")
    print("Resolved programmes: 2541")
    print("Pending programmes: 5")
    print("Offerings: 2573")
    print("Multi-provider programmes: 26")
    print("Multiple groups: 362")
    print("Multiple subgroups: 522")
    print("Study languages populated: 0")

    print()
    print("PENDING")
    print("-" * 76)

    for item in pending:
        print(
            f"id={item.get('programme_id')} | "
            f"{item.get('name_de')!r} | "
            f"kennzahl1={item.get('kennzahl1')!r}"
        )

    print()
    print("FREEZE")
    print("-" * 76)
    print(
        "Previous frozen countries preserved: True"
    )
    print(
        "Austria present in frozen-countries.json: True"
    )
    print(
        f"Match-ready: {MATCH_READY_PATH}"
    )
    print(
        f"Freeze report: {FREEZE_REPORT_PATH}"
    )

    print()
    print("Status: AUSTRIA_FROZEN")
    print()
    print("Supabase: NOT TOUCHED")
    print("App.tsx: NOT TOUCHED")
    print("Matching: NOT TOUCHED")
    print(
        "Previously frozen country datasets: NOT TOUCHED"
    )

    return 0


if __name__ == "__main__":
    sys.exit(main())
