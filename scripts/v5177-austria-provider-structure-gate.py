#!/usr/bin/env python3

import json
import sys
from collections import Counter
from pathlib import Path

# ============================================================
# V5.177 — AUSTRIA PROVIDER STRUCTURE / NORMALIZATION GATE
#
# PURPOSE:
# Establish how explicit multi-provider values are represented
# before any normalization.
#
# HARD GATES:
# - ZERO network requests
# - ZERO normalization
# - ZERO provider invention
# - ZERO provider splitting in output datasets
# - ZERO deduplication
# - ZERO study-level inference
# - ZERO study-language inference
# - source/staging untouched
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
    "scripts/data/v5-discovery/"
    "v5177-austria-provider-structure-gate.json"
)


def summary(record):
    return {
        "studium_id": record.get("studium_id"),
        "studium_de": record.get("studium_de"),
        "kennzahl1": record.get("kennzahl1"),
        "institution_de": record.get("institution_de"),
        "institution_en": record.get("institution_en"),
        "typ_de": record.get("typ_de"),
    }


def candidate_comma_parts(value):
    """
    Audit-only candidate split.

    NO provider normalization is performed.

    The comma split is used only to test whether each component
    independently exists elsewhere as an explicit full provider value.
    """
    if not isinstance(value, str):
        return []

    return [
        part.strip()
        for part in value.split(",")
        if part.strip()
    ]


def main():
    print(
        "V5.177 — AUSTRIA PROVIDER STRUCTURE / NORMALIZATION GATE"
    )
    print("=" * 78)
    print(f"Input: {RAW_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  normalization:          0")
    print("  provider splitting:     AUDIT ONLY")
    print("  provider invention:     0")
    print("  deduplication:          0")
    print("  source modification:    0")
    print("  staging modification:   0")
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
            "FAIL: cannot read input: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    records = payload.get("items")

    if not isinstance(records, list):
        print("FAIL: $.items is not an array.")
        return 1

    # --------------------------------------------------------
    # Explicit provider values
    # --------------------------------------------------------

    provider_counts = Counter(
        record.get("institution_de")
        for record in records
        if record.get("institution_de")
    )

    explicit_provider_values = set(
        provider_counts.keys()
    )

    comma_values = sorted(
        value
        for value in explicit_provider_values
        if "," in value
    )

    semicolon_values = sorted(
        value
        for value in explicit_provider_values
        if ";" in value
    )

    slash_values = sorted(
        value
        for value in explicit_provider_values
        if "/" in value
    )

    ampersand_values = sorted(
        value
        for value in explicit_provider_values
        if "&" in value
    )

    # --------------------------------------------------------
    # Audit comma-containing provider strings
    # --------------------------------------------------------

    comma_audit = []

    fully_resolvable_comma_values = []
    partially_resolvable_comma_values = []
    unresolved_comma_values = []

    for value in comma_values:
        parts = candidate_comma_parts(value)

        part_audit = []

        for part in parts:
            exists_as_full_provider = (
                part in explicit_provider_values
            )

            part_audit.append(
                {
                    "candidate_part": part,
                    "exists_as_explicit_full_provider": (
                        exists_as_full_provider
                    ),
                    "standalone_record_count": (
                        provider_counts.get(part, 0)
                    ),
                }
            )

        resolved_count = sum(
            item["exists_as_explicit_full_provider"]
            for item in part_audit
        )

        if parts and resolved_count == len(parts):
            classification = (
                "ALL_COMPONENTS_EXPLICITLY_ATTESTED"
            )
            fully_resolvable_comma_values.append(value)

        elif resolved_count > 0:
            classification = (
                "PARTIAL_COMPONENT_ATTESTATION"
            )
            partially_resolvable_comma_values.append(value)

        else:
            classification = (
                "NO_COMPONENT_ATTESTATION"
            )
            unresolved_comma_values.append(value)

        affected_records = [
            summary(record)
            for record in records
            if record.get("institution_de") == value
        ]

        comma_audit.append(
            {
                "raw_provider_value": value,
                "record_count": provider_counts[value],
                "candidate_parts": part_audit,
                "classification": classification,
                "affected_records": affected_records,
            }
        )

    # --------------------------------------------------------
    # Missing providers
    # --------------------------------------------------------

    missing_provider_records = [
        summary(record)
        for record in records
        if not record.get("institution_de")
    ]

    # --------------------------------------------------------
    # Source programme identity
    # --------------------------------------------------------

    ids = [
        record.get("studium_id")
        for record in records
    ]

    unique_ids = {
        value
        for value in ids
        if value is not None
    }

    id_identity_safe = (
        len(ids) == 2546
        and len(unique_ids) == 2546
        and all(value is not None for value in ids)
    )

    # --------------------------------------------------------
    # Determine normalization gate
    #
    # PASS here means:
    # - studium_id can safely be programme identity
    # - provider strings can be preserved exactly
    # - no automatic provider split is necessary to proceed
    #
    # It does NOT authorize a guessed split.
    # --------------------------------------------------------

    gate_pass = (
        id_identity_safe
        and len(missing_provider_records) == 5
    )

    status = (
        "AUSTRIA_PROVIDER_STRUCTURE_GATE_PASS"
        if gate_pass
        else
        "AUSTRIA_PROVIDER_STRUCTURE_GATE_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.177",
        "country": "Austria",
        "status": status,
        "programme_identity": {
            "field": "studium_id",
            "record_count": len(ids),
            "unique_non_null_ids": len(unique_ids),
            "identity_safe": id_identity_safe,
            "kennzahl1_is_identity": False,
        },
        "providers": {
            "unique_raw_provider_values": len(
                explicit_provider_values
            ),
            "missing_provider_count": len(
                missing_provider_records
            ),
            "missing_provider_records": (
                missing_provider_records
            ),
            "comma_value_count": len(comma_values),
            "semicolon_value_count": len(
                semicolon_values
            ),
            "slash_value_count": len(slash_values),
            "ampersand_value_count": len(
                ampersand_values
            ),
            "comma_audit": comma_audit,
            "fully_component_attested_count": len(
                fully_resolvable_comma_values
            ),
            "partially_component_attested_count": len(
                partially_resolvable_comma_values
            ),
            "unattested_component_count": len(
                unresolved_comma_values
            ),
            "semicolon_values": semicolon_values,
            "slash_values": slash_values,
            "ampersand_values": ampersand_values,
        },
        "normalization_policy_candidate": {
            "programme_key": "studium_id",
            "preserve_raw_provider_value": True,
            "automatic_comma_split_authorized": False,
            "provider_inference_authorized": False,
            "language_inference_authorized": False,
            "kennzahl1_deduplication_authorized": False,
            "duplicate_signature_deduplication_authorized": False,
            "missing_provider_records_remain_pending": True,
        },
        "constraints": {
            "network_requests": 0,
            "normalization": False,
            "provider_invention": False,
            "provider_split_written": False,
            "deduplication": False,
            "study_level_inference": False,
            "study_language_inference": False,
            "source_modified": False,
            "staging_modified": False,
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

    print("PROGRAMME IDENTITY")
    print("-" * 78)
    print(f"Records: {len(ids)}")
    print(
        f"Unique non-null studium_id: "
        f"{len(unique_ids)}"
    )
    print(
        f"studium_id identity safe: "
        f"{id_identity_safe}"
    )
    print(
        "kennzahl1 as programme identity: NO"
    )

    print()
    print("PROVIDER STRUCTURE")
    print("-" * 78)
    print(
        "Unique raw provider values: "
        f"{len(explicit_provider_values)}"
    )
    print(
        "Missing provider records: "
        f"{len(missing_provider_records)}"
    )
    print(
        "Provider values containing comma: "
        f"{len(comma_values)}"
    )
    print(
        "Provider values containing semicolon: "
        f"{len(semicolon_values)}"
    )
    print(
        "Provider values containing slash: "
        f"{len(slash_values)}"
    )
    print(
        "Provider values containing &: "
        f"{len(ampersand_values)}"
    )

    print()
    print("COMMA PROVIDER AUDIT")
    print("-" * 78)

    if not comma_audit:
        print("(none)")
    else:
        for index, item in enumerate(
            comma_audit,
            1,
        ):
            print(
                f"[{index}] "
                f"{item['raw_provider_value']!r}"
            )
            print(
                f"    records: "
                f"{item['record_count']}"
            )
            print(
                f"    classification: "
                f"{item['classification']}"
            )

            for part in item["candidate_parts"]:
                print(
                    "    - "
                    f"{part['candidate_part']!r} | "
                    "explicit standalone="
                    f"{part['exists_as_explicit_full_provider']} | "
                    "records="
                    f"{part['standalone_record_count']}"
                )

    print()
    print("SEPARATOR SUMMARY")
    print("-" * 78)
    print(
        "Comma values with ALL components explicitly attested: "
        f"{len(fully_resolvable_comma_values)}"
    )
    print(
        "Comma values with PARTIAL component attestation: "
        f"{len(partially_resolvable_comma_values)}"
    )
    print(
        "Comma values with NO component attestation: "
        f"{len(unresolved_comma_values)}"
    )

    if semicolon_values:
        print()
        print("Semicolon-containing raw values:")
        for value in semicolon_values:
            print(f"  {value!r}")

    print()
    print("NORMALIZATION POLICY")
    print("-" * 78)
    print(
        "Canonical programme identity: studium_id"
    )
    print(
        "kennzahl1 deduplication: FORBIDDEN"
    )
    print(
        "Duplicate-signature deduplication: FORBIDDEN"
    )
    print(
        "Raw provider value preservation: REQUIRED"
    )
    print(
        "Automatic comma provider split: NOT YET AUTHORIZED"
    )
    print(
        "Missing provider records: PENDING"
    )
    print(
        "Study language inference: FORBIDDEN"
    )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    return 0 if gate_pass else 1


if __name__ == "__main__":
    sys.exit(main())
