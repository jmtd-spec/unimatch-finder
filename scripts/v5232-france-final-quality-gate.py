#!/usr/bin/env python3

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path


# ============================================================
# V5.232 — FRANCE FINAL QUALITY GATE
#
# PRECONDITIONS:
#
# V5.228 =
# FRANCE_ONISEP_OFFICIAL_BULK_COLLECTION_PASS
#
# V5.229 =
# FRANCE_ONISEP_REPEATED_AF_AUDIT_PASS
#
# V5.230 =
# FRANCE_ONISEP_PROGRAMME_OFFERING_IDENTITY_GATE_PASS
#
# V5.231 =
# FRANCE_ONISEP_NORMALIZATION_PASS
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalized modification
# - ZERO programme invention
# - ZERO offering deletion
# - ZERO offering deduplication
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO credits inference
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

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "france-programmes-v5231.json"
)

NORMALIZATION_REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5231-france-onisep-normalization-report.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5232-france-final-quality-gate.json"
)


AF_ID = "Action de Formation (AF) identifiant Onisep"

FOR_NAME = "Formation (FOR) libellé"
FOR_ID = "FOR URL et ID Onisep"
FOR_TYPE = "FOR type"
FOR_CERTIFICATE = "FOR nature du certificat"
FOR_REFERENCE = "FOR URL référentiel"
FOR_LEVEL = "FOR niveau de sortie"

ENS_NAME = "Lieu d'enseignement (ENS) libellé"
ENS_ID = "ENS URL et ID Onisep"
ENS_UAI = "ENS code UAI"
ENS_STATUS = "ENS statut"
ENS_ADDRESS = "ENS adresse"
ENS_POSTAL = "ENS code postal"
ENS_CITY = "ENS commune"
ENS_DEPARTMENT = "ENS département"
ENS_ACADEMY = "ENS académie"
ENS_REGION = "ENS région"

AF_DURATION = "AF durée cycle standard"
AF_MODALITY = "AF modalités scolarité"
AF_ELEMENTS = "AF éléments d'enseignement"
AF_COST = "AF coût scolarité"
AF_RECEPTION = "AF modalités accueil"
AF_PAGE = "AF page web"
AF_CREATED = "AF date de création"
AF_MODIFIED = "AF date de modification"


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


def clean(value):
    if value is None:
        return None

    value = str(value).strip()

    if value == "":
        return None

    return value


def slug_id(value, prefix):
    value = clean(value)

    if value is None:
        return None

    match = re.search(
        rf"/slug/({re.escape(prefix)}\.[^/?#]+)",
        value,
        flags=re.I,
    )

    if match:
        return match.group(1)

    return None


def main():
    print(
        "V5.232 — FRANCE FINAL QUALITY GATE"
    )
    print("=" * 78)

    print(f"Staging:    {STAGING_PATH}")
    print(f"Normalized: {NORMALIZED_PATH}")
    print()

    print("HARD GATE:")
    print("  network requests:          0")
    print("  source modification:       0")
    print("  staging modification:      0")
    print("  normalized modification:   0")
    print("  programme invention:       0")
    print("  offering deletion:         0")
    print("  offering deduplication:    0")
    print("  provider inference:        0")
    print("  study-level inference:     0")
    print("  study-language inference:  0")
    print("  credits inference:         0")
    print()

    try:
        staging = load_json(
            STAGING_PATH
        )

        normalized = load_json(
            NORMALIZED_PATH
        )

        normalization_report = load_json(
            NORMALIZATION_REPORT_PATH
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        normalization_report.get("status")
        != "FRANCE_ONISEP_NORMALIZATION_PASS"
    ):
        print(
            "FAIL: V5.231 normalization pass not confirmed."
        )
        return 1

    raw_rows = staging.get(
        "rows"
    )

    programmes = normalized.get(
        "programmes"
    )

    if not isinstance(
        raw_rows,
        list,
    ):
        print(
            "FAIL: staging rows array missing."
        )
        return 1

    if not isinstance(
        programmes,
        list,
    ):
        print(
            "FAIL: normalized programmes array missing."
        )
        return 1

    # ========================================================
    # SOURCE PROGRAMME MAP
    # ========================================================

    source_by_for = defaultdict(
        list
    )

    for row in raw_rows:
        for_url = clean(
            row.get(
                FOR_ID
            )
        )

        source_by_for[
            for_url
        ].append(
            row
        )

    source_programme_ids = set()

    for for_url in source_by_for:
        programme_id = slug_id(
            for_url,
            "FOR",
        )

        if programme_id is None:
            print(
                f"FAIL: invalid FOR source URL: {for_url!r}"
            )
            return 1

        source_programme_ids.add(
            programme_id
        )

    normalized_programme_ids = {
        programme.get(
            "programmeId"
        )
        for programme in programmes
    }

    missing_programme_ids = (
        source_programme_ids
        - normalized_programme_ids
    )

    unexpected_programme_ids = (
        normalized_programme_ids
        - source_programme_ids
    )

    duplicate_programme_ids = {
        value: count
        for value, count in Counter(
            programme.get(
                "programmeId"
            )
            for programme in programmes
        ).items()
        if count > 1
    }

    # ========================================================
    # PROGRAMME FIELD INTEGRITY
    # ========================================================

    programme_name_mismatches = []
    programme_type_mismatches = []
    certificate_mismatches = []
    level_mismatches = []
    reference_mismatches = []

    normalized_by_programme_id = {
        programme[
            "programmeId"
        ]: programme
        for programme in programmes
    }

    for for_url, group in source_by_for.items():
        programme_id = slug_id(
            for_url,
            "FOR",
        )

        programme = normalized_by_programme_id.get(
            programme_id
        )

        if programme is None:
            continue

        source_names = {
            clean(
                row.get(
                    FOR_NAME
                )
            )
            for row in group
        }

        source_types = {
            clean(
                row.get(
                    FOR_TYPE
                )
            )
            for row in group
        }

        source_certificates = {
            clean(
                row.get(
                    FOR_CERTIFICATE
                )
            )
            for row in group
        }

        source_levels = {
            clean(
                row.get(
                    FOR_LEVEL
                )
            )
            for row in group
        }

        source_refs = {
            clean(
                row.get(
                    FOR_REFERENCE
                )
            )
            for row in group
        }

        expected_name = next(
            iter(source_names)
        )

        expected_type = next(
            iter(source_types)
        )

        expected_certificate = next(
            iter(source_certificates)
        )

        expected_level = next(
            iter(source_levels)
        )

        nonnull_refs = {
            value
            for value in source_refs
            if value is not None
        }

        expected_ref = (
            next(
                iter(nonnull_refs)
            )
            if nonnull_refs
            else None
        )

        if (
            programme.get("name")
            != expected_name
        ):
            programme_name_mismatches.append(
                programme_id
            )

        if (
            programme.get("programmeType")
            != expected_type
        ):
            programme_type_mismatches.append(
                programme_id
            )

        if (
            programme.get("certificateNature")
            != expected_certificate
        ):
            certificate_mismatches.append(
                programme_id
            )

        if (
            programme.get("studyLevel")
            != expected_level
        ):
            level_mismatches.append(
                programme_id
            )

        if (
            programme.get("referenceUrl")
            != expected_ref
        ):
            reference_mismatches.append(
                programme_id
            )

    # ========================================================
    # SOURCE OFFERINGS
    # ========================================================

    source_offerings = {}

    for row in raw_rows:
        for_url = clean(
            row.get(
                FOR_ID
            )
        )

        programme_id = slug_id(
            for_url,
            "FOR",
        )

        ens_url = clean(
            row.get(
                ENS_ID
            )
        )

        ens_id = slug_id(
            ens_url,
            "ENS",
        )

        signature = (
            clean(
                row.get(
                    AF_ID
                )
            ),
            programme_id,
            ens_id,
        )

        source_offerings[
            signature
        ] = row

    # ========================================================
    # NORMALIZED OFFERINGS
    # ========================================================

    normalized_offerings = {}

    normalized_offering_count = 0

    duplicate_normalized_offerings = []

    for programme in programmes:
        programme_id = programme[
            "programmeId"
        ]

        for offering in programme.get(
            "offerings",
            []
        ):
            normalized_offering_count += 1

            signature = (
                offering.get(
                    "actionId"
                ),
                programme_id,
                offering.get(
                    "provider",
                    {}
                ).get(
                    "id"
                ),
            )

            if signature in normalized_offerings:
                duplicate_normalized_offerings.append(
                    signature
                )

            normalized_offerings[
                signature
            ] = offering

    missing_offerings = (
        set(
            source_offerings
        )
        - set(
            normalized_offerings
        )
    )

    unexpected_offerings = (
        set(
            normalized_offerings
        )
        - set(
            source_offerings
        )
    )

    # ========================================================
    # OFFERING FIELD INTEGRITY
    # ========================================================

    offering_field_mismatches = []

    for signature, source_row in source_offerings.items():
        offering = normalized_offerings.get(
            signature
        )

        if offering is None:
            continue

        provider = offering.get(
            "provider",
            {}
        )

        expected = {
            "providerName": clean(
                source_row.get(
                    ENS_NAME
                )
            ),

            "uai": clean(
                source_row.get(
                    ENS_UAI
                )
            ),

            "providerUrl": clean(
                source_row.get(
                    ENS_ID
                )
            ),

            "status": clean(
                source_row.get(
                    ENS_STATUS
                )
            ),

            "address": clean(
                source_row.get(
                    ENS_ADDRESS
                )
            ),

            "postalCode": clean(
                source_row.get(
                    ENS_POSTAL
                )
            ),

            "city": clean(
                source_row.get(
                    ENS_CITY
                )
            ),

            "department": clean(
                source_row.get(
                    ENS_DEPARTMENT
                )
            ),

            "academy": clean(
                source_row.get(
                    ENS_ACADEMY
                )
            ),

            "region": clean(
                source_row.get(
                    ENS_REGION
                )
            ),

            "duration": clean(
                source_row.get(
                    AF_DURATION
                )
            ),

            "modality": clean(
                source_row.get(
                    AF_MODALITY
                )
            ),

            "elements": clean(
                source_row.get(
                    AF_ELEMENTS
                )
            ),

            "cost": clean(
                source_row.get(
                    AF_COST
                )
            ),

            "reception": clean(
                source_row.get(
                    AF_RECEPTION
                )
            ),

            "page": clean(
                source_row.get(
                    AF_PAGE
                )
            ),

            "created": clean(
                source_row.get(
                    AF_CREATED
                )
            ),

            "modified": clean(
                source_row.get(
                    AF_MODIFIED
                )
            ),
        }

        actual = {
            "providerName": provider.get(
                "name"
            ),
            "uai": provider.get(
                "uai"
            ),
            "providerUrl": provider.get(
                "sourceUrl"
            ),
            "status": provider.get(
                "status"
            ),
            "address": provider.get(
                "address"
            ),
            "postalCode": provider.get(
                "postalCode"
            ),
            "city": provider.get(
                "city"
            ),
            "department": provider.get(
                "department"
            ),
            "academy": provider.get(
                "academy"
            ),
            "region": provider.get(
                "region"
            ),
            "duration": offering.get(
                "duration"
            ),
            "modality": offering.get(
                "studyModality"
            ),
            "elements": offering.get(
                "teachingElements"
            ),
            "cost": offering.get(
                "tuitionCost"
            ),
            "reception": offering.get(
                "receptionModalities"
            ),
            "page": offering.get(
                "webPage"
            ),
            "created": offering.get(
                "sourceCreatedAt"
            ),
            "modified": offering.get(
                "sourceModifiedAt"
            ),
        }

        if actual != expected:
            offering_field_mismatches.append(
                {
                    "signature": (
                        signature
                    ),
                    "expected": (
                        expected
                    ),
                    "actual": (
                        actual
                    ),
                }
            )

    # ========================================================
    # MULTI-STRUCTURE PRESERVATION
    # ========================================================

    source_multi_provider = 0
    source_multi_action = 0

    for for_url, group in source_by_for.items():
        ens_ids = {
            slug_id(
                row.get(
                    ENS_ID
                ),
                "ENS",
            )
            for row in group
        }

        af_ids = {
            clean(
                row.get(
                    AF_ID
                )
            )
            for row in group
        }

        if len(
            ens_ids
        ) > 1:
            source_multi_provider += 1

        if len(
            af_ids
        ) > 1:
            source_multi_action += 1

    normalized_multi_provider = 0
    normalized_multi_action = 0

    for programme in programmes:
        provider_ids = {
            offering.get(
                "provider",
                {}
            ).get(
                "id"
            )
            for offering in programme.get(
                "offerings",
                []
            )
        }

        action_ids = {
            offering.get(
                "actionId"
            )
            for offering in programme.get(
                "offerings",
                []
            )
        }

        if len(
            provider_ids
        ) > 1:
            normalized_multi_provider += 1

        if len(
            action_ids
        ) > 1:
            normalized_multi_action += 1

    # ========================================================
    # NULL / INFERENCE SAFETY
    # ========================================================

    programme_languages_populated = sum(
        1
        for programme in programmes
        if programme.get(
            "studyLanguage"
        ) is not None
    )

    programme_credits_populated = sum(
        1
        for programme in programmes
        if programme.get(
            "credits"
        ) is not None
    )

    offering_languages_populated = 0
    offering_credits_populated = 0

    for programme in programmes:
        for offering in programme.get(
            "offerings",
            []
        ):
            if offering.get(
                "studyLanguage"
            ) is not None:
                offering_languages_populated += 1

            if offering.get(
                "credits"
            ) is not None:
                offering_credits_populated += 1

    # ========================================================
    # FINAL CHECKS
    # ========================================================

    checks = {
        "raw_rows_28580": (
            len(raw_rows)
            == 28580
        ),

        "normalized_programmes_3980": (
            len(programmes)
            == 3980
        ),

        "same_programme_id_set": (
            source_programme_ids
            ==
            normalized_programme_ids
        ),

        "missing_programme_ids_0": (
            len(
                missing_programme_ids
            )
            == 0
        ),

        "unexpected_programme_ids_0": (
            len(
                unexpected_programme_ids
            )
            == 0
        ),

        "duplicate_programme_ids_0": (
            len(
                duplicate_programme_ids
            )
            == 0
        ),

        "programme_name_mismatches_0": (
            len(
                programme_name_mismatches
            )
            == 0
        ),

        "programme_type_mismatches_0": (
            len(
                programme_type_mismatches
            )
            == 0
        ),

        "certificate_mismatches_0": (
            len(
                certificate_mismatches
            )
            == 0
        ),

        "level_mismatches_0": (
            len(
                level_mismatches
            )
            == 0
        ),

        "reference_mismatches_0": (
            len(
                reference_mismatches
            )
            == 0
        ),

        "source_offerings_28580": (
            len(
                source_offerings
            )
            == 28580
        ),

        "normalized_offerings_28580": (
            normalized_offering_count
            == 28580
        ),

        "duplicate_normalized_offerings_0": (
            len(
                duplicate_normalized_offerings
            )
            == 0
        ),

        "missing_offerings_0": (
            len(
                missing_offerings
            )
            == 0
        ),

        "unexpected_offerings_0": (
            len(
                unexpected_offerings
            )
            == 0
        ),

        "offering_field_mismatches_0": (
            len(
                offering_field_mismatches
            )
            == 0
        ),

        "multi_provider_programmes_1833": (
            source_multi_provider
            == 1833
            and normalized_multi_provider
            == 1833
        ),

        "multi_action_programmes_1793": (
            source_multi_action
            == 1793
            and normalized_multi_action
            == 1793
        ),

        "programme_languages_populated_0": (
            programme_languages_populated
            == 0
        ),

        "programme_credits_populated_0": (
            programme_credits_populated
            == 0
        ),

        "offering_languages_populated_0": (
            offering_languages_populated
            == 0
        ),

        "offering_credits_populated_0": (
            offering_credits_populated
            == 0
        ),
    }

    failed_checks = [
        key
        for key, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(
            failed_checks
        )
        == 0
    )

    status = (
        "FRANCE_FINAL_QUALITY_PASS"
        if quality_pass
        else
        "FRANCE_FINAL_QUALITY_FAILED"
    )

    report = {
        "version": "V5.232",

        "country": "France",
        "countryCode": "FR",

        "identity": {
            "rawRows": len(
                raw_rows
            ),
            "programmes": len(
                programmes
            ),
            "missingProgrammeIds": len(
                missing_programme_ids
            ),
            "unexpectedProgrammeIds": len(
                unexpected_programme_ids
            ),
            "duplicateProgrammeIds": len(
                duplicate_programme_ids
            ),
        },

        "programmeIntegrity": {
            "nameMismatches": len(
                programme_name_mismatches
            ),
            "typeMismatches": len(
                programme_type_mismatches
            ),
            "certificateMismatches": len(
                certificate_mismatches
            ),
            "levelMismatches": len(
                level_mismatches
            ),
            "referenceMismatches": len(
                reference_mismatches
            ),
        },

        "offeringIntegrity": {
            "sourceOfferings": len(
                source_offerings
            ),
            "normalizedOfferings": (
                normalized_offering_count
            ),
            "duplicateNormalizedOfferings": len(
                duplicate_normalized_offerings
            ),
            "missingOfferings": len(
                missing_offerings
            ),
            "unexpectedOfferings": len(
                unexpected_offerings
            ),
            "fieldMismatches": len(
                offering_field_mismatches
            ),
        },

        "structure": {
            "sourceMultiProviderProgrammes": (
                source_multi_provider
            ),
            "normalizedMultiProviderProgrammes": (
                normalized_multi_provider
            ),
            "sourceMultiActionProgrammes": (
                source_multi_action
            ),
            "normalizedMultiActionProgrammes": (
                normalized_multi_action
            ),
        },

        "nullSafety": {
            "programmeLanguagesPopulated": (
                programme_languages_populated
            ),
            "programmeCreditsPopulated": (
                programme_credits_populated
            ),
            "offeringLanguagesPopulated": (
                offering_languages_populated
            ),
            "offeringCreditsPopulated": (
                offering_credits_populated
            ),
        },

        "checks": checks,
        "failedChecks": (
            failed_checks
        ),
        "qualityPass": (
            quality_pass
        ),
        "status": status,

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "stagingModified": False,
            "normalizedModified": False,
            "programmeInvention": 0,
            "offeringDeletion": 0,
            "offeringDeduplication": 0,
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
    # TERMINAL
    # ========================================================

    print("IDENTITY")
    print("-" * 78)

    print(
        f"Raw rows: {len(raw_rows)}"
    )
    print(
        f"Normalized programmes: {len(programmes)}"
    )
    print(
        "Missing programme IDs: "
        f"{len(missing_programme_ids)}"
    )
    print(
        "Unexpected programme IDs: "
        f"{len(unexpected_programme_ids)}"
    )
    print(
        "Duplicate programme IDs: "
        f"{len(duplicate_programme_ids)}"
    )

    print()
    print("PROGRAMME INTEGRITY")
    print("-" * 78)

    print(
        "Name mismatches: "
        f"{len(programme_name_mismatches)}"
    )
    print(
        "Type mismatches: "
        f"{len(programme_type_mismatches)}"
    )
    print(
        "Certificate mismatches: "
        f"{len(certificate_mismatches)}"
    )
    print(
        "Level mismatches: "
        f"{len(level_mismatches)}"
    )
    print(
        "Reference mismatches: "
        f"{len(reference_mismatches)}"
    )

    print()
    print("OFFERING INTEGRITY")
    print("-" * 78)

    print(
        f"Source offerings: {len(source_offerings)}"
    )
    print(
        f"Normalized offerings: {normalized_offering_count}"
    )
    print(
        "Duplicate normalized offerings: "
        f"{len(duplicate_normalized_offerings)}"
    )
    print(
        f"Missing offerings: {len(missing_offerings)}"
    )
    print(
        f"Unexpected offerings: {len(unexpected_offerings)}"
    )
    print(
        "Offering field mismatches: "
        f"{len(offering_field_mismatches)}"
    )

    print()
    print("MULTI-STRUCTURE")
    print("-" * 78)

    print(
        "Multi-provider programmes: "
        f"raw={source_multi_provider} | "
        f"normalized={normalized_multi_provider}"
    )
    print(
        "Multi-action programmes: "
        f"raw={source_multi_action} | "
        f"normalized={normalized_multi_action}"
    )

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
        "Offering study languages populated: "
        f"{offering_languages_populated}"
    )
    print(
        "Offering credits populated: "
        f"{offering_credits_populated}"
    )
    print(
        "Provider inference: NO"
    )
    print(
        "Study-level inference: NO"
    )
    print(
        "Study-language inference: NO"
    )
    print(
        "Credits inference: NO"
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
        f"Quality pass: {quality_pass}"
    )
    print(
        f"Status: {status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO DATASET MODIFIED.")
    print("NO PROGRAMME INVENTED.")
    print("NO OFFERING DELETED.")
    print("NO OFFERING DEDUPLICATED.")
    print("NO PROVIDER INFERRED.")
    print("NO STUDY LEVEL INFERRED.")
    print("NO STUDY LANGUAGE INFERRED.")
    print("NO CREDITS INFERRED.")
    print("NO FROZEN COUNTRY TOUCHED.")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
