#!/usr/bin/env python3

import json
import sys
from pathlib import Path


BASE_APPROVAL = Path(
    "scripts/data/v5-discovery/"
    "v5246d-human-approved-canonical-mappings.json"
)

IDENTITY_APPROVAL = Path(
    "scripts/data/v5-discovery/"
    "v5248c-human-approved-identity-remediation.json"
)

SQL_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5247a-supabase-revised-identity-schema.sql"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5247a-supabase-revised-identity-schema-report.json"
)


SQL = r"""
-- ============================================================
-- V5.247A — UNIMATCH / DAI REVISED SUPABASE IDENTITY SCHEMA
--
-- GENERATED OFFLINE
-- NOT EXECUTED
--
-- IDENTITY PRINCIPLES:
--
-- 1. source_programme_id MAY be NULL.
--
-- 2. Every programme MUST have:
--      source_identity_type
--      source_identity JSONB
--
-- 3. explicit_single:
--      one explicit source identity field
--
-- 4. explicit_composite:
--      several explicit source fields, preserved losslessly
--
-- 5. NO synthetic identity is stored as source identity.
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
    updated_at timestamptz not null default now()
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

    -- Optional explicit single ID from source.
    source_programme_id text,

    -- REQUIRED canonical description of source identity.
    source_identity_type text not null
        check (
            source_identity_type in (
                'explicit_single',
                'explicit_composite'
            )
        ),

    source_identity jsonb not null,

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

    constraint programmes_source_identity_not_empty
        check (
            source_identity <> '{}'::jsonb
        )
);


-- JSONB identity can support both single and composite
-- explicit source identities.
create unique index if not exists
    programmes_country_source_identity_uq
on public.programmes (
    country_code,
    source_identity_type,
    source_identity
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


-- ============================================================
-- DATASET IMPORT AUDIT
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


-- ============================================================
-- UPDATED_AT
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


def load(path):
    if not path.exists():
        raise RuntimeError(
            f"missing required file: {path}"
        )

    return json.loads(
        path.read_text(
            encoding="utf-8"
        )
    )


def main():
    print(
        "V5.247A — REVISED SUPABASE IDENTITY SCHEMA"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  Supabase connections:   0")
    print("  SQL execution:          0")
    print("  dataset modification:   0")
    print("  identity invention:     0")
    print()

    try:
        mapping = load(
            BASE_APPROVAL
        )

        remediation = load(
            IDENTITY_APPROVAL
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    mapping_ok = (
        mapping.get(
            "status"
        )
        ==
        "GLOBAL_CANONICAL_MAPPING_HUMAN_APPROVAL_PASS"
    )

    remediation_ok = (
        remediation.get(
            "status"
        )
        ==
        "NL_IT_IDENTITY_REMEDIATION_HUMAN_APPROVAL_PASS"
    )

    nl = remediation.get(
        "countries",
        {}
    ).get(
        "NL",
        {}
    )

    it = remediation.get(
        "countries",
        {}
    ).get(
        "IT",
        {}
    )

    checks = {
        "base_mapping_human_approved":
            mapping_ok,

        "identity_remediation_human_approved":
            remediation_ok,

        "nl_explicit_single":
            (
                nl.get(
                    "identityType"
                )
                == "explicit_single"
                and nl.get(
                    "sourceField"
                )
                == "source_record_id"
            ),

        "italy_explicit_composite":
            (
                it.get(
                    "identityType"
                )
                == "explicit_composite"
            ),

        "italy_explicit_components_exact":
            (
                it.get(
                    "sourceFields"
                )
                == [
                    "program_name",
                    "institution",
                    "degree_class_code",
                    "city",
                ]
            ),

        "synthetic_identity_0":
            (
                nl.get(
                    "synthetic"
                )
                is False
                and it.get(
                    "synthetic"
                )
                is False
            ),
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(
            failed
        )
        == 0
    )

    if quality_pass:
        SQL_PATH.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        SQL_PATH.write_text(
            SQL.strip()
            + "\n",
            encoding="utf-8",
        )

    status = (
        "SUPABASE_REVISED_IDENTITY_SCHEMA_GENERATION_PASS"
        if quality_pass
        else
        "SUPABASE_REVISED_IDENTITY_SCHEMA_GENERATION_NEEDS_REVIEW"
    )

    report = {
        "version":
            "V5.247A",

        "identityModel": {
            "sourceProgrammeId":
                "nullable",

            "sourceIdentityType":
                "required",

            "sourceIdentity":
                "required JSONB",

            "supportedTypes": [
                "explicit_single",
                "explicit_composite",
            ],
        },

        "nl": {
            "identityType":
                nl.get(
                    "identityType"
                ),

            "sourceFields":
                nl.get(
                    "sourceFields"
                ),
        },

        "italy": {
            "identityType":
                it.get(
                    "identityType"
                ),

            "sourceFields":
                it.get(
                    "sourceFields"
                ),
        },

        "checks":
            checks,

        "failedChecks":
            failed,

        "qualityPass":
            quality_pass,

        "status":
            status,

        "sqlOutput": (
            str(
                SQL_PATH
            )
            if quality_pass
            else None
        ),

        "constraints": {
            "networkRequests": 0,
            "supabaseConnections": 0,
            "sqlExecution": 0,
            "datasetModification": 0,
            "identityInvention": 0,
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

    print("IDENTITY MODEL")
    print("-" * 78)

    print(
        "source_programme_id: nullable"
    )

    print(
        "source_identity_type: required"
    )

    print(
        "source_identity: required JSONB"
    )

    print()
    print("NL")
    print(
        "  explicit_single <- source_record_id"
    )

    print()
    print("IT")
    print(
        "  explicit_composite <- "
        "program_name + institution + "
        "degree_class_code + city"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in (
        checks.items()
    ):
        print(
            f'{"PASS" if passed else "FAIL"} '
            f'| {name}'
        )

    print()
    print(
        f"Failed checks: "
        f"{len(failed)}"
    )

    print(
        f"Quality pass: "
        f"{quality_pass}"
    )

    print(
        f"Status: "
        f"{status}"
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
    print("NO SYNTHETIC IDENTITY CREATED.")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(
        main()
    )
