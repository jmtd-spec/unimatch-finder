#!/usr/bin/env python3

import json
import sys
from collections import Counter
from pathlib import Path


BASE = Path("scripts/data/v5-dry-run/v5248d")

COUNTRIES = BASE / "countries.json"
PROVIDERS = BASE / "providers.json"
PROGRAMMES = BASE / "programmes.json"
OFFERINGS = BASE / "offerings.json"

DRY_RUN_REPORT = Path(
    "scripts/data/v5-discovery/"
    "v5248d-revised-supabase-canonical-projection-dry-run.json"
)

OUT = Path(
    "scripts/data/v5-discovery/"
    "v5248e-final-projection-integrity-gate.json"
)


EXPECTED = {
    "countries": 15,
    "providers": 8172,
    "programmes": 97861,
    "offerings": 52861,
}


def load(path):
    if not path.exists():
        raise RuntimeError(f"missing file: {path}")

    return json.loads(
        path.read_text(encoding="utf-8")
    )


def main():
    print("V5.248E — FINAL PROJECTION INTEGRITY GATE")
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:            0")
    print("  Supabase connections:        0")
    print("  SQL execution:               0")
    print("  dataset modification:        0")
    print("  row deletion:                0")
    print("  deduplication:               0")
    print("  identity invention:          0")
    print()

    try:
        report = load(DRY_RUN_REPORT)
        countries = load(COUNTRIES)
        providers = load(PROVIDERS)
        programmes = load(PROGRAMMES)
        offerings = load(OFFERINGS)

    except Exception as exc:
        print(f"FAIL: {type(exc).__name__}: {exc}")
        return 1

    # --------------------------------------------------------
    # PRECONDITION
    # --------------------------------------------------------

    dry_run_ok = (
        report.get("status")
        ==
        "SUPABASE_REVISED_CANONICAL_PROJECTION_DRY_RUN_PASS_IMPORT_READY"
        and report.get("importReady") is True
    )

    # --------------------------------------------------------
    # COUNTRY INTEGRITY
    # --------------------------------------------------------

    country_codes = [
        row.get("code")
        for row in countries
    ]

    country_code_set = {
        code
        for code in country_codes
        if code
    }

    duplicate_country_codes = (
        len(country_codes)
        - len(set(country_codes))
    )

    # --------------------------------------------------------
    # PROVIDER INTEGRITY
    # --------------------------------------------------------

    provider_keys = [
        row.get("projectionKey")
        for row in providers
    ]

    provider_key_set = {
        key
        for key in provider_keys
        if key
    }

    missing_provider_keys = sum(
        1
        for key in provider_keys
        if not key
    )

    duplicate_provider_keys = (
        len(provider_keys)
        - len(provider_key_set)
        - missing_provider_keys
    )

    # --------------------------------------------------------
    # PROGRAMME INTEGRITY
    # --------------------------------------------------------

    programme_keys = [
        row.get("projectionKey")
        for row in programmes
    ]

    programme_key_set = {
        key
        for key in programme_keys
        if key
    }

    missing_programme_keys = sum(
        1
        for key in programme_keys
        if not key
    )

    duplicate_programme_keys = (
        len(programme_keys)
        - len(programme_key_set)
        - missing_programme_keys
    )

    programme_identity_keys = []

    invalid_identity_type = 0
    empty_source_identity = 0

    for row in programmes:
        identity_type = row.get(
            "source_identity_type"
        )

        identity = row.get(
            "source_identity"
        )

        if identity_type not in (
            "explicit_single",
            "explicit_composite",
        ):
            invalid_identity_type += 1

        if not isinstance(identity, dict) or not identity:
            empty_source_identity += 1
            continue

        identity_key = json.dumps(
            {
                "country":
                    row.get("country_code"),
                "type":
                    identity_type,
                "identity":
                    identity,
            },
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        )

        programme_identity_keys.append(
            identity_key
        )

    duplicate_programme_identities = (
        len(programme_identity_keys)
        -
        len(set(programme_identity_keys))
    )

    # --------------------------------------------------------
    # COUNTRY REFERENCES
    # --------------------------------------------------------

    bad_provider_country_refs = sum(
        1
        for row in providers
        if row.get("country_code")
        not in country_code_set
    )

    bad_programme_country_refs = sum(
        1
        for row in programmes
        if row.get("country_code")
        not in country_code_set
    )

    bad_offering_country_refs = sum(
        1
        for row in offerings
        if row.get("country_code")
        not in country_code_set
    )

    # --------------------------------------------------------
    # PROGRAMME -> PROVIDER REFERENCES
    # --------------------------------------------------------

    bad_programme_provider_refs = 0

    for row in programmes:
        key = row.get(
            "primary_provider_projection_key"
        )

        # Nullable by design.
        if key is None:
            continue

        if key not in provider_key_set:
            bad_programme_provider_refs += 1

    # --------------------------------------------------------
    # OFFERING REFERENCES
    # --------------------------------------------------------

    bad_offering_programme_refs = 0
    bad_offering_provider_refs = 0

    offering_identity_keys = []
    missing_offering_ids = 0

    for row in offerings:
        code = row.get("country_code")

        offering_id = row.get(
            "source_offering_id"
        )

        if offering_id is None or str(offering_id).strip() == "":
            missing_offering_ids += 1
        else:
            offering_identity_keys.append(
                (
                    code,
                    str(offering_id),
                )
            )

        programme_key = row.get(
            "programme_projection_key"
        )

        # LT is deliberately offering-level and has no
        # invented programme.
        if programme_key is not None:
            if programme_key not in programme_key_set:
                bad_offering_programme_refs += 1

        provider_key = row.get(
            "provider_projection_key"
        )

        if provider_key is not None:
            if provider_key not in provider_key_set:
                bad_offering_provider_refs += 1

    duplicate_offering_identities = (
        len(offering_identity_keys)
        -
        len(set(offering_identity_keys))
    )

    # --------------------------------------------------------
    # LT SAFETY
    # --------------------------------------------------------

    lt_programmes = sum(
        1
        for row in programmes
        if row.get("country_code") == "LT"
    )

    lt_offerings = [
        row
        for row in offerings
        if row.get("country_code") == "LT"
    ]

    lt_offerings_without_programme = sum(
        1
        for row in lt_offerings
        if row.get("programme_projection_key")
        is None
    )

    # --------------------------------------------------------
    # NL / IT IDENTITY SAFETY
    # --------------------------------------------------------

    nl_programmes = [
        row
        for row in programmes
        if row.get("country_code") == "NL"
    ]

    it_programmes = [
        row
        for row in programmes
        if row.get("country_code") == "IT"
    ]

    nl_identity_ok = all(
        row.get("source_identity_type")
        == "explicit_single"
        and isinstance(
            row.get("source_identity"),
            dict,
        )
        and "source_record_id"
        in row["source_identity"]
        for row in nl_programmes
    )

    expected_it_fields = {
        "program_name",
        "institution",
        "degree_class_code",
        "city",
    }

    it_identity_ok = all(
        row.get("source_identity_type")
        == "explicit_composite"
        and isinstance(
            row.get("source_identity"),
            dict,
        )
        and set(
            row["source_identity"].keys()
        ) == expected_it_fields
        for row in it_programmes
    )

    # --------------------------------------------------------
    # REPORT COUNTS
    # --------------------------------------------------------

    report_global = report.get(
        "global",
        {}
    )

    counts_match_report = (
        len(countries)
        == report_global.get("countries")
        and len(providers)
        == report_global.get("providers")
        and len(programmes)
        == report_global.get("programmes")
        and len(offerings)
        == report_global.get("offerings")
    )

    # --------------------------------------------------------
    # CHECKS
    # --------------------------------------------------------

    checks = {
        "v5248d_import_ready":
            dry_run_ok,

        "countries_15":
            len(countries)
            == EXPECTED["countries"],

        "providers_8172":
            len(providers)
            == EXPECTED["providers"],

        "programmes_97861":
            len(programmes)
            == EXPECTED["programmes"],

        "offerings_52861":
            len(offerings)
            == EXPECTED["offerings"],

        "counts_match_v5248d_report":
            counts_match_report,

        "duplicate_country_codes_0":
            duplicate_country_codes == 0,

        "missing_provider_keys_0":
            missing_provider_keys == 0,

        "duplicate_provider_keys_0":
            duplicate_provider_keys == 0,

        "missing_programme_keys_0":
            missing_programme_keys == 0,

        "duplicate_programme_keys_0":
            duplicate_programme_keys == 0,

        "invalid_identity_types_0":
            invalid_identity_type == 0,

        "empty_source_identities_0":
            empty_source_identity == 0,

        "duplicate_programme_identities_0":
            duplicate_programme_identities == 0,

        "missing_offering_ids_0":
            missing_offering_ids == 0,

        "duplicate_offering_identities_0":
            duplicate_offering_identities == 0,

        "bad_provider_country_refs_0":
            bad_provider_country_refs == 0,

        "bad_programme_country_refs_0":
            bad_programme_country_refs == 0,

        "bad_offering_country_refs_0":
            bad_offering_country_refs == 0,

        "bad_programme_provider_refs_0":
            bad_programme_provider_refs == 0,

        "bad_offering_programme_refs_0":
            bad_offering_programme_refs == 0,

        "bad_offering_provider_refs_0":
            bad_offering_provider_refs == 0,

        "lithuania_programmes_0":
            lt_programmes == 0,

        "lithuania_offerings_1595":
            len(lt_offerings) == 1595,

        "lithuania_programme_refs_null_1595":
            lt_offerings_without_programme == 1595,

        "netherlands_programmes_6729":
            len(nl_programmes) == 6729,

        "netherlands_identity_policy_exact":
            nl_identity_ok,

        "italy_programmes_5826":
            len(it_programmes) == 5826,

        "italy_identity_policy_exact":
            it_identity_ok,
    }

    failed = [
        name
        for name, passed in checks.items()
        if not passed
    ]

    quality_pass = len(failed) == 0

    status = (
        "SUPABASE_FINAL_PROJECTION_INTEGRITY_PASS"
        if quality_pass
        else
        "SUPABASE_FINAL_PROJECTION_INTEGRITY_NEEDS_REVIEW"
    )

    result = {
        "version": "V5.248E",
        "counts": {
            "countries": len(countries),
            "providers": len(providers),
            "programmes": len(programmes),
            "offerings": len(offerings),
        },
        "integrity": {
            "duplicateProgrammeIdentities":
                duplicate_programme_identities,
            "duplicateOfferingIdentities":
                duplicate_offering_identities,
            "badProgrammeProviderReferences":
                bad_programme_provider_refs,
            "badOfferingProgrammeReferences":
                bad_offering_programme_refs,
            "badOfferingProviderReferences":
                bad_offering_provider_refs,
        },
        "checks": checks,
        "failedChecks": failed,
        "qualityPass": quality_pass,
        "status": status,
        "constraints": {
            "networkRequests": 0,
            "supabaseConnections": 0,
            "sqlExecution": 0,
            "datasetModification": 0,
            "rowDeletion": 0,
            "deduplication": 0,
            "identityInvention": 0,
        },
    }

    OUT.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT.write_text(
        json.dumps(
            result,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    print("COUNTS")
    print("-" * 78)
    print(f"Countries:  {len(countries)}")
    print(f"Providers:  {len(providers)}")
    print(f"Programmes: {len(programmes)}")
    print(f"Offerings:  {len(offerings)}")

    print()
    print("REFERENCE INTEGRITY")
    print("-" * 78)
    print(
        "Bad programme -> provider refs: "
        f"{bad_programme_provider_refs}"
    )
    print(
        "Bad offering -> programme refs: "
        f"{bad_offering_programme_refs}"
    )
    print(
        "Bad offering -> provider refs: "
        f"{bad_offering_provider_refs}"
    )

    print()
    print("IDENTITY INTEGRITY")
    print("-" * 78)
    print(
        "Duplicate programme identities: "
        f"{duplicate_programme_identities}"
    )
    print(
        "Duplicate offering identities: "
        f"{duplicate_offering_identities}"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f'{"PASS" if passed else "FAIL"} | {name}'
        )

    print()
    print(f"Failed checks: {len(failed)}")
    print(f"Quality pass: {quality_pass}")
    print(f"Status: {status}")
    print(f"Report: {OUT}")

    print()
    print("NO SUPABASE CONNECTION PERFORMED.")
    print("NO SQL EXECUTED.")
    print("NO DATASET MODIFIED.")
    print("NO ROW DELETED.")
    print("NO DUPLICATE COLLAPSED.")
    print("NO IDENTITY INVENTED.")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
