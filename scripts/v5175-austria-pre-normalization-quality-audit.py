#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

# ============================================================
# V5.175 — AUSTRIA PRE-NORMALIZATION QUALITY AUDIT
#
# INPUT:
# scripts/data/v5-raw/austria-studien-v5174.json
#
# HARD GATES:
# - ZERO network requests
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalization
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO frozen-country writes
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
    "v5175-austria-pre-normalization-quality-audit.json"
)


def nonempty(value):
    return value is not None and value != ""


def value_repr(value):
    if value is None:
        return None

    return str(value)


def semicolon_parts(value):
    """
    Structural inspection only.

    Splitting source classification strings on semicolon is used only
    to count explicit multi-valued source metadata.

    This does NOT create normalized disciplines.
    """
    if not isinstance(value, str):
        return []

    return [
        part.strip()
        for part in value.split(";")
        if part.strip()
    ]


def programme_summary(record):
    return {
        "studium_id": record.get("studium_id"),
        "studium_de": record.get("studium_de"),
        "studium_en": record.get("studium_en"),
        "kennzahl1": record.get("kennzahl1"),
        "institution_de": record.get("institution_de"),
        "institution_en": record.get("institution_en"),
        "hochschule_de": record.get("hochschule_de"),
        "typ_de": record.get("typ_de"),
        "typ_en": record.get("typ_en"),
        "gruppe_de": record.get("gruppe_de"),
        "subgruppe_de": record.get("subgruppe_de"),
        "richtung_de": record.get("richtung_de"),
        "subrichtung_de": record.get("subrichtung_de"),
        "zusatzinfo_de": record.get("zusatzinfo_de"),
        "zusatzinfo_en": record.get("zusatzinfo_en"),
        "studieninfourl_de": record.get("studieninfourl_de"),
        "uniurl_de": record.get("uniurl_de"),
    }


def main():
    print(
        "V5.175 — AUSTRIA PRE-NORMALIZATION QUALITY AUDIT"
    )
    print("=" * 74)
    print(f"Input: {RAW_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  normalization:          0")
    print("  provider inference:     0")
    print("  study-level inference:  0")
    print("  language inference:     0")
    print("  input modification:     0")
    print()

    if not RAW_PATH.exists():
        print("FAIL: raw input does not exist.")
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

    if not isinstance(payload, dict):
        print("FAIL: top-level JSON is not an object.")
        return 1

    records = payload.get("items")

    if not isinstance(records, list):
        print("FAIL: $.items is not an array.")
        return 1

    if any(not isinstance(r, dict) for r in records):
        print("FAIL: non-object record found.")
        return 1

    total = len(records)

    # --------------------------------------------------------
    # IDs
    # --------------------------------------------------------

    ids = [
        r.get("studium_id")
        for r in records
    ]

    id_counts = Counter(ids)

    missing_ids = [
        programme_summary(r)
        for r in records
        if r.get("studium_id") is None
    ]

    duplicate_ids = {
        value_repr(k): count
        for k, count in id_counts.items()
        if k is not None and count > 1
    }

    # --------------------------------------------------------
    # Provider audit
    # --------------------------------------------------------

    missing_provider = [
        programme_summary(r)
        for r in records
        if not nonempty(r.get("institution_de"))
    ]

    provider_counts = Counter(
        r.get("institution_de")
        for r in records
        if nonempty(r.get("institution_de"))
    )

    institution_pair_conflicts = []

    de_to_en = defaultdict(set)

    for r in records:
        de = r.get("institution_de")
        en = r.get("institution_en")

        if nonempty(de):
            de_to_en[de].add(en)

    for de, en_values in sorted(de_to_en.items()):
        clean_values = sorted(
            value_repr(v)
            for v in en_values
        )

        if len(en_values) > 1:
            institution_pair_conflicts.append(
                {
                    "institution_de": de,
                    "institution_en_values": clean_values,
                }
            )

    # --------------------------------------------------------
    # Programme types
    # --------------------------------------------------------

    type_pairs = Counter(
        (
            r.get("typ_de"),
            r.get("typ_en"),
        )
        for r in records
    )

    explicit_types = [
        {
            "typ_de": de,
            "typ_en": en,
            "count": count,
        }
        for (de, en), count in sorted(
            type_pairs.items(),
            key=lambda x: (
                str(x[0][0]),
                str(x[0][1]),
            ),
        )
    ]

    # --------------------------------------------------------
    # Language audit
    # --------------------------------------------------------

    language_de_non_null = sum(
        nonempty(r.get("sprache_de"))
        for r in records
    )

    language_en_non_null = sum(
        nonempty(r.get("sprache_en"))
        for r in records
    )

    # --------------------------------------------------------
    # Codes
    # --------------------------------------------------------

    code1_records = [
        r
        for r in records
        if nonempty(r.get("kennzahl1"))
    ]

    code1_counts = Counter(
        r.get("kennzahl1")
        for r in code1_records
    )

    repeated_code1 = {
        code: count
        for code, count in sorted(
            code1_counts.items()
        )
        if count > 1
    }

    repeated_code_examples = []

    for code, count in repeated_code1.items():
        matching = [
            programme_summary(r)
            for r in records
            if r.get("kennzahl1") == code
        ]

        repeated_code_examples.append(
            {
                "kennzahl1": code,
                "count": count,
                "records": matching,
            }
        )

    # --------------------------------------------------------
    # Exact duplicate structural signatures
    # --------------------------------------------------------

    signature_groups = defaultdict(list)

    for r in records:
        signature = (
            r.get("studium_de"),
            r.get("kennzahl1"),
            r.get("institution_de"),
            r.get("typ_de"),
        )

        signature_groups[signature].append(
            r.get("studium_id")
        )

    duplicate_signatures = []

    for signature, programme_ids in signature_groups.items():
        if len(programme_ids) > 1:
            duplicate_signatures.append(
                {
                    "studium_de": signature[0],
                    "kennzahl1": signature[1],
                    "institution_de": signature[2],
                    "typ_de": signature[3],
                    "count": len(programme_ids),
                    "studium_ids": programme_ids,
                }
            )

    # --------------------------------------------------------
    # Explicit multi-valued discipline metadata
    # --------------------------------------------------------

    multi_group = []
    multi_subgroup = []

    for r in records:
        groups = semicolon_parts(
            r.get("gruppe_de")
        )

        subgroups = semicolon_parts(
            r.get("subgruppe_de")
        )

        if len(groups) > 1:
            multi_group.append(
                {
                    "studium_id": r.get("studium_id"),
                    "studium_de": r.get("studium_de"),
                    "institution_de": r.get(
                        "institution_de"
                    ),
                    "gruppe_de": r.get("gruppe_de"),
                    "explicit_values": groups,
                }
            )

        if len(subgroups) > 1:
            multi_subgroup.append(
                {
                    "studium_id": r.get("studium_id"),
                    "studium_de": r.get("studium_de"),
                    "institution_de": r.get(
                        "institution_de"
                    ),
                    "subgruppe_de": r.get(
                        "subgruppe_de"
                    ),
                    "explicit_values": subgroups,
                }
            )

    # --------------------------------------------------------
    # Potential collaboration text
    #
    # AUDIT ONLY.
    # Never converted into providers.
    # --------------------------------------------------------

    collaboration_tokens = (
        "gemeinsam",
        "kooperation",
        "joint",
        "collaboration",
        "collaborat",
    )

    collaboration_text_records = []

    for r in records:
        combined = " ".join(
            str(value)
            for value in (
                r.get("zusatzinfo_de"),
                r.get("zusatzinfo_en"),
            )
            if value
        ).lower()

        if any(
            token in combined
            for token in collaboration_tokens
        ):
            collaboration_text_records.append(
                programme_summary(r)
            )

    # --------------------------------------------------------
    # Core missing values
    # --------------------------------------------------------

    missing_name = [
        programme_summary(r)
        for r in records
        if not nonempty(r.get("studium_de"))
    ]

    missing_type = [
        programme_summary(r)
        for r in records
        if not nonempty(r.get("typ_de"))
    ]

    # --------------------------------------------------------
    # Gate
    # --------------------------------------------------------

    structural_pass = (
        total == 2546
        and len(missing_ids) == 0
        and len(duplicate_ids) == 0
        and len(missing_name) == 0
        and len(missing_type) == 0
    )

    if structural_pass:
        status = (
            "AUSTRIA_PRE_NORMALIZATION_QUALITY_PASS"
        )
    else:
        status = (
            "AUSTRIA_PRE_NORMALIZATION_QUALITY_FAIL"
        )

    report = {
        "version": "V5.175",
        "country": "Austria",
        "status": status,
        "record_count": total,
        "identity": {
            "missing_studium_id": len(missing_ids),
            "duplicate_studium_ids": duplicate_ids,
        },
        "providers": {
            "unique_explicit_institutions": len(
                provider_counts
            ),
            "missing_institution_count": len(
                missing_provider
            ),
            "missing_institution_records": (
                missing_provider
            ),
            "institution_de_en_conflict_count": len(
                institution_pair_conflicts
            ),
            "institution_de_en_conflicts": (
                institution_pair_conflicts
            ),
        },
        "programme_types": {
            "explicit_type_pair_count": len(
                explicit_types
            ),
            "types": explicit_types,
        },
        "languages": {
            "sprache_de_non_null": (
                language_de_non_null
            ),
            "sprache_en_non_null": (
                language_en_non_null
            ),
            "language_inference_allowed": False,
        },
        "codes": {
            "kennzahl1_non_null": len(
                code1_records
            ),
            "kennzahl1_unique": len(
                code1_counts
            ),
            "kennzahl1_repeated_code_count": len(
                repeated_code1
            ),
            "kennzahl1_repeated_codes": (
                repeated_code_examples
            ),
        },
        "duplicate_signatures": {
            "signature": [
                "studium_de",
                "kennzahl1",
                "institution_de",
                "typ_de",
            ],
            "count": len(
                duplicate_signatures
            ),
            "groups": duplicate_signatures,
        },
        "multidisciplinary_source_metadata": {
            "multi_gruppe_count": len(
                multi_group
            ),
            "multi_gruppe_records": (
                multi_group
            ),
            "multi_subgruppe_count": len(
                multi_subgroup
            ),
            "multi_subgruppe_records": (
                multi_subgroup
            ),
            "note": (
                "Explicit semicolon-separated source metadata; "
                "not treated as conflicts."
            ),
        },
        "collaboration_text_audit": {
            "count": len(
                collaboration_text_records
            ),
            "records": (
                collaboration_text_records
            ),
            "provider_inference_allowed": False,
            "note": (
                "Free-text collaboration signals are audit-only "
                "and must never create provider offerings."
            ),
        },
        "missing_core": {
            "programme_name_count": len(
                missing_name
            ),
            "programme_type_count": len(
                missing_type
            ),
        },
        "constraints": {
            "network_requests": 0,
            "normalization": False,
            "provider_inference": False,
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

    # --------------------------------------------------------
    # Concise terminal report
    # --------------------------------------------------------

    print("IDENTITY")
    print("-" * 74)
    print(f"Records: {total}")
    print(
        f"Missing studium_id: {len(missing_ids)}"
    )
    print(
        f"Duplicate studium_id values: "
        f"{len(duplicate_ids)}"
    )

    print()
    print("PROVIDERS")
    print("-" * 74)
    print(
        "Unique explicit institutions: "
        f"{len(provider_counts)}"
    )
    print(
        "Missing institution_de: "
        f"{len(missing_provider)}"
    )

    for record in missing_provider:
        print(
            "  PENDING | "
            f"id={record['studium_id']} | "
            f"{record['studium_de']!r} | "
            f"kennzahl1={record['kennzahl1']!r}"
        )

    print(
        "Institution DE/EN conflicts: "
        f"{len(institution_pair_conflicts)}"
    )

    print()
    print("PROGRAMME TYPES")
    print("-" * 74)

    for row in explicit_types:
        print(
            f"{row['typ_de']!r} | "
            f"{row['typ_en']!r} | "
            f"{row['count']}"
        )

    print()
    print("LANGUAGE")
    print("-" * 74)
    print(
        "sprache_de non-null: "
        f"{language_de_non_null}/{total}"
    )
    print(
        "sprache_en non-null: "
        f"{language_en_non_null}/{total}"
    )
    print(
        "Language inference: FORBIDDEN"
    )

    print()
    print("CODES")
    print("-" * 74)
    print(
        f"kennzahl1 non-null: {len(code1_records)}"
    )
    print(
        f"kennzahl1 unique: {len(code1_counts)}"
    )
    print(
        "Repeated kennzahl1 values: "
        f"{len(repeated_code1)}"
    )

    print()
    print("DUPLICATE SIGNATURES")
    print("-" * 74)
    print(
        "Duplicate "
        "(name + code + provider + type) groups: "
        f"{len(duplicate_signatures)}"
    )

    print()
    print("MULTIDISCIPLINARY SOURCE METADATA")
    print("-" * 74)
    print(
        "Multiple gruppe_de values: "
        f"{len(multi_group)}"
    )
    print(
        "Multiple subgruppe_de values: "
        f"{len(multi_subgroup)}"
    )
    print(
        "These are preserved as explicit source metadata, "
        "NOT conflicts."
    )

    print()
    print("COLLABORATION TEXT")
    print("-" * 74)
    print(
        "Records with possible collaboration wording: "
        f"{len(collaboration_text_records)}"
    )
    print(
        "Provider extraction from free text: FORBIDDEN"
    )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    return 0 if structural_pass else 1


if __name__ == "__main__":
    sys.exit(main())
