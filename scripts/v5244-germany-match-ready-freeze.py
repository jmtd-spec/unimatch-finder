#!/usr/bin/env python3

import copy
import json
import shutil
import sys
from pathlib import Path


# ============================================================
# V5.244 — GERMANY MATCH-READY + FREEZE
#
# PRECONDITION:
# V5.243 = GERMANY_FINAL_QUALITY_PASS
#
# HARD GATES:
# - ZERO network
# - ZERO normalized modification
# - ZERO programme invention/deletion/merge
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO credits inference
# - previous frozen entries preserved
# - previous frozen ordering preserved
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
#
# OUTPUT:
# scripts/data/v5-match-ready/germany-programmes.json
#
# REGISTRY:
# scripts/data/v5-bulk/frozen-countries.json
# ============================================================


NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "germany-programmes-v5242.json"
)

QUALITY_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5243-germany-final-quality-gate.json"
)

MATCH_READY_PATH = Path(
    "scripts/data/v5-match-ready/"
    "germany-programmes.json"
)

FROZEN_PATH = Path(
    "scripts/data/v5-bulk/"
    "frozen-countries.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5244-germany-match-ready-freeze.json"
)

EXPECTED_PREVIOUS = [
    "PL", "IT", "NL", "PT", "BG", "HR", "CZ",
    "RO", "HU", "LT", "AT", "ES", "BE", "FR",
]

EXPECTED_PROGRAMMES = 22686
EXPECTED_OFFERINGS = 22686
EXPECTED_PROVIDERS = 424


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


def entry_code(entry):
    if isinstance(entry, str):
        return entry

    if not isinstance(entry, dict):
        return None

    for key in (
        "countryCode",
        "country_code",
        "code",
    ):
        value = entry.get(key)

        if isinstance(value, str):
            return value

    return None


def build_germany_entry(existing):
    return {
        "countryCode": "DE",
        "country": "Germany",
        "status": "FROZEN",
        "matchReady": str(
            MATCH_READY_PATH
        ),
        "programmes": EXPECTED_PROGRAMMES,
        "offerings": EXPECTED_OFFERINGS,
    }


def main():
    print(
        "V5.244 — GERMANY MATCH-READY + FREEZE"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:           0")
    print("  normalized modification:    0")
    print("  programme invention:        0")
    print("  programme deletion:         0")
    print("  programme merge:            0")
    print("  provider inference:         0")
    print("  study-level inference:      0")
    print("  study-language inference:   0")
    print("  credits inference:          0")
    print("  previous frozen edits:      0")
    print("  previous frozen reordering: 0")
    print()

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
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        quality.get("status")
        != "GERMANY_FINAL_QUALITY_PASS"
    ):
        print(
            "FAIL: Germany final quality "
            "gate not confirmed."
        )
        return 1

    programmes = normalized.get(
        "programmes"
    )

    if not isinstance(programmes, list):
        print(
            "FAIL: normalized programmes missing."
        )
        return 1

    if not isinstance(frozen, list):
        print(
            "FAIL: frozen registry root "
            "must be a JSON list."
        )
        return 1

    before = copy.deepcopy(
        frozen
    )

    before_codes = [
        entry_code(entry)
        for entry in frozen
    ]

    print("PRE-FREEZE")
    print("-" * 78)

    print(
        "Existing frozen countries: "
        + ", ".join(
            str(code)
            for code in before_codes
        )
    )

    if (
        before_codes
        != EXPECTED_PREVIOUS
    ):
        print(
            "FAIL: previous frozen-country "
            "order/state differs from expected."
        )
        return 1

    if "DE" in before_codes:
        print(
            "FAIL: Germany is already frozen."
        )
        return 1

    # ========================================================
    # MATCH-READY VALIDATION
    # ========================================================

    offerings = [
        offering
        for programme in programmes
        for offering in (
            programme.get(
                "offerings"
            )
            or []
        )
    ]

    providers = {
        (
            programme.get(
                "provider"
            )
            or {}
        ).get(
            "name"
        )
        for programme in programmes
    }

    programme_ids = [
        programme.get(
            "programmeId"
        )
        for programme in programmes
    ]

    offering_ids = [
        offering.get(
            "offeringId"
        )
        for offering in offerings
    ]

    languages_populated = sum(
        1
        for programme in programmes
        if programme.get(
            "studyLanguage"
        ) is not None
    )

    credits_populated = sum(
        1
        for programme in programmes
        if programme.get(
            "credits"
        ) is not None
    )

    levels_populated = sum(
        1
        for programme in programmes
        if programme.get(
            "studyLevel"
        ) is not None
    )

    checks = {
        "quality_status_GERMANY_FINAL_QUALITY_PASS":
            quality.get("status")
            == "GERMANY_FINAL_QUALITY_PASS",

        "programmes_22686":
            len(programmes)
            == EXPECTED_PROGRAMMES,

        "offerings_22686":
            len(offerings)
            == EXPECTED_OFFERINGS,

        "providers_424":
            len(providers)
            == EXPECTED_PROVIDERS,

        "programme_ids_unique":
            len(set(programme_ids))
            == EXPECTED_PROGRAMMES,

        "offering_ids_unique":
            len(set(offering_ids))
            == EXPECTED_OFFERINGS,

        "study_languages_populated_0":
            languages_populated == 0,

        "credits_populated_0":
            credits_populated == 0,

        "inferred_levels_populated_0":
            levels_populated == 0,

        "previous_frozen_codes_expected":
            before_codes
            == EXPECTED_PREVIOUS,

        "germany_not_already_frozen":
            "DE" not in before_codes,
    }

    pre_failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    if pre_failed:
        print(
            "FAIL: pre-freeze checks failed."
        )

        for name in pre_failed:
            print(
                f"FAIL | {name}"
            )

        return 1

    # ========================================================
    # WRITE MATCH-READY
    # ========================================================

    MATCH_READY_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    # Exact normalized file promoted byte-for-byte.
    shutil.copyfile(
        NORMALIZED_PATH,
        MATCH_READY_PATH,
    )

    # ========================================================
    # APPEND DE
    # ========================================================

    try:
        germany_entry = build_germany_entry(
            frozen
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    frozen.append(
        germany_entry
    )

    after_codes = [
        entry_code(entry)
        for entry in frozen
    ]

    previous_preserved = (
        frozen[:-1]
        == before
    )

    previous_reordered = (
        after_codes[:-1]
        != before_codes
    )

    germany_present = (
        after_codes.count(
            "DE"
        )
        == 1
    )

    germany_last = (
        after_codes[-1]
        == "DE"
    )

    final_checks = {
        **checks,

        "previous_frozen_entries_preserved":
            previous_preserved,

        "previous_frozen_entries_not_reordered":
            not previous_reordered,

        "germany_appended":
            after_codes
            == EXPECTED_PREVIOUS + ["DE"],

        "germany_present_once":
            germany_present,

        "germany_last":
            germany_last,

        "frozen_country_count_15":
            len(after_codes)
            == 15,
    }

    failed = [
        name
        for name, passed
        in final_checks.items()
        if not passed
    ]

    quality_pass = (
        len(failed)
        == 0
    )

    if not quality_pass:
        print(
            "FAIL: final freeze checks failed."
        )

        # Do not write registry on failure.
        return 1

    # Registry modification occurs only after all checks.
    FROZEN_PATH.write_text(
        json.dumps(
            frozen,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    status = "GERMANY_FROZEN"

    report = {
        "version": "V5.244",
        "country": "Germany",
        "countryCode": "DE",

        "matchReady": {
            "programmes":
                len(programmes),

            "offerings":
                len(offerings),

            "providers":
                len(providers),

            "studyLanguagesPopulated":
                languages_populated,

            "creditsPopulated":
                credits_populated,

            "inferredLevelsPopulated":
                levels_populated,

            "path":
                str(
                    MATCH_READY_PATH
                ),
        },

        "freeze": {
            "previousCountries":
                before_codes,

            "finalCountries":
                after_codes,

            "previousEntriesPreserved":
                previous_preserved,

            "previousEntriesReordered":
                previous_reordered,

            "action":
                "APPENDED",

            "germanyPresent":
                germany_present,

            "germanyLast":
                germany_last,

            "finalCountryCount":
                len(after_codes),
        },

        "checks":
            final_checks,

        "failedChecks":
            failed,

        "qualityPass":
            quality_pass,

        "status":
            status,

        "constraints": {
            "networkRequests": 0,
            "normalizedModified": False,
            "programmeInvention": 0,
            "programmeDeletion": 0,
            "programmeMerge": 0,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "creditsInference": False,
            "previousFrozenEntriesModified": False,
            "previousFrozenEntriesReordered": False,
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

    print()
    print("MATCH-READY")
    print("-" * 78)

    print(
        f"Programmes: {len(programmes)}"
    )

    print(
        f"Offerings: {len(offerings)}"
    )

    print(
        f"Providers: {len(providers)}"
    )

    print(
        "Study languages populated: "
        f"{languages_populated}"
    )

    print(
        "Credits populated: "
        f"{credits_populated}"
    )

    print(
        "Inferred study levels populated: "
        f"{levels_populated}"
    )

    print(
        f"Path: {MATCH_READY_PATH}"
    )

    print()
    print("FREEZE")
    print("-" * 78)

    print(
        "Previous frozen entries preserved: "
        f"{previous_preserved}"
    )

    print(
        "Previous frozen entries reordered: "
        f"{previous_reordered}"
    )

    print(
        "Previous frozen countries: "
        + ", ".join(
            before_codes
        )
    )

    print(
        "DE registry action: APPENDED"
    )

    print(
        f"Germany present: "
        f"{germany_present}"
    )

    print(
        f"Germany last: "
        f"{germany_last}"
    )

    print(
        "Final frozen country count: "
        f"{len(after_codes)}"
    )

    print(
        "Final frozen countries: "
        + ", ".join(
            after_codes
        )
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in (
        final_checks.items()
    ):
        print(
            f"{'PASS' if passed else 'FAIL'} "
            f"| {name}"
        )

    print()

    print(
        f"Failed checks: {len(failed)}"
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
    print("Supabase: NOT TOUCHED")
    print("App.tsx: NOT TOUCHED")
    print("Matching: NOT TOUCHED")
    print(
        "Previous frozen datasets: NOT TOUCHED"
    )

    return 0


if __name__ == "__main__":
    sys.exit(
        main()
    )
