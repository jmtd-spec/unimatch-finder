#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

# ============================================================
# V5.211 — BELGIUM FWB ARES NORMALIZATION
#
# PRECONDITIONS:
# V5.209 =
# BELGIUM_FWB_ARES_OFFICIAL_BULK_COLLECTION_PASS
#
# V5.210A =
# BELGIUM_FWB_HABILITATION_DUPLICATE_AUDIT_PASS
#
# V5.210B =
# BELGIUM_FWB_OFFERING_IDENTITY_GATE_PASS
#
# NORMALIZATION POLICY:
#
# PROGRAMMES
# - identity = explicit code_etudes
# - exactly one programme per code_etudes
# - title from studies dataset only
# - cycle preserved explicitly; null remains null
# - NO study-level inference
# - NO study-language inference
#
# OFFERINGS
# - EVERY one of the 4070 source habilitation rows preserved
# - ZERO deduplication
# - explicit provider:
#   ndeg_fase_etablissement_co_habilite
#   nom_de_l_etablissement_co_habilite
# - arrondissement_decretal preserved
# - habilitation status/date fields preserved verbatim
#
# OFFERING IDENTITY validated by V5.210B:
# - code_habilitation_decretale
# - code_etudes
# - ndeg_fase_etablissement_co_habilite
# - arrondissement_decretal
# - annee_academique_de_debut_de_l_habilitation
# - annee_academique_de_cloture_de_l_habilitation
#
# PENDING:
# - 23 programmes have zero habilitations
# - NO provider may be invented for them
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO programme invention
# - ZERO offering deduplication
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
#
# IMPORTANT:
# This normalizes FWB ONLY.
# Belgium / BE is NOT frozen by this script.
# ============================================================

STUDIES_PATH = Path(
    "scripts/data/v5-staging/"
    "belgium-fwb-ares-studies-v5209.json"
)

HABILITATIONS_PATH = Path(
    "scripts/data/v5-staging/"
    "belgium-fwb-ares-habilitations-v5209.json"
)

AUDIT_A_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5210a-belgium-fwb-habilitation-duplicate-semantics-audit.json"
)

AUDIT_B_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5210b-belgium-fwb-offering-identity-gate.json"
)

OUT_PATH = Path(
    "scripts/data/v5-normalized/"
    "belgium-fwb-programmes-v5211.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5211-belgium-fwb-ares-normalization-report.json"
)

OFFERING_IDENTITY_FIELDS = (
    "code_habilitation_decretale",
    "code_etudes",
    "ndeg_fase_etablissement_co_habilite",
    "arrondissement_decretal",
    "annee_academique_de_debut_de_l_habilitation",
    "annee_academique_de_cloture_de_l_habilitation",
)


def load_json(path):
    if not path.exists():
        raise RuntimeError(
            f"missing required file: {path}"
        )

    return json.loads(
        path.read_text(
            encoding="utf-8"
        )
    )


def load_records(path):
    payload = load_json(path)

    records = payload.get(
        "records"
    )

    if not isinstance(
        records,
        list,
    ):
        raise RuntimeError(
            f"records array missing: {path}"
        )

    if any(
        not isinstance(
            row,
            dict,
        )
        for row in records
    ):
        raise RuntimeError(
            f"non-object record: {path}"
        )

    return records


def signature_from_source(row):
    return tuple(
        row.get(field)
        for field
        in OFFERING_IDENTITY_FIELDS
    )


def signature_from_normalized(row):
    source_identity = row.get(
        "sourceOfferingIdentity"
    )

    if not isinstance(
        source_identity,
        dict,
    ):
        return None

    return tuple(
        source_identity.get(
            field
        )
        for field
        in OFFERING_IDENTITY_FIELDS
    )


def main():
    print(
        "V5.211 — BELGIUM FWB "
        "ARES NORMALIZATION"
    )
    print("=" * 78)
    print(f"Studies:       {STUDIES_PATH}")
    print(f"Habilitations: {HABILITATIONS_PATH}")
    print()

    print("NORMALIZATION RULES:")
    print("  programme identity:        code_etudes")
    print("  programmes expected:       1089")
    print("  offerings expected:        4070")
    print("  offering deduplication:    FORBIDDEN")
    print("  provider inference:        FORBIDDEN")
    print("  study-level inference:     FORBIDDEN")
    print("  study-language inference:  FORBIDDEN")
    print("  missing cycles:            PRESERVE NULL")
    print("  zero-offering programmes:  PRESERVE")
    print("  arrondissement:            PRESERVE")
    print("  multi-provider structures: PRESERVE")
    print("  Belgium country freeze:    FORBIDDEN HERE")
    print()

    try:
        studies = load_records(
            STUDIES_PATH
        )

        habilitations = load_records(
            HABILITATIONS_PATH
        )

        audit_a = load_json(
            AUDIT_A_PATH
        )

        audit_b = load_json(
            AUDIT_B_PATH
        )

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if (
        audit_a.get("status")
        !=
        "BELGIUM_FWB_HABILITATION_DUPLICATE_AUDIT_PASS"
    ):
        print(
            "FAIL: V5.210A pass not confirmed."
        )
        return 1

    if (
        audit_b.get("status")
        !=
        "BELGIUM_FWB_OFFERING_IDENTITY_GATE_PASS"
    ):
        print(
            "FAIL: V5.210B pass not confirmed."
        )
        return 1

    if len(studies) != 1089:
        print(
            "FAIL: studies count is not 1089."
        )
        return 1

    if len(habilitations) != 4070:
        print(
            "FAIL: habilitation count is not 4070."
        )
        return 1

    # ========================================================
    # PROGRAMME SOURCE IDENTITY
    # ========================================================

    study_by_code = {}

    for row in studies:
        code = row.get(
            "code_etudes"
        )

        if not code:
            print(
                "FAIL: source study missing code_etudes."
            )
            return 1

        if code in study_by_code:
            print(
                "FAIL: duplicate source code_etudes "
                f"{code!r}"
            )
            return 1

        study_by_code[
            code
        ] = row

    # ========================================================
    # HABILITATION GROUPING
    # ========================================================

    habilitations_by_study = defaultdict(
        list
    )

    for row in habilitations:
        code = row.get(
            "code_etudes"
        )

        if code not in study_by_code:
            print(
                "FAIL: habilitation references "
                f"unknown code_etudes={code!r}"
            )
            return 1

        habilitations_by_study[
            code
        ].append(row)

    # ========================================================
    # PROGRAMME NORMALIZATION
    #
    # No semantic inference.
    # Source values are mapped directly.
    # ========================================================

    programmes = []

    for code, source in sorted(
        study_by_code.items(),
        key=lambda item: str(
            item[0]
        ),
    ):
        offering_count = len(
            habilitations_by_study.get(
                code,
                [],
            )
        )

        programmes.append(
            {
                "programmeId": code,

                "name": source.get(
                    "intitule_des_etudes"
                ),

                # Explicit ARES metadata.
                # No conversion to generic inferred level.
                "cycle": source.get(
                    "cycle"
                ),

                "studyForm": source.get(
                    "forme_d_etudes"
                ),

                "studyType": source.get(
                    "type_d_etudes"
                ),

                "genericDegree": source.get(
                    "grade_generique"
                ),

                "credits": source.get(
                    "nombre_de_credits"
                ),

                "certificationFramework": source.get(
                    "cadre_de_certification"
                ),

                "sector": source.get(
                    "secteur_paysage"
                ),

                "landscapeDomainCode": source.get(
                    "code_domaine_paysage"
                ),

                "citeDomainCode": source.get(
                    "code_domaine_cite"
                ),

                "citeGenericDegreeCode": source.get(
                    "code_grade_generique_cite"
                ),

                "citeDegree": source.get(
                    "grade_cite"
                ),

                "msss": source.get(
                    "msss"
                ),

                "alternatingStudies": source.get(
                    "etudes_en_alternance"
                ),

                "saturnCode": source.get(
                    "code_saturn"
                ),

                "creationAcademicYear": source.get(
                    "annee_academique_de_creation_des_etudes"
                ),

                "lastGraduationAcademicYearFullExercise": (
                    source.get(
                        "annee_academique_de_derniere_diplomation_plein_exercice"
                    )
                ),

                "lastGraduationAcademicYearAdultEducation": (
                    source.get(
                        "annee_academique_de_derniere_diplomation_enseignement_pour_adultes"
                    )
                ),

                # Explicitly unknown unless source provides it.
                "studyLanguage": None,

                "offeringCount": (
                    offering_count
                ),

                "enrichmentStatus": (
                    "RESOLVED"
                    if offering_count > 0
                    else "PENDING_NO_HABILITATION"
                ),

                # Preserve the complete source record.
                "sourceRecord": source,
            }
        )

    # ========================================================
    # OFFERING NORMALIZATION
    #
    # Exactly ONE output offering per source habilitation row.
    # ZERO deduplication.
    # ========================================================

    offerings = []

    source_signatures = []

    for source in habilitations:
        source_signature = (
            signature_from_source(
                source
            )
        )

        source_signatures.append(
            source_signature
        )

        identity_object = {
            field: source.get(
                field
            )
            for field in (
                OFFERING_IDENTITY_FIELDS
            )
        }

        offerings.append(
            {
                "programmeId": source.get(
                    "code_etudes"
                ),

                "sourceHabilitationCode": source.get(
                    "code_habilitation_decretale"
                ),

                # FASE identifier is explicit source metadata.
                "providerId": source.get(
                    "ndeg_fase_etablissement_co_habilite"
                ),

                "providerName": source.get(
                    "nom_de_l_etablissement_co_habilite"
                ),

                "teachingForm": source.get(
                    "forme_d_enseignement"
                ),

                "decretalDistrict": source.get(
                    "arrondissement_decretal"
                ),

                "administrativeDistrictCode": source.get(
                    "code_arrondissement_administratif"
                ),

                "habilitationIndividual": source.get(
                    "habilitation_individuelle"
                ),

                "habilitationConditional": source.get(
                    "habilitation_conditionnelle"
                ),

                "startAcademicYear": source.get(
                    "annee_academique_de_debut_de_l_habilitation"
                ),

                "endAcademicYear": source.get(
                    "annee_academique_de_cloture_de_l_habilitation"
                ),

                # Explicit duplicated programme metadata
                # preserved from habilitation source.
                "sourceProgrammeName": source.get(
                    "intitule_des_etudes"
                ),

                "sourceGenericDegree": source.get(
                    "grade_generique"
                ),

                "sourceStudyType": source.get(
                    "type_d_etudes"
                ),

                "sourceCredits": source.get(
                    "nombre_de_credits"
                ),

                # No language inference.
                "studyLanguage": None,

                # Lossless explicit source identity.
                "sourceOfferingIdentity": (
                    identity_object
                ),

                # Preserve the complete source row.
                "sourceRecord": source,
            }
        )

    # ========================================================
    # NORMALIZED IDENTITY AUDIT
    # ========================================================

    normalized_programme_ids = [
        row.get(
            "programmeId"
        )
        for row in programmes
    ]

    normalized_signatures = [
        signature_from_normalized(
            row
        )
        for row in offerings
    ]

    duplicate_source_offering_signatures = (
        len(source_signatures)
        - len(
            set(
                source_signatures
            )
        )
    )

    duplicate_normalized_offering_signatures = (
        len(normalized_signatures)
        - len(
            set(
                normalized_signatures
            )
        )
    )

    missing_normalized_programme_ids = sum(
        1
        for value
        in normalized_programme_ids
        if not value
    )

    # ========================================================
    # PENDING / CYCLE AUDIT
    # ========================================================

    pending_programmes = [
        row
        for row in programmes
        if (
            row.get(
                "enrichmentStatus"
            )
            ==
            "PENDING_NO_HABILITATION"
        )
    ]

    missing_cycle_programmes = [
        row
        for row in programmes
        if not row.get(
            "cycle"
        )
    ]

    study_languages_populated = (
        sum(
            1
            for row in programmes
            if row.get(
                "studyLanguage"
            )
            is not None
        )
        +
        sum(
            1
            for row in offerings
            if row.get(
                "studyLanguage"
            )
            is not None
        )
    )

    # ========================================================
    # PROVIDER CONSISTENCY
    # ========================================================

    provider_pairs = {
        (
            row.get(
                "providerId"
            ),
            row.get(
                "providerName"
            ),
        )
        for row in offerings
    }

    names_by_provider_id = defaultdict(
        set
    )

    for row in offerings:
        names_by_provider_id[
            row.get(
                "providerId"
            )
        ].add(
            row.get(
                "providerName"
            )
        )

    provider_id_name_conflicts = {
        provider_id: sorted(
            str(name)
            for name in names
        )
        for provider_id, names
        in names_by_provider_id.items()
        if len(names) > 1
    }

    # ========================================================
    # MULTI-PROVIDER HABILITATION AUDIT
    # ========================================================

    providers_by_habilitation = defaultdict(
        set
    )

    for row in offerings:
        providers_by_habilitation[
            row.get(
                "sourceHabilitationCode"
            )
        ].add(
            (
                row.get(
                    "providerId"
                ),
                row.get(
                    "providerName"
                ),
            )
        )

    multi_provider_habilitations = [
        code
        for code, providers
        in providers_by_habilitation.items()
        if len(providers) > 1
    ]

    # ========================================================
    # ARRONDISSEMENT PRESERVATION
    # ========================================================

    source_arrondissement_counts = Counter(
        row.get(
            "arrondissement_decretal"
        )
        for row in habilitations
    )

    normalized_arrondissement_counts = Counter(
        row.get(
            "decretalDistrict"
        )
        for row in offerings
    )

    # ========================================================
    # TEMPORAL NULL PRESERVATION
    # ========================================================

    source_missing_start = sum(
        1
        for row in habilitations
        if not row.get(
            "annee_academique_de_debut_de_l_habilitation"
        )
    )

    normalized_missing_start = sum(
        1
        for row in offerings
        if not row.get(
            "startAcademicYear"
        )
    )

    source_missing_end = sum(
        1
        for row in habilitations
        if not row.get(
            "annee_academique_de_cloture_de_l_habilitation"
        )
    )

    normalized_missing_end = sum(
        1
        for row in offerings
        if not row.get(
            "endAcademicYear"
        )
    )

    # ========================================================
    # QUALITY GATE
    # ========================================================

    checks = {
        "programmes_1089": (
            len(programmes)
            == 1089
        ),

        "programme_ids_unique_1089": (
            len(
                set(
                    normalized_programme_ids
                )
            )
            == 1089
        ),

        "missing_programme_ids_0": (
            missing_normalized_programme_ids
            == 0
        ),

        "offerings_4070": (
            len(offerings)
            == 4070
        ),

        "source_offering_signatures_unique": (
            duplicate_source_offering_signatures
            == 0
        ),

        "normalized_offering_signatures_unique": (
            duplicate_normalized_offering_signatures
            == 0
        ),

        "pending_programmes_23": (
            len(
                pending_programmes
            )
            == 23
        ),

        "missing_cycles_14": (
            len(
                missing_cycle_programmes
            )
            == 14
        ),

        "provider_pairs_123": (
            len(
                provider_pairs
            )
            == 123
        ),

        "provider_id_name_conflicts_0": (
            len(
                provider_id_name_conflicts
            )
            == 0
        ),

        "multi_provider_habilitations_29": (
            len(
                multi_provider_habilitations
            )
            == 29
        ),

        "arrondissement_preserved": (
            source_arrondissement_counts
            ==
            normalized_arrondissement_counts
        ),

        "missing_start_dates_preserved": (
            source_missing_start
            ==
            normalized_missing_start
            == 4
        ),

        "missing_end_dates_preserved": (
            source_missing_end
            ==
            normalized_missing_end
            == 3061
        ),

        "study_languages_populated_0": (
            study_languages_populated
            == 0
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
        "BELGIUM_FWB_ARES_NORMALIZATION_PASS"
        if quality_pass
        else
        "BELGIUM_FWB_ARES_NORMALIZATION_NEEDS_REVIEW"
    )

    # ========================================================
    # OUTPUT
    # ========================================================

    normalized = {
        "version": "V5.211",

        "country": "Belgium",
        "countryCode": "BE",

        "scope": (
            "Federation Wallonie-Bruxelles ONLY"
        ),

        "community": (
            "Federation Wallonie-Bruxelles"
        ),

        "status": (
            "NORMALIZED_BRANCH_NOT_COUNTRY_FROZEN"
        ),

        "source": {
            "authority": "ARES",
            "system": "ARES Open Data",
            "collectionVersion": (
                "V5.209"
            ),
            "normalizationVersion": (
                "V5.211"
            ),
        },

        "programmeIdentity": {
            "field": "code_etudes",
            "sourceExplicit": True,
        },

        "offeringIdentity": {
            "fields": list(
                OFFERING_IDENTITY_FIELDS
            ),
            "sourceExplicitComposite": True,
        },

        "counts": {
            "programmes": len(
                programmes
            ),
            "offerings": len(
                offerings
            ),
            "pendingNoHabilitation": len(
                pending_programmes
            ),
            "missingExplicitCycle": len(
                missing_cycle_programmes
            ),
            "providers": len(
                provider_pairs
            ),
            "multiProviderHabilitations": len(
                multi_provider_habilitations
            ),
        },

        "policy": {
            "offeringDeduplication": False,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "zeroOfferingProgrammesPreserved": True,
            "missingCyclePreserved": True,
            "arrondissementPreserved": True,
            "closedAndOpenHabilitationsPreserved": True,
        },

        "programmes": programmes,
        "offerings": offerings,
    }

    report = {
        "version": "V5.211",
        "country": "Belgium",
        "countryCode": "BE",
        "scope": (
            "Federation Wallonie-Bruxelles ONLY"
        ),

        "status": status,
        "qualityPass": (
            quality_pass
        ),

        "counts": {
            "programmes": len(
                programmes
            ),
            "offerings": len(
                offerings
            ),
            "pendingProgrammes": len(
                pending_programmes
            ),
            "missingCycles": len(
                missing_cycle_programmes
            ),
            "providerPairs": len(
                provider_pairs
            ),
            "multiProviderHabilitations": len(
                multi_provider_habilitations
            ),
        },

        "identity": {
            "programmeField": (
                "code_etudes"
            ),
            "offeringFields": list(
                OFFERING_IDENTITY_FIELDS
            ),
            "duplicateSourceOfferingSignatures": (
                duplicate_source_offering_signatures
            ),
            "duplicateNormalizedOfferingSignatures": (
                duplicate_normalized_offering_signatures
            ),
        },

        "temporalNulls": {
            "sourceMissingStart": (
                source_missing_start
            ),
            "normalizedMissingStart": (
                normalized_missing_start
            ),
            "sourceMissingEnd": (
                source_missing_end
            ),
            "normalizedMissingEnd": (
                normalized_missing_end
            ),
        },

        "checks": checks,
        "failedChecks": (
            failed_checks
        ),

        "policy": {
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "offeringDeduplication": False,
            "programmeInvention": False,
            "belgiumCountryFreezePerformed": False,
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

    if not quality_pass:
        print(
            "NORMALIZATION BLOCKED"
        )

        for key in failed_checks:
            print(
                f"FAIL | {key}"
            )

        REPORT_PATH.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        REPORT_PATH.write_text(
            json.dumps(
                report,
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

        print()
        print(
            f"Status: {status}"
        )
        print(
            f"Report: {REPORT_PATH}"
        )

        return 1

    OUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT_PATH.write_text(
        json.dumps(
            normalized,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    REPORT_PATH.write_text(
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

    print("NORMALIZATION")
    print("-" * 78)
    print(
        f"Programmes: {len(programmes)}"
    )
    print(
        f"Offerings: {len(offerings)}"
    )
    print(
        "Pending no-habilitation programmes: "
        f"{len(pending_programmes)}"
    )
    print(
        "Missing explicit cycle: "
        f"{len(missing_cycle_programmes)}"
    )
    print(
        "Explicit provider pairs: "
        f"{len(provider_pairs)}"
    )
    print(
        "Multi-provider habilitations: "
        f"{len(multi_provider_habilitations)}"
    )

    print()
    print("OFFERING IDENTITY")
    print("-" * 78)
    print(
        "Source signatures: "
        f"{len(source_signatures)}"
    )
    print(
        "Unique source signatures: "
        f"{len(set(source_signatures))}"
    )
    print(
        "Normalized signatures: "
        f"{len(normalized_signatures)}"
    )
    print(
        "Unique normalized signatures: "
        f"{len(set(normalized_signatures))}"
    )
    print(
        "Duplicate normalized offerings: "
        f"{duplicate_normalized_offering_signatures}"
    )

    print()
    print("NULL / INFERENCE SAFETY")
    print("-" * 78)
    print(
        "Programmes missing cycle: "
        f"{len(missing_cycle_programmes)}"
    )
    print(
        "Missing start academic year: "
        f"{normalized_missing_start}"
    )
    print(
        "Missing end academic year: "
        f"{normalized_missing_end}"
    )
    print(
        "Study languages populated: "
        f"{study_languages_populated}"
    )
    print(
        "Study-level inference: NO"
    )
    print(
        "Study-language inference: NO"
    )
    print(
        "Provider inference: NO"
    )

    print()
    print("MULTI-PROVIDER")
    print("-" * 78)
    print(
        "Multi-provider habilitation codes: "
        f"{len(multi_provider_habilitations)}"
    )
    print(
        "Preserved: YES"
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
        f"Normalized: {OUT_PATH}"
    )
    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print(
        "Belgium country freeze: NOT PERFORMED"
    )
    print(
        "Flanders coverage: STILL REQUIRED"
    )
    print(
        "NO frozen country touched."
    )
    print(
        "Supabase: NOT TOUCHED"
    )
    print(
        "App.tsx: NOT TOUCHED"
    )
    print(
        "Matching: NOT TOUCHED"
    )

    return 0


if __name__ == "__main__":
    sys.exit(main())
