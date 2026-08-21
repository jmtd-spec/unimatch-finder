#!/usr/bin/env python3

import json
import sys
from copy import deepcopy
from pathlib import Path

# ============================================================
# V5.180D — AUSTRIA MATCH-READY + SAFE FREEZE
#
# PRECONDITIONS:
# - V5.178 AUSTRIA_NORMALIZATION_PASS
# - V5.179 AUSTRIA_FINAL_QUALITY_PASS
# - V5.180C confirmed 10 existing frozen countries:
#   PL IT NL PT BG HR CZ RO HU LT
#
# HARD GATES:
# - ZERO network requests
# - ZERO source modification
# - ZERO normalized dataset modification
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO programme deduplication
# - ZERO modification of existing frozen entries
# - ZERO reordering of existing frozen entries
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
#
# ONLY WRITES:
# 1. Austria match-ready file
# 2. Append AT object to existing frozen-country list
# 3. V5.180D freeze report
# ============================================================

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "austria-programmes-v5178.json"
)

QUALITY_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5179-austria-final-quality-gate.json"
)

FROZEN_PATH = Path(
    "scripts/data/v5-bulk/"
    "frozen-countries.json"
)

MATCH_READY_PATH = Path(
    "scripts/data/v5-match-ready/"
    "austria-programmes.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5180d-austria-freeze.json"
)

EXPECTED_FROZEN_CODES = [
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


def find_country_lists(value, path="$"):
    """
    Find arrays that contain objects with explicit countryCode fields.

    Read-only discovery.
    No inference from country names.
    """

    found = []

    if isinstance(value, list):
        country_objects = [
            item
            for item in value
            if (
                isinstance(item, dict)
                and isinstance(
                    item.get("countryCode"),
                    str,
                )
            )
        ]

        if country_objects:
            found.append(
                {
                    "path": path,
                    "list": value,
                    "country_objects": country_objects,
                }
            )

        for index, item in enumerate(value):
            found.extend(
                find_country_lists(
                    item,
                    f"{path}[{index}]",
                )
            )

    elif isinstance(value, dict):
        for key, child in value.items():
            found.extend(
                find_country_lists(
                    child,
                    f"{path}.{key}",
                )
            )

    return found


def main():
    print(
        "V5.180D — AUSTRIA MATCH-READY + SAFE FREEZE"
    )
    print("=" * 78)
    print(f"Normalized: {NORMALIZED_PATH}")
    print(f"Quality:    {QUALITY_PATH}")
    print(f"Frozen:     {FROZEN_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:             0")
    print("  source modification:          0")
    print("  normalized modification:      0")
    print("  existing frozen entry edits:  0")
    print("  existing frozen reordering:   0")
    print("  provider inference:           0")
    print("  study-level inference:        0")
    print("  study-language inference:     0")
    print()

    for path in (
        NORMALIZED_PATH,
        QUALITY_PATH,
        FROZEN_PATH,
    ):
        if not path.exists():
            return fail(
                f"required input missing: {path}"
            )

    try:
        normalized = load_json(
            NORMALIZED_PATH
        )
        quality = load_json(
            QUALITY_PATH
        )
        frozen = load_json(
            FROZEN_PATH
        )
    except Exception as exc:
        return fail(
            "JSON load failure: "
            f"{type(exc).__name__}: {exc}"
        )

    # ========================================================
    # QUALITY PRECONDITION
    # ========================================================

    if quality.get("quality_pass") is not True:
        return fail(
            "V5.179 quality_pass is not true"
        )

    if quality.get("status") != (
        "AUSTRIA_FINAL_QUALITY_PASS"
    ):
        return fail(
            "V5.179 status mismatch"
        )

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
        return fail("programmes missing")

    if not isinstance(offerings, list):
        return fail("offerings missing")

    if not isinstance(pending, list):
        return fail("pending missing")

    # ========================================================
    # AUSTRIA FINAL INVARIANTS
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

    multi_provider_count = sum(
        1
        for item in programmes
        if item.get("provider_count", 0) > 1
    )

    multi_group_count = sum(
        1
        for item in programmes
        if len(
            item.get("groups_de") or []
        ) > 1
    )

    multi_subgroup_count = sum(
        1
        for item in programmes
        if len(
            item.get("subgroups_de") or []
        ) > 1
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
            multi_provider_count == 26
        ),
        "multi_group_362": (
            multi_group_count == 362
        ),
        "multi_subgroup_522": (
            multi_subgroup_count == 522
        ),
        "languages_0": (
            language_non_null == 0
        ),
    }

    failed = [
        key
        for key, value in checks.items()
        if not value
    ]

    if failed:
        print("AUSTRIA FREEZE BLOCKED")
        for key in failed:
            print(f"FAIL | {key}")
        return 1

    # ========================================================
    # LOCATE REAL FROZEN COUNTRY LIST
    # ========================================================

    candidates = find_country_lists(
        frozen
    )

    matching_candidates = []

    for candidate in candidates:
        codes = [
            item.get("countryCode")
            for item in candidate[
                "country_objects"
            ]
        ]

        if all(
            code in codes
            for code in EXPECTED_FROZEN_CODES
        ):
            matching_candidates.append(
                candidate
            )

    if len(matching_candidates) != 1:
        return fail(
            "expected exactly one frozen-country "
            "list containing all 10 validated countries; "
            f"found {len(matching_candidates)}"
        )

    target = matching_candidates[0]

    frozen_list = target["list"]

    print(
        "Frozen registry list path: "
        f"{target['path']}"
    )

    # ========================================================
    # PROTECT ALL EXISTING ENTRIES BYTE-SEMANTICALLY
    # ========================================================

    before_entries = deepcopy(
        frozen_list
    )

    existing_codes = [
        item.get("countryCode")
        for item in frozen_list
        if isinstance(item, dict)
    ]

    print(
        "Existing country codes: "
        + ", ".join(
            str(code)
            for code in existing_codes
        )
    )

    missing_prior = [
        code
        for code in EXPECTED_FROZEN_CODES
        if code not in existing_codes
    ]

    if missing_prior:
        return fail(
            "validated frozen countries missing: "
            + ", ".join(missing_prior)
        )

    # Every validated prior country must still be FROZEN.
    for item in frozen_list:
        if (
            isinstance(item, dict)
            and item.get("countryCode")
            in EXPECTED_FROZEN_CODES
        ):
            if item.get("status") != "FROZEN":
                return fail(
                    "existing country no longer FROZEN: "
                    f"{item.get('countryCode')}"
                )

    # ========================================================
    # AT RE-RUN SAFETY
    # ========================================================

    existing_at = [
        item
        for item in frozen_list
        if (
            isinstance(item, dict)
            and item.get("countryCode") == "AT"
        )
    ]

    if len(existing_at) > 1:
        return fail(
            "multiple AT entries already exist"
        )

    # ========================================================
    # CREATE MATCH-READY
    # ========================================================

    match_ready = {
        "version": "V5.180",
        "country": "Austria",
        "countryCode": "AT",
        "status": "FROZEN",

        "source": normalized.get(
            "source"
        ),

        "qualityGate": {
            "version": "V5.179",
            "status": (
                "AUSTRIA_FINAL_QUALITY_PASS"
            ),
            "qualityPass": True,
        },

        "normalizationPolicy": (
            normalized.get(
                "normalization_policy"
            )
        ),

        "counts": {
            "programmes": 2546,
            "resolvedProgrammes": 2541,
            "pendingEnrichment": 5,
            "offerings": 2573,
            "multiProviderProgrammes": 26,
            "multiGroupProgrammes": 362,
            "multiSubgroupProgrammes": 522,
        },

        "programmes": programmes,
        "offerings": offerings,
        "pending": pending,
    }

    save_json(
        MATCH_READY_PATH,
        match_ready,
    )

    # ========================================================
    # APPEND ONLY AT
    # ========================================================

    at_entry = {
        "countryCode": "AT",
        "country": "Austria",
        "status": "FROZEN",
        "matchReady": (
            "scripts/data/v5-match-ready/"
            "austria-programmes.json"
        ),
        "programmes": 2546,
        "offerings": 2573,
        "pendingEnrichment": 5,
    }

    if not existing_at:
        frozen_list.append(
            at_entry
        )
        at_action = "APPENDED"
    else:
        # Safe rerun:
        # existing AT must already equal expected entry.
        if existing_at[0] != at_entry:
            return fail(
                "AT already exists with different metadata; "
                "refusing to overwrite"
            )

        at_action = "ALREADY_PRESENT_IDENTICAL"

    # ========================================================
    # ABSOLUTE PRIOR-ENTRY IMMUTABILITY CHECK
    # ========================================================

    after_prior_entries = (
        frozen_list[
            :len(before_entries)
        ]
    )

    if after_prior_entries != before_entries:
        return fail(
            "existing frozen entries changed or reordered"
        )

    # ========================================================
    # WRITE FROZEN REGISTRY
    # ========================================================

    save_json(
        FROZEN_PATH,
        frozen,
    )

    # ========================================================
    # POST-WRITE AUDIT
    # ========================================================

    try:
        frozen_after = load_json(
            FROZEN_PATH
        )
        match_after = load_json(
            MATCH_READY_PATH
        )
    except Exception as exc:
        return fail(
            "post-write read failure: "
            f"{type(exc).__name__}: {exc}"
        )

    after_candidates = find_country_lists(
        frozen_after
    )

    after_matching = []

    for candidate in after_candidates:
        codes = [
            item.get("countryCode")
            for item in candidate[
                "country_objects"
            ]
        ]

        if all(
            code in codes
            for code in (
                EXPECTED_FROZEN_CODES
                + ["AT"]
            )
        ):
            after_matching.append(
                candidate
            )

    if len(after_matching) != 1:
        return fail(
            "post-write registry validation failed"
        )

    final_list = after_matching[0]["list"]

    # Existing first N entries must remain exactly unchanged.
    if (
        final_list[:len(before_entries)]
        != before_entries
    ):
        return fail(
            "post-write prior frozen entries changed"
        )

    final_codes = [
        item.get("countryCode")
        for item in final_list
        if isinstance(item, dict)
    ]

    for code in EXPECTED_FROZEN_CODES:
        if code not in final_codes:
            return fail(
                f"prior frozen country lost: {code}"
            )

    if "AT" not in final_codes:
        return fail(
            "AT not present after write"
        )

    if match_after.get(
        "status"
    ) != "FROZEN":
        return fail(
            "Austria match-ready status invalid"
        )

    if len(
        match_after.get(
            "programmes",
            [],
        )
    ) != 2546:
        return fail(
            "match-ready programme count mismatch"
        )

    if len(
        match_after.get(
            "offerings",
            [],
        )
    ) != 2573:
        return fail(
            "match-ready offering count mismatch"
        )

    # ========================================================
    # REPORT
    # ========================================================

    report = {
        "version": "V5.180D",
        "country": "Austria",
        "countryCode": "AT",
        "status": "AUSTRIA_FROZEN",
        "atRegistryAction": at_action,

        "quality": {
            "v5179": (
                "AUSTRIA_FINAL_QUALITY_PASS"
            ),
            "failedChecks": 0,
        },

        "counts": {
            "programmes": 2546,
            "resolvedProgrammes": 2541,
            "pendingEnrichment": 5,
            "offerings": 2573,
            "multiProviderProgrammes": 26,
            "multiGroupProgrammes": 362,
            "multiSubgroupProgrammes": 522,
            "studyLanguagesPopulated": 0,
        },

        "frozenRegistry": {
            "path": str(FROZEN_PATH),
            "listPath": target["path"],
            "previousEntriesPreserved": True,
            "previousEntriesReordered": False,
            "existingFrozenCodes": (
                EXPECTED_FROZEN_CODES
            ),
            "austriaAdded": True,
            "finalCountryCodes": final_codes,
        },

        "outputs": {
            "matchReady": str(
                MATCH_READY_PATH
            ),
            "freezeReport": str(
                REPORT_PATH
            ),
        },

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "normalizedModified": False,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "programmeDeduplication": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
            "previousFrozenDatasetTouched": False,
        },
    }

    save_json(
        REPORT_PATH,
        report,
    )

    # ========================================================
    # TERMINAL OUTPUT
    # ========================================================

    print()
    print("MATCH-READY")
    print("-" * 78)
    print("Programmes: 2546")
    print("Resolved programmes: 2541")
    print("Pending enrichment: 5")
    print("Offerings: 2573")
    print("Multi-provider programmes: 26")
    print("Multiple groups: 362")
    print("Multiple subgroups: 522")
    print("Study languages populated: 0")
    print(
        f"Path: {MATCH_READY_PATH}"
    )

    print()
    print("FREEZE")
    print("-" * 78)
    print(
        "Previous frozen entries preserved: True"
    )
    print(
        "Previous frozen entries reordered: False"
    )
    print(
        "Previous frozen countries: "
        + ", ".join(
            EXPECTED_FROZEN_CODES
        )
    )
    print(
        f"AT registry action: {at_action}"
    )
    print(
        "Austria present: True"
    )
    print(
        "Final frozen country count: "
        f"{len(final_codes)}"
    )

    print()
    print("Status: AUSTRIA_FROZEN")
    print()
    print("Supabase: NOT TOUCHED")
    print("App.tsx: NOT TOUCHED")
    print("Matching: NOT TOUCHED")
    print(
        "Previous frozen datasets: NOT TOUCHED"
    )

    return 0


if __name__ == "__main__":
    sys.exit(main())
