#!/usr/bin/env python3

import json
import sys
from pathlib import Path

# ============================================================
# V5.180C — INSPECT FROZEN COUNTRIES STRUCTURE
#
# HARD GATES:
# - ZERO network
# - ZERO writes
# - ZERO freeze
# - ZERO dataset modification
# - ZERO frozen-country modification
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

PATH = Path(
    "scripts/data/v5-bulk/"
    "frozen-countries.json"
)


def describe(value, depth=0):
    """
    Produce a compact structural description only.
    Read-only. No mutation.
    """

    if isinstance(value, dict):
        result = {
            "type": "object",
            "keys": list(value.keys()),
        }

        children = {}

        for key, child in value.items():
            if isinstance(child, list):
                children[key] = {
                    "type": "array",
                    "length": len(child),
                    "item_types": sorted({
                        type(item).__name__
                        for item in child
                    }),
                    "sample": child[:3],
                }

            elif isinstance(child, dict):
                children[key] = {
                    "type": "object",
                    "keys": list(child.keys()),
                }

            else:
                children[key] = {
                    "type": type(child).__name__,
                    "value": child,
                }

        result["children"] = children
        return result

    if isinstance(value, list):
        return {
            "type": "array",
            "length": len(value),
            "item_types": sorted({
                type(item).__name__
                for item in value
            }),
            "sample": value[:5],
        }

    return {
        "type": type(value).__name__,
        "value": value,
    }


def extract_visible_country_codes(value):
    """
    Audit only.

    Looks for explicit country/code fields.
    Does NOT alter or infer records.
    """

    candidates = []

    if isinstance(value, list):
        iterable = value

    elif isinstance(value, dict):
        iterable = []

        for child in value.values():
            if isinstance(child, list):
                iterable.extend(child)

    else:
        iterable = []

    for item in iterable:
        if isinstance(item, str):
            candidates.append({
                "raw": item,
                "explicit_code": item,
            })

        elif isinstance(item, dict):
            explicit = None

            for key in (
                "code",
                "countryCode",
                "country_code",
                "iso2",
                "id",
            ):
                if key in item:
                    explicit = item.get(key)
                    break

            candidates.append({
                "raw": item,
                "explicit_code": explicit,
            })

    return candidates


def main():
    print(
        "V5.180C — INSPECT FROZEN COUNTRIES STRUCTURE"
    )
    print("=" * 74)
    print(f"Path: {PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  writes:                 0")
    print("  freeze:                 0")
    print("  dataset modification:   0")
    print()

    if not PATH.exists():
        print("FAIL: frozen-countries.json missing")
        return 1

    try:
        document = json.loads(
            PATH.read_text(encoding="utf-8")
        )
    except Exception as exc:
        print(
            "FAIL: cannot parse JSON: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    structure = describe(document)

    print("STRUCTURE")
    print("-" * 74)
    print(
        json.dumps(
            structure,
            ensure_ascii=False,
            indent=2,
        )
    )

    visible = extract_visible_country_codes(
        document
    )

    print()
    print("EXPLICIT COUNTRY ENTRIES")
    print("-" * 74)

    if not visible:
        print("(none detected)")
    else:
        for index, item in enumerate(
            visible,
            1,
        ):
            print(
                f"[{index}] "
                f"explicit_code={item['explicit_code']!r} | "
                f"raw={json.dumps(item['raw'], ensure_ascii=False)}"
            )

    print()
    print(
        f"Detected entries: {len(visible)}"
    )
    print(
        "Status: FROZEN_COUNTRIES_STRUCTURE_INSPECTED"
    )
    print()
    print("NO FILE MODIFIED.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
