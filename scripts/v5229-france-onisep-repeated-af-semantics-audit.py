#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path


# ============================================================
# V5.229 — FRANCE ONISEP REPEATED AF SEMANTICS AUDIT
#
# PRECONDITION:
# V5.228 =
# FRANCE_ONISEP_OFFICIAL_BULK_COLLECTION_PASS
#
# INPUT:
# scripts/data/v5-staging/
# france-onisep-programmes-v5228.json
#
# PURPOSE:
# Audit the 113 repeated AF identifier groups / 136 excess rows
# BEFORE any normalization.
#
# QUESTIONS:
# - Does one AF ID map to multiple FOR identities?
# - Does one AF ID map to multiple ENS/provider identities?
# - Does one AF ID map to multiple UAI codes?
# - Are repeated AF rows fully exact duplicates?
# - If not, which explicit source fields differ?
# - Are repeated AFs true multi-provider / multi-campus cases?
#
# IMPORTANT:
# - ZERO row deletion
# - ZERO deduplication
# - ZERO programme merge
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO credits inference
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalization
# - ZERO row deletion
# - ZERO deduplication
# - ZERO inference
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================


STAGING_PATH = Path(
    "scripts/data/v5-staging/"
    "france-onisep-programmes-v5228.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5229-france-onisep-repeated-af-semantics-audit.json"
)


AF_ID = (
    "Action de Formation (AF) identifiant Onisep"
)

FOR_NAME = (
    "Formation (FOR) libellé"
)

FOR_ID = (
    "FOR URL et ID Onisep"
)

FOR_TYPE = (
    "FOR type"
)

FOR_LEVEL = (
    "FOR niveau de sortie"
)

ENS_NAME = (
    "Lieu d'enseignement (ENS) libellé"
)

ENS_ID = (
    "ENS URL et ID Onisep"
)

ENS_UAI = (
    "ENS code UAI"
)

ENS_ADDRESS = (
    "ENS adresse"
)

ENS_POSTAL = (
    "ENS code postal"
)

ENS_CITY = (
    "ENS commune"
)

AF_DURATION = (
    "AF durée cycle standard"
)

AF_MODALITY = (
    "AF modalités scolarité"
)

AF_ELEMENTS = (
    "AF éléments d'enseignement"
)

AF_PAGE = (
    "AF page web"
)

AF_CREATED = (
    "AF date de création"
)

AF_MODIFIED = (
    "AF date de modification"
)


def load_staging():
    if not STAGING_PATH.exists():
        raise RuntimeError(
            f"missing staging file: {STAGING_PATH}"
        )

    payload = json.loads(
        STAGING_PATH.read_text(
            encoding="utf-8"
        )
    )

    rows = payload.get(
        "rows"
    )

    if not isinstance(
        rows,
        list,
    ):
        raise RuntimeError(
            "staging rows array missing"
        )

    return payload, rows


def clean(value):
    if value is None:
        return ""

    return str(value).strip()


def unique_values(
    rows,
    field,
):
    return sorted(
        {
            clean(
                row.get(field)
            )
            for row in rows
        }
    )


def source_row_signature(row):
    return tuple(
        sorted(
            (
                str(key),
                clean(value),
            )
            for key, value
            in row.items()
        )
    )


def differing_fields(rows):
    if not rows:
        return []

    fields = sorted(
        {
            key
            for row in rows
            for key in row.keys()
        }
    )

    result = []

    for field in fields:
        values = {
            clean(
                row.get(field)
            )
            for row in rows
        }

        if len(values) > 1:
            result.append(
                field
            )

    return result


def main():
    print(
        "V5.229 — FRANCE ONISEP "
        "REPEATED AF SEMANTICS AUDIT"
    )
    print("=" * 78)

    print(f"Input: {STAGING_PATH}")
    print()

    print("HARD GATE:")
    print("  network requests:       0")
    print("  source modification:    0")
    print("  staging modification:   0")
    print("  normalization:          0")
    print("  row deletion:           0")
    print("  deduplication:          0")
    print("  programme merge:        0")
    print("  provider inference:     0")
    print("  study-level inference:  0")
    print("  language inference:     0")
    print("  credits inference:      0")
    print()

    try:
        payload, rows = (
            load_staging()
        )

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    # ========================================================
    # AF GROUPING
    # ========================================================

    by_af = defaultdict(
        list
    )

    for row in rows:
        af_id = clean(
            row.get(AF_ID)
        )

        by_af[
            af_id
        ].append(
            row
        )

    repeated = {
        af_id: group
        for af_id, group
        in by_af.items()
        if len(group) > 1
    }

    duplicate_excess = sum(
        len(group) - 1
        for group in repeated.values()
    )

    # ========================================================
    # SEMANTIC CLASSIFICATION
    # ========================================================

    classifications = Counter()

    multi_for_groups = []
    multi_ens_groups = []
    multi_uai_groups = []
    exact_duplicate_groups = []
    same_provider_nonexact_groups = []
    multi_provider_groups = []

    group_reports = []

    for af_id, group in sorted(
        repeated.items()
    ):
        for_ids = unique_values(
            group,
            FOR_ID,
        )

        for_names = unique_values(
            group,
            FOR_NAME,
        )

        ens_ids = unique_values(
            group,
            ENS_ID,
        )

        ens_names = unique_values(
            group,
            ENS_NAME,
        )

        uais = unique_values(
            group,
            ENS_UAI,
        )

        full_signatures = {
            source_row_signature(
                row
            )
            for row in group
        }

        exact_full_duplicate = (
            len(
                full_signatures
            )
            == 1
        )

        multiple_for = (
            len(
                for_ids
            )
            > 1
        )

        multiple_ens = (
            len(
                ens_ids
            )
            > 1
        )

        # Empty UAI values count as an explicit source state.
        # For multi-UAI semantics we only count non-empty codes.
        nonempty_uais = {
            value
            for value in uais
            if value
        }

        multiple_uai = (
            len(
                nonempty_uais
            )
            > 1
        )

        multiple_provider = (
            multiple_ens
            or multiple_uai
            or len(
                ens_names
            )
            > 1
        )

        differences = differing_fields(
            group
        )

        if exact_full_duplicate:
            classification = (
                "EXACT_FULL_ROW_DUPLICATE"
            )

            exact_duplicate_groups.append(
                af_id
            )

        elif multiple_for:
            classification = (
                "MULTIPLE_EXPLICIT_FORMATIONS"
            )

            multi_for_groups.append(
                af_id
            )

        elif multiple_provider:
            classification = (
                "MULTIPLE_EXPLICIT_PROVIDERS_OR_LOCATIONS"
            )

            multi_provider_groups.append(
                af_id
            )

        else:
            classification = (
                "SAME_FORMATION_SAME_PROVIDER_NONEXACT_ROWS"
            )

            same_provider_nonexact_groups.append(
                af_id
            )

        if multiple_ens:
            multi_ens_groups.append(
                af_id
            )

        if multiple_uai:
            multi_uai_groups.append(
                af_id
            )

        classifications[
            classification
        ] += 1

        group_reports.append({
            "afId": af_id,
            "rows": len(
                group
            ),

            "classification": (
                classification
            ),

            "formation": {
                "ids": for_ids,
                "names": for_names,
                "types": unique_values(
                    group,
                    FOR_TYPE,
                ),
                "levels": unique_values(
                    group,
                    FOR_LEVEL,
                ),
            },

            "provider": {
                "ensIds": ens_ids,
                "ensNames": ens_names,
                "uaiCodes": uais,
                "addresses": unique_values(
                    group,
                    ENS_ADDRESS,
                ),
                "postalCodes": unique_values(
                    group,
                    ENS_POSTAL,
                ),
                "cities": unique_values(
                    group,
                    ENS_CITY,
                ),
            },

            "action": {
                "durations": unique_values(
                    group,
                    AF_DURATION,
                ),
                "modalities": unique_values(
                    group,
                    AF_MODALITY,
                ),
                "elements": unique_values(
                    group,
                    AF_ELEMENTS,
                ),
                "pages": unique_values(
                    group,
                    AF_PAGE,
                ),
                "creationDates": unique_values(
                    group,
                    AF_CREATED,
                ),
                "modificationDates": unique_values(
                    group,
                    AF_MODIFIED,
                ),
            },

            "exactFullRowDuplicate": (
                exact_full_duplicate
            ),

            "differingFields": (
                differences
            ),

            "sourceRows": (
                group
            ),
        })

    # ========================================================
    # STRUCTURAL SIGNATURES
    #
    # Candidate source-level offering identity:
    #
    # AF + FOR + ENS
    #
    # This is ONLY AUDITED here.
    # It is NOT yet authorized as normalized identity.
    # ========================================================

    structural_signatures = []

    for row in rows:
        structural_signatures.append(
            (
                clean(
                    row.get(AF_ID)
                ),
                clean(
                    row.get(FOR_ID)
                ),
                clean(
                    row.get(ENS_ID)
                ),
            )
        )

    structural_counter = Counter(
        structural_signatures
    )

    structural_duplicate_groups = {
        signature: count
        for signature, count
        in structural_counter.items()
        if count > 1
    }

    structural_duplicate_excess = sum(
        count - 1
        for count
        in structural_duplicate_groups.values()
    )

    # Add UAI and location to see whether explicit provider/location
    # fields resolve repeated structural rows.
    extended_signatures = []

    for row in rows:
        extended_signatures.append(
            (
                clean(
                    row.get(AF_ID)
                ),
                clean(
                    row.get(FOR_ID)
                ),
                clean(
                    row.get(ENS_ID)
                ),
                clean(
                    row.get(ENS_UAI)
                ),
                clean(
                    row.get(ENS_ADDRESS)
                ),
                clean(
                    row.get(ENS_POSTAL)
                ),
                clean(
                    row.get(ENS_CITY)
                ),
            )
        )

    extended_counter = Counter(
        extended_signatures
    )

    extended_duplicate_groups = {
        signature: count
        for signature, count
        in extended_counter.items()
        if count > 1
    }

    extended_duplicate_excess = sum(
        count - 1
        for count
        in extended_duplicate_groups.values()
    )

    # ========================================================
    # REPORT
    # ========================================================

    checks = {
        "rows_28580": (
            len(rows)
            == 28580
        ),

        "unique_af_28444": (
            len(by_af)
            == 28444
        ),

        "repeated_af_groups_113": (
            len(repeated)
            == 113
        ),

        "duplicate_excess_136": (
            duplicate_excess
            == 136
        ),

        "all_repeated_groups_classified": (
            sum(
                classifications.values()
            )
            == 113
        ),
    }

    failed_checks = [
        key
        for key, passed
        in checks.items()
        if not passed
    ]

    audit_pass = (
        len(
            failed_checks
        )
        == 0
    )

    status = (
        "FRANCE_ONISEP_REPEATED_AF_AUDIT_PASS"
        if audit_pass
        else
        "FRANCE_ONISEP_REPEATED_AF_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.229",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "datasetCode": (
                "605344579a7d7"
            ),
        },

        "identity": {
            "rows": len(
                rows
            ),
            "uniqueAfIds": len(
                by_af
            ),
            "repeatedAfGroups": len(
                repeated
            ),
            "duplicateExcessRows": (
                duplicate_excess
            ),
        },

        "classificationCounts": dict(
            classifications
        ),

        "multiFormationAfIds": (
            multi_for_groups
        ),

        "multiEnsAfIds": (
            multi_ens_groups
        ),

        "multiUaiAfIds": (
            multi_uai_groups
        ),

        "multiProviderAfIds": (
            multi_provider_groups
        ),

        "exactDuplicateAfIds": (
            exact_duplicate_groups
        ),

        "sameProviderNonExactAfIds": (
            same_provider_nonexact_groups
        ),

        "structuralIdentityAudit": {
            "fields": [
                AF_ID,
                FOR_ID,
                ENS_ID,
            ],

            "uniqueSignatures": (
                len(
                    structural_counter
                )
            ),

            "duplicateGroups": (
                len(
                    structural_duplicate_groups
                )
            ),

            "duplicateExcessRows": (
                structural_duplicate_excess
            ),
        },

        "extendedStructuralIdentityAudit": {
            "fields": [
                AF_ID,
                FOR_ID,
                ENS_ID,
                ENS_UAI,
                ENS_ADDRESS,
                ENS_POSTAL,
                ENS_CITY,
            ],

            "uniqueSignatures": (
                len(
                    extended_counter
                )
            ),

            "duplicateGroups": (
                len(
                    extended_duplicate_groups
                )
            ),

            "duplicateExcessRows": (
                extended_duplicate_excess
            ),
        },

        "groups": (
            group_reports
        ),

        "checks": checks,
        "failedChecks": (
            failed_checks
        ),
        "auditPass": (
            audit_pass
        ),
        "status": status,

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "stagingModified": False,
            "normalization": 0,
            "rowDeletion": 0,
            "deduplication": 0,
            "programmeMerge": 0,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "creditsInference": False,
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

    print("AF ID ACCOUNTING")
    print("-" * 78)
    print(
        f"Rows: {len(rows)}"
    )
    print(
        f"Unique AF IDs: {len(by_af)}"
    )
    print(
        f"Repeated AF groups: {len(repeated)}"
    )
    print(
        f"Duplicate excess rows: {duplicate_excess}"
    )

    print()
    print("REPEATED AF SEMANTICS")
    print("-" * 78)

    for key in sorted(
        classifications
    ):
        print(
            f"{key}: "
            f"{classifications[key]}"
        )

    print()
    print("MULTI-STRUCTURE")
    print("-" * 78)

    print(
        "AFs with multiple FOR identities: "
        f"{len(multi_for_groups)}"
    )

    print(
        "AFs with multiple ENS identities: "
        f"{len(multi_ens_groups)}"
    )

    print(
        "AFs with multiple non-empty UAI codes: "
        f"{len(multi_uai_groups)}"
    )

    print(
        "AFs classified multi-provider/location: "
        f"{len(multi_provider_groups)}"
    )

    print(
        "Exact full-row duplicate AF groups: "
        f"{len(exact_duplicate_groups)}"
    )

    print(
        "Same-provider non-exact AF groups: "
        f"{len(same_provider_nonexact_groups)}"
    )

    print()
    print("STRUCTURAL IDENTITY")
    print("-" * 78)

    print(
        "AF + FOR + ENS:"
    )

    print(
        "  unique signatures: "
        f"{len(structural_counter)}"
    )

    print(
        "  duplicate groups: "
        f"{len(structural_duplicate_groups)}"
    )

    print(
        "  duplicate excess rows: "
        f"{structural_duplicate_excess}"
    )

    print()
    print(
        "AF + FOR + ENS + UAI + address + postal + city:"
    )

    print(
        "  unique signatures: "
        f"{len(extended_counter)}"
    )

    print(
        "  duplicate groups: "
        f"{len(extended_duplicate_groups)}"
    )

    print(
        "  duplicate excess rows: "
        f"{extended_duplicate_excess}"
    )

    print()
    print("REPEATED GROUP DETAILS")
    print("-" * 78)

    for item in group_reports:
        print()
        print(
            f"{item['afId']} | "
            f"rows={item['rows']} | "
            f"{item['classification']}"
        )

        print(
            "  FOR IDs: "
            + json.dumps(
                item[
                    "formation"
                ][
                    "ids"
                ],
                ensure_ascii=False,
            )
        )

        print(
            "  ENS IDs: "
            + json.dumps(
                item[
                    "provider"
                ][
                    "ensIds"
                ],
                ensure_ascii=False,
            )
        )

        print(
            "  UAI: "
            + json.dumps(
                item[
                    "provider"
                ][
                    "uaiCodes"
                ],
                ensure_ascii=False,
            )
        )

        print(
            "  differing fields: "
            + (
                ", ".join(
                    item[
                        "differingFields"
                    ]
                )
                if item[
                    "differingFields"
                ]
                else "(none)"
            )
        )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for key, passed in checks.items():
        print(
            f"{'PASS' if passed else 'FAIL'} | {key}"
        )

    print()
    print(
        f"Failed checks: {len(failed_checks)}"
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
    print("NO programme merged.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO credits inferred.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return (
        0
        if audit_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
