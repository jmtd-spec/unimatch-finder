#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

# ============================================================
# V5.218 — BELGIUM FWB FINAL QUALITY GATE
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
# V5.211 =
# BELGIUM_FWB_ARES_NORMALIZATION_PASS
#
# APPROVED COVERAGE POLICY:
# BELGIUM dataset may cover
# Federation Wallonie-Bruxelles ONLY.
#
# IMPORTANT:
# This gate validates ONLY the FWB scope.
# It MUST NOT imply complete Belgian national coverage.
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO normalized modification
# - ZERO programme invention
# - ZERO offering deletion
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

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "belgium-fwb-programmes-v5211.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5218-belgium-fwb-final-quality-gate.json"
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

    return records


def source_offering_signature(row):
    return tuple(
        row.get(field)
        for field in OFFERING_IDENTITY_FIELDS
    )


def normalized_offering_signature(row):
    identity = row.get(
        "sourceOfferingIdentity"
    )

    if not isinstance(
        identity,
        dict,
    ):
        return None

    return tuple(
        identity.get(field)
        for field in OFFERING_IDENTITY_FIELDS
    )


def main():
    print(
        "V5.218 — BELGIUM FWB "
        "FINAL QUALITY GATE"
    )
    print("=" * 78)

    print(f"Studies:       {STUDIES_PATH}")
    print(f"Habilitations: {HABILITATIONS_PATH}")
    print(f"Normalized:    {NORMALIZED_PATH}")
    print()

    print("HARD GATE:")
    print("  network requests:          0")
    print("  source modification:       0")
    print("  normalized modification:   0")
    print("  programme invention:       0")
    print("  offering deletion:         0")
    print("  offering deduplication:    0")
    print("  provider inference:        0")
    print("  study-level inference:     0")
    print("  study-language inference:  0")
    print("  coverage scope:            FWB ONLY")
    print()

    try:
        studies = load_records(
            STUDIES_PATH
        )

        habilitations = load_records(
            HABILITATIONS_PATH
        )

        normalized = load_json(
            NORMALIZED_PATH
        )

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    programmes = normalized.get(
        "programmes"
    )

    offerings = normalized.get(
        "offerings"
    )

    if not isinstance(
        programmes,
        list,
    ):
        print(
            "FAIL: normalized programmes missing."
        )
        return 1

    if not isinstance(
        offerings,
        list,
    ):
        print(
            "FAIL: normalized offerings missing."
        )
        return 1

    # ========================================================
    # SCOPE SAFETY
    # ========================================================

    normalized_scope = normalized.get(
        "scope"
    )

    scope_safe = (
        normalized_scope
        ==
        "Federation Wallonie-Bruxelles ONLY"
    )

    # ========================================================
    # PROGRAMME IDENTITY
    # ========================================================

    raw_study_by_code = {
        row.get(
            "code_etudes"
        ): row
        for row in studies
    }

    normalized_by_id = {
        row.get(
            "programmeId"
        ): row
        for row in programmes
    }

    raw_ids = set(
        raw_study_by_code.keys()
    )

    normalized_ids = set(
        normalized_by_id.keys()
    )

    missing_normalized_ids = (
        raw_ids
        - normalized_ids
    )

    unexpected_normalized_ids = (
        normalized_ids
        - raw_ids
    )

    duplicate_normalized_ids = (
        len(programmes)
        - len(normalized_ids)
    )

    # ========================================================
    # PROGRAMME FIELD INTEGRITY
    # ========================================================

    name_mismatches = []
    cycle_mismatches = []
    credits_mismatches = []
    study_type_mismatches = []

    for code in sorted(
        raw_ids & normalized_ids,
        key=str,
    ):
        source = raw_study_by_code[
            code
        ]

        target = normalized_by_id[
            code
        ]

        if (
            target.get("name")
            != source.get(
                "intitule_des_etudes"
            )
        ):
            name_mismatches.append(
                code
            )

        if (
            target.get("cycle")
            != source.get(
                "cycle"
            )
        ):
            cycle_mismatches.append(
                code
            )

        if (
            target.get("credits")
            != source.get(
                "nombre_de_credits"
            )
        ):
            credits_mismatches.append(
                code
            )

        if (
            target.get("studyType")
            != source.get(
                "type_d_etudes"
            )
        ):
            study_type_mismatches.append(
                code
            )

    # ========================================================
    # OFFERING IDENTITY / LOSSLESSNESS
    # ========================================================

    raw_signatures = [
        source_offering_signature(
            row
        )
        for row in habilitations
    ]

    normalized_signatures = [
        normalized_offering_signature(
            row
        )
        for row in offerings
    ]

    raw_signature_counter = Counter(
        raw_signatures
    )

    normalized_signature_counter = Counter(
        normalized_signatures
    )

    missing_offerings = (
        raw_signature_counter
        - normalized_signature_counter
    )

    unexpected_offerings = (
        normalized_signature_counter
        - raw_signature_counter
    )

    duplicate_normalized_offerings = (
        len(normalized_signatures)
        - len(
            set(
                normalized_signatures
            )
        )
    )

    # ========================================================
    # OFFERING FIELD INTEGRITY
    # ========================================================

    source_by_signature = {
        source_offering_signature(
            row
        ): row
        for row in habilitations
    }

    normalized_by_signature = {
        normalized_offering_signature(
            row
        ): row
        for row in offerings
    }

    provider_mismatches = []
    district_mismatches = []
    start_date_mismatches = []
    end_date_mismatches = []

    for signature in (
        set(
            source_by_signature.keys()
        )
        &
        set(
            normalized_by_signature.keys()
        )
    ):
        source = source_by_signature[
            signature
        ]

        target = normalized_by_signature[
            signature
        ]

        if (
            target.get(
                "providerId"
            )
            != source.get(
                "ndeg_fase_etablissement_co_habilite"
            )
            or
            target.get(
                "providerName"
            )
            != source.get(
                "nom_de_l_etablissement_co_habilite"
            )
        ):
            provider_mismatches.append(
                signature
            )

        if (
            target.get(
                "decretalDistrict"
            )
            != source.get(
                "arrondissement_decretal"
            )
        ):
            district_mismatches.append(
                signature
            )

        if (
            target.get(
                "startAcademicYear"
            )
            != source.get(
                "annee_academique_de_debut_de_l_habilitation"
            )
        ):
            start_date_mismatches.append(
                signature
            )

        if (
            target.get(
                "endAcademicYear"
            )
            != source.get(
                "annee_academique_de_cloture_de_l_habilitation"
            )
        ):
            end_date_mismatches.append(
                signature
            )

    # ========================================================
    # PENDING PROGRAMMES
    # ========================================================

    raw_habilitation_codes = {
        row.get(
            "code_etudes"
        )
        for row in habilitations
    }

    expected_pending = {
        row.get(
            "code_etudes"
        )
        for row in studies
        if row.get(
            "code_etudes"
        )
        not in raw_habilitation_codes
    }

    normalized_pending = {
        row.get(
            "programmeId"
        )
        for row in programmes
        if row.get(
            "enrichmentStatus"
        )
        ==
        "PENDING_NO_HABILITATION"
    }

    pending_mismatch = (
        expected_pending
        != normalized_pending
    )

    pending_with_offering = {
        row.get(
            "programmeId"
        )
        for row in programmes
        if (
            row.get(
                "enrichmentStatus"
            )
            ==
            "PENDING_NO_HABILITATION"
            and row.get(
                "offeringCount"
            )
            != 0
        )
    }

    # ========================================================
    # OFFERING COUNTS PER PROGRAMME
    # ========================================================

    raw_offering_counts = Counter(
        row.get(
            "code_etudes"
        )
        for row in habilitations
    )

    normalized_offering_counts = Counter(
        row.get(
            "programmeId"
        )
        for row in offerings
    )

    offering_count_mismatches = []

    for programme in programmes:
        code = programme.get(
            "programmeId"
        )

        expected = raw_offering_counts.get(
            code,
            0,
        )

        actual = programme.get(
            "offeringCount"
        )

        normalized_count = (
            normalized_offering_counts.get(
                code,
                0,
            )
        )

        if (
            expected != actual
            or expected != normalized_count
        ):
            offering_count_mismatches.append(
                {
                    "programmeId": code,
                    "raw": expected,
                    "programmeOfferingCount": (
                        actual
                    ),
                    "normalizedOfferings": (
                        normalized_count
                    ),
                }
            )

    # ========================================================
    # PROVIDERS
    # ========================================================

    raw_provider_pairs = {
        (
            row.get(
                "ndeg_fase_etablissement_co_habilite"
            ),
            row.get(
                "nom_de_l_etablissement_co_habilite"
            ),
        )
        for row in habilitations
    }

    normalized_provider_pairs = {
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

    provider_pair_sets_equal = (
        raw_provider_pairs
        ==
        normalized_provider_pairs
    )

    # ========================================================
    # MULTI-PROVIDER HABILITATIONS
    # ========================================================

    raw_providers_by_habilitation = defaultdict(
        set
    )

    normalized_providers_by_habilitation = defaultdict(
        set
    )

    for row in habilitations:
        raw_providers_by_habilitation[
            row.get(
                "code_habilitation_decretale"
            )
        ].add(
            (
                row.get(
                    "ndeg_fase_etablissement_co_habilite"
                ),
                row.get(
                    "nom_de_l_etablissement_co_habilite"
                ),
            )
        )

    for row in offerings:
        normalized_providers_by_habilitation[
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

    raw_multi_provider = {
        code
        for code, providers
        in raw_providers_by_habilitation.items()
        if len(providers) > 1
    }

    normalized_multi_provider = {
        code
        for code, providers
        in normalized_providers_by_habilitation.items()
        if len(providers) > 1
    }

    multi_provider_preserved = (
        raw_multi_provider
        ==
        normalized_multi_provider
    )

    # ========================================================
    # NULL / INFERENCE SAFETY
    # ========================================================

    raw_missing_cycle = sum(
        1
        for row in studies
        if not row.get(
            "cycle"
        )
    )

    normalized_missing_cycle = sum(
        1
        for row in programmes
        if not row.get(
            "cycle"
        )
    )

    programme_languages_populated = sum(
        1
        for row in programmes
        if row.get(
            "studyLanguage"
        )
        is not None
    )

    offering_languages_populated = sum(
        1
        for row in offerings
        if row.get(
            "studyLanguage"
        )
        is not None
    )

    study_languages_populated = (
        programme_languages_populated
        +
        offering_languages_populated
    )

    # ========================================================
    # FINAL CHECKS
    # ========================================================

    checks = {
        "scope_fwb_only": (
            scope_safe
        ),

        "raw_studies_1089": (
            len(studies)
            == 1089
        ),

        "normalized_programmes_1089": (
            len(programmes)
            == 1089
        ),

        "same_programme_id_set": (
            len(
                missing_normalized_ids
            )
            == 0
            and len(
                unexpected_normalized_ids
            )
            == 0
        ),

        "duplicate_normalized_programme_ids_0": (
            duplicate_normalized_ids
            == 0
        ),

        "name_mismatches_0": (
            len(
                name_mismatches
            )
            == 0
        ),

        "cycle_mismatches_0": (
            len(
                cycle_mismatches
            )
            == 0
        ),

        "credits_mismatches_0": (
            len(
                credits_mismatches
            )
            == 0
        ),

        "study_type_mismatches_0": (
            len(
                study_type_mismatches
            )
            == 0
        ),

        "raw_habilitations_4070": (
            len(habilitations)
            == 4070
        ),

        "normalized_offerings_4070": (
            len(offerings)
            == 4070
        ),

        "raw_offering_signatures_unique": (
            len(
                set(
                    raw_signatures
                )
            )
            == 4070
        ),

        "normalized_offering_signatures_unique": (
            len(
                set(
                    normalized_signatures
                )
            )
            == 4070
        ),

        "duplicate_normalized_offerings_0": (
            duplicate_normalized_offerings
            == 0
        ),

        "missing_offerings_0": (
            sum(
                missing_offerings.values()
            )
            == 0
        ),

        "unexpected_offerings_0": (
            sum(
                unexpected_offerings.values()
            )
            == 0
        ),

        "provider_mismatches_0": (
            len(
                provider_mismatches
            )
            == 0
        ),

        "district_mismatches_0": (
            len(
                district_mismatches
            )
            == 0
        ),

        "start_date_mismatches_0": (
            len(
                start_date_mismatches
            )
            == 0
        ),

        "end_date_mismatches_0": (
            len(
                end_date_mismatches
            )
            == 0
        ),

        "pending_exactly_23": (
            len(
                normalized_pending
            )
            == 23
        ),

        "pending_matches_source": (
            not pending_mismatch
        ),

        "pending_with_offering_0": (
            len(
                pending_with_offering
            )
            == 0
        ),

        "offering_count_mismatches_0": (
            len(
                offering_count_mismatches
            )
            == 0
        ),

        "provider_pairs_123": (
            len(
                normalized_provider_pairs
            )
            == 123
        ),

        "provider_pairs_preserved": (
            provider_pair_sets_equal
        ),

        "multi_provider_habilitations_29": (
            len(
                normalized_multi_provider
            )
            == 29
        ),

        "multi_provider_preserved": (
            multi_provider_preserved
        ),

        "missing_cycles_14": (
            raw_missing_cycle
            ==
            normalized_missing_cycle
            ==
            14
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
        "BELGIUM_FWB_FINAL_QUALITY_PASS"
        if quality_pass
        else
        "BELGIUM_FWB_FINAL_QUALITY_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.218",

        "country": "Belgium",
        "countryCode": "BE",

        "coverageScope": (
            "Federation Wallonie-Bruxelles ONLY"
        ),

        "nationalCoverageComplete": False,

        "status": status,
        "qualityPass": quality_pass,

        "identity": {
            "rawProgrammes": len(
                studies
            ),
            "normalizedProgrammes": len(
                programmes
            ),
            "missingNormalizedIds": sorted(
                str(value)
                for value
                in missing_normalized_ids
            ),
            "unexpectedNormalizedIds": sorted(
                str(value)
                for value
                in unexpected_normalized_ids
            ),
            "duplicateNormalizedIds": (
                duplicate_normalized_ids
            ),
        },

        "programmeIntegrity": {
            "nameMismatches": (
                name_mismatches
            ),
            "cycleMismatches": (
                cycle_mismatches
            ),
            "creditsMismatches": (
                credits_mismatches
            ),
            "studyTypeMismatches": (
                study_type_mismatches
            ),
        },

        "offeringIntegrity": {
            "rawRows": len(
                habilitations
            ),
            "normalizedRows": len(
                offerings
            ),
            "missingOfferings": (
                sum(
                    missing_offerings.values()
                )
            ),
            "unexpectedOfferings": (
                sum(
                    unexpected_offerings.values()
                )
            ),
            "duplicateNormalizedOfferings": (
                duplicate_normalized_offerings
            ),
            "providerMismatches": len(
                provider_mismatches
            ),
            "districtMismatches": len(
                district_mismatches
            ),
            "startDateMismatches": len(
                start_date_mismatches
            ),
            "endDateMismatches": len(
                end_date_mismatches
            ),
        },

        "pending": {
            "expected": len(
                expected_pending
            ),
            "normalized": len(
                normalized_pending
            ),
            "matchesSource": (
                not pending_mismatch
            ),
        },

        "providers": {
            "rawPairs": len(
                raw_provider_pairs
            ),
            "normalizedPairs": len(
                normalized_provider_pairs
            ),
            "preserved": (
                provider_pair_sets_equal
            ),
        },

        "multiProvider": {
            "rawHabilitations": len(
                raw_multi_provider
            ),
            "normalizedHabilitations": len(
                normalized_multi_provider
            ),
            "preserved": (
                multi_provider_preserved
            ),
        },

        "nullSafety": {
            "rawMissingCycles": (
                raw_missing_cycle
            ),
            "normalizedMissingCycles": (
                normalized_missing_cycle
            ),
            "studyLanguagesPopulated": (
                study_languages_populated
            ),
        },

        "checks": checks,
        "failedChecks": (
            failed_checks
        ),

        "policy": {
            "coverageScope": (
                "Federation Wallonie-Bruxelles ONLY"
            ),
            "nationalCoverageComplete": False,
            "programmeInvention": False,
            "offeringDeduplication": False,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
        },

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "normalizedModified": False,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
        },
    }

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

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print("IDENTITY")
    print("-" * 78)
    print(
        f"Raw studies: {len(studies)}"
    )
    print(
        f"Normalized programmes: {len(programmes)}"
    )
    print(
        f"Missing normalized IDs: {len(missing_normalized_ids)}"
    )
    print(
        f"Unexpected normalized IDs: {len(unexpected_normalized_ids)}"
    )
    print(
        f"Duplicate normalized IDs: {duplicate_normalized_ids}"
    )

    print()
    print("PROGRAMME INTEGRITY")
    print("-" * 78)
    print(
        f"Name mismatches: {len(name_mismatches)}"
    )
    print(
        f"Cycle mismatches: {len(cycle_mismatches)}"
    )
    print(
        f"Credits mismatches: {len(credits_mismatches)}"
    )
    print(
        f"Study-type mismatches: {len(study_type_mismatches)}"
    )

    print()
    print("OFFERING INTEGRITY")
    print("-" * 78)
    print(
        f"Raw habilitations: {len(habilitations)}"
    )
    print(
        f"Normalized offerings: {len(offerings)}"
    )
    print(
        f"Missing offerings: {sum(missing_offerings.values())}"
    )
    print(
        f"Unexpected offerings: {sum(unexpected_offerings.values())}"
    )
    print(
        "Duplicate normalized offerings: "
        f"{duplicate_normalized_offerings}"
    )
    print(
        f"Provider mismatches: {len(provider_mismatches)}"
    )
    print(
        f"District mismatches: {len(district_mismatches)}"
    )
    print(
        f"Start-date mismatches: {len(start_date_mismatches)}"
    )
    print(
        f"End-date mismatches: {len(end_date_mismatches)}"
    )

    print()
    print("PENDING / PROVIDERS")
    print("-" * 78)
    print(
        f"Pending programmes: {len(normalized_pending)}"
    )
    print(
        f"Pending matches source: {not pending_mismatch}"
    )
    print(
        f"Provider pairs: {len(normalized_provider_pairs)}"
    )
    print(
        f"Provider pairs preserved: {provider_pair_sets_equal}"
    )
    print(
        "Multi-provider habilitations: "
        f"{len(normalized_multi_provider)}"
    )
    print(
        f"Multi-provider preserved: {multi_provider_preserved}"
    )

    print()
    print("NULL / INFERENCE SAFETY")
    print("-" * 78)
    print(
        f"Missing cycles raw: {raw_missing_cycle}"
    )
    print(
        f"Missing cycles normalized: {normalized_missing_cycle}"
    )
    print(
        f"Study languages populated: {study_languages_populated}"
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
    print("COVERAGE")
    print("-" * 78)
    print(
        "Country: Belgium"
    )
    print(
        "Coverage scope: Federation Wallonie-Bruxelles ONLY"
    )
    print(
        "National coverage complete: False"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for key, value in checks.items():
        print(
            f"{'PASS' if value else 'FAIL'} | {key}"
        )

    print()
    print(
        f"Failed checks: {len(failed_checks)}"
    )
    print(
        f"Quality pass: {quality_pass}"
    )
    print(
        f"Status: {status}"
    )
    print(
        f"Saved: {REPORT_PATH}"
    )

    print()
    print("NO DATASET MODIFIED.")
    print("NO PROVIDER INFERRED.")
    print("NO STUDY LEVEL INFERRED.")
    print("NO STUDY LANGUAGE INFERRED.")
    print("NO FROZEN COUNTRY TOUCHED.")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
