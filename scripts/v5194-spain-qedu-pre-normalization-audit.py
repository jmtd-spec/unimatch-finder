#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

# ============================================================
# V5.194 — SPAIN QEDU PRE-NORMALIZATION IDENTITY /
# MULTI-PROVIDER AUDIT
#
# INPUT:
# scripts/data/v5-raw/spain-qedu-v5193.json
#
# PURPOSE:
# - audit codTitula reuse
# - audit programme-name consistency per codTitula
# - audit level consistency per codTitula
# - audit multi-university / multi-centre offerings
# - preserve GRADOD / MASTERD explicitly
# - detect exact structural duplicates
#
# HARD GATES:
# - ZERO network requests
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalization
# - ZERO programme deduplication
# - ZERO provider inference
# - ZERO study-language inference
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
    "v5194-spain-qedu-pre-normalization-audit.json"
)


def summary(row):
    return {
        "codTitula": row.get("codTitula"),
        "titulacion": row.get("titulacion"),
        "nivel": row.get("nivel"),
        "codUniv": row.get("codUniv"),
        "nombreUniversidad": row.get("nombreUniversidad"),
        "codCentro": row.get("codCentro"),
        "nombreCentro": row.get("nombreCentro"),
        "tipoUniversidad": row.get("tipoUniversidad"),
        "tipoCentro": row.get("tipoCentro"),
        "ccaa": row.get("ccaa"),
        "provincia": row.get("provincia"),
        "modalidad": row.get("modalidad"),
        "idiomaextranjero": row.get("idiomaextranjero"),
        "anio": row.get("anio"),
    }


def main():
    print(
        "V5.194 — SPAIN QEDU PRE-NORMALIZATION "
        "IDENTITY / MULTI-PROVIDER AUDIT"
    )
    print("=" * 78)
    print(f"Input: {RAW_PATH}")
    print()
    print("HARD GATE:")
    print("  network requests:        0")
    print("  normalization:           0")
    print("  programme deduplication: 0")
    print("  provider inference:      0")
    print("  language inference:      0")
    print("  source modification:     0")
    print("  staging modification:    0")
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
            "FAIL: raw top-level JSON "
            "is not an array."
        )
        return 1

    if any(
        not isinstance(row, dict)
        for row in rows
    ):
        print(
            "FAIL: non-object row found."
        )
        return 1

    total = len(rows)

    # ========================================================
    # 1. Group by codTitula
    # ========================================================

    by_code = defaultdict(list)

    for row in rows:
        by_code[
            row.get("codTitula")
        ].append(row)

    unique_codes = len(by_code)

    repeated_code_groups = {
        code: group
        for code, group in by_code.items()
        if len(group) > 1
    }

    # ========================================================
    # 2. Name / level consistency per codTitula
    # ========================================================

    name_conflicts = []
    level_conflicts = []
    year_conflicts = []

    for code, group in sorted(
        by_code.items(),
        key=lambda item: str(item[0]),
    ):
        names = {
            row.get("titulacion")
            for row in group
        }

        levels = {
            row.get("nivel")
            for row in group
        }

        years = {
            row.get("anio")
            for row in group
        }

        if len(names) > 1:
            name_conflicts.append(
                {
                    "codTitula": code,
                    "names": sorted(
                        str(value)
                        for value in names
                    ),
                    "rows": [
                        summary(row)
                        for row in group
                    ],
                }
            )

        if len(levels) > 1:
            level_conflicts.append(
                {
                    "codTitula": code,
                    "levels": sorted(
                        str(value)
                        for value in levels
                    ),
                    "rows": [
                        summary(row)
                        for row in group
                    ],
                }
            )

        if len(years) > 1:
            year_conflicts.append(
                {
                    "codTitula": code,
                    "years": sorted(
                        str(value)
                        for value in years
                    ),
                }
            )

    # ========================================================
    # 3. Multi-provider / multi-centre structure
    # ========================================================

    multi_university_codes = []
    multi_centre_codes = []

    same_university_multi_centre_codes = []
    multi_university_same_name_codes = []

    for code, group in sorted(
        repeated_code_groups.items(),
        key=lambda item: str(item[0]),
    ):
        university_keys = {
            (
                row.get("codUniv"),
                row.get(
                    "nombreUniversidad"
                ),
            )
            for row in group
        }

        centre_keys = {
            (
                row.get("codCentro"),
                row.get("nombreCentro"),
            )
            for row in group
        }

        names = {
            row.get("titulacion")
            for row in group
        }

        if len(university_keys) > 1:
            multi_university_codes.append(
                {
                    "codTitula": code,
                    "offeringCount": len(group),
                    "universityCount": len(
                        university_keys
                    ),
                    "centreCount": len(
                        centre_keys
                    ),
                    "names": sorted(
                        str(v)
                        for v in names
                    ),
                    "universities": sorted(
                        [
                            {
                                "codUniv": u[0],
                                "nombreUniversidad": u[1],
                            }
                            for u in university_keys
                        ],
                        key=lambda x: (
                            str(x["codUniv"]),
                            str(
                                x[
                                    "nombreUniversidad"
                                ]
                            ),
                        ),
                    ),
                }
            )

            if len(names) == 1:
                multi_university_same_name_codes.append(
                    code
                )

        if len(centre_keys) > 1:
            multi_centre_codes.append(
                {
                    "codTitula": code,
                    "offeringCount": len(group),
                    "universityCount": len(
                        university_keys
                    ),
                    "centreCount": len(
                        centre_keys
                    ),
                }
            )

        if (
            len(university_keys) == 1
            and len(centre_keys) > 1
        ):
            same_university_multi_centre_codes.append(
                code
            )

    # ========================================================
    # 4. Structural duplicate audit
    # ========================================================

    structural_signature_counts = Counter(
        (
            row.get("codTitula"),
            row.get("codUniv"),
            row.get("codCentro"),
            row.get("nivel"),
        )
        for row in rows
    )

    duplicate_structural_groups = [
        {
            "codTitula": sig[0],
            "codUniv": sig[1],
            "codCentro": sig[2],
            "nivel": sig[3],
            "count": count,
        }
        for sig, count
        in structural_signature_counts.items()
        if count > 1
    ]

    # ========================================================
    # 5. Explicit level audit
    # ========================================================

    level_counts = Counter(
        row.get("nivel")
        for row in rows
    )

    double_degree_rows = [
        summary(row)
        for row in rows
        if row.get("nivel")
        in {
            "GRADOD",
            "MASTERD",
        }
    ]

    # ========================================================
    # 6. Provider/centre code-name consistency
    # ========================================================

    university_name_by_code = defaultdict(
        set
    )

    centre_name_by_code = defaultdict(
        set
    )

    for row in rows:
        university_name_by_code[
            row.get("codUniv")
        ].add(
            row.get(
                "nombreUniversidad"
            )
        )

        centre_name_by_code[
            row.get("codCentro")
        ].add(
            row.get("nombreCentro")
        )

    university_code_name_conflicts = [
        {
            "codUniv": code,
            "names": sorted(
                str(value)
                for value in names
            ),
        }
        for code, names
        in sorted(
            university_name_by_code.items(),
            key=lambda item: str(item[0]),
        )
        if len(names) > 1
    ]

    centre_code_name_conflicts = [
        {
            "codCentro": code,
            "names": sorted(
                str(value)
                for value in names
            ),
        }
        for code, names
        in sorted(
            centre_name_by_code.items(),
            key=lambda item: str(item[0]),
        )
        if len(names) > 1
    ]

    # ========================================================
    # 7. idiomaextranjero structural audit
    #
    # NO semantic language mapping.
    # ========================================================

    foreign_language_flags = Counter(
        str(
            row.get(
                "idiomaextranjero"
            )
        )
        for row in rows
    )

    # ========================================================
    # 8. Gate
    #
    # We require:
    # - exact V5.193 row count
    # - no structural duplicates
    # - no level conflicts per codTitula
    # - provider/centre code-name stability
    #
    # Name conflicts are reported separately and do NOT
    # automatically fail yet; they may represent source
    # wording differences requiring preservation.
    # ========================================================

    structural_pass = (
        total == 12726
        and unique_codes == 10402
        and len(
            repeated_code_groups
        ) == 1452
        and len(
            duplicate_structural_groups
        ) == 0
        and len(level_conflicts) == 0
        and len(
            university_code_name_conflicts
        ) == 0
        and len(
            centre_code_name_conflicts
        ) == 0
    )

    status = (
        "SPAIN_QEDU_PRE_NORMALIZATION_AUDIT_PASS"
        if structural_pass
        else
        "SPAIN_QEDU_PRE_NORMALIZATION_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.194",
        "country": "Spain",
        "countryCode": "ES",
        "status": status,
        "structuralPass": structural_pass,

        "identity": {
            "candidateField": "codTitula",
            "rowCount": total,
            "uniqueCodTitula": unique_codes,
            "repeatedCodTitulaGroups": len(
                repeated_code_groups
            ),
            "nameConflictCount": len(
                name_conflicts
            ),
            "levelConflictCount": len(
                level_conflicts
            ),
            "yearConflictCount": len(
                year_conflicts
            ),
            "nameConflicts": (
                name_conflicts
            ),
            "levelConflicts": (
                level_conflicts
            ),
        },

        "offerings": {
            "multiUniversityCodeCount": len(
                multi_university_codes
            ),
            "multiCentreCodeCount": len(
                multi_centre_codes
            ),
            "sameUniversityMultiCentreCodeCount": len(
                same_university_multi_centre_codes
            ),
            "multiUniversitySameNameCodeCount": len(
                multi_university_same_name_codes
            ),
            "multiUniversityCodes": (
                multi_university_codes
            ),
        },

        "duplicates": {
            "structuralSignature": [
                "codTitula",
                "codUniv",
                "codCentro",
                "nivel",
            ],
            "duplicateStructuralGroupCount": len(
                duplicate_structural_groups
            ),
            "groups": (
                duplicate_structural_groups
            ),
        },

        "levels": {
            "counts": dict(
                sorted(
                    level_counts.items(),
                    key=lambda item: str(
                        item[0]
                    ),
                )
            ),
            "doubleDegreeRows": len(
                double_degree_rows
            ),
            "doubleDegreeTypes": [
                "GRADOD",
                "MASTERD",
            ],
        },

        "providers": {
            "universityCodeNameConflictCount": len(
                university_code_name_conflicts
            ),
            "universityCodeNameConflicts": (
                university_code_name_conflicts
            ),
            "centreCodeNameConflictCount": len(
                centre_code_name_conflicts
            ),
            "centreCodeNameConflicts": (
                centre_code_name_conflicts
            ),
        },

        "foreignLanguageFlag": {
            "values": dict(
                sorted(
                    foreign_language_flags.items()
                )
            ),
            "semanticStudyLanguageMappingPerformed": False,
            "studyLanguageInference": False,
        },

        "constraints": {
            "networkRequests": 0,
            "normalization": False,
            "programmeDeduplication": False,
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

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print("IDENTITY")
    print("-" * 78)
    print(
        f"Rows: {total}"
    )
    print(
        f"Unique codTitula: "
        f"{unique_codes}"
    )
    print(
        "Repeated codTitula groups: "
        f"{len(repeated_code_groups)}"
    )
    print(
        "Name conflicts per codTitula: "
        f"{len(name_conflicts)}"
    )
    print(
        "Level conflicts per codTitula: "
        f"{len(level_conflicts)}"
    )

    print()
    print("MULTI-PROVIDER / MULTI-CENTRE")
    print("-" * 78)
    print(
        "Multi-university codTitula: "
        f"{len(multi_university_codes)}"
    )
    print(
        "Multi-centre codTitula: "
        f"{len(multi_centre_codes)}"
    )
    print(
        "Same-university multi-centre codTitula: "
        f"{len(same_university_multi_centre_codes)}"
    )
    print(
        "Multi-university same-name codTitula: "
        f"{len(multi_university_same_name_codes)}"
    )

    print()
    print("STRUCTURAL DUPLICATES")
    print("-" * 78)
    print(
        "Duplicate "
        "(codTitula+codUniv+codCentro+nivel) groups: "
        f"{len(duplicate_structural_groups)}"
    )

    print()
    print("LEVELS")
    print("-" * 78)

    for level, count in sorted(
        level_counts.items(),
        key=lambda item: str(item[0]),
    ):
        print(
            f"{level}: {count}"
        )

    print(
        "Double-degree rows "
        "(GRADOD + MASTERD): "
        f"{len(double_degree_rows)}"
    )

    print()
    print("PROVIDER CODE CONSISTENCY")
    print("-" * 78)
    print(
        "University code/name conflicts: "
        f"{len(university_code_name_conflicts)}"
    )
    print(
        "Centre code/name conflicts: "
        f"{len(centre_code_name_conflicts)}"
    )

    print()
    print("IDIOMAEXTRANJERO")
    print("-" * 78)

    for value, count in sorted(
        foreign_language_flags.items()
    ):
        print(
            f"{value}: {count}"
        )

    print(
        "Mapped to study language: NO"
    )

    print()
    print(
        f"Structural pass: "
        f"{structural_pass}"
    )
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    return 0 if structural_pass else 1


if __name__ == "__main__":
    sys.exit(main())
