#!/usr/bin/env python3

import copy
import json
import sys
from collections import Counter
from pathlib import Path


# ============================================================
# V5.233 — FRANCE MATCH-READY + FREEZE
#
# PRECONDITION:
# V5.232 = FRANCE_FINAL_QUALITY_PASS
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalized modification
# - ZERO programme invention
# - ZERO offering deletion
# - ZERO offering deduplication
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO credits inference
# - existing frozen entries preserved
# - existing frozen entries not reordered
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
#
# OUTPUT:
# scripts/data/v5-match-ready/france-programmes.json
#
# FREEZE:
# append FR to:
# scripts/data/v5-bulk/frozen-countries.json
# ============================================================


NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "france-programmes-v5231.json"
)

QUALITY_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5232-france-final-quality-gate.json"
)

MATCH_READY_PATH = Path(
    "scripts/data/v5-match-ready/"
    "france-programmes.json"
)

FROZEN_PATH = Path(
    "scripts/data/v5-bulk/"
    "frozen-countries.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5233-france-match-ready-freeze.json"
)

COUNTRY_CODE = "FR"
COUNTRY_NAME = "France"

EXPECTED_PROGRAMMES = 3980
EXPECTED_OFFERINGS = 28580
EXPECTED_MULTI_PROVIDER = 1833
EXPECTED_MULTI_ACTION = 1793

EXPECTED_PREVIOUS_FROZEN = [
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
    "ES",
    "BE",
]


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


def country_code(entry):
    if not isinstance(entry, dict):
        return None

    return entry.get(
        "countryCode"
    )


def main():
    print(
        "V5.233 — FRANCE MATCH-READY + FREEZE"
    )
    print("=" * 78)

    print(
        f"Normalized: {NORMALIZED_PATH}"
    )
    print(
        f"Quality:    {QUALITY_PATH}"
    )
    print(
        f"Frozen:     {FROZEN_PATH}"
    )
    print()

    print("HARD GATE:")
    print("  network requests:           0")
    print("  source modification:        0")
    print("  staging modification:       0")
    print("  normalized modification:    0")
    print("  programme invention:        0")
    print("  offering deletion:          0")
    print("  offering deduplication:     0")
    print("  provider inference:         0")
    print("  study-level inference:      0")
    print("  study-language inference:   0")
    print("  credits inference:          0")
    print("  previous frozen entry edits:0")
    print("  previous frozen reordering: 0")
    print()

    try:
        normalized = load_json(
            NORMALIZED_PATH
        )

        quality = load_json(
            QUALITY_PATH
        )

        frozen_registry = load_json(
            FROZEN_PATH
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if not isinstance(
        frozen_registry,
        list,
    ):
        print(
            "FAIL: frozen registry root is not a list."
        )
        return 1

    previous_registry = copy.deepcopy(
        frozen_registry
    )

    previous_codes = [
        country_code(entry)
        for entry in previous_registry
    ]

    programmes = normalized.get(
        "programmes"
    )

    if not isinstance(
        programmes,
        list,
    ):
        print(
            "FAIL: normalized programmes array missing."
        )
        return 1

    # ========================================================
    # NORMALIZED COUNTS
    # ========================================================

    programme_ids = [
        programme.get(
            "programmeId"
        )
        for programme in programmes
    ]

    offering_count = 0
    offering_signatures = []

    multi_provider = 0
    multi_action = 0

    study_languages_populated = 0
    credits_populated = 0

    for programme in programmes:
        offerings = programme.get(
            "offerings",
            []
        )

        offering_count += len(
            offerings
        )

        if programme.get(
            "studyLanguage"
        ) is not None:
            study_languages_populated += 1

        if programme.get(
            "credits"
        ) is not None:
            credits_populated += 1

        provider_ids = set()
        action_ids = set()

        for offering in offerings:
            provider_id = (
                offering.get(
                    "provider",
                    {}
                ).get(
                    "id"
                )
            )

            action_id = offering.get(
                "actionId"
            )

            signature = (
                action_id,
                programme.get(
                    "programmeId"
                ),
                provider_id,
            )

            offering_signatures.append(
                signature
            )

            provider_ids.add(
                provider_id
            )

            action_ids.add(
                action_id
            )

            if offering.get(
                "studyLanguage"
            ) is not None:
                study_languages_populated += 1

            if offering.get(
                "credits"
            ) is not None:
                credits_populated += 1

        if len(
            provider_ids
        ) > 1:
            multi_provider += 1

        if len(
            action_ids
        ) > 1:
            multi_action += 1

    programme_counter = Counter(
        programme_ids
    )

    offering_counter = Counter(
        offering_signatures
    )

    # ========================================================
    # PRE-WRITE CHECKS
    # ========================================================

    checks = {
        "quality_status_FRANCE_FINAL_QUALITY_PASS": (
            quality.get(
                "status"
            )
            ==
            "FRANCE_FINAL_QUALITY_PASS"
        ),

        "programmes_3980": (
            len(programmes)
            ==
            EXPECTED_PROGRAMMES
        ),

        "offerings_28580": (
            offering_count
            ==
            EXPECTED_OFFERINGS
        ),

        "programme_ids_unique": (
            len(
                programme_counter
            )
            ==
            EXPECTED_PROGRAMMES
            and all(
                count == 1
                for count in programme_counter.values()
            )
        ),

        "offering_signatures_unique": (
            len(
                offering_counter
            )
            ==
            EXPECTED_OFFERINGS
            and all(
                count == 1
                for count in offering_counter.values()
            )
        ),

        "multi_provider_programmes_1833": (
            multi_provider
            ==
            EXPECTED_MULTI_PROVIDER
        ),

        "multi_action_programmes_1793": (
            multi_action
            ==
            EXPECTED_MULTI_ACTION
        ),

        "study_languages_populated_0": (
            study_languages_populated
            == 0
        ),

        "credits_populated_0": (
            credits_populated
            == 0
        ),

        "previous_frozen_codes_expected": (
            previous_codes
            ==
            EXPECTED_PREVIOUS_FROZEN
        ),

        "france_not_already_frozen": (
            COUNTRY_CODE
            not in previous_codes
        ),
    }

    failed_prewrite = [
        key
        for key, passed
        in checks.items()
        if not passed
    ]

    if failed_prewrite:
        print("FINAL CHECKS")
        print("-" * 78)

        for key, passed in checks.items():
            print(
                f"{'PASS' if passed else 'FAIL'} | {key}"
            )

        print()
        print(
            f"Failed checks: {len(failed_prewrite)}"
        )
        print(
            "Status: FRANCE_FREEZE_BLOCKED"
        )

        return 1

    # ========================================================
    # MATCH-READY
    # ========================================================

    match_ready = copy.deepcopy(
        normalized
    )

    MATCH_READY_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    MATCH_READY_PATH.write_text(
        json.dumps(
            match_ready,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    # ========================================================
    # APPEND FR ONLY
    # ========================================================

    france_entry = {
        "countryCode": COUNTRY_CODE,
        "country": COUNTRY_NAME,
        "status": "FROZEN",
        "matchReady": str(
            MATCH_READY_PATH
        ),
        "programmes": EXPECTED_PROGRAMMES,
        "offerings": EXPECTED_OFFERINGS,
    }

    new_registry = copy.deepcopy(
        previous_registry
    )

    new_registry.append(
        france_entry
    )

    FROZEN_PATH.write_text(
        json.dumps(
            new_registry,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    # ========================================================
    # POST-WRITE VERIFICATION
    # ========================================================

    persisted_registry = load_json(
        FROZEN_PATH
    )

    persisted_codes = [
        country_code(entry)
        for entry in persisted_registry
    ]

    prefix_preserved = (
        persisted_registry[
            :len(previous_registry)
        ]
        ==
        previous_registry
    )

    reordered = (
        persisted_codes[
            :len(previous_codes)
        ]
        !=
        previous_codes
    )

    france_present = (
        COUNTRY_CODE
        in persisted_codes
    )

    france_last = (
        bool(
            persisted_codes
        )
        and persisted_codes[-1]
        ==
        COUNTRY_CODE
    )

    post_checks = {
        "previous_frozen_entries_preserved": (
            prefix_preserved
        ),

        "previous_frozen_entries_not_reordered": (
            not reordered
        ),

        "france_appended": (
            persisted_codes
            ==
            (
                EXPECTED_PREVIOUS_FROZEN
                + ["FR"]
            )
        ),

        "france_last": (
            france_last
        ),

        "frozen_country_count_14": (
            len(
                persisted_registry
            )
            == 14
        ),
    }

    checks.update(
        post_checks
    )

    failed_checks = [
        key
        for key, passed
        in checks.items()
        if not passed
    ]

    if failed_checks:
        print(
            "FAIL: post-write freeze verification failed."
        )

        # Restore previous registry if any post-write gate failed.
        FROZEN_PATH.write_text(
            json.dumps(
                previous_registry,
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

        try:
            MATCH_READY_PATH.unlink(
                missing_ok=True
            )
        except Exception:
            pass

        print()
        print("FINAL CHECKS")
        print("-" * 78)

        for key, passed in checks.items():
            print(
                f"{'PASS' if passed else 'FAIL'} | {key}"
            )

        print()
        print(
            f"Failed checks: {len(failed_checks)}"
        )
        print(
            "Status: FRANCE_FREEZE_ROLLED_BACK"
        )

        return 1

    # ========================================================
    # REPORT
    # ========================================================

    report = {
        "version": "V5.233",

        "country": COUNTRY_NAME,
        "countryCode": COUNTRY_CODE,

        "matchReady": {
            "path": str(
                MATCH_READY_PATH
            ),
            "programmes": len(
                programmes
            ),
            "offerings": offering_count,
            "multiProviderProgrammes": (
                multi_provider
            ),
            "multiActionProgrammes": (
                multi_action
            ),
            "studyLanguagesPopulated": (
                study_languages_populated
            ),
            "creditsPopulated": (
                credits_populated
            ),
        },

        "freeze": {
            "previousCountries": (
                previous_codes
            ),
            "finalCountries": (
                persisted_codes
            ),
            "previousEntriesPreserved": (
                prefix_preserved
            ),
            "previousEntriesReordered": (
                reordered
            ),
            "action": "APPENDED",
            "francePresent": (
                france_present
            ),
            "franceLast": (
                france_last
            ),
            "finalCount": len(
                persisted_registry
            ),
        },

        "checks": checks,
        "failedChecks": [],
        "qualityPass": True,
        "status": "FRANCE_FROZEN",

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "stagingModified": False,
            "normalizedModified": False,
            "programmeInvention": 0,
            "offeringDeletion": 0,
            "offeringDeduplication": 0,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "creditsInference": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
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

    print("MATCH-READY")
    print("-" * 78)

    print(
        f"Programmes: {len(programmes)}"
    )
    print(
        f"Offerings: {offering_count}"
    )
    print(
        "Multi-provider programmes: "
        f"{multi_provider}"
    )
    print(
        "Multi-action programmes: "
        f"{multi_action}"
    )
    print(
        "Study languages populated: "
        f"{study_languages_populated}"
    )
    print(
        f"Credits populated: {credits_populated}"
    )
    print(
        f"Path: {MATCH_READY_PATH}"
    )

    print()
    print("FREEZE")
    print("-" * 78)

    print(
        "Previous frozen entries preserved: "
        f"{prefix_preserved}"
    )
    print(
        "Previous frozen entries reordered: "
        f"{reordered}"
    )
    print(
        "Previous frozen countries: "
        + ", ".join(
            previous_codes
        )
    )
    print(
        "FR registry action: APPENDED"
    )
    print(
        f"France present: {france_present}"
    )
    print(
        f"France last: {france_last}"
    )
    print(
        "Final frozen country count: "
        f"{len(persisted_registry)}"
    )
    print(
        "Final frozen countries: "
        + ", ".join(
            persisted_codes
        )
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for key, passed in checks.items():
        print(
            f"{'PASS' if passed else 'FAIL'} | {key}"
        )

    print()
    print("Failed checks: 0")
    print("Quality pass: True")
    print("Status: FRANCE_FROZEN")
    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print("Supabase: NOT TOUCHED")
    print("App.tsx: NOT TOUCHED")
    print("Matching: NOT TOUCHED")
    print("Previous frozen datasets: NOT TOUCHED")

    return 0


if __name__ == "__main__":
    sys.exit(main())
