#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

# ============================================================
# V5.176 — AUSTRIA DUPLICATE / PROVIDER CONFLICT AUDIT
#
# INPUT:
# scripts/data/v5-raw/austria-studien-v5174.json
#
# HARD GATES:
# - ZERO network requests
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalization
# - ZERO deduplication
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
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
    "v5176-austria-duplicate-provider-conflict-audit.json"
)


def summary(record):
    return {
        "studium_id": record.get("studium_id"),
        "studium_de": record.get("studium_de"),
        "studium_en": record.get("studium_en"),
        "kennzahl1": record.get("kennzahl1"),
        "institution_de": record.get("institution_de"),
        "institution_en": record.get("institution_en"),
        "hochschule_de": record.get("hochschule_de"),
        "hochschule_en": record.get("hochschule_en"),
        "typ_de": record.get("typ_de"),
        "typ_en": record.get("typ_en"),
        "ort_de": record.get("ort_de"),
        "ort_en": record.get("ort_en"),
        "studieninfourl_de": record.get(
            "studieninfourl_de"
        ),
        "uniurl_de": record.get("uniurl_de"),
        "gruppe_de": record.get("gruppe_de"),
        "subgruppe_de": record.get("subgruppe_de"),
        "zusatzinfo_de": record.get("zusatzinfo_de"),
    }


def main():
    print(
        "V5.176 — AUSTRIA DUPLICATE / PROVIDER CONFLICT AUDIT"
    )
    print("=" * 76)
    print(f"Input: {RAW_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:      0")
    print("  normalization:         0")
    print("  deduplication:         0")
    print("  provider inference:    0")
    print("  source modification:   0")
    print("  staging modification:  0")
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
            "FAIL: cannot read JSON: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    records = payload.get("items")

    if not isinstance(records, list):
        print("FAIL: $.items is not an array.")
        return 1

    # --------------------------------------------------------
    # 1. Institution DE -> EN conflicts
    # --------------------------------------------------------

    de_to_records = defaultdict(list)

    for record in records:
        de = record.get("institution_de")

        if de:
            de_to_records[de].append(record)

    institution_conflicts = []

    for de, rows in sorted(de_to_records.items()):
        en_values = {
            row.get("institution_en")
            for row in rows
        }

        if len(en_values) > 1:
            institution_conflicts.append(
                {
                    "institution_de": de,
                    "institution_en_values": sorted(
                        str(value)
                        for value in en_values
                    ),
                    "records": [
                        summary(row)
                        for row in rows
                    ],
                }
            )

    # --------------------------------------------------------
    # 2. Exact duplicate signatures used in V5.175
    # --------------------------------------------------------

    signature_groups = defaultdict(list)

    for record in records:
        signature = (
            record.get("studium_de"),
            record.get("kennzahl1"),
            record.get("institution_de"),
            record.get("typ_de"),
        )

        signature_groups[signature].append(record)

    duplicate_signatures = []

    for signature, rows in signature_groups.items():
        if len(rows) <= 1:
            continue

        differing_fields = set()

        all_keys = set()

        for row in rows:
            all_keys.update(row.keys())

        for key in all_keys:
            values = {
                json.dumps(
                    row.get(key),
                    ensure_ascii=False,
                    sort_keys=True,
                )
                for row in rows
            }

            if len(values) > 1:
                differing_fields.add(key)

        duplicate_signatures.append(
            {
                "signature": {
                    "studium_de": signature[0],
                    "kennzahl1": signature[1],
                    "institution_de": signature[2],
                    "typ_de": signature[3],
                },
                "count": len(rows),
                "studium_ids": [
                    row.get("studium_id")
                    for row in rows
                ],
                "differing_fields": sorted(
                    differing_fields
                ),
                "records": [
                    summary(row)
                    for row in rows
                ],
            }
        )

    duplicate_signatures.sort(
        key=lambda x: (
            str(x["signature"]["studium_de"]),
            str(x["signature"]["institution_de"]),
            str(x["signature"]["kennzahl1"]),
        )
    )

    # --------------------------------------------------------
    # 3. Repeated kennzahl1 audit
    # --------------------------------------------------------

    code_groups = defaultdict(list)

    for record in records:
        code = record.get("kennzahl1")

        if code:
            code_groups[code].append(record)

    repeated_codes = []

    multi_provider_code_count = 0
    same_provider_repeated_code_count = 0
    multi_name_code_count = 0
    multi_type_code_count = 0

    for code, rows in sorted(code_groups.items()):
        if len(rows) <= 1:
            continue

        institutions = {
            row.get("institution_de")
            for row in rows
        }

        names = {
            row.get("studium_de")
            for row in rows
        }

        types = {
            row.get("typ_de")
            for row in rows
        }

        if len(institutions) > 1:
            multi_provider_code_count += 1
        else:
            same_provider_repeated_code_count += 1

        if len(names) > 1:
            multi_name_code_count += 1

        if len(types) > 1:
            multi_type_code_count += 1

        repeated_codes.append(
            {
                "kennzahl1": code,
                "count": len(rows),
                "institution_count": len(
                    institutions
                ),
                "name_count": len(names),
                "type_count": len(types),
                "institutions": sorted(
                    str(v)
                    for v in institutions
                ),
                "names": sorted(
                    str(v)
                    for v in names
                ),
                "types": sorted(
                    str(v)
                    for v in types
                ),
                "studium_ids": [
                    row.get("studium_id")
                    for row in rows
                ],
            }
        )

    # --------------------------------------------------------
    # 4. Missing providers
    # --------------------------------------------------------

    missing_provider = [
        summary(record)
        for record in records
        if not record.get("institution_de")
    ]

    # --------------------------------------------------------
    # Gate
    # --------------------------------------------------------

    structural_pass = (
        len(records) == 2546
        and len(missing_provider) == 5
        and len(duplicate_signatures) == 11
        and len(institution_conflicts) == 1
    )

    status = (
        "AUSTRIA_DUPLICATE_PROVIDER_AUDIT_PASS"
        if structural_pass
        else
        "AUSTRIA_DUPLICATE_PROVIDER_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.176",
        "country": "Austria",
        "status": status,
        "record_count": len(records),
        "institution_conflicts": {
            "count": len(
                institution_conflicts
            ),
            "groups": institution_conflicts,
        },
        "duplicate_signatures": {
            "count": len(
                duplicate_signatures
            ),
            "groups": duplicate_signatures,
        },
        "repeated_kennzahl1": {
            "total_repeated_codes": len(
                repeated_codes
            ),
            "multi_provider_codes": (
                multi_provider_code_count
            ),
            "same_provider_repeated_codes": (
                same_provider_repeated_code_count
            ),
            "multi_name_codes": (
                multi_name_code_count
            ),
            "multi_type_codes": (
                multi_type_code_count
            ),
            "codes": repeated_codes,
        },
        "missing_provider": {
            "count": len(
                missing_provider
            ),
            "records": missing_provider,
            "provider_inference_allowed": False,
        },
        "constraints": {
            "network_requests": 0,
            "normalization": False,
            "deduplication": False,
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
    # Terminal report
    # --------------------------------------------------------

    print("INSTITUTION DE/EN CONFLICT")
    print("-" * 76)
    print(
        f"Conflict groups: {len(institution_conflicts)}"
    )

    for group in institution_conflicts:
        print(
            f"institution_de={group['institution_de']!r}"
        )
        print(
            "institution_en values: "
            f"{group['institution_en_values']}"
        )

        for row in group["records"]:
            print(
                "  "
                f"id={row['studium_id']} | "
                f"{row['studium_de']!r} | "
                f"EN={row['institution_en']!r}"
            )

    print()
    print("DUPLICATE SIGNATURES")
    print("-" * 76)
    print(
        f"Groups: {len(duplicate_signatures)}"
    )

    for index, group in enumerate(
        duplicate_signatures,
        1,
    ):
        sig = group["signature"]

        print(
            f"[{index}] "
            f"{sig['studium_de']!r} | "
            f"code={sig['kennzahl1']!r} | "
            f"provider={sig['institution_de']!r} | "
            f"type={sig['typ_de']!r}"
        )
        print(
            f"    IDs: {group['studium_ids']}"
        )
        print(
            "    differing fields: "
            + ", ".join(
                group["differing_fields"]
            )
        )

    print()
    print("REPEATED KENNZAHL1")
    print("-" * 76)
    print(
        "Repeated codes: "
        f"{len(repeated_codes)}"
    )
    print(
        "Multi-provider codes: "
        f"{multi_provider_code_count}"
    )
    print(
        "Same-provider repeated codes: "
        f"{same_provider_repeated_code_count}"
    )
    print(
        "Codes with multiple names: "
        f"{multi_name_code_count}"
    )
    print(
        "Codes with multiple types: "
        f"{multi_type_code_count}"
    )

    print()
    print("PENDING PROVIDERS")
    print("-" * 76)
    print(
        f"Missing institution_de: "
        f"{len(missing_provider)}"
    )

    for row in missing_provider:
        print(
            "  PENDING | "
            f"id={row['studium_id']} | "
            f"{row['studium_de']!r} | "
            f"kennzahl1={row['kennzahl1']!r}"
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO records deduplicated.")
    print("NO providers inferred.")
    print("NO normalization performed.")

    return 0 if structural_pass else 1


if __name__ == "__main__":
    sys.exit(main())
