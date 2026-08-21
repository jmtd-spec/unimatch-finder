#!/usr/bin/env python3

import json
import sys
from copy import deepcopy
from pathlib import Path

# ============================================================
# V5.198 — SPAIN MATCH-READY + SAFE FREEZE
#
# PRECONDITION:
# V5.197 = SPAIN_FINAL_QUALITY_PASS
#
# HARD GATES:
# - ZERO network requests
# - ZERO raw modification
# - ZERO normalized modification
# - ZERO programme merge
# - ZERO offering deduplication
# - ZERO provider inference
# - ZERO study-language inference
# - ZERO canonical-name invention
# - ZERO modification of existing frozen entries
# - ZERO reordering of existing frozen entries
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
#
# EXISTING FROZEN COUNTRIES MUST REMAIN:
# PL IT NL PT BG HR CZ RO HU LT AT
#
# ONLY WRITES:
# 1. Spain match-ready file
# 2. Append ES entry to frozen-countries.json
# 3. V5.198 freeze report
# ============================================================

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "spain-programmes-v5196.json"
)

QUALITY_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5197-spain-final-quality-gate.json"
)

FROZEN_PATH = Path(
    "scripts/data/v5-bulk/"
    "frozen-countries.json"
)

MATCH_READY_PATH = Path(
    "scripts/data/v5-match-ready/"
    "spain-programmes.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5198-spain-freeze.json"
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
    "AT",
]

EXPECTED_LEVEL_COUNTS = {
    "DOCTOR": 1679,
    "GRADO": 3962,
    "GRADOD": 1524,
    "MASTER": 5354,
    "MASTERD": 207,
}


def fail(message):
    print(f"FAIL: {message}")
    return 1


def load_json(path):
    return json.loads(
        path.read_text(
            encoding="utf-8"
        )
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
    Find arrays containing objects with explicit countryCode.

    No inference from names.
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
        "V5.198 — SPAIN MATCH-READY + SAFE FREEZE"
    )
    print("=" * 78)
    print(f"Normalized: {NORMALIZED_PATH}")
    print(f"Quality:    {QUALITY_PATH}")
    print(f"Frozen:     {FROZEN_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:             0")
    print("  raw modification:             0")
    print("  normalized modification:      0")
    print("  existing frozen entry edits:  0")
    print("  existing frozen reordering:   0")
    print("  provider inference:           0")
    print("  study-language inference:     0")
    print("  canonical-name invention:     0")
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

    if quality.get(
        "qualityPass"
    ) is not True:
        return fail(
            "V5.197 qualityPass is not true"
        )

    if quality.get(
        "status"
    ) != "SPAIN_FINAL_QUALITY_PASS":
        return fail(
            "V5.197 status mismatch"
        )

    programmes = normalized.get(
        "programmes"
    )

    offerings = normalized.get(
        "offerings"
    )

    if not isinstance(programmes, list):
        return fail(
            "programmes missing"
        )

    if not isinstance(offerings, list):
        return fail(
            "offerings missing"
        )

    # ========================================================
    # SPAIN FINAL INVARIANTS
    # ========================================================

    programme_ids = [
        item.get("programmeId")
        for item in programmes
    ]

    offering_keys = [
        (
            item.get("programmeId"),
            item.get("providerCode"),
            item.get("centreCode"),
            item.get("studyLevel"),
        )
        for item in offerings
    ]

    ambiguous_names = sum(
        1
        for item in programmes
        if (
            item.get("name") is None
            and item.get(
                "nameStatus"
            ) == "MULTIPLE_SOURCE_NAMES"
        )
    )

    multi_university = sum(
        1
        for item in programmes
        if (
            item.get(
                "universityCount"
            )
            or 0
        ) > 1
    )

    multi_centre = sum(
        1
        for item in programmes
        if (
            item.get(
                "centreCount"
            )
            or 0
        ) > 1
    )

    level_counts = {}

    for item in offerings:
        level = item.get(
            "studyLevel"
        )

        level_counts[level] = (
            level_counts.get(
                level,
                0,
            )
            + 1
        )

    double_degree_offerings = sum(
        1
        for item in offerings
        if item.get("studyLevel")
        in {
            "GRADOD",
            "MASTERD",
        }
    )

    study_languages_populated = sum(
        1
        for item in offerings
        if item.get(
            "studyLanguage"
        ) is not None
    )

    missing_provider = sum(
        1
        for item in offerings
        if not item.get(
            "providerName"
        )
    )

    missing_centre = sum(
        1
        for item in offerings
        if not item.get(
            "centreName"
        )
    )

    checks = {
        "programmes_10402": (
            len(programmes) == 10402
        ),

        "unique_programme_ids_10402": (
            len(set(programme_ids))
            == 10402
        ),

        "missing_programme_ids_0": (
            all(
                value is not None
                for value in programme_ids
            )
        ),

        "offerings_12726": (
            len(offerings) == 12726
        ),

        "duplicate_offerings_0": (
            len(offering_keys)
            == len(set(offering_keys))
        ),

        "ambiguous_name_programmes_16": (
            ambiguous_names == 16
        ),

        "multi_university_547": (
            multi_university == 547
        ),

        "multi_centre_1439": (
            multi_centre == 1439
        ),

        "level_counts_exact": (
            level_counts
            == EXPECTED_LEVEL_COUNTS
        ),

        "double_degree_offerings_1731": (
            double_degree_offerings
            == 1731
        ),

        "missing_provider_0": (
            missing_provider == 0
        ),

        "missing_centre_0": (
            missing_centre == 0
        ),

        "study_languages_populated_0": (
            study_languages_populated
            == 0
        ),
    }

    failed_checks = [
        key
        for key, value in checks.items()
        if not value
    ]

    if failed_checks:
        print("SPAIN FREEZE BLOCKED")
        print("-" * 78)

        for key in failed_checks:
            print(
                f"FAIL | {key}"
            )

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
            for item
            in candidate[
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

    if len(
        matching_candidates
    ) != 1:
        return fail(
            "expected exactly one frozen-country "
            "list containing all 11 validated countries; "
            f"found {len(matching_candidates)}"
        )

    target = matching_candidates[0]

    frozen_list = target["list"]

    print(
        "Frozen registry list path: "
        f"{target['path']}"
    )

    # ========================================================
    # PROTECT EXISTING ENTRIES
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
            + ", ".join(
                missing_prior
            )
        )

    for item in frozen_list:
        if (
            isinstance(item, dict)
            and item.get("countryCode")
            in EXPECTED_FROZEN_CODES
        ):
            if (
                item.get("status")
                != "FROZEN"
            ):
                return fail(
                    "existing country no longer FROZEN: "
                    f"{item.get('countryCode')}"
                )

    # ========================================================
    # ES RE-RUN SAFETY
    # ========================================================

    existing_es = [
        item
        for item in frozen_list
        if (
            isinstance(item, dict)
            and item.get(
                "countryCode"
            ) == "ES"
        )
    ]

    if len(existing_es) > 1:
        return fail(
            "multiple ES entries already exist"
        )

    # ========================================================
    # CREATE MATCH-READY
    # ========================================================

    match_ready = {
        "version": "V5.198",
        "country": "Spain",
        "countryCode": "ES",
        "status": "FROZEN",

        "source": {
            "system": "QEDU",
            "authority": (
                "Ministerio de Ciencia, "
                "Innovación y Universidades"
            ),
            "collectionVersion": (
                "V5.193"
            ),
            "normalizationVersion": (
                "V5.196"
            ),
            "qualityGateVersion": (
                "V5.197"
            ),
        },

        "qualityGate": {
            "status": (
                "SPAIN_FINAL_QUALITY_PASS"
            ),
            "qualityPass": True,
            "failedChecks": 0,
        },

        "counts": {
            "programmes": 10402,
            "offerings": 12726,
            "ambiguousNameProgrammes": 16,
            "multiUniversityProgrammes": 547,
            "multiCentreProgrammes": 1439,
            "doubleDegreeOfferings": 1731,
            "studyLanguagesPopulated": 0,
        },

        "levelCounts": (
            EXPECTED_LEVEL_COUNTS
        ),

        "programmeIdentity": {
            "field": "codTitula",
            "sourceExplicit": True,
        },

        "policy": {
            "offeringIdentity": [
                "programmeId",
                "providerCode",
                "centreCode",
                "studyLevel",
            ],
            "offeringDeduplication": False,
            "providerInference": False,
            "studyLanguageInference": False,
            "canonicalNameInvention": False,
            "multipleSourceNamesPreserved": True,
            "doubleDegreeLevelsPreserved": True,
        },

        "programmes": programmes,
        "offerings": offerings,
    }

    save_json(
        MATCH_READY_PATH,
        match_ready,
    )

    # ========================================================
    # APPEND ONLY ES
    # ========================================================

    es_entry = {
        "countryCode": "ES",
        "country": "Spain",
        "status": "FROZEN",
        "matchReady": (
            "scripts/data/v5-match-ready/"
            "spain-programmes.json"
        ),
        "programmes": 10402,
        "offerings": 12726,
    }

    if not existing_es:
        frozen_list.append(
            es_entry
        )

        es_action = "APPENDED"

    else:
        if existing_es[0] != es_entry:
            return fail(
                "ES already exists with different metadata; "
                "refusing to overwrite"
            )

        es_action = (
            "ALREADY_PRESENT_IDENTICAL"
        )

    # ========================================================
    # PRIOR-ENTRY IMMUTABILITY
    # ========================================================

    after_prior_entries = (
        frozen_list[
            :len(before_entries)
        ]
    )

    if (
        after_prior_entries
        != before_entries
    ):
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

    after_candidates = (
        find_country_lists(
            frozen_after
        )
    )

    after_matching = []

    for candidate in (
        after_candidates
    ):
        codes = [
            item.get(
                "countryCode"
            )
            for item
            in candidate[
                "country_objects"
            ]
        ]

        if all(
            code in codes
            for code in (
                EXPECTED_FROZEN_CODES
                + ["ES"]
            )
        ):
            after_matching.append(
                candidate
            )

    if len(after_matching) != 1:
        return fail(
            "post-write frozen registry "
            "validation failed"
        )

    final_list = (
        after_matching[0][
            "list"
        ]
    )

    if (
        final_list[
            :len(before_entries)
        ]
        != before_entries
    ):
        return fail(
            "post-write prior frozen entries changed"
        )

    final_codes = [
        item.get(
            "countryCode"
        )
        for item in final_list
        if isinstance(
            item,
            dict,
        )
    ]

    for code in (
        EXPECTED_FROZEN_CODES
    ):
        if code not in final_codes:
            return fail(
                "prior frozen country lost: "
                f"{code}"
            )

    if "ES" not in final_codes:
        return fail(
            "ES not present after write"
        )

    if (
        match_after.get(
            "status"
        )
        != "FROZEN"
    ):
        return fail(
            "Spain match-ready status invalid"
        )

    if len(
        match_after.get(
            "programmes",
            [],
        )
    ) != 10402:
        return fail(
            "match-ready programme count mismatch"
        )

    if len(
        match_after.get(
            "offerings",
            [],
        )
    ) != 12726:
        return fail(
            "match-ready offering count mismatch"
        )

    # ========================================================
    # FREEZE REPORT
    # ========================================================

    report = {
        "version": "V5.198",
        "country": "Spain",
        "countryCode": "ES",
        "status": "SPAIN_FROZEN",

        "registryAction": (
            es_action
        ),

        "quality": {
            "gate": "V5.197",
            "status": (
                "SPAIN_FINAL_QUALITY_PASS"
            ),
            "qualityPass": True,
            "failedChecks": 0,
        },

        "counts": {
            "programmes": 10402,
            "offerings": 12726,
            "ambiguousNameProgrammes": 16,
            "multiUniversityProgrammes": 547,
            "multiCentreProgrammes": 1439,
            "doubleDegreeOfferings": 1731,
            "studyLanguagesPopulated": 0,
        },

        "levels": (
            EXPECTED_LEVEL_COUNTS
        ),

        "frozenRegistry": {
            "path": str(
                FROZEN_PATH
            ),
            "listPath": (
                target["path"]
            ),
            "previousEntriesPreserved": True,
            "previousEntriesReordered": False,
            "previousFrozenCodes": (
                EXPECTED_FROZEN_CODES
            ),
            "spainAdded": True,
            "finalCountryCodes": (
                final_codes
            ),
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
            "rawModified": False,
            "normalizedModified": False,
            "programmeMerge": False,
            "offeringDeduplication": False,
            "providerInference": False,
            "studyLanguageInference": False,
            "canonicalNameInvention": False,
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
    print("Programmes: 10402")
    print("Offerings: 12726")
    print(
        "Ambiguous-name programmes: 16"
    )
    print(
        "Multi-university programmes: 547"
    )
    print(
        "Multi-centre programmes: 1439"
    )
    print(
        "Double-degree offerings: 1731"
    )
    print(
        "Study languages populated: 0"
    )
    print(
        f"Path: {MATCH_READY_PATH}"
    )

    print()
    print("LEVELS")
    print("-" * 78)

    for level, count in (
        EXPECTED_LEVEL_COUNTS.items()
    ):
        print(
            f"{level}: {count}"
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
        f"ES registry action: {es_action}"
    )
    print(
        "Spain present: True"
    )
    print(
        "Final frozen country count: "
        f"{len(final_codes)}"
    )

    print()
    print("Status: SPAIN_FROZEN")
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
