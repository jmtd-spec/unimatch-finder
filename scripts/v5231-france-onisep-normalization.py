#!/usr/bin/env python3

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path


# ============================================================
# V5.231 — FRANCE ONISEP NORMALIZATION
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
# NORMALIZATION POLICY:
#
# programme identity:
#   explicit FOR identity
#
# offering identity:
#   explicit AF + FOR + ENS
#
# provider identity:
#   explicit ENS identity
#
# UAI:
#   explicit provider metadata only
#
# IMPORTANT:
# - 3,980 programmes expected
# - 28,580 offerings expected
# - repeated AF IDs are legitimate multi-provider/location
# - all 28,580 source offerings MUST be preserved
# - no offering deduplication
# - no provider inference
# - no level inference
# - no language inference
# - no credits inference
#
# HARD GATES:
# - ZERO network
# - ZERO raw modification
# - ZERO staging modification
# - ZERO row deletion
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
#
# OUTPUT:
# scripts/data/v5-normalized/
# france-programmes-v5231.json
#
# REPORT:
# scripts/data/v5-discovery/
# v5231-france-onisep-normalization-report.json
# ============================================================


STAGING_PATH = Path(
    "scripts/data/v5-staging/"
    "france-onisep-programmes-v5228.json"
)

IDENTITY_GATE_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5230-france-onisep-programme-offering-identity-gate.json"
)

NORMALIZED_PATH = Path(
    "scripts/data/v5-normalized/"
    "france-programmes-v5231.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5231-france-onisep-normalization-report.json"
)


AF_ID = "Action de Formation (AF) identifiant Onisep"

FOR_NAME = "Formation (FOR) libellé"
FOR_ID = "FOR URL et ID Onisep"
FOR_DOMAIN = "FOR indexation domaine web Onisep"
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
ENS_LAT = "ENS latitude"
ENS_LON = "ENS longitude"
ENS_PHONE = "ENS n° téléphone"
ENS_SITE = "ENS site web"
ENS_HOUSING = "ENS hébergement"
ENS_ACCESSIBILITY = "ENS accessibilité"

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


def unique_non_null(values):
    result = []

    seen = set()

    for value in values:
        value = clean(value)

        if value is None:
            continue

        if value in seen:
            continue

        seen.add(value)
        result.append(value)

    return result


def main():
    print(
        "V5.231 — FRANCE ONISEP NORMALIZATION"
    )
    print("=" * 78)

    print(f"Input: {STAGING_PATH}")
    print()

    print("NORMALIZATION RULES:")
    print("  programme identity:       explicit FOR")
    print("  programmes expected:      3980")
    print("  offering identity:        AF + FOR + ENS")
    print("  offerings expected:       28580")
    print("  provider identity:        explicit ENS")
    print("  UAI role:                 provider metadata")
    print("  offering deduplication:   FORBIDDEN")
    print("  provider inference:       FORBIDDEN")
    print("  study-level inference:    FORBIDDEN")
    print("  study-language inference: FORBIDDEN")
    print("  credits inference:        FORBIDDEN")
    print("  France freeze:            FORBIDDEN HERE")
    print()

    try:
        staging = load_json(
            STAGING_PATH
        )

        identity_gate = load_json(
            IDENTITY_GATE_PATH
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        identity_gate.get("status")
        !=
        "FRANCE_ONISEP_PROGRAMME_OFFERING_IDENTITY_GATE_PASS"
    ):
        print(
            "FAIL: V5.230 identity gate pass not confirmed."
        )
        return 1

    rows = staging.get(
        "rows"
    )

    if not isinstance(
        rows,
        list,
    ):
        print(
            "FAIL: staging rows array missing."
        )
        return 1

    # ========================================================
    # GROUP SOURCE ROWS BY FOR
    # ========================================================

    by_for = defaultdict(
        list
    )

    for row in rows:
        for_url = clean(
            row.get(
                FOR_ID
            )
        )

        by_for[
            for_url
        ].append(
            row
        )

    programmes = []

    normalized_offering_signatures = []

    provider_pairs = set()

    for for_url, group in sorted(
        by_for.items()
    ):
        programme_id = slug_id(
            for_url,
            "FOR",
        )

        if programme_id is None:
            print(
                f"FAIL: unable to parse FOR identity: {for_url!r}"
            )
            return 1

        names = unique_non_null(
            row.get(
                FOR_NAME
            )
            for row in group
        )

        types = unique_non_null(
            row.get(
                FOR_TYPE
            )
            for row in group
        )

        certificates = unique_non_null(
            row.get(
                FOR_CERTIFICATE
            )
            for row in group
        )

        levels = unique_non_null(
            row.get(
                FOR_LEVEL
            )
            for row in group
        )

        reference_urls = unique_non_null(
            row.get(
                FOR_REFERENCE
            )
            for row in group
        )

        domains = unique_non_null(
            row.get(
                FOR_DOMAIN
            )
            for row in group
        )

        # V5.230 proved these are conflict-free.
        if len(names) != 1:
            print(
                f"FAIL: unexpected programme name count "
                f"for {programme_id}: {len(names)}"
            )
            return 1

        if len(types) != 1:
            print(
                f"FAIL: unexpected programme type count "
                f"for {programme_id}: {len(types)}"
            )
            return 1

        if len(certificates) != 1:
            print(
                f"FAIL: unexpected certificate count "
                f"for {programme_id}: {len(certificates)}"
            )
            return 1

        if len(levels) != 1:
            print(
                f"FAIL: unexpected level count "
                f"for {programme_id}: {len(levels)}"
            )
            return 1

        offerings = []

        for row in group:
            af_id = clean(
                row.get(
                    AF_ID
                )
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

            if af_id is None:
                print(
                    f"FAIL: missing AF identity in {programme_id}"
                )
                return 1

            if ens_id is None:
                print(
                    f"FAIL: invalid ENS identity in {programme_id}"
                )
                return 1

            signature = (
                af_id,
                programme_id,
                ens_id,
            )

            normalized_offering_signatures.append(
                signature
            )

            provider_name = clean(
                row.get(
                    ENS_NAME
                )
            )

            provider_pairs.add(
                (
                    ens_id,
                    provider_name,
                )
            )

            offering = {
                "offeringId": (
                    f"{af_id}|{programme_id}|{ens_id}"
                ),

                "actionId": af_id,

                "programmeId": programme_id,

                "provider": {
                    "id": ens_id,
                    "name": provider_name,
                    "uai": clean(
                        row.get(
                            ENS_UAI
                        )
                    ),
                    "sourceUrl": ens_url,
                    "status": clean(
                        row.get(
                            ENS_STATUS
                        )
                    ),
                    "address": clean(
                        row.get(
                            ENS_ADDRESS
                        )
                    ),
                    "postalCode": clean(
                        row.get(
                            ENS_POSTAL
                        )
                    ),
                    "city": clean(
                        row.get(
                            ENS_CITY
                        )
                    ),
                    "department": clean(
                        row.get(
                            ENS_DEPARTMENT
                        )
                    ),
                    "academy": clean(
                        row.get(
                            ENS_ACADEMY
                        )
                    ),
                    "region": clean(
                        row.get(
                            ENS_REGION
                        )
                    ),
                    "latitude": clean(
                        row.get(
                            ENS_LAT
                        )
                    ),
                    "longitude": clean(
                        row.get(
                            ENS_LON
                        )
                    ),
                    "phone": clean(
                        row.get(
                            ENS_PHONE
                        )
                    ),
                    "website": clean(
                        row.get(
                            ENS_SITE
                        )
                    ),
                    "housing": clean(
                        row.get(
                            ENS_HOUSING
                        )
                    ),
                    "accessibility": clean(
                        row.get(
                            ENS_ACCESSIBILITY
                        )
                    ),
                },

                "duration": clean(
                    row.get(
                        AF_DURATION
                    )
                ),

                "studyModality": clean(
                    row.get(
                        AF_MODALITY
                    )
                ),

                "teachingElements": clean(
                    row.get(
                        AF_ELEMENTS
                    )
                ),

                "tuitionCost": clean(
                    row.get(
                        AF_COST
                    )
                ),

                "receptionModalities": clean(
                    row.get(
                        AF_RECEPTION
                    )
                ),

                "webPage": clean(
                    row.get(
                        AF_PAGE
                    )
                ),

                "sourceCreatedAt": clean(
                    row.get(
                        AF_CREATED
                    )
                ),

                "sourceModifiedAt": clean(
                    row.get(
                        AF_MODIFIED
                    )
                ),

                # Explicitly absent from source.
                "studyLanguage": None,
                "credits": None,
            }

            offerings.append(
                offering
            )

        programme = {
            "programmeId": programme_id,

            "sourceProgrammeUrl": (
                for_url
            ),

            "name": names[0],

            "programmeType": (
                types[0]
            ),

            "certificateNature": (
                certificates[0]
            ),

            # Preserve ONISEP source wording exactly.
            "studyLevel": (
                levels[0]
            ),

            "referenceUrl": (
                reference_urls[0]
                if reference_urls
                else None
            ),

            "domains": (
                domains
            ),

            # Explicitly absent.
            "studyLanguage": None,
            "credits": None,

            "offerings": offerings,
        }

        programmes.append(
            programme
        )

    # ========================================================
    # QUALITY
    # ========================================================

    programme_ids = [
        programme[
            "programmeId"
        ]
        for programme in programmes
    ]

    programme_id_counter = Counter(
        programme_ids
    )

    offering_counter = Counter(
        normalized_offering_signatures
    )

    duplicate_offering_groups = {
        signature: count
        for signature, count
        in offering_counter.items()
        if count > 1
    }

    offering_count = sum(
        len(
            programme[
                "offerings"
            ]
        )
        for programme in programmes
    )

    study_languages_populated = sum(
        1
        for programme in programmes
        if programme[
            "studyLanguage"
        ] is not None
    )

    credits_populated = sum(
        1
        for programme in programmes
        if programme[
            "credits"
        ] is not None
    )

    multi_provider_programmes = 0
    multi_action_programmes = 0

    for programme in programmes:
        provider_ids = {
            offering[
                "provider"
            ][
                "id"
            ]
            for offering in programme[
                "offerings"
            ]
        }

        action_ids = {
            offering[
                "actionId"
            ]
            for offering in programme[
                "offerings"
            ]
        }

        if len(
            provider_ids
        ) > 1:
            multi_provider_programmes += 1

        if len(
            action_ids
        ) > 1:
            multi_action_programmes += 1

    checks = {
        "programmes_3980": (
            len(programmes)
            == 3980
        ),

        "programme_ids_unique": (
            len(
                programme_id_counter
            )
            == 3980
            and all(
                count == 1
                for count
                in programme_id_counter.values()
            )
        ),

        "offerings_28580": (
            offering_count
            == 28580
        ),

        "normalized_offering_signatures_28580": (
            len(
                offering_counter
            )
            == 28580
        ),

        "duplicate_offerings_0": (
            len(
                duplicate_offering_groups
            )
            == 0
        ),

        "provider_pairs_nonzero": (
            len(
                provider_pairs
            )
            > 0
        ),

        "study_languages_populated_0": (
            study_languages_populated
            == 0
        ),

        "credits_populated_0": (
            credits_populated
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
        "FRANCE_ONISEP_NORMALIZATION_PASS"
        if quality_pass
        else
        "FRANCE_ONISEP_NORMALIZATION_FAILED"
    )

    normalized = {
        "version": "V5.231",

        "country": "France",
        "countryCode": "FR",

        "coverage": {
            "scope": (
                "ONISEP univers enseignement supérieur"
            ),
        },

        "source": {
            "producer": "ONISEP",
            "datasetCode": (
                "605344579a7d7"
            ),
        },

        "normalizationPolicy": {
            "programmeIdentity": (
                "explicit FOR identity"
            ),
            "offeringIdentity": (
                "explicit AF + FOR + ENS"
            ),
            "providerIdentity": (
                "explicit ENS identity"
            ),
            "uaiRole": (
                "explicit provider metadata"
            ),
            "offeringDeduplication": (
                "FORBIDDEN"
            ),
            "studyLevelInference": (
                "FORBIDDEN"
            ),
            "studyLanguageInference": (
                "FORBIDDEN"
            ),
            "creditsInference": (
                "FORBIDDEN"
            ),
        },

        "programmes": programmes,
    }

    report = {
        "version": "V5.231",

        "country": "France",
        "countryCode": "FR",

        "normalization": {
            "programmes": len(
                programmes
            ),
            "offerings": (
                offering_count
            ),
            "providerPairs": len(
                provider_pairs
            ),
            "multiProviderProgrammes": (
                multi_provider_programmes
            ),
            "multiActionProgrammes": (
                multi_action_programmes
            ),
        },

        "quality": {
            "duplicateOfferings": len(
                duplicate_offering_groups
            ),
            "studyLanguagesPopulated": (
                study_languages_populated
            ),
            "creditsPopulated": (
                credits_populated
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
            "rawModified": False,
            "stagingModified": False,
            "rowDeletion": 0,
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

    if not quality_pass:
        print()
        print("FINAL CHECKS")
        print("-" * 78)

        for key, passed in checks.items():
            print(
                f"{'PASS' if passed else 'FAIL'} | {key}"
            )

        print()
        print(
            f"Status: {status}"
        )

        return 1

    NORMALIZED_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    NORMALIZED_PATH.write_text(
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
    # TERMINAL
    # ========================================================

    print("NORMALIZATION")
    print("-" * 78)

    print(
        f"Programmes: {len(programmes)}"
    )

    print(
        f"Offerings: {offering_count}"
    )

    print(
        f"Explicit provider pairs: {len(provider_pairs)}"
    )

    print(
        "Multi-provider programmes: "
        f"{multi_provider_programmes}"
    )

    print(
        "Multi-action programmes: "
        f"{multi_action_programmes}"
    )

    print()
    print("IDENTITY")
    print("-" * 78)

    print(
        "Programme identity: explicit FOR"
    )

    print(
        "Offering identity: explicit AF + FOR + ENS"
    )

    print(
        "Provider identity: explicit ENS"
    )

    print(
        "UAI: explicit provider metadata"
    )

    print()
    print("NULL / INFERENCE SAFETY")
    print("-" * 78)

    print(
        "Study languages populated: "
        f"{study_languages_populated}"
    )

    print(
        "Credits populated: "
        f"{credits_populated}"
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

    print(
        "Provider inference: NO"
    )

    print()
    print("OFFERING IDENTITY")
    print("-" * 78)

    print(
        "Normalized signatures: "
        f"{len(offering_counter)}"
    )

    print(
        "Duplicate normalized offerings: "
        f"{len(duplicate_offering_groups)}"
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
        f"Normalized: {NORMALIZED_PATH}"
    )

    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print("NO raw dataset modified.")
    print("NO staging dataset modified.")
    print("NO offering deleted.")
    print("NO offering deduplicated.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO credits inferred.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
