#!/usr/bin/env python3

import json
import sys
from collections import Counter
from pathlib import Path

# ============================================================
# V5.210B — BELGIUM FWB OFFERING IDENTITY GATE
#
# PRECONDITION:
# V5.210A =
# BELGIUM_FWB_HABILITATION_DUPLICATE_AUDIT_PASS
#
# PURPOSE:
# Validate a lossless source-level offering identity using only
# explicit ARES fields.
#
# CANDIDATE OFFERING IDENTITY:
# - code_habilitation_decretale
# - code_etudes
# - ndeg_fase_etablissement_co_habilite
# - arrondissement_decretal
# - annee_academique_de_debut_de_l_habilitation
# - annee_academique_de_cloture_de_l_habilitation
#
# IMPORTANT:
# arrondissement_decretal is included because V5.210A proved
# that 211 otherwise-identical structural groups differ only
# by this explicit source field.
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
    "v5210b-belgium-fwb-offering-identity-gate.json"
)

IDENTITY_FIELDS = (
    "code_habilitation_decretale",
    "code_etudes",
    "ndeg_fase_etablissement_co_habilite",
    "arrondissement_decretal",
    "annee_academique_de_debut_de_l_habilitation",
    "annee_academique_de_cloture_de_l_habilitation",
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

    rows = payload.get(
        "records"
    )

    if not isinstance(
        rows,
        list,
    ):
        raise RuntimeError(
            "records array missing"
        )

    return rows


def main():
    print(
        "V5.210B — BELGIUM FWB "
        "OFFERING IDENTITY GATE"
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

    signatures = []

    for row in rows:
        signatures.append(
            tuple(
                row.get(field)
                for field
                in IDENTITY_FIELDS
            )
        )

    counts = Counter(
        signatures
    )

    duplicate_groups = [
        {
            "signature": list(
                signature
            ),
            "count": count,
        }
        for signature, count
        in counts.items()
        if count > 1
    ]

    duplicate_excess_rows = sum(
        item["count"] - 1
        for item
        in duplicate_groups
    )

    # --------------------------------------------------------
    # Null audit for identity components.
    #
    # Null is NOT automatically a failure: these are explicit
    # source values. We report exact presence before deciding.
    # --------------------------------------------------------

    missing_counts = {}

    for field in IDENTITY_FIELDS:
        missing_counts[field] = sum(
            1
            for row in rows
            if (
                row.get(field) is None
                or row.get(field) == ""
            )
        )

    # --------------------------------------------------------
    # Compare progressively finer signatures to show exactly
    # where uniqueness is achieved.
    # --------------------------------------------------------

    signature_levels = [
        (
            "habilitation",
            (
                "code_habilitation_decretale",
            ),
        ),
        (
            "habilitation_study_provider",
            (
                "code_habilitation_decretale",
                "code_etudes",
                "ndeg_fase_etablissement_co_habilite",
            ),
        ),
        (
            "plus_arrondissement",
            (
                "code_habilitation_decretale",
                "code_etudes",
                "ndeg_fase_etablissement_co_habilite",
                "arrondissement_decretal",
            ),
        ),
        (
            "plus_dates",
            IDENTITY_FIELDS,
        ),
    ]

    level_results = {}

    for label, fields in signature_levels:
        level_signatures = [
            tuple(
                row.get(field)
                for field in fields
            )
            for row in rows
        ]

        level_counts = Counter(
            level_signatures
        )

        repeated = [
            count
            for count
            in level_counts.values()
            if count > 1
        ]

        level_results[label] = {
            "fields": list(fields),
            "uniqueSignatures": len(
                level_counts
            ),
            "duplicateGroups": len(
                repeated
            ),
            "duplicateExcessRows": sum(
                count - 1
                for count
                in repeated
            ),
        }

    # --------------------------------------------------------
    # Multi-provider habilitations preserved.
    # --------------------------------------------------------

    providers_by_habilitation = {}

    for row in rows:
        code = row.get(
            "code_habilitation_decretale"
        )

        providers_by_habilitation.setdefault(
            code,
            set(),
        ).add(
            (
                row.get(
                    "ndeg_fase_etablissement_co_habilite"
                ),
                row.get(
                    "nom_de_l_etablissement_co_habilite"
                ),
            )
        )

    multi_provider_habilitations = sorted(
        str(code)
        for code, providers
        in providers_by_habilitation.items()
        if len(providers) > 1
    )

    checks = {
        "habilitation_rows_4070": (
            len(rows) == 4070
        ),

        "final_offering_signatures_4070": (
            len(counts) == 4070
        ),

        "final_duplicate_groups_0": (
            len(
                duplicate_groups
            )
            == 0
        ),

        "final_duplicate_excess_rows_0": (
            duplicate_excess_rows
            == 0
        ),

        "multi_provider_habilitations_29": (
            len(
                multi_provider_habilitations
            )
            == 29
        ),
    }

    failed_checks = [
        key
        for key, value
        in checks.items()
        if not value
    ]

    quality_pass = (
        len(
            failed_checks
        )
        == 0
    )

    status = (
        "BELGIUM_FWB_OFFERING_IDENTITY_GATE_PASS"
        if quality_pass
        else
        "BELGIUM_FWB_OFFERING_IDENTITY_GATE_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.210B",
        "country": "Belgium",
        "countryCode": "BE",
        "community": (
            "Federation Wallonie-Bruxelles"
        ),

        "status": status,
        "qualityPass": quality_pass,

        "offeringIdentity": {
            "fields": list(
                IDENTITY_FIELDS
            ),
            "sourceExplicit": True,
            "rowCount": len(
                rows
            ),
            "uniqueSignatures": len(
                counts
            ),
            "duplicateGroups": len(
                duplicate_groups
            ),
            "duplicateExcessRows": (
                duplicate_excess_rows
            ),
            "duplicateDetails": (
                duplicate_groups
            ),
        },

        "progressiveIdentityAudit": (
            level_results
        ),

        "identityMissingCounts": (
            missing_counts
        ),

        "multiProvider": {
            "habilitationCount": len(
                multi_provider_habilitations
            ),
            "habilitationCodes": (
                multi_provider_habilitations
            ),
            "preservationRequired": True,
        },

        "checks": checks,
        "failedChecks": (
            failed_checks
        ),

        "policy": {
            "offeringDeduplicationAllowed": False,
            "all4070SourceRowsMustBePreserved": True,
            "arrondissementIsIdentityMetadata": True,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
        },

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "stagingModified": False,
            "normalizationPerformed": False,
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

    print("PROGRESSIVE IDENTITY")
    print("-" * 78)

    for label, item in (
        level_results.items()
    ):
        print(
            f"{label}: "
            f"unique={item['uniqueSignatures']} | "
            f"duplicate_groups={item['duplicateGroups']} | "
            f"duplicate_excess_rows={item['duplicateExcessRows']}"
        )

    print()
    print("FINAL OFFERING IDENTITY")
    print("-" * 78)

    print(
        "Fields: "
        + " + ".join(
            IDENTITY_FIELDS
        )
    )

    print(
        f"Rows: {len(rows)}"
    )

    print(
        "Unique signatures: "
        f"{len(counts)}"
    )

    print(
        "Duplicate groups: "
        f"{len(duplicate_groups)}"
    )

    print(
        "Duplicate excess rows: "
        f"{duplicate_excess_rows}"
    )

    print()
    print("IDENTITY NULLS")
    print("-" * 78)

    for field, count in (
        missing_counts.items()
    ):
        print(
            f"{field}: {count}"
        )

    print()
    print("MULTI-PROVIDER")
    print("-" * 78)

    print(
        "Multi-provider habilitation codes: "
        f"{len(multi_provider_habilitations)}"
    )

    print(
        "Preservation required: YES"
    )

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
        f"Quality pass: "
        f"{quality_pass}"
    )

    print(
        f"Status: {status}"
    )

    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO row deleted.")
    print("NO offering deduplicated.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO frozen country touched.")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
