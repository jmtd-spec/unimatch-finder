#!/usr/bin/env python3

import copy
import json
import sys
from pathlib import Path

# ============================================================
# V5.219 — BELGIUM FWB MATCH-READY + FREEZE
#
# PRECONDITION:
# V5.218 = BELGIUM_FWB_FINAL_QUALITY_PASS
#
# APPROVED COVERAGE POLICY:
# Belgium dataset scope =
# Federation Wallonie-Bruxelles ONLY
#
# IMPORTANT:
# - BE may be frozen ONLY with this scope explicitly recorded.
# - nationalCoverageComplete MUST remain false.
# - This script MUST NOT imply full Belgian national coverage.
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO normalized modification
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO offering deduplication
# - ZERO programme invention
# - existing frozen entries preserved byte-semantically
#   as JSON objects and in the same order
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
#
# OUTPUT:
# scripts/data/v5-match-ready/belgium-programmes.json
#
# FREEZE REGISTRY:
# scripts/data/v5-bulk/frozen-countries.json
#
# EXISTING FROZEN COUNTRIES EXPECTED:
# PL IT NL PT BG HR CZ RO HU LT AT ES
# ============================================================

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "belgium-fwb-programmes-v5211.json"
)

QUALITY_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5218-belgium-fwb-final-quality-gate.json"
)

MATCH_READY_PATH = Path(
    "scripts/data/v5-match-ready/"
    "belgium-programmes.json"
)

FROZEN_PATH = Path(
    "scripts/data/v5-bulk/"
    "frozen-countries.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5219-belgium-fwb-match-ready-freeze.json"
)

EXPECTED_PREVIOUS_CODES = [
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
]

EXPECTED_SCOPE = (
    "Federation Wallonie-Bruxelles ONLY"
)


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


def locate_registry_list(payload):
    """
    frozen-countries.json was previously confirmed to contain
    the country entries directly as a JSON list.

    This function also safely supports a single obvious wrapper
    should the registry structure ever contain one.
    """

    if isinstance(payload, list):
        return payload, "$"

    if isinstance(payload, dict):
        candidates = []

        for key, value in payload.items():
            if (
                isinstance(value, list)
                and all(
                    isinstance(item, dict)
                    for item in value
                )
            ):
                candidates.append(
                    (value, f"$.{key}")
                )

        if len(candidates) == 1:
            return candidates[0]

    raise RuntimeError(
        "unable to identify frozen country registry list"
    )


def country_code(entry):
    if not isinstance(entry, dict):
        return None

    value = entry.get(
        "countryCode"
    )

    if isinstance(value, str):
        return value

    return None


def main():
    print(
        "V5.219 — BELGIUM FWB "
        "MATCH-READY + FREEZE"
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
    print("  normalized modification:    0")
    print("  provider inference:         0")
    print("  study-level inference:      0")
    print("  study-language inference:   0")
    print("  offering deduplication:     0")
    print("  programme invention:        0")
    print("  previous frozen entry edits:0")
    print("  previous frozen reordering: 0")
    print("  coverage scope:             FWB ONLY")
    print()

    try:
        normalized = load_json(
            NORMALIZED_PATH
        )

        quality = load_json(
            QUALITY_PATH
        )

        frozen_payload = load_json(
            FROZEN_PATH
        )

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    # ========================================================
    # QUALITY PRECONDITION
    # ========================================================

    if (
        quality.get("status")
        != "BELGIUM_FWB_FINAL_QUALITY_PASS"
    ):
        print(
            "FAIL: V5.218 final quality pass "
            "not confirmed."
        )
        return 1

    if not quality.get(
        "qualityPass"
    ):
        print(
            "FAIL: V5.218 qualityPass is not true."
        )
        return 1

    if (
        quality.get(
            "coverageScope"
        )
        != EXPECTED_SCOPE
    ):
        print(
            "FAIL: V5.218 coverage scope mismatch."
        )
        return 1

    if (
        quality.get(
            "nationalCoverageComplete"
        )
        is not False
    ):
        print(
            "FAIL: nationalCoverageComplete "
            "must be false."
        )
        return 1

    # ========================================================
    # NORMALIZED SCOPE SAFETY
    # ========================================================

    if (
        normalized.get("scope")
        != EXPECTED_SCOPE
    ):
        print(
            "FAIL: normalized dataset scope mismatch."
        )
        return 1

    programmes = normalized.get(
        "programmes"
    )

    offerings = normalized.get(
        "offerings"
    )

    if not isinstance(
        programmes,
        list,
    ):
        print(
            "FAIL: normalized programmes missing."
        )
        return 1

    if not isinstance(
        offerings,
        list,
    ):
        print(
            "FAIL: normalized offerings missing."
        )
        return 1

    if len(programmes) != 1089:
        print(
            "FAIL: expected 1089 programmes."
        )
        return 1

    if len(offerings) != 4070:
        print(
            "FAIL: expected 4070 offerings."
        )
        return 1

    pending = [
        row
        for row in programmes
        if (
            row.get(
                "enrichmentStatus"
            )
            ==
            "PENDING_NO_HABILITATION"
        )
    ]

    missing_cycles = [
        row
        for row in programmes
        if not row.get(
            "cycle"
        )
    ]

    programme_languages = sum(
        1
        for row in programmes
        if row.get(
            "studyLanguage"
        )
        is not None
    )

    offering_languages = sum(
        1
        for row in offerings
        if row.get(
            "studyLanguage"
        )
        is not None
    )

    if len(pending) != 23:
        print(
            "FAIL: expected 23 pending programmes."
        )
        return 1

    if len(missing_cycles) != 14:
        print(
            "FAIL: expected 14 missing cycles."
        )
        return 1

    if (
        programme_languages
        + offering_languages
        != 0
    ):
        print(
            "FAIL: unexpected populated study language."
        )
        return 1

    # ========================================================
    # FROZEN REGISTRY SAFETY
    # ========================================================

    try:
        frozen_entries, registry_path = (
            locate_registry_list(
                frozen_payload
            )
        )

    except Exception as exc:
        print(
            f"FAIL: {exc}"
        )
        return 1

    original_entries = copy.deepcopy(
        frozen_entries
    )

    previous_codes = [
        country_code(entry)
        for entry in frozen_entries
    ]

    if any(
        value is None
        for value in previous_codes
    ):
        print(
            "FAIL: frozen registry contains "
            "entry without countryCode."
        )
        return 1

    print(
        f"Frozen registry list path: "
        f"{registry_path}"
    )
    print(
        "Existing country codes: "
        + ", ".join(
            previous_codes
        )
    )
    print()

    if previous_codes != EXPECTED_PREVIOUS_CODES:
        print(
            "FAIL: frozen country registry does not "
            "match the expected preserved sequence."
        )
        print(
            "Expected: "
            + ", ".join(
                EXPECTED_PREVIOUS_CODES
            )
        )
        print(
            "Actual:   "
            + ", ".join(
                previous_codes
            )
        )
        return 1

    if "BE" in previous_codes:
        print(
            "FAIL: BE already exists in frozen registry."
        )
        return 1

    # ========================================================
    # MATCH-READY
    #
    # Copy normalized data without changing programme/offering
    # semantics. Add only explicit dataset-level scope metadata.
    # ========================================================

    match_ready = copy.deepcopy(
        normalized
    )

    match_ready[
        "version"
    ] = "V5.219"

    match_ready[
        "status"
    ] = "MATCH_READY_FROZEN"

    match_ready[
        "country"
    ] = "Belgium"

    match_ready[
        "countryCode"
    ] = "BE"

    match_ready[
        "coverageScope"
    ] = EXPECTED_SCOPE

    match_ready[
        "nationalCoverageComplete"
    ] = False

    match_ready[
        "coverageNote"
    ] = (
        "Official ARES coverage for the "
        "Federation Wallonie-Bruxelles only. "
        "Flemish higher-education programmes "
        "are not included in this frozen dataset."
    )

    match_ready[
        "qualityGate"
    ] = {
        "version": "V5.218",
        "status": (
            "BELGIUM_FWB_FINAL_QUALITY_PASS"
        ),
        "qualityPass": True,
    }

    # Explicit safety assertions.
    if (
        match_ready.get(
            "coverageScope"
        )
        != EXPECTED_SCOPE
    ):
        print(
            "FAIL: match-ready scope lost."
        )
        return 1

    if (
        match_ready.get(
            "nationalCoverageComplete"
        )
        is not False
    ):
        print(
            "FAIL: match-ready national coverage "
            "flag must be false."
        )
        return 1

    # ========================================================
    # WRITE MATCH-READY
    # ========================================================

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
    # APPEND BE ONLY
    # ========================================================

    belgium_entry = {
        "countryCode": "BE",
        "country": "Belgium",
        "status": "FROZEN",
        "matchReady": (
            "scripts/data/v5-match-ready/"
            "belgium-programmes.json"
        ),
        "programmes": 1089,
        "offerings": 4070,
        "pendingEnrichment": 23,
        "coverageScope": (
            EXPECTED_SCOPE
        ),
        "nationalCoverageComplete": False,
    }

    frozen_entries.append(
        belgium_entry
    )

    # ========================================================
    # STRICT PRESERVATION CHECK
    # ========================================================

    previous_preserved = (
        frozen_entries[
            :len(
                original_entries
            )
        ]
        ==
        original_entries
    )

    final_codes = [
        country_code(entry)
        for entry in frozen_entries
    ]

    previous_reordered = (
        final_codes[
            :len(
                EXPECTED_PREVIOUS_CODES
            )
        ]
        !=
        EXPECTED_PREVIOUS_CODES
    )

    belgium_present = (
        final_codes.count(
            "BE"
        )
        == 1
    )

    belgium_last = (
        final_codes[
            -1
        ]
        == "BE"
    )

    if not previous_preserved:
        print(
            "FAIL: previous frozen entries changed."
        )
        return 1

    if previous_reordered:
        print(
            "FAIL: previous frozen entries reordered."
        )
        return 1

    if not belgium_present:
        print(
            "FAIL: BE append failed."
        )
        return 1

    if not belgium_last:
        print(
            "FAIL: BE was not appended at end."
        )
        return 1

    # ========================================================
    # WRITE FROZEN REGISTRY
    # ========================================================

    FROZEN_PATH.write_text(
        json.dumps(
            frozen_payload,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    # ========================================================
    # POST-WRITE VERIFICATION
    # ========================================================

    verify_payload = load_json(
        FROZEN_PATH
    )

    verify_entries, _ = (
        locate_registry_list(
            verify_payload
        )
    )

    verify_codes = [
        country_code(entry)
        for entry in verify_entries
    ]

    if (
        verify_codes
        !=
        EXPECTED_PREVIOUS_CODES
        + ["BE"]
    ):
        print(
            "FAIL: post-write frozen registry "
            "verification failed."
        )
        return 1

    verify_previous_preserved = (
        verify_entries[
            :len(
                original_entries
            )
        ]
        ==
        original_entries
    )

    if not verify_previous_preserved:
        print(
            "FAIL: post-write previous entry "
            "preservation failed."
        )
        return 1

    verify_be = verify_entries[-1]

    if (
        verify_be.get(
            "coverageScope"
        )
        != EXPECTED_SCOPE
        or
        verify_be.get(
            "nationalCoverageComplete"
        )
        is not False
    ):
        print(
            "FAIL: BE frozen scope metadata incorrect."
        )
        return 1

    # ========================================================
    # FREEZE REPORT
    # ========================================================

    report = {
        "version": "V5.219",

        "country": "Belgium",
        "countryCode": "BE",

        "status": "BELGIUM_FWB_FROZEN",

        "coverageScope": (
            EXPECTED_SCOPE
        ),

        "nationalCoverageComplete": False,

        "source": {
            "authority": "ARES",
            "scope": (
                "Federation Wallonie-Bruxelles"
            ),
        },

        "qualityGate": {
            "version": "V5.218",
            "status": (
                "BELGIUM_FWB_FINAL_QUALITY_PASS"
            ),
        },

        "matchReady": {
            "path": str(
                MATCH_READY_PATH
            ),
            "programmes": len(
                programmes
            ),
            "offerings": len(
                offerings
            ),
            "pendingEnrichment": len(
                pending
            ),
            "missingExplicitCycle": len(
                missing_cycles
            ),
            "studyLanguagesPopulated": (
                programme_languages
                + offering_languages
            ),
        },

        "freeze": {
            "registryPath": str(
                FROZEN_PATH
            ),
            "registryListPath": (
                registry_path
            ),
            "previousEntriesPreserved": (
                previous_preserved
            ),
            "previousEntriesReordered": (
                previous_reordered
            ),
            "previousCountries": (
                EXPECTED_PREVIOUS_CODES
            ),
            "beRegistryAction": "APPENDED",
            "belgiumPresent": (
                belgium_present
            ),
            "belgiumLast": (
                belgium_last
            ),
            "finalFrozenCountryCount": len(
                verify_entries
            ),
            "finalCountries": (
                verify_codes
            ),
        },

        "policy": {
            "fullBelgianNationalCoverageClaimed": False,
            "flemishProgrammesIncluded": False,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "offeringDeduplication": False,
            "programmeInvention": False,
        },

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "normalizedModified": False,
            "previousFrozenDatasetsTouched": False,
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
    # TERMINAL SUMMARY
    # ========================================================

    print("MATCH-READY")
    print("-" * 78)
    print(
        f"Programmes: {len(programmes)}"
    )
    print(
        f"Offerings: {len(offerings)}"
    )
    print(
        f"Pending enrichment: {len(pending)}"
    )
    print(
        "Missing explicit cycle: "
        f"{len(missing_cycles)}"
    )
    print(
        "Study languages populated: "
        f"{programme_languages + offering_languages}"
    )
    print(
        f"Coverage scope: {EXPECTED_SCOPE}"
    )
    print(
        "National coverage complete: False"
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
            EXPECTED_PREVIOUS_CODES
        )
    )
    print(
        "BE registry action: APPENDED"
    )
    print(
        f"Belgium present: {belgium_present}"
    )
    print(
        f"Belgium last: {belgium_last}"
    )
    print(
        "Final frozen country count: "
        f"{len(verify_entries)}"
    )
    print(
        "Final frozen countries: "
        + ", ".join(
            verify_codes
        )
    )

    print()
    print(
        "Coverage warning: "
        "Federation Wallonie-Bruxelles ONLY"
    )
    print(
        "Flemish programmes included: NO"
    )
    print(
        "National coverage complete: False"
    )

    print()
    print(
        "Status: BELGIUM_FWB_FROZEN"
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
    sys.exit(main())
