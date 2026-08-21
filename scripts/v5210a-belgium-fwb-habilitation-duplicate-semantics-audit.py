#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

# ============================================================
# V5.210A — BELGIUM FWB HABILITATION DUPLICATE SEMANTICS AUDIT
#
# CORRECTION:
# V5.209 "Duplicate habilitation codes: 316" meant:
#
#   total rows with code - unique codes
#   4070 - 3754 = 316
#
# It did NOT mean 316 repeated-code groups.
#
# V5.210 correctly found:
# - 236 repeated code_habilitation_decretale groups
#
# PURPOSE:
# - reconcile 316 duplicate-excess rows vs 236 repeated groups
# - audit the 211 structural duplicate groups
# - detect FULL SOURCE-ROW duplicates
# - identify any differences hidden by the V5.210 signature
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalization
# - ZERO row deletion
# - ZERO deduplication
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

HABILITATIONS_PATH = Path(
    "scripts/data/v5-staging/"
    "belgium-fwb-ares-habilitations-v5209.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5210a-belgium-fwb-habilitation-duplicate-semantics-audit.json"
)


def load_records(path):
    if not path.exists():
        raise RuntimeError(
            f"missing required file: {path}"
        )

    payload = json.loads(
        path.read_text(
            encoding="utf-8"
        )
    )

    records = payload.get("records")

    if not isinstance(records, list):
        raise RuntimeError(
            "records array missing"
        )

    if any(
        not isinstance(row, dict)
        for row in records
    ):
        raise RuntimeError(
            "non-object row found"
        )

    return records


def frozen_json(value):
    """
    Stable full-row representation for exact duplicate audit.
    """
    return json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )


def main():
    print(
        "V5.210A — BELGIUM FWB "
        "HABILITATION DUPLICATE SEMANTICS AUDIT"
    )
    print("=" * 78)
    print(f"Input: {HABILITATIONS_PATH}")
    print()

    print("HARD GATE:")
    print("  network requests:       0")
    print("  normalization:          0")
    print("  row deletion:           0")
    print("  deduplication:          0")
    print("  provider inference:     0")
    print("  level inference:        0")
    print("  language inference:     0")
    print("  source modification:    0")
    print("  staging modification:   0")
    print()

    try:
        rows = load_records(
            HABILITATIONS_PATH
        )
    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    # ========================================================
    # 1. HABILITATION CODE COUNTS
    # ========================================================

    code_counts = Counter(
        row.get(
            "code_habilitation_decretale"
        )
        for row in rows
    )

    unique_codes = len(
        code_counts
    )

    repeated_code_counts = {
        code: count
        for code, count
        in code_counts.items()
        if count > 1
    }

    repeated_group_count = len(
        repeated_code_counts
    )

    duplicate_excess_rows = sum(
        count - 1
        for count
        in repeated_code_counts.values()
    )

    arithmetic_duplicate_excess = (
        len(rows)
        - unique_codes
    )

    group_size_distribution = Counter(
        repeated_code_counts.values()
    )

    # ========================================================
    # 2. PROVIDER STRUCTURE WITHIN REPEATED CODES
    # ========================================================

    rows_by_code = defaultdict(
        list
    )

    for row in rows:
        rows_by_code[
            row.get(
                "code_habilitation_decretale"
            )
        ].append(row)

    repeated_same_study = 0
    repeated_multiple_studies = 0
    repeated_multi_provider = 0
    repeated_same_provider = 0

    for code in repeated_code_counts:
        group = rows_by_code[
            code
        ]

        study_codes = {
            row.get(
                "code_etudes"
            )
            for row in group
        }

        providers = {
            (
                row.get(
                    "ndeg_fase_etablissement_co_habilite"
                ),
                row.get(
                    "nom_de_l_etablissement_co_habilite"
                ),
            )
            for row in group
        }

        if len(study_codes) == 1:
            repeated_same_study += 1
        else:
            repeated_multiple_studies += 1

        if len(providers) > 1:
            repeated_multi_provider += 1
        else:
            repeated_same_provider += 1

    # ========================================================
    # 3. V5.210 STRUCTURAL SIGNATURE
    # ========================================================

    structural_fields = (
        "code_habilitation_decretale",
        "code_etudes",
        "ndeg_fase_etablissement_co_habilite",
        "annee_academique_de_debut_de_l_habilitation",
        "annee_academique_de_cloture_de_l_habilitation",
    )

    structural_groups = defaultdict(
        list
    )

    for index, row in enumerate(
        rows
    ):
        signature = tuple(
            row.get(field)
            for field in structural_fields
        )

        structural_groups[
            signature
        ].append(
            (
                index,
                row,
            )
        )

    repeated_structural_groups = {
        signature: group
        for signature, group
        in structural_groups.items()
        if len(group) > 1
    }

    structural_excess_rows = sum(
        len(group) - 1
        for group
        in repeated_structural_groups.values()
    )

    # ========================================================
    # 4. FULL SOURCE-ROW DUPLICATES
    # ========================================================

    full_row_groups = defaultdict(
        list
    )

    for index, row in enumerate(
        rows
    ):
        full_row_groups[
            frozen_json(row)
        ].append(index)

    exact_duplicate_groups = {
        representation: indices
        for representation, indices
        in full_row_groups.items()
        if len(indices) > 1
    }

    exact_duplicate_excess_rows = sum(
        len(indices) - 1
        for indices
        in exact_duplicate_groups.values()
    )

    # ========================================================
    # 5. STRUCTURAL GROUP DIFFERENCE AUDIT
    # ========================================================

    all_fields = sorted({
        key
        for row in rows
        for key in row.keys()
    })

    structural_exact_groups = []
    structural_nonexact_groups = []

    differing_field_counts = Counter()

    for signature, indexed_rows in (
        repeated_structural_groups.items()
    ):
        group_rows = [
            row
            for _, row
            in indexed_rows
        ]

        frozen_values = {
            frozen_json(row)
            for row in group_rows
        }

        if len(frozen_values) == 1:
            structural_exact_groups.append(
                {
                    "signature": list(
                        signature
                    ),
                    "count": len(
                        group_rows
                    ),
                    "rowIndexes": [
                        index
                        for index, _
                        in indexed_rows
                    ],
                }
            )

            continue

        differing_fields = []

        for field in all_fields:
            values = {
                frozen_json(
                    row.get(field)
                )
                for row in group_rows
            }

            if len(values) > 1:
                differing_fields.append(
                    field
                )

                differing_field_counts[
                    field
                ] += 1

        structural_nonexact_groups.append(
            {
                "signature": list(
                    signature
                ),
                "count": len(
                    group_rows
                ),
                "rowIndexes": [
                    index
                    for index, _
                    in indexed_rows
                ],
                "differingFields": (
                    differing_fields
                ),
                "rows": group_rows,
            }
        )

    # ========================================================
    # 6. EXACT DUPLICATE SEMANTIC DISTRIBUTION
    # ========================================================

    exact_duplicate_examples = []

    exact_duplicate_code_counts = Counter()

    for representation, indices in (
        exact_duplicate_groups.items()
    ):
        row = rows[
            indices[0]
        ]

        code = row.get(
            "code_habilitation_decretale"
        )

        exact_duplicate_code_counts[
            code
        ] += (
            len(indices) - 1
        )

        if len(
            exact_duplicate_examples
        ) < 30:
            exact_duplicate_examples.append(
                {
                    "count": len(
                        indices
                    ),
                    "rowIndexes": indices,
                    "row": row,
                }
            )

    # ========================================================
    # 7. CONSISTENCY CHECKS
    # ========================================================

    checks = {
        "habilitation_rows_4070": (
            len(rows) == 4070
        ),

        "unique_habilitation_codes_3754": (
            unique_codes == 3754
        ),

        "duplicate_excess_rows_316": (
            duplicate_excess_rows
            == 316
        ),

        "duplicate_excess_arithmetic_316": (
            arithmetic_duplicate_excess
            == 316
        ),

        "repeated_code_groups_236": (
            repeated_group_count
            == 236
        ),

        "repeated_codes_same_study_236": (
            repeated_same_study
            == 236
        ),

        "repeated_codes_multiple_studies_0": (
            repeated_multiple_studies
            == 0
        ),

        "repeated_multi_provider_29": (
            repeated_multi_provider
            == 29
        ),

        "repeated_same_provider_207": (
            repeated_same_provider
            == 207
        ),

        "structural_duplicate_groups_211": (
            len(
                repeated_structural_groups
            )
            == 211
        ),

        "duplicate_excess_reconciles": (
            duplicate_excess_rows
            ==
            arithmetic_duplicate_excess
        ),
    }

    failed_checks = [
        key
        for key, value
        in checks.items()
        if not value
    ]

    audit_pass = (
        len(
            failed_checks
        )
        == 0
    )

    status = (
        "BELGIUM_FWB_HABILITATION_DUPLICATE_AUDIT_PASS"
        if audit_pass
        else
        "BELGIUM_FWB_HABILITATION_DUPLICATE_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.210A",

        "country": "Belgium",
        "countryCode": "BE",

        "community": (
            "Federation Wallonie-Bruxelles"
        ),

        "status": status,
        "auditPass": audit_pass,

        "codeCounts": {
            "rows": len(rows),
            "uniqueCodes": (
                unique_codes
            ),
            "repeatedGroups": (
                repeated_group_count
            ),
            "duplicateExcessRows": (
                duplicate_excess_rows
            ),
            "arithmeticDuplicateExcess": (
                arithmetic_duplicate_excess
            ),
            "groupSizeDistribution": dict(
                sorted(
                    group_size_distribution.items()
                )
            ),
        },

        "repeatedCodeStructure": {
            "sameStudyGroups": (
                repeated_same_study
            ),
            "multipleStudyGroups": (
                repeated_multiple_studies
            ),
            "multiProviderGroups": (
                repeated_multi_provider
            ),
            "sameProviderGroups": (
                repeated_same_provider
            ),
        },

        "structuralDuplicateAudit": {
            "signatureFields": list(
                structural_fields
            ),
            "groupCount": len(
                repeated_structural_groups
            ),
            "excessRows": (
                structural_excess_rows
            ),
            "fullyExactGroupCount": len(
                structural_exact_groups
            ),
            "nonExactGroupCount": len(
                structural_nonexact_groups
            ),
            "differingFieldCounts": dict(
                differing_field_counts.most_common()
            ),
            "exactGroups": (
                structural_exact_groups
            ),
            "nonExactGroups": (
                structural_nonexact_groups
            ),
        },

        "fullSourceRowDuplicates": {
            "groupCount": len(
                exact_duplicate_groups
            ),
            "excessRows": (
                exact_duplicate_excess_rows
            ),
            "affectedHabilitationCodes": len(
                exact_duplicate_code_counts
            ),
            "examples": (
                exact_duplicate_examples
            ),
        },

        "checks": checks,
        "failedChecks": (
            failed_checks
        ),

        "policy": {
            "deduplicationPerformed": False,
            "rowDeletionPerformed": False,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "normalizationPerformed": False,
        },

        "constraints": {
            "networkRequests": 0,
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

    print("HABILITATION CODE ACCOUNTING")
    print("-" * 78)
    print(
        f"Rows: {len(rows)}"
    )
    print(
        "Unique codes: "
        f"{unique_codes}"
    )
    print(
        "Repeated code groups: "
        f"{repeated_group_count}"
    )
    print(
        "Duplicate excess rows: "
        f"{duplicate_excess_rows}"
    )
    print(
        "Rows - unique codes: "
        f"{arithmetic_duplicate_excess}"
    )
    print(
        "Repeated group-size distribution: "
        f"{dict(sorted(group_size_distribution.items()))}"
    )

    print()
    print("REPEATED CODE SEMANTICS")
    print("-" * 78)
    print(
        "Same-study groups: "
        f"{repeated_same_study}"
    )
    print(
        "Multiple-study groups: "
        f"{repeated_multiple_studies}"
    )
    print(
        "Multi-provider groups: "
        f"{repeated_multi_provider}"
    )
    print(
        "Same-provider groups: "
        f"{repeated_same_provider}"
    )

    print()
    print("STRUCTURAL DUPLICATES")
    print("-" * 78)
    print(
        "Structural duplicate groups: "
        f"{len(repeated_structural_groups)}"
    )
    print(
        "Structural duplicate excess rows: "
        f"{structural_excess_rows}"
    )
    print(
        "Fully exact structural groups: "
        f"{len(structural_exact_groups)}"
    )
    print(
        "Non-exact structural groups: "
        f"{len(structural_nonexact_groups)}"
    )

    print()
    print("FULL SOURCE-ROW DUPLICATES")
    print("-" * 78)
    print(
        "Exact full-row duplicate groups: "
        f"{len(exact_duplicate_groups)}"
    )
    print(
        "Exact full-row duplicate excess rows: "
        f"{exact_duplicate_excess_rows}"
    )
    print(
        "Affected habilitation codes: "
        f"{len(exact_duplicate_code_counts)}"
    )

    print()
    print("NON-EXACT STRUCTURAL DIFFERENCES")
    print("-" * 78)

    if differing_field_counts:
        for field, count in (
            differing_field_counts.most_common()
        ):
            print(
                f"{field}: {count}"
            )
    else:
        print("(none)")

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for key, value in checks.items():
        print(
            f"{'PASS' if value else 'FAIL'} | "
            f"{key}"
        )

    print()
    print(
        f"Failed checks: "
        f"{len(failed_checks)}"
    )
    print(
        f"Audit pass: {audit_pass}"
    )
    print(
        f"Status: {status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO row deleted.")
    print("NO duplicate collapsed.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO frozen country touched.")

    return (
        0
        if audit_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
