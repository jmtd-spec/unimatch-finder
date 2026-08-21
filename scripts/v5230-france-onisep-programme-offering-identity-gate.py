#!/usr/bin/env python3

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path


# ============================================================
# V5.230 — FRANCE ONISEP PROGRAMME / OFFERING IDENTITY GATE
#
# PRECONDITIONS:
#
# V5.228 =
# FRANCE_ONISEP_OFFICIAL_BULK_COLLECTION_PASS
#
# V5.229 =
# FRANCE_ONISEP_REPEATED_AF_AUDIT_PASS
#
# V5.229 PROVED:
# - rows = 28,580
# - AF IDs = 28,444 unique
# - repeated AF groups = 113
# - ALL repeated AF groups are explicit multi-ENS structures
# - ZERO repeated AF has multiple FOR identities
# - AF + FOR + ENS is unique for all 28,580 rows
#
# PURPOSE:
#
# Determine a lossless normalization model using ONLY explicit
# ONISEP identities.
#
# CANDIDATE MODEL TO AUDIT — NOT YET NORMALIZED:
#
# programme identity:
#   FOR URL et ID Onisep
#
# action identity:
#   Action de Formation (AF) identifiant Onisep
#
# provider/location identity:
#   ENS URL et ID Onisep
#
# source offering identity:
#   AF + FOR + ENS
#
# QUESTIONS:
#
# 1. Does each FOR ID have one explicit programme name?
# 2. Does each FOR ID have one explicit FOR type?
# 3. Does each FOR ID have one explicit nature/certificate?
# 4. Does each FOR ID have one explicit exit level?
# 5. Can FOR ID safely represent programme identity?
# 6. How many AF actions belong to each FOR?
# 7. How many ENS providers/locations belong to each FOR?
# 8. Are all 28,580 source offerings losslessly preserved by
#    AF + FOR + ENS?
# 9. Are AF IDs always linked to exactly one FOR?
#
# IMPORTANT:
# - NO level semantic conversion
# - NO provider inference
# - NO language inference
# - NO programme merge
# - NO row collapse
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalization
# - ZERO row deletion
# - ZERO deduplication
# - ZERO programme merge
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

AUDIT_5229_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5229-france-onisep-repeated-af-semantics-audit.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5230-france-onisep-programme-offering-identity-gate.json"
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

AF_DURATION = "AF durée cycle standard"
AF_MODALITY = "AF modalités scolarité"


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
        return ""

    return str(value).strip()


def extract_slug_id(value, prefix):
    """
    Extract an explicit ID already embedded in an ONISEP URL.
    This is a structural audit helper only.

    Example:
      .../slug/FOR.999 -> FOR.999

    No identity is invented.
    """

    value = clean(value)

    match = re.search(
        rf"/slug/({re.escape(prefix)}\.[^/?#]+)",
        value,
        flags=re.I,
    )

    if match:
        return match.group(1)

    return None


def values_for(rows, field):
    return sorted(
        {
            clean(row.get(field))
            for row in rows
        }
    )


def nonempty_values_for(rows, field):
    return sorted(
        {
            clean(row.get(field))
            for row in rows
            if clean(row.get(field))
        }
    )


def main():
    print(
        "V5.230 — FRANCE ONISEP "
        "PROGRAMME / OFFERING IDENTITY GATE"
    )
    print("=" * 78)

    print(f"Staging: {STAGING_PATH}")
    print(f"V5.229:  {AUDIT_5229_PATH}")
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
        staging = load_json(
            STAGING_PATH
        )

        audit_5229 = load_json(
            AUDIT_5229_PATH
        )

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if (
        audit_5229.get("status")
        != "FRANCE_ONISEP_REPEATED_AF_AUDIT_PASS"
    ):
        print(
            "FAIL: V5.229 pass not confirmed."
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
    # GROUPING
    # ========================================================

    by_for = defaultdict(
        list
    )

    by_af = defaultdict(
        list
    )

    for row in rows:
        for_id = clean(
            row.get(FOR_ID)
        )

        af_id = clean(
            row.get(AF_ID)
        )

        by_for[
            for_id
        ].append(
            row
        )

        by_af[
            af_id
        ].append(
            row
        )

    # ========================================================
    # FOR ID FORMAT
    # ========================================================

    for_slug_ids = {}

    for_slug_parse_failures = []

    for for_url in by_for:
        slug_id = extract_slug_id(
            for_url,
            "FOR",
        )

        if slug_id is None:
            for_slug_parse_failures.append(
                for_url
            )
        else:
            for_slug_ids[
                for_url
            ] = slug_id

    slug_counter = Counter(
        for_slug_ids.values()
    )

    duplicate_slug_ids = {
        value: count
        for value, count
        in slug_counter.items()
        if count > 1
    }

    # ========================================================
    # PROGRAMME CONSISTENCY PER FOR
    # ========================================================

    name_conflicts = {}
    type_conflicts = {}
    certificate_conflicts = {}
    level_conflicts = {}
    reference_conflicts = {}

    for_id_summaries = []

    af_counts = []
    ens_counts = []
    uai_counts = []

    multi_af_for_ids = []
    multi_ens_for_ids = []

    for for_id, group in sorted(
        by_for.items()
    ):
        names = nonempty_values_for(
            group,
            FOR_NAME,
        )

        types = nonempty_values_for(
            group,
            FOR_TYPE,
        )

        certificates = nonempty_values_for(
            group,
            FOR_CERTIFICATE,
        )

        levels = nonempty_values_for(
            group,
            FOR_LEVEL,
        )

        references = nonempty_values_for(
            group,
            FOR_REFERENCE,
        )

        domains = nonempty_values_for(
            group,
            FOR_DOMAIN,
        )

        af_ids = {
            clean(row.get(AF_ID))
            for row in group
            if clean(row.get(AF_ID))
        }

        ens_ids = {
            clean(row.get(ENS_ID))
            for row in group
            if clean(row.get(ENS_ID))
        }

        uais = {
            clean(row.get(ENS_UAI))
            for row in group
            if clean(row.get(ENS_UAI))
        }

        af_counts.append(
            len(af_ids)
        )

        ens_counts.append(
            len(ens_ids)
        )

        uai_counts.append(
            len(uais)
        )

        if len(af_ids) > 1:
            multi_af_for_ids.append(
                for_id
            )

        if len(ens_ids) > 1:
            multi_ens_for_ids.append(
                for_id
            )

        if len(names) > 1:
            name_conflicts[
                for_id
            ] = names

        if len(types) > 1:
            type_conflicts[
                for_id
            ] = types

        if len(certificates) > 1:
            certificate_conflicts[
                for_id
            ] = certificates

        if len(levels) > 1:
            level_conflicts[
                for_id
            ] = levels

        if len(references) > 1:
            reference_conflicts[
                for_id
            ] = references

        for_id_summaries.append({
            "forId": for_id,
            "forSlugId": (
                for_slug_ids.get(
                    for_id
                )
            ),
            "rows": len(group),
            "names": names,
            "types": types,
            "certificateNatures": (
                certificates
            ),
            "levels": levels,
            "referenceUrls": references,
            "domains": domains,
            "afCount": len(
                af_ids
            ),
            "ensCount": len(
                ens_ids
            ),
            "uaiCount": len(
                uais
            ),
        })

    # ========================================================
    # AF -> FOR CONSISTENCY
    # ========================================================

    af_multiple_for = {}

    for af_id, group in by_af.items():
        for_ids = {
            clean(
                row.get(
                    FOR_ID
                )
            )
            for row in group
        }

        if len(
            for_ids
        ) > 1:
            af_multiple_for[
                af_id
            ] = sorted(
                for_ids
            )

    # ========================================================
    # OFFERING IDENTITY
    # ========================================================

    source_offering_signatures = [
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
        for row in rows
    ]

    source_offering_counter = Counter(
        source_offering_signatures
    )

    source_offering_duplicate_groups = {
        signature: count
        for signature, count
        in source_offering_counter.items()
        if count > 1
    }

    source_offering_duplicate_excess = sum(
        count - 1
        for count
        in source_offering_duplicate_groups.values()
    )

    # ========================================================
    # PROVIDER ID FORMAT
    # ========================================================

    ens_urls = {
        clean(
            row.get(
                ENS_ID
            )
        )
        for row in rows
    }

    ens_slug_ids = {}

    ens_slug_parse_failures = []

    for ens_url in ens_urls:
        slug_id = extract_slug_id(
            ens_url,
            "ENS",
        )

        if slug_id is None:
            ens_slug_parse_failures.append(
                ens_url
            )
        else:
            ens_slug_ids[
                ens_url
            ] = slug_id

    ens_slug_counter = Counter(
        ens_slug_ids.values()
    )

    duplicate_ens_slug_ids = {
        value: count
        for value, count
        in ens_slug_counter.items()
        if count > 1
    }

    # ========================================================
    # COUNTS / DISTRIBUTIONS
    # ========================================================

    unique_for = len(
        by_for
    )

    unique_af = len(
        by_af
    )

    unique_ens = len(
        ens_urls
    )

    programmes_with_single_af = sum(
        1
        for value in af_counts
        if value == 1
    )

    programmes_with_multiple_af = sum(
        1
        for value in af_counts
        if value > 1
    )

    programmes_with_single_ens = sum(
        1
        for value in ens_counts
        if value == 1
    )

    programmes_with_multiple_ens = sum(
        1
        for value in ens_counts
        if value > 1
    )

    # ========================================================
    # POLICY GATE
    # ========================================================

    programme_identity_safe = (
        unique_for == 3980
        and len(
            name_conflicts
        ) == 0
        and len(
            type_conflicts
        ) == 0
        and len(
            certificate_conflicts
        ) == 0
        and len(
            level_conflicts
        ) == 0
        and len(
            for_slug_parse_failures
        ) == 0
        and len(
            duplicate_slug_ids
        ) == 0
    )

    offering_identity_safe = (
        len(
            source_offering_signatures
        ) == 28580
        and len(
            source_offering_counter
        ) == 28580
        and len(
            source_offering_duplicate_groups
        ) == 0
        and source_offering_duplicate_excess == 0
    )

    af_to_for_safe = (
        len(
            af_multiple_for
        ) == 0
    )

    provider_identity_explicit = (
        len(
            ens_slug_parse_failures
        ) == 0
        and len(
            duplicate_ens_slug_ids
        ) == 0
    )

    checks = {
        "rows_28580": (
            len(rows) == 28580
        ),

        "for_ids_3980": (
            unique_for == 3980
        ),

        "af_ids_28444": (
            unique_af == 28444
        ),

        "ens_ids_6529": (
            unique_ens == 6529
        ),

        "for_slug_parse_failures_0": (
            len(
                for_slug_parse_failures
            ) == 0
        ),

        "duplicate_for_slug_ids_0": (
            len(
                duplicate_slug_ids
            ) == 0
        ),

        "programme_name_conflicts_0": (
            len(
                name_conflicts
            ) == 0
        ),

        "programme_type_conflicts_0": (
            len(
                type_conflicts
            ) == 0
        ),

        "programme_certificate_conflicts_0": (
            len(
                certificate_conflicts
            ) == 0
        ),

        "programme_level_conflicts_0": (
            len(
                level_conflicts
            ) == 0
        ),

        "af_maps_to_single_for": (
            af_to_for_safe
        ),

        "source_offerings_28580": (
            len(
                source_offering_signatures
            ) == 28580
        ),

        "unique_source_offerings_28580": (
            len(
                source_offering_counter
            ) == 28580
        ),

        "source_offering_duplicate_groups_0": (
            len(
                source_offering_duplicate_groups
            ) == 0
        ),

        "ens_slug_parse_failures_0": (
            len(
                ens_slug_parse_failures
            ) == 0
        ),

        "duplicate_ens_slug_ids_0": (
            len(
                duplicate_ens_slug_ids
            ) == 0
        ),

        "programme_identity_for_safe": (
            programme_identity_safe
        ),

        "offering_identity_af_for_ens_safe": (
            offering_identity_safe
        ),

        "provider_identity_ens_explicit": (
            provider_identity_explicit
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
        ) == 0
    )

    status = (
        "FRANCE_ONISEP_PROGRAMME_OFFERING_IDENTITY_GATE_PASS"
        if quality_pass
        else
        "FRANCE_ONISEP_PROGRAMME_OFFERING_IDENTITY_GATE_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.230",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "datasetCode": (
                "605344579a7d7"
            ),
        },

        "counts": {
            "rows": len(
                rows
            ),
            "forIds": (
                unique_for
            ),
            "afIds": (
                unique_af
            ),
            "ensIds": (
                unique_ens
            ),
        },

        "programmeIdentityAudit": {
            "candidate": FOR_ID,
            "explicitSlugIdentity": (
                "FOR.*"
            ),
            "programmeIdentitySafe": (
                programme_identity_safe
            ),
            "nameConflicts": (
                name_conflicts
            ),
            "typeConflicts": (
                type_conflicts
            ),
            "certificateConflicts": (
                certificate_conflicts
            ),
            "levelConflicts": (
                level_conflicts
            ),
            "referenceUrlConflicts": (
                reference_conflicts
            ),
            "slugParseFailures": (
                for_slug_parse_failures
            ),
            "duplicateSlugIds": (
                duplicate_slug_ids
            ),
        },

        "actionIdentityAudit": {
            "candidate": (
                AF_ID
            ),
            "uniqueAfIds": (
                unique_af
            ),
            "afWithMultipleFor": (
                af_multiple_for
            ),
            "mapsToSingleFor": (
                af_to_for_safe
            ),
        },

        "providerIdentityAudit": {
            "candidate": (
                ENS_ID
            ),
            "explicitSlugIdentity": (
                "ENS.*"
            ),
            "providerIdentityExplicit": (
                provider_identity_explicit
            ),
            "slugParseFailures": (
                ens_slug_parse_failures
            ),
            "duplicateSlugIds": (
                duplicate_ens_slug_ids
            ),
        },

        "sourceOfferingIdentityAudit": {
            "fields": [
                AF_ID,
                FOR_ID,
                ENS_ID,
            ],
            "rows": len(
                source_offering_signatures
            ),
            "unique": len(
                source_offering_counter
            ),
            "duplicateGroups": len(
                source_offering_duplicate_groups
            ),
            "duplicateExcessRows": (
                source_offering_duplicate_excess
            ),
            "safe": (
                offering_identity_safe
            ),
        },

        "programmeStructure": {
            "programmesWithSingleAf": (
                programmes_with_single_af
            ),
            "programmesWithMultipleAf": (
                programmes_with_multiple_af
            ),
            "programmesWithSingleEns": (
                programmes_with_single_ens
            ),
            "programmesWithMultipleEns": (
                programmes_with_multiple_ens
            ),
            "maxAfPerProgramme": (
                max(
                    af_counts
                )
                if af_counts
                else 0
            ),
            "maxEnsPerProgramme": (
                max(
                    ens_counts
                )
                if ens_counts
                else 0
            ),
        },

        "programmeSummaries": (
            for_id_summaries
        ),

        "proposedNormalizationPolicy": {
            "programmeIdentity": (
                "FOR explicit ONISEP identity"
                if programme_identity_safe
                else "PENDING"
            ),

            "sourceOfferingIdentity": (
                "AF + FOR + ENS"
                if offering_identity_safe
                else "PENDING"
            ),

            "providerIdentity": (
                "ENS explicit ONISEP identity"
                if provider_identity_explicit
                else "PENDING"
            ),

            "uaiRole": (
                "explicit provider metadata; "
                "NOT required as canonical provider identity"
            ),

            "programmeDeduplication": (
                "BY EXPLICIT FOR ID ONLY"
                if programme_identity_safe
                else "FORBIDDEN"
            ),

            "offeringDeduplication": (
                "FORBIDDEN"
            ),

            "studyLevel": (
                "preserve explicit FOR niveau de sortie exactly"
            ),

            "studyLanguage": (
                "null; source has no explicit study-language field"
            ),

            "credits": (
                "null; source has no explicit ECTS field"
            ),
        },

        "checks": checks,
        "failedChecks": (
            failed_checks
        ),

        "qualityPass": (
            quality_pass
        ),

        "status": (
            status
        ),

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
    # TERMINAL
    # ========================================================

    print("IDENTITY")
    print("-" * 78)

    print(
        f"Rows: {len(rows)}"
    )

    print(
        f"Unique FOR IDs: {unique_for}"
    )

    print(
        f"Unique AF IDs: {unique_af}"
    )

    print(
        f"Unique ENS IDs: {unique_ens}"
    )

    print()
    print("PROGRAMME CONSISTENCY")
    print("-" * 78)

    print(
        "FOR slug parse failures: "
        f"{len(for_slug_parse_failures)}"
    )

    print(
        "Duplicate FOR slug IDs: "
        f"{len(duplicate_slug_ids)}"
    )

    print(
        "Name conflicts: "
        f"{len(name_conflicts)}"
    )

    print(
        "Type conflicts: "
        f"{len(type_conflicts)}"
    )

    print(
        "Certificate conflicts: "
        f"{len(certificate_conflicts)}"
    )

    print(
        "Level conflicts: "
        f"{len(level_conflicts)}"
    )

    print(
        "Reference URL conflicts: "
        f"{len(reference_conflicts)}"
    )

    print()
    print("ACTION → PROGRAMME")
    print("-" * 78)

    print(
        "AF IDs mapping to multiple FOR IDs: "
        f"{len(af_multiple_for)}"
    )

    print()
    print("SOURCE OFFERING IDENTITY")
    print("-" * 78)

    print(
        "Fields: AF + FOR + ENS"
    )

    print(
        "Rows: "
        f"{len(source_offering_signatures)}"
    )

    print(
        "Unique signatures: "
        f"{len(source_offering_counter)}"
    )

    print(
        "Duplicate groups: "
        f"{len(source_offering_duplicate_groups)}"
    )

    print(
        "Duplicate excess rows: "
        f"{source_offering_duplicate_excess}"
    )

    print()
    print("PROVIDER IDENTITY")
    print("-" * 78)

    print(
        "ENS slug parse failures: "
        f"{len(ens_slug_parse_failures)}"
    )

    print(
        "Duplicate ENS slug IDs: "
        f"{len(duplicate_ens_slug_ids)}"
    )

    print()
    print("PROGRAMME STRUCTURE")
    print("-" * 78)

    print(
        "Programmes with one AF: "
        f"{programmes_with_single_af}"
    )

    print(
        "Programmes with multiple AFs: "
        f"{programmes_with_multiple_af}"
    )

    print(
        "Programmes with one ENS: "
        f"{programmes_with_single_ens}"
    )

    print(
        "Programmes with multiple ENSs: "
        f"{programmes_with_multiple_ens}"
    )

    print(
        "Max AF per programme: "
        f"{max(af_counts) if af_counts else 0}"
    )

    print(
        "Max ENS per programme: "
        f"{max(ens_counts) if ens_counts else 0}"
    )

    print()
    print("PROPOSED POLICY")
    print("-" * 78)

    print(
        "Programme identity: "
        + (
            "FOR explicit ONISEP identity"
            if programme_identity_safe
            else "PENDING"
        )
    )

    print(
        "Source offering identity: "
        + (
            "AF + FOR + ENS"
            if offering_identity_safe
            else "PENDING"
        )
    )

    print(
        "Provider identity: "
        + (
            "ENS explicit ONISEP identity"
            if provider_identity_explicit
            else "PENDING"
        )
    )

    print(
        "UAI: explicit metadata, "
        "NOT canonical provider identity"
    )

    print(
        "Study level: preserve explicit "
        "'FOR niveau de sortie' exactly"
    )

    print(
        "Study language: null / NO inference"
    )

    print(
        "Credits: null / NO inference"
    )

    print(
        "Offering deduplication: FORBIDDEN"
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
    print("NO row deleted.")
    print("NO duplicate collapsed.")
    print("NO programme normalized.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO credits inferred.")
    print("NO frozen country touched.")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
