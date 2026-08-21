#!/usr/bin/env python3

import json
import sys
from pathlib import Path


# ============================================================
# V5.243 — GERMANY FINAL QUALITY GATE
#
# INPUTS:
# - corrected staging V5.240A
# - normalized V5.242
# - normalization report V5.242
#
# PURPOSE:
# Final lossless comparison before match-ready / freeze.
#
# HARD GATES:
# - ZERO network
# - ZERO dataset modification
# - ZERO programme invention
# - ZERO programme deletion
# - ZERO programme merge
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO credits inference
# - frozen countries untouched
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================


STAGING_PATH = Path(
    "scripts/data/v5-staging/"
    "germany-hrk-programmes-v5240a.json"
)

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "germany-programmes-v5242.json"
)

NORMALIZATION_REPORT = Path(
    "scripts/data/v5-discovery/"
    "v5242-germany-hrk-normalization-report.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5243-germany-final-quality-gate.json"
)

EXPECTED_PROGRAMMES = 22686
EXPECTED_OFFERINGS = 22686
EXPECTED_PROVIDERS = 424


def load_json(path):
    if not path.exists():
        raise RuntimeError(
            f"missing required file: {path}"
        )

    return json.loads(
        path.read_text(encoding="utf-8")
    )


def main():
    print("V5.243 — GERMANY FINAL QUALITY GATE")
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:          0")
    print("  dataset modification:      0")
    print("  programme invention:       0")
    print("  programme deletion:        0")
    print("  programme merge:           0")
    print("  provider inference:        0")
    print("  study-level inference:     0")
    print("  study-language inference:  0")
    print("  credits inference:         0")
    print()

    try:
        staging = load_json(STAGING_PATH)
        normalized = load_json(NORMALIZED_PATH)
        norm_report = load_json(NORMALIZATION_REPORT)

    except Exception as exc:
        print(f"FAIL: {type(exc).__name__}: {exc}")
        return 1

    if (
        norm_report.get("status")
        != "GERMANY_HRK_NORMALIZATION_PASS"
    ):
        print("FAIL: V5.242 normalization pass not confirmed.")
        return 1

    source_rows = staging.get("rows")
    programmes = normalized.get("programmes")

    if not isinstance(source_rows, list):
        print("FAIL: staging rows missing.")
        return 1

    if not isinstance(programmes, list):
        print("FAIL: normalized programmes missing.")
        return 1

    # ========================================================
    # IDENTITY
    # ========================================================

    source_by_id = {
        row["detailUrl"]: row
        for row in source_rows
    }

    normalized_by_id = {
        programme["programmeId"]: programme
        for programme in programmes
    }

    source_ids = set(source_by_id)
    normalized_ids = set(normalized_by_id)

    missing_programme_ids = sorted(
        source_ids - normalized_ids
    )

    unexpected_programme_ids = sorted(
        normalized_ids - source_ids
    )

    duplicate_programme_ids = (
        len(programmes)
        - len(normalized_ids)
    )

    # ========================================================
    # PROGRAMME FIELD INTEGRITY
    # ========================================================

    name_mismatches = []
    provider_mismatches = []
    location_mismatches = []
    degree_mismatches = []
    study_type_mismatches = []
    study_form_mismatches = []
    detail_url_mismatches = []

    for programme_id in (
        source_ids & normalized_ids
    ):
        source = source_by_id[programme_id]
        programme = normalized_by_id[programme_id]

        if (
            programme.get("name")
            != source.get("programmeTitle")
        ):
            name_mismatches.append(programme_id)

        provider = programme.get("provider") or {}

        if (
            provider.get("name")
            != source.get("institutionName")
        ):
            provider_mismatches.append(programme_id)

        location = programme.get("location") or {}

        if (
            location.get("name")
            != source.get("studyLocation")
        ):
            location_mismatches.append(programme_id)

        if (
            programme.get("degree")
            != source.get("degree")
        ):
            degree_mismatches.append(programme_id)

        if (
            programme.get("studyType")
            != source.get("studyType")
        ):
            study_type_mismatches.append(programme_id)

        if (
            programme.get("studyForm")
            != source.get("studyForm")
        ):
            study_form_mismatches.append(programme_id)

        source_meta = programme.get("source") or {}

        if (
            source_meta.get("detailUrl")
            != source.get("detailUrl")
        ):
            detail_url_mismatches.append(programme_id)

    # ========================================================
    # OFFERING INTEGRITY
    # ========================================================

    offerings = []

    for programme in programmes:
        programme_offerings = programme.get(
            "offerings"
        )

        if isinstance(programme_offerings, list):
            for offering in programme_offerings:
                offerings.append(
                    (
                        programme["programmeId"],
                        offering,
                    )
                )

    offering_ids = [
        offering.get("offeringId")
        for _, offering in offerings
    ]

    unique_offering_ids = set(offering_ids)

    duplicate_offering_ids = (
        len(offering_ids)
        - len(unique_offering_ids)
    )

    missing_offering_ids = sorted(
        source_ids - unique_offering_ids
    )

    unexpected_offering_ids = sorted(
        unique_offering_ids - source_ids
    )

    offering_field_mismatches = []

    for programme_id, offering in offerings:
        if programme_id not in source_by_id:
            continue

        source = source_by_id[programme_id]

        provider = offering.get("provider") or {}
        location = offering.get("location") or {}
        source_meta = offering.get("source") or {}

        mismatch = (
            offering.get("offeringId")
            != source.get("detailUrl")
            or provider.get("name")
            != source.get("institutionName")
            or location.get("name")
            != source.get("studyLocation")
            or offering.get("degree")
            != source.get("degree")
            or offering.get("studyType")
            != source.get("studyType")
            or offering.get("studyForm")
            != source.get("studyForm")
            or source_meta.get("detailUrl")
            != source.get("detailUrl")
        )

        if mismatch:
            offering_field_mismatches.append(
                programme_id
            )

    # ========================================================
    # PROVIDER STRUCTURE
    # ========================================================

    source_providers = {
        row.get("institutionName")
        for row in source_rows
    }

    normalized_providers = {
        (programme.get("provider") or {}).get("name")
        for programme in programmes
    }

    # ========================================================
    # NULL / INFERENCE SAFETY
    # ========================================================

    programme_languages_populated = sum(
        1
        for p in programmes
        if p.get("studyLanguage") is not None
    )

    programme_credits_populated = sum(
        1
        for p in programmes
        if p.get("credits") is not None
    )

    programme_levels_populated = sum(
        1
        for p in programmes
        if p.get("studyLevel") is not None
    )

    offering_languages_populated = sum(
        1
        for _, o in offerings
        if o.get("studyLanguage") is not None
    )

    offering_credits_populated = sum(
        1
        for _, o in offerings
        if o.get("credits") is not None
    )

    offering_levels_populated = sum(
        1
        for _, o in offerings
        if o.get("studyLevel") is not None
    )

    provider_ids_populated = sum(
        1
        for p in programmes
        if (p.get("provider") or {}).get("providerId")
        is not None
    )

    # ========================================================
    # FINAL CHECKS
    # ========================================================

    checks = {
        "source_rows_22686":
            len(source_rows) == EXPECTED_PROGRAMMES,

        "normalized_programmes_22686":
            len(programmes) == EXPECTED_PROGRAMMES,

        "same_programme_id_set":
            source_ids == normalized_ids,

        "missing_programme_ids_0":
            len(missing_programme_ids) == 0,

        "unexpected_programme_ids_0":
            len(unexpected_programme_ids) == 0,

        "duplicate_programme_ids_0":
            duplicate_programme_ids == 0,

        "name_mismatches_0":
            len(name_mismatches) == 0,

        "provider_mismatches_0":
            len(provider_mismatches) == 0,

        "location_mismatches_0":
            len(location_mismatches) == 0,

        "degree_mismatches_0":
            len(degree_mismatches) == 0,

        "study_type_mismatches_0":
            len(study_type_mismatches) == 0,

        "study_form_mismatches_0":
            len(study_form_mismatches) == 0,

        "detail_url_mismatches_0":
            len(detail_url_mismatches) == 0,

        "offerings_22686":
            len(offerings) == EXPECTED_OFFERINGS,

        "unique_offering_ids_22686":
            len(unique_offering_ids)
            == EXPECTED_OFFERINGS,

        "duplicate_offering_ids_0":
            duplicate_offering_ids == 0,

        "missing_offerings_0":
            len(missing_offering_ids) == 0,

        "unexpected_offerings_0":
            len(unexpected_offering_ids) == 0,

        "offering_field_mismatches_0":
            len(offering_field_mismatches) == 0,

        "source_providers_424":
            len(source_providers) == EXPECTED_PROVIDERS,

        "normalized_providers_424":
            len(normalized_providers) == EXPECTED_PROVIDERS,

        "same_provider_name_set":
            source_providers == normalized_providers,

        "provider_ids_populated_0":
            provider_ids_populated == 0,

        "programme_languages_populated_0":
            programme_languages_populated == 0,

        "programme_credits_populated_0":
            programme_credits_populated == 0,

        "programme_levels_populated_0":
            programme_levels_populated == 0,

        "offering_languages_populated_0":
            offering_languages_populated == 0,

        "offering_credits_populated_0":
            offering_credits_populated == 0,

        "offering_levels_populated_0":
            offering_levels_populated == 0,
    }

    failed = [
        name
        for name, passed in checks.items()
        if not passed
    ]

    quality_pass = len(failed) == 0

    status = (
        "GERMANY_FINAL_QUALITY_PASS"
        if quality_pass
        else "GERMANY_FINAL_QUALITY_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.243",
        "country": "Germany",
        "countryCode": "DE",

        "identity": {
            "sourceRows": len(source_rows),
            "normalizedProgrammes": len(programmes),
            "missingProgrammeIds":
                len(missing_programme_ids),
            "unexpectedProgrammeIds":
                len(unexpected_programme_ids),
            "duplicateProgrammeIds":
                duplicate_programme_ids,
        },

        "programmeIntegrity": {
            "nameMismatches":
                len(name_mismatches),
            "providerMismatches":
                len(provider_mismatches),
            "locationMismatches":
                len(location_mismatches),
            "degreeMismatches":
                len(degree_mismatches),
            "studyTypeMismatches":
                len(study_type_mismatches),
            "studyFormMismatches":
                len(study_form_mismatches),
            "detailUrlMismatches":
                len(detail_url_mismatches),
        },

        "offeringIntegrity": {
            "sourceOfferings":
                len(source_rows),
            "normalizedOfferings":
                len(offerings),
            "uniqueOfferingIds":
                len(unique_offering_ids),
            "duplicateOfferingIds":
                duplicate_offering_ids,
            "missingOfferings":
                len(missing_offering_ids),
            "unexpectedOfferings":
                len(unexpected_offering_ids),
            "fieldMismatches":
                len(offering_field_mismatches),
        },

        "providers": {
            "source":
                len(source_providers),
            "normalized":
                len(normalized_providers),
            "providerIdsPopulated":
                provider_ids_populated,
        },

        "nullSafety": {
            "programmeLanguagesPopulated":
                programme_languages_populated,
            "programmeCreditsPopulated":
                programme_credits_populated,
            "programmeLevelsPopulated":
                programme_levels_populated,
            "offeringLanguagesPopulated":
                offering_languages_populated,
            "offeringCreditsPopulated":
                offering_credits_populated,
            "offeringLevelsPopulated":
                offering_levels_populated,
        },

        "checks": checks,
        "failedChecks": failed,
        "qualityPass": quality_pass,
        "status": status,

        "constraints": {
            "networkRequests": 0,
            "datasetModified": False,
            "programmeInvention": 0,
            "programmeDeletion": 0,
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
        ) + "\n",
        encoding="utf-8",
    )

    print("IDENTITY")
    print("-" * 78)
    print(f"Source rows: {len(source_rows)}")
    print(f"Normalized programmes: {len(programmes)}")
    print(f"Missing programme IDs: {len(missing_programme_ids)}")
    print(f"Unexpected programme IDs: {len(unexpected_programme_ids)}")
    print(f"Duplicate programme IDs: {duplicate_programme_ids}")

    print()
    print("PROGRAMME INTEGRITY")
    print("-" * 78)
    print(f"Name mismatches: {len(name_mismatches)}")
    print(f"Provider mismatches: {len(provider_mismatches)}")
    print(f"Location mismatches: {len(location_mismatches)}")
    print(f"Degree mismatches: {len(degree_mismatches)}")
    print(f"Study type mismatches: {len(study_type_mismatches)}")
    print(f"Study form mismatches: {len(study_form_mismatches)}")
    print(f"Detail URL mismatches: {len(detail_url_mismatches)}")

    print()
    print("OFFERING INTEGRITY")
    print("-" * 78)
    print(f"Source offerings: {len(source_rows)}")
    print(f"Normalized offerings: {len(offerings)}")
    print(f"Unique offering IDs: {len(unique_offering_ids)}")
    print(f"Duplicate offering IDs: {duplicate_offering_ids}")
    print(f"Missing offerings: {len(missing_offering_ids)}")
    print(f"Unexpected offerings: {len(unexpected_offering_ids)}")
    print(f"Offering field mismatches: {len(offering_field_mismatches)}")

    print()
    print("PROVIDER INTEGRITY")
    print("-" * 78)
    print(f"Source providers: {len(source_providers)}")
    print(f"Normalized providers: {len(normalized_providers)}")
    print(f"Provider IDs populated: {provider_ids_populated}")

    print()
    print("NULL / INFERENCE SAFETY")
    print("-" * 78)
    print(
        "Programme study languages populated: "
        f"{programme_languages_populated}"
    )
    print(
        "Programme credits populated: "
        f"{programme_credits_populated}"
    )
    print(
        "Programme inferred levels populated: "
        f"{programme_levels_populated}"
    )
    print(
        "Offering study languages populated: "
        f"{offering_languages_populated}"
    )
    print(
        "Offering credits populated: "
        f"{offering_credits_populated}"
    )
    print(
        "Offering inferred levels populated: "
        f"{offering_levels_populated}"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f"{'PASS' if passed else 'FAIL'} | {name}"
        )

    print()
    print(f"Failed checks: {len(failed)}")
    print(f"Quality pass: {quality_pass}")
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO DATASET MODIFIED.")
    print("NO PROGRAMME INVENTED.")
    print("NO PROGRAMME DELETED.")
    print("NO PROGRAMME MERGED.")
    print("NO PROVIDER INFERRED.")
    print("NO STUDY LEVEL INFERRED.")
    print("NO STUDY LANGUAGE INFERRED.")
    print("NO CREDITS INFERRED.")
    print("NO FROZEN COUNTRY TOUCHED.")
    print("Supabase: NOT TOUCHED")
    print("App.tsx: NOT TOUCHED")
    print("Matching: NOT TOUCHED")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
