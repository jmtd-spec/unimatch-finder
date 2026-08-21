#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

# ============================================================
# V5.210 — BELGIUM FWB PRE-NORMALIZATION AUDIT
#
# INPUTS:
# V5.209 staging datasets
#
# PURPOSE:
# - audit repeated code_habilitation_decretale
# - determine whether repeated habilitation codes correspond
#   to explicit multi-provider/cohabilitation structures
# - audit provider FASE/name consistency
# - audit study name consistency across studies/habilitations
# - inspect 23 studies without habilitation
# - inspect 14 studies with missing explicit cycle
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalization
# - ZERO programme merge
# - ZERO offering deduplication
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

STUDIES_PATH = Path(
    "scripts/data/v5-staging/"
    "belgium-fwb-ares-studies-v5209.json"
)

HABILITATIONS_PATH = Path(
    "scripts/data/v5-staging/"
    "belgium-fwb-ares-habilitations-v5209.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5210-belgium-fwb-pre-normalization-audit.json"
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

    records = payload.get(
        "records"
    )

    if not isinstance(
        records,
        list,
    ):
        raise RuntimeError(
            f"records missing in {path}"
        )

    if any(
        not isinstance(
            row,
            dict,
        )
        for row in records
    ):
        raise RuntimeError(
            f"non-object row in {path}"
        )

    return records


def compact_study(row):
    return {
        "code_etudes": row.get(
            "code_etudes"
        ),
        "intitule_des_etudes": row.get(
            "intitule_des_etudes"
        ),
        "forme_d_etudes": row.get(
            "forme_d_etudes"
        ),
        "type_d_etudes": row.get(
            "type_d_etudes"
        ),
        "cycle": row.get(
            "cycle"
        ),
        "grade_generique": row.get(
            "grade_generique"
        ),
        "nombre_de_credits": row.get(
            "nombre_de_credits"
        ),
        "annee_academique_de_creation_des_etudes": (
            row.get(
                "annee_academique_de_creation_des_etudes"
            )
        ),
        "annee_academique_de_derniere_diplomation_plein_exercice": (
            row.get(
                "annee_academique_de_derniere_diplomation_plein_exercice"
            )
        ),
        "annee_academique_de_derniere_diplomation_enseignement_pour_adultes": (
            row.get(
                "annee_academique_de_derniere_diplomation_enseignement_pour_adultes"
            )
        ),
    }


def compact_habilitation(row):
    return {
        "code_habilitation_decretale": (
            row.get(
                "code_habilitation_decretale"
            )
        ),
        "code_etudes": row.get(
            "code_etudes"
        ),
        "intitule_des_etudes": row.get(
            "intitule_des_etudes"
        ),
        "ndeg_fase_etablissement_co_habilite": (
            row.get(
                "ndeg_fase_etablissement_co_habilite"
            )
        ),
        "nom_de_l_etablissement_co_habilite": (
            row.get(
                "nom_de_l_etablissement_co_habilite"
            )
        ),
        "forme_d_enseignement": row.get(
            "forme_d_enseignement"
        ),
        "habilitation_individuelle": row.get(
            "habilitation_individuelle"
        ),
        "habilitation_conditionnelle": row.get(
            "habilitation_conditionnelle"
        ),
        "arrondissement_decretal": row.get(
            "arrondissement_decretal"
        ),
        "annee_academique_de_debut_de_l_habilitation": (
            row.get(
                "annee_academique_de_debut_de_l_habilitation"
            )
        ),
        "annee_academique_de_cloture_de_l_habilitation": (
            row.get(
                "annee_academique_de_cloture_de_l_habilitation"
            )
        ),
    }


def main():
    print(
        "V5.210 — BELGIUM FWB "
        "PRE-NORMALIZATION AUDIT"
    )
    print("=" * 78)
    print(f"Studies:       {STUDIES_PATH}")
    print(f"Habilitations: {HABILITATIONS_PATH}")
    print()

    print("HARD GATE:")
    print("  network requests:        0")
    print("  normalization:           0")
    print("  offering deduplication:  0")
    print("  provider inference:      0")
    print("  study-level inference:   0")
    print("  language inference:      0")
    print("  source modification:     0")
    print("  staging modification:    0")
    print()

    try:
        studies = load_records(
            STUDIES_PATH
        )

        habilitations = load_records(
            HABILITATIONS_PATH
        )

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    # ========================================================
    # STUDY IDENTITY
    # ========================================================

    studies_by_code = {}

    duplicate_study_codes = []

    for row in studies:
        code = row.get(
            "code_etudes"
        )

        if code in studies_by_code:
            duplicate_study_codes.append(
                code
            )

        studies_by_code[
            code
        ] = row

    # ========================================================
    # STUDIES WITHOUT HABILITATIONS
    # ========================================================

    habilitation_study_codes = {
        row.get("code_etudes")
        for row in habilitations
        if row.get(
            "code_etudes"
        )
    }

    studies_without_habilitation = [
        compact_study(row)
        for row in studies
        if row.get(
            "code_etudes"
        )
        not in habilitation_study_codes
    ]

    studies_without_habilitation.sort(
        key=lambda item: str(
            item[
                "code_etudes"
            ]
        )
    )

    # ========================================================
    # MISSING EXPLICIT CYCLE
    # ========================================================

    studies_missing_cycle = [
        compact_study(row)
        for row in studies
        if not row.get(
            "cycle"
        )
    ]

    studies_missing_cycle.sort(
        key=lambda item: str(
            item[
                "code_etudes"
            ]
        )
    )

    # ========================================================
    # HABILITATION CODE STRUCTURE
    # ========================================================

    by_habilitation_code = defaultdict(
        list
    )

    for row in habilitations:
        by_habilitation_code[
            row.get(
                "code_habilitation_decretale"
            )
        ].append(row)

    repeated_habilitation_groups = {
        code: rows
        for code, rows
        in by_habilitation_code.items()
        if len(rows) > 1
    }

    repeated_same_study = []
    repeated_multiple_studies = []

    repeated_multi_provider = []
    repeated_same_provider = []

    repeated_detail = []

    for code, rows in sorted(
        repeated_habilitation_groups.items(),
        key=lambda item: str(
            item[0]
        ),
    ):
        study_codes = {
            row.get(
                "code_etudes"
            )
            for row in rows
        }

        provider_pairs = {
            (
                row.get(
                    "ndeg_fase_etablissement_co_habilite"
                ),
                row.get(
                    "nom_de_l_etablissement_co_habilite"
                ),
            )
            for row in rows
        }

        individual_values = {
            row.get(
                "habilitation_individuelle"
            )
            for row in rows
        }

        conditional_values = {
            row.get(
                "habilitation_conditionnelle"
            )
            for row in rows
        }

        if len(study_codes) == 1:
            repeated_same_study.append(
                code
            )
        else:
            repeated_multiple_studies.append(
                code
            )

        if len(provider_pairs) > 1:
            repeated_multi_provider.append(
                code
            )
        else:
            repeated_same_provider.append(
                code
            )

        repeated_detail.append(
            {
                "code_habilitation_decretale": code,
                "rowCount": len(
                    rows
                ),
                "studyCodes": sorted(
                    str(value)
                    for value
                    in study_codes
                ),
                "providerCount": len(
                    provider_pairs
                ),
                "providers": sorted(
                    [
                        {
                            "fase": pair[0],
                            "name": pair[1],
                        }
                        for pair in provider_pairs
                    ],
                    key=lambda item: (
                        str(
                            item["fase"]
                        ),
                        str(
                            item["name"]
                        ),
                    ),
                ),
                "habilitationIndividuelleValues": (
                    sorted(
                        str(value)
                        for value
                        in individual_values
                    )
                ),
                "habilitationConditionnelleValues": (
                    sorted(
                        str(value)
                        for value
                        in conditional_values
                    )
                ),
                "rows": [
                    compact_habilitation(
                        row
                    )
                    for row in rows
                ],
            }
        )

    # ========================================================
    # EXACT OFFERING-LIKE DUPLICATES
    #
    # Audit only.
    # Preserve every row.
    # ========================================================

    structural_signature_counts = Counter(
        (
            row.get(
                "code_habilitation_decretale"
            ),
            row.get(
                "code_etudes"
            ),
            row.get(
                "ndeg_fase_etablissement_co_habilite"
            ),
            row.get(
                "annee_academique_de_debut_de_l_habilitation"
            ),
            row.get(
                "annee_academique_de_cloture_de_l_habilitation"
            ),
        )
        for row in habilitations
    )

    duplicate_structural_groups = [
        {
            "signature": list(
                signature
            ),
            "count": count,
        }
        for signature, count
        in structural_signature_counts.items()
        if count > 1
    ]

    # ========================================================
    # PROVIDER CODE / NAME CONSISTENCY
    # ========================================================

    names_by_fase = defaultdict(
        set
    )

    fase_by_name = defaultdict(
        set
    )

    for row in habilitations:
        fase = row.get(
            "ndeg_fase_etablissement_co_habilite"
        )

        name = row.get(
            "nom_de_l_etablissement_co_habilite"
        )

        names_by_fase[
            fase
        ].add(name)

        fase_by_name[
            name
        ].add(fase)

    fase_name_conflicts = [
        {
            "fase": fase,
            "names": sorted(
                str(value)
                for value in names
            ),
        }
        for fase, names
        in sorted(
            names_by_fase.items(),
            key=lambda item: str(
                item[0]
            ),
        )
        if len(names) > 1
    ]

    name_fase_conflicts = [
        {
            "name": name,
            "faseValues": sorted(
                str(value)
                for value in values
            ),
        }
        for name, values
        in sorted(
            fase_by_name.items(),
            key=lambda item: str(
                item[0]
            ),
        )
        if len(values) > 1
    ]

    # ========================================================
    # CROSS-DATASET NAME CONSISTENCY
    # ========================================================

    name_conflicts = []

    for row in habilitations:
        code = row.get(
            "code_etudes"
        )

        study = studies_by_code.get(
            code
        )

        if study is None:
            continue

        canonical_source_name = (
            study.get(
                "intitule_des_etudes"
            )
        )

        habilitation_name = row.get(
            "intitule_des_etudes"
        )

        if (
            canonical_source_name
            != habilitation_name
        ):
            name_conflicts.append(
                {
                    "code_etudes": code,
                    "studyName": (
                        canonical_source_name
                    ),
                    "habilitationName": (
                        habilitation_name
                    ),
                    "habilitationCode": (
                        row.get(
                            "code_habilitation_decretale"
                        )
                    ),
                    "providerFASE": (
                        row.get(
                            "ndeg_fase_etablissement_co_habilite"
                        )
                    ),
                    "providerName": (
                        row.get(
                            "nom_de_l_etablissement_co_habilite"
                        )
                    ),
                }
            )

    # Deduplicate conflict descriptions.
    unique_name_conflicts = []
    seen_conflicts = set()

    for item in name_conflicts:
        key = (
            item[
                "code_etudes"
            ],
            item[
                "studyName"
            ],
            item[
                "habilitationName"
            ],
        )

        if key in seen_conflicts:
            continue

        seen_conflicts.add(
            key
        )

        unique_name_conflicts.append(
            item
        )

    # ========================================================
    # TEMPORAL / STATUS METADATA
    # ========================================================

    closed_habilitations = sum(
        1
        for row in habilitations
        if row.get(
            "annee_academique_de_cloture_de_l_habilitation"
        )
    )

    open_habilitations = (
        len(habilitations)
        - closed_habilitations
    )

    individual_counts = Counter(
        row.get(
            "habilitation_individuelle"
        )
        for row in habilitations
    )

    conditional_counts = Counter(
        row.get(
            "habilitation_conditionnelle"
        )
        for row in habilitations
    )

    # ========================================================
    # QUALITY / POLICY GATE
    #
    # Repeated habilitation codes are allowed.
    # They are NOT deduplicated.
    #
    # Provider-name conflicts are audit findings and do not
    # automatically trigger provider invention/repair.
    # ========================================================

    checks = {
        "studies_1089": (
            len(studies)
            == 1089
        ),

        "study_codes_unique": (
            len(
                duplicate_study_codes
            )
            == 0
        ),

        "habilitations_4070": (
            len(habilitations)
            == 4070
        ),

        "studies_without_habilitation_23": (
            len(
                studies_without_habilitation
            )
            == 23
        ),

        "studies_missing_cycle_14": (
            len(
                studies_missing_cycle
            )
            == 14
        ),

        "repeated_habilitation_code_groups_316": (
            len(
                repeated_habilitation_groups
            )
            == 316
        ),

        "habilitation_study_codes_all_valid": (
            all(
                row.get(
                    "code_etudes"
                )
                in studies_by_code
                for row in habilitations
            )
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
        "BELGIUM_FWB_PRE_NORMALIZATION_AUDIT_PASS"
        if quality_pass
        else
        "BELGIUM_FWB_PRE_NORMALIZATION_AUDIT_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.210",
        "country": "Belgium",
        "countryCode": "BE",
        "community": (
            "Federation Wallonie-Bruxelles"
        ),

        "status": status,
        "qualityPass": (
            quality_pass
        ),

        "identity": {
            "programmeIdentity": (
                "code_etudes"
            ),
            "studyRecords": len(
                studies
            ),
            "duplicateStudyCodes": (
                len(
                    duplicate_study_codes
                )
            ),
        },

        "pendingProgrammes": {
            "withoutHabilitationCount": (
                len(
                    studies_without_habilitation
                )
            ),
            "withoutHabilitation": (
                studies_without_habilitation
            ),
            "policy": (
                "KEEP_PROGRAMME_WITH_ZERO_OFFERINGS"
            ),
        },

        "missingExplicitCycle": {
            "count": len(
                studies_missing_cycle
            ),
            "records": (
                studies_missing_cycle
            ),
            "inferenceAllowed": False,
        },

        "habilitationCodes": {
            "totalRows": len(
                habilitations
            ),
            "uniqueCodes": len(
                by_habilitation_code
            ),
            "repeatedCodeGroups": len(
                repeated_habilitation_groups
            ),
            "repeatedSameStudy": len(
                repeated_same_study
            ),
            "repeatedMultipleStudies": len(
                repeated_multiple_studies
            ),
            "repeatedMultiProvider": len(
                repeated_multi_provider
            ),
            "repeatedSameProvider": len(
                repeated_same_provider
            ),
            "detail": (
                repeated_detail
            ),
            "deduplicationAllowed": False,
        },

        "structuralDuplicates": {
            "signature": [
                "code_habilitation_decretale",
                "code_etudes",
                "providerFASE",
                "startAcademicYear",
                "endAcademicYear",
            ],
            "groupCount": len(
                duplicate_structural_groups
            ),
            "groups": (
                duplicate_structural_groups
            ),
            "deduplicationPerformed": False,
        },

        "providers": {
            "uniqueFaseCodes": len(
                names_by_fase
            ),
            "uniqueNames": len(
                fase_by_name
            ),
            "faseToMultipleNames": (
                fase_name_conflicts
            ),
            "faseToMultipleNamesCount": (
                len(
                    fase_name_conflicts
                )
            ),
            "nameToMultipleFase": (
                name_fase_conflicts
            ),
            "nameToMultipleFaseCount": (
                len(
                    name_fase_conflicts
                )
            ),
            "providerInference": False,
        },

        "crossDatasetNames": {
            "conflictCount": len(
                unique_name_conflicts
            ),
            "conflicts": (
                unique_name_conflicts
            ),
            "canonicalNameSelectionPerformed": False,
        },

        "habilitationStatus": {
            "openRows": (
                open_habilitations
            ),
            "closedRows": (
                closed_habilitations
            ),
            "individualValues": dict(
                sorted(
                    (
                        str(key),
                        value,
                    )
                    for key, value
                    in individual_counts.items()
                )
            ),
            "conditionalValues": dict(
                sorted(
                    (
                        str(key),
                        value,
                    )
                    for key, value
                    in conditional_counts.items()
                )
            ),
        },

        "checks": checks,
        "failedChecks": (
            failed_checks
        ),

        "policy": {
            "programmeIdentity": (
                "code_etudes"
            ),
            "habilitationIdentityAssumedUnique": False,
            "repeatedHabilitationsPreserved": True,
            "zeroOfferingProgrammesPreserved": True,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "missingCyclePreserved": True,
        },

        "constraints": {
            "networkRequests": 0,
            "normalization": 0,
            "offeringDeduplication": 0,
            "providerInference": False,
            "studyLevelInference": False,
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

    print("PROGRAMMES")
    print("-" * 78)
    print(
        f"Studies: {len(studies)}"
    )
    print(
        "Duplicate code_etudes: "
        f"{len(duplicate_study_codes)}"
    )
    print(
        "Studies without habilitation: "
        f"{len(studies_without_habilitation)}"
    )
    print(
        "Studies missing explicit cycle: "
        f"{len(studies_missing_cycle)}"
    )

    print()
    print("REPEATED HABILITATION CODES")
    print("-" * 78)
    print(
        "Repeated code groups: "
        f"{len(repeated_habilitation_groups)}"
    )
    print(
        "Repeated within same study: "
        f"{len(repeated_same_study)}"
    )
    print(
        "Repeated across multiple studies: "
        f"{len(repeated_multiple_studies)}"
    )
    print(
        "Repeated with multiple providers: "
        f"{len(repeated_multi_provider)}"
    )
    print(
        "Repeated with same provider: "
        f"{len(repeated_same_provider)}"
    )

    print()
    print("STRUCTURAL DUPLICATES")
    print("-" * 78)
    print(
        "Duplicate structural groups: "
        f"{len(duplicate_structural_groups)}"
    )

    print()
    print("PROVIDER CONSISTENCY")
    print("-" * 78)
    print(
        "Unique FASE codes: "
        f"{len(names_by_fase)}"
    )
    print(
        "Unique provider names: "
        f"{len(fase_by_name)}"
    )
    print(
        "FASE -> multiple names: "
        f"{len(fase_name_conflicts)}"
    )
    print(
        "Name -> multiple FASE codes: "
        f"{len(name_fase_conflicts)}"
    )

    print()
    print("CROSS-DATASET NAMES")
    print("-" * 78)
    print(
        "Study/habilitation name conflicts: "
        f"{len(unique_name_conflicts)}"
    )

    for index, item in enumerate(
        unique_name_conflicts[:30],
        1,
    ):
        print(
            f"[{index}] "
            f"code_etudes={item['code_etudes']!r}"
        )
        print(
            f"    studies={item['studyName']!r}"
        )
        print(
            f"    habilitation={item['habilitationName']!r}"
        )

    print()
    print("HABILITATION STATUS")
    print("-" * 78)
    print(
        f"Open rows: {open_habilitations}"
    )
    print(
        f"Closed rows: {closed_habilitations}"
    )
    print(
        "habilitation_individuelle: "
        f"{dict(individual_counts)}"
    )
    print(
        "habilitation_conditionnelle: "
        f"{dict(conditional_counts)}"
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
    print("NO normalization performed.")
    print("NO habilitation deduplicated.")
    print("NO provider inferred.")
    print("NO cycle inferred.")
    print("NO study language inferred.")
    print("NO frozen country touched.")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
