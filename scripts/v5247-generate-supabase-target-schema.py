#!/usr/bin/env python3

import json
import sys
from pathlib import Path


APPROVAL_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5246d-human-approved-canonical-mappings.json"
)

SQL_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5247-supabase-target-schema.sql"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5247-supabase-target-schema-report.json"
)


SQL = r"""
-- ============================================================
-- V5.247 — UNIMATCH / DAI SUPABASE TARGET SCHEMA
--
-- GENERATED OFFLINE
-- NOT EXECUTED
--
-- PRINCIPLES:
-- - frozen datasets remain immutable
-- - programmes and offerings are separate
-- - providers are separate
-- - source-specific fields remain in JSONB
-- - missing data remains NULL
-- - volatile enrichment is versioned separately
-- ============================================================

create extension if not exists pgcrypto;


-- ============================================================
-- COUNTRIES
-- ============================================================

create table if not exists public.countries (
    code text primary key,
    name text not null,

    dataset_status text not null default 'FROZEN',
    match_ready_path text,

    source_name text,
    national_coverage_complete boolean,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);


-- ============================================================
-- PROVIDERS
-- ============================================================

create table if not exists public.providers (
    id uuid primary key default gen_random_uuid(),

    country_code text not null
        references public.countries(code)
        on update cascade
        on delete restrict,

    source_provider_id text,
    name text,

    city text,
    address text,
    website text,

    source_metadata jsonb not null default '{}'::jsonb,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint providers_source_identity_unique
        unique nulls not distinct (
            country_code,
            source_provider_id,
            name
        )
);


create index if not exists providers_country_idx
    on public.providers(country_code);

create index if not exists providers_name_idx
    on public.providers(name);


-- ============================================================
-- PROGRAMMES
-- ============================================================

create table if not exists public.programmes (
    id uuid primary key default gen_random_uuid(),

    country_code text not null
        references public.countries(code)
        on update cascade
        on delete restrict,

    source_programme_id text not null,

    primary_provider_id uuid
        references public.providers(id)
        on update cascade
        on delete set null,

    name text,

    degree text,
    study_level text,

    field_of_study jsonb,

    credits numeric,
    study_language jsonb,

    source_url text,

    source_metadata jsonb not null default '{}'::jsonb,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint programmes_source_identity_unique
        unique (
            country_code,
            source_programme_id
        )
);


create index if not exists programmes_country_idx
    on public.programmes(country_code);

create index if not exists programmes_provider_idx
    on public.programmes(primary_provider_id);

create index if not exists programmes_name_idx
    on public.programmes(name);

create index if not exists programmes_study_level_idx
    on public.programmes(study_level);


-- ============================================================
-- OFFERINGS
-- ============================================================

create table if not exists public.offerings (
    id uuid primary key default gen_random_uuid(),

    country_code text not null
        references public.countries(code)
        on update cascade
        on delete restrict,

    programme_id uuid
        references public.programmes(id)
        on update cascade
        on delete cascade,

    provider_id uuid
        references public.providers(id)
        on update cascade
        on delete set null,

    source_offering_id text not null,

    location text,

    study_form text,
    study_type text,

    degree text,
    study_level text,
    study_language jsonb,
    credits numeric,

    tuition_amount numeric,
    tuition_currency text,

    application_start date,
    application_deadline date,

    source_url text,

    source_metadata jsonb not null default '{}'::jsonb,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint offerings_source_identity_unique
        unique (
            country_code,
            source_offering_id
        )
);


create index if not exists offerings_country_idx
    on public.offerings(country_code);

create index if not exists offerings_programme_idx
    on public.offerings(programme_id);

create index if not exists offerings_provider_idx
    on public.offerings(provider_id);


-- ============================================================
-- PROGRAMME ENRICHMENT
--
-- Volatile information lives here.
-- Frozen catalogue rows remain untouched.
-- ============================================================

create table if not exists public.programme_enrichment (
    id uuid primary key default gen_random_uuid(),

    programme_id uuid not null
        references public.programmes(id)
        on update cascade
        on delete cascade,

    offering_id uuid
        references public.offerings(id)
        on update cascade
        on delete cascade,

    tuition_amount numeric,
    tuition_currency text,

    application_deadline date,

    admission_requirements text,
    study_language jsonb,

    scholarship_info jsonb,
    visa_info jsonb,
    living_cost_info jsonb,

    source_url text,

    valid_from timestamptz not null default now(),
    valid_until timestamptz,

    last_verified_at timestamptz,

    source_metadata jsonb not null default '{}'::jsonb,

    created_at timestamptz not null default now()
);


create index if not exists programme_enrichment_programme_idx
    on public.programme_enrichment(programme_id);

create index if not exists programme_enrichment_offering_idx
    on public.programme_enrichment(offering_id);

create index if not exists programme_enrichment_valid_idx
    on public.programme_enrichment(
        programme_id,
        valid_from,
        valid_until
    );


-- ============================================================
-- DATASET IMPORTS / VERSION AUDIT
-- ============================================================

create table if not exists public.dataset_imports (
    id uuid primary key default gen_random_uuid(),

    country_code text not null
        references public.countries(code)
        on update cascade
        on delete restrict,

    dataset_version text,

    match_ready_path text,
    source_hash text,

    records_read integer,
    programmes_inserted integer,
    programmes_updated integer,
    offerings_inserted integer,
    offerings_updated integer,
    providers_inserted integer,
    providers_updated integer,

    started_at timestamptz,
    completed_at timestamptz,

    status text not null,

    report jsonb not null default '{}'::jsonb,

    created_at timestamptz not null default now()
);


create index if not exists dataset_imports_country_idx
    on public.dataset_imports(country_code);

create index if not exists dataset_imports_status_idx
    on public.dataset_imports(status);


-- ============================================================
-- UPDATE TIMESTAMP FUNCTION
-- ============================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;


drop trigger if exists countries_set_updated_at
    on public.countries;

create trigger countries_set_updated_at
before update on public.countries
for each row
execute function public.set_updated_at();


drop trigger if exists providers_set_updated_at
    on public.providers;

create trigger providers_set_updated_at
before update on public.providers
for each row
execute function public.set_updated_at();


drop trigger if exists programmes_set_updated_at
    on public.programmes;

create trigger programmes_set_updated_at
before update on public.programmes
for each row
execute function public.set_updated_at();


drop trigger if exists offerings_set_updated_at
    on public.offerings;

create trigger offerings_set_updated_at
before update on public.offerings
for each row
execute function public.set_updated_at();
"""


def main():
    print(
        "V5.247 — GENERATE SUPABASE TARGET SCHEMA"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  Supabase connections:   0")
    print("  SQL execution:          0")
    print("  dataset modification:   0")
    print("  mapping modification:   0")
    print()

    if not APPROVAL_PATH.exists():
        print(
            f"FAIL: approval file missing: "
            f"{APPROVAL_PATH}"
        )
        return 1

    approval = json.loads(
        APPROVAL_PATH.read_text(
            encoding="utf-8"
        )
    )

    if (
        approval.get("status")
        !=
        "GLOBAL_CANONICAL_MAPPING_HUMAN_APPROVAL_PASS"
    ):
        print(
            "FAIL: human mapping approval "
            "gate not confirmed."
        )
        return 1

    countries = approval.get(
        "countries",
        []
    )

    approved_human = 0
    not_available = 0
    invalid = []

    for country in countries:
        for concept, info in (
            country.get(
                "concepts",
                {}
            ).items()
        ):
            status = info.get(
                "status"
            )

            if status == "APPROVED_HUMAN":
                approved_human += 1

            elif status == "NOT_AVAILABLE":
                not_available += 1

                if (
                    info.get(
                        "canonicalNullPolicy"
                    )
                    != "PRESERVE_NULL"
                ):
                    invalid.append(
                        f"{country['countryCode']}:"
                        f"{concept}:bad null policy"
                    )

            else:
                invalid.append(
                    f"{country['countryCode']}:"
                    f"{concept}:{status}"
                )

    checks = {
        "countries_15":
            len(countries) == 15,

        "approved_human_118":
            approved_human == 118,

        "not_available_47":
            not_available == 47,

        "invalid_mapping_statuses_0":
            len(invalid) == 0,

        "human_approval_confirmed":
            approval.get(
                "humanApproval",
                {}
            ).get(
                "approved"
            )
            is True,
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(failed) == 0
        and len(invalid) == 0
    )

    if quality_pass:
        SQL_PATH.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        SQL_PATH.write_text(
            SQL.strip() + "\n",
            encoding="utf-8",
        )

    status = (
        "SUPABASE_TARGET_SCHEMA_GENERATION_PASS"
        if quality_pass
        else
        "SUPABASE_TARGET_SCHEMA_GENERATION_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.247",

        "input":
            str(APPROVAL_PATH),

        "sqlOutput": (
            str(SQL_PATH)
            if quality_pass
            else None
        ),

        "tables": [
            "countries",
            "providers",
            "programmes",
            "offerings",
            "programme_enrichment",
            "dataset_imports",
        ],

        "approvedHumanMappings":
            approved_human,

        "notAvailableMappings":
            not_available,

        "invalidMappings":
            invalid,

        "checks":
            checks,

        "failedChecks":
            failed,

        "qualityPass":
            quality_pass,

        "status":
            status,

        "constraints": {
            "networkRequests": 0,
            "supabaseConnections": 0,
            "sqlExecution": 0,
            "datasetModified": False,
            "mappingModified": False,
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
        ) + "\n",
        encoding="utf-8",
    )

    print("SCHEMA")
    print("-" * 78)
    print("countries")
    print("providers")
    print("programmes")
    print("offerings")
    print("programme_enrichment")
    print("dataset_imports")

    print()
    print("MAPPING PRECONDITION")
    print("-" * 78)

    print(
        f"Human-approved mappings: "
        f"{approved_human}"
    )

    print(
        f"NOT_AVAILABLE mappings: "
        f"{not_available}"
    )

    print(
        f"Invalid mappings: "
        f"{len(invalid)}"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f'{"PASS" if passed else "FAIL"} '
            f'| {name}'
        )

    print()
    print(
        f"Failed checks: {len(failed)}"
    )

    print(
        f"Quality pass: {quality_pass}"
    )

    print(
        f"Status: {status}"
    )

    if quality_pass:
        print(
            f"SQL: {SQL_PATH}"
        )

    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print("NO SQL EXECUTED.")
    print("NO SUPABASE CONNECTION PERFORMED.")
    print("NO DATASET MODIFIED.")
    print("NO MATCHING MODIFIED.")
    print("NO APP.TSX MODIFIED.")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
