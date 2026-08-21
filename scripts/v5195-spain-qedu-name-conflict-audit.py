#!/usr/bin/env python3

import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

# ============================================================
# V5.195 — SPAIN QEDU NAME-CONFLICT AUDIT
#
# INPUT:
# scripts/data/v5-raw/spain-qedu-v5193.json
#
# PURPOSE:
# Audit the 16 codTitula values having >1 explicit titulacion.
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalization writes
# - ZERO programme merge
# - ZERO programme deduplication
# - ZERO canonical-name selection
# - ZERO provider inference
# - ZERO language inference
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

RAW_PATH = Path(
    "scripts/data/v5-raw/"
    "spain-qedu-v5193.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5195-spain-qedu-name-conflict-audit.json"
)


def comparison_form(value):
    """
    AUDIT-ONLY comparison form.

    This is NOT written back to any dataset and is NOT used
    as a canonical programme name.

    It only helps distinguish obvious punctuation/case/accent/
    whitespace variants from materially different names.
    """

    if not isinstance(value, str):
        return None

    value = unicodedata.normalize(
        "NFKD",
        value,
    )

    value = "".join(
        char
        for char in value
        if not unicodedata.combining(char)
    )

    value = value.casefold()

    value = re.sub(
        r"[^\w]+",
        " ",
        value,
        flags=re.UNICODE,
    )

    value = re.sub(
        r"\s+",
        " ",
        value,
    ).strip()

    return value


def compact_row(row):
    return {
        "codTitula": row.get("codTitula"),
        "titulacion": row.get("titulacion"),
        "nivel": row.get("nivel"),
        "codUniv": row.get("codUniv"),
        "nombreUniversidad": row.get(
            "nombreUniversidad"
        ),
        "codCentro": row.get("codCentro"),
        "nombreCentro": row.get(
            "nombreCentro"
        ),
        "tipoUniversidad": row.get(
            "tipoUniversidad"
        ),
        "tipoCentro": row.get(
            "tipoCentro"
        ),
        "ccaa": row.get("ccaa"),
        "provincia": row.get("provincia"),
        "modalidad": row.get("modalidad"),
        "idiomaextranjero": row.get(
            "idiomaextranjero"
        ),
        "anio": row.get("anio"),
    }


def main():
    print(
        "V5.195 — SPAIN QEDU NAME-CONFLICT AUDIT"
    )
    print("=" * 78)
    print(f"Input: {RAW_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:         0")
    print("  normalization writes:     0")
    print("  programme merges:         0")
    print("  canonical name selection: 0")
    print("  provider inference:       0")
    print("  language inference:       0")
    print()

    if not RAW_PATH.exists():
        print("FAIL: raw input missing.")
        return 1

    try:
        rows = json.loads(
            RAW_PATH.read_text(
                encoding="utf-8"
            )
        )
    except Exception as exc:
        print(
            "FAIL: cannot read raw JSON: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if not isinstance(rows, list):
        print(
            "FAIL: raw top-level is not an array."
        )
        return 1

    by_code = defaultdict(list)

    for row in rows:
        by_code[
            row.get("codTitula")
        ].append(row)

    conflict_groups = []

    for code, group in sorted(
        by_code.items(),
        key=lambda item: str(item[0]),
    ):
        names = sorted({
            row.get("titulacion")
            for row in group
        })

        if len(names) <= 1:
            continue

        levels = sorted({
            row.get("nivel")
            for row in group
        })

        universities = sorted({
            (
                row.get("codUniv"),
                row.get(
                    "nombreUniversidad"
                ),
            )
            for row in group
        })

        centres = sorted({
            (
                row.get("codCentro"),
                row.get(
                    "nombreCentro"
                ),
            )
            for row in group
        })

        normalized_names = {
            comparison_form(name)
            for name in names
        }

        only_surface_variants = (
            len(normalized_names) == 1
        )

        name_to_rows = {}

        for name in names:
            matching = [
                compact_row(row)
                for row in group
                if row.get("titulacion") == name
            ]

            name_to_rows[name] = matching

        conflict_groups.append(
            {
                "codTitula": code,
                "rowCount": len(group),
                "nameCount": len(names),
                "names": names,
                "comparisonForms": sorted(
                    str(value)
                    for value in normalized_names
                ),
                "onlySurfaceVariants": (
                    only_surface_variants
                ),
                "levels": levels,
                "universityCount": len(
                    universities
                ),
                "centreCount": len(
                    centres
                ),
                "universities": [
                    {
                        "codUniv": item[0],
                        "nombreUniversidad": item[1],
                    }
                    for item in universities
                ],
                "centres": [
                    {
                        "codCentro": item[0],
                        "nombreCentro": item[1],
                    }
                    for item in centres
                ],
                "rowsByName": name_to_rows,
            }
        )

    surface_variant_groups = [
        group
        for group in conflict_groups
        if group["onlySurfaceVariants"]
    ]

    material_name_groups = [
        group
        for group in conflict_groups
        if not group["onlySurfaceVariants"]
    ]

    # --------------------------------------------------------
    # Further structural classification.
    # --------------------------------------------------------

    material_same_level = [
        group
        for group in material_name_groups
        if len(group["levels"]) == 1
    ]

    material_multi_level = [
        group
        for group in material_name_groups
        if len(group["levels"]) > 1
    ]

    status = (
        "SPAIN_QEDU_NAME_CONFLICT_AUDIT_PASS"
        if (
            len(conflict_groups) == 16
            and len(material_multi_level) == 0
        )
        else
        "SPAIN_QEDU_NAME_CONFLICT_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.195",
        "country": "Spain",
        "countryCode": "ES",
        "status": status,

        "conflictCount": len(
            conflict_groups
        ),

        "surfaceVariantCount": len(
            surface_variant_groups
        ),

        "materialNameConflictCount": len(
            material_name_groups
        ),

        "materialSameLevelCount": len(
            material_same_level
        ),

        "materialMultiLevelCount": len(
            material_multi_level
        ),

        "groups": conflict_groups,

        "policy": {
            "canonicalNameSelected": False,
            "programmeMergePerformed": False,
            "codTitulaSplitPerformed": False,
            "sourceNamesPreserved": True,
            "comparisonNormalizationAuditOnly": True,
        },

        "constraints": {
            "networkRequests": 0,
            "normalizationWrites": 0,
            "programmeMerges": 0,
            "programmeDeduplication": 0,
            "canonicalNameSelection": 0,
            "providerInference": False,
            "studyLanguageInference": False,
            "sourceModified": False,
            "stagingModified": False,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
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

    print("NAME CONFLICT SUMMARY")
    print("-" * 78)
    print(
        f"Conflict groups: "
        f"{len(conflict_groups)}"
    )
    print(
        "Surface-only variant groups: "
        f"{len(surface_variant_groups)}"
    )
    print(
        "Material name-conflict groups: "
        f"{len(material_name_groups)}"
    )
    print(
        "Material conflicts with multiple levels: "
        f"{len(material_multi_level)}"
    )

    print()
    print("CONFLICT GROUPS")
    print("-" * 78)

    for index, group in enumerate(
        conflict_groups,
        1,
    ):
        print(
            f"[{index}] codTitula="
            f"{group['codTitula']!r}"
        )
        print(
            f"    rows={group['rowCount']} | "
            f"names={group['nameCount']} | "
            f"levels={group['levels']} | "
            f"universities={group['universityCount']} | "
            f"centres={group['centreCount']}"
        )
        print(
            "    surface-only="
            f"{group['onlySurfaceVariants']}"
        )

        for name in group["names"]:
            related_rows = (
                group["rowsByName"][name]
            )

            providers = sorted({
                (
                    row.get("codUniv"),
                    row.get(
                        "nombreUniversidad"
                    ),
                    row.get("codCentro"),
                    row.get(
                        "nombreCentro"
                    ),
                )
                for row in related_rows
            })

            print(
                f"    NAME: {name!r}"
            )

            for provider in providers:
                print(
                    "      | "
                    f"univ={provider[0]!r} "
                    f"{provider[1]!r} | "
                    f"centre={provider[2]!r} "
                    f"{provider[3]!r}"
                )

    print()
    print("POLICY")
    print("-" * 78)
    print(
        "Canonical name selected: NO"
    )
    print(
        "codTitula split performed: NO"
    )
    print(
        "Programme merge performed: NO"
    )
    print(
        "All explicit source names preserved: YES"
    )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    return (
        0
        if status
        == "SPAIN_QEDU_NAME_CONFLICT_AUDIT_PASS"
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
