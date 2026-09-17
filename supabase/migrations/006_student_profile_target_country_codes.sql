-- Branch-only migration for destination-aware student profiles.
-- Keep legacy target_countries uuid[] untouched for backwards compatibility.
-- The matching engine and frontend use ISO 3166-1 alpha-2 codes (for example CA, FR).

alter table public.student_profiles
  add column if not exists target_country_codes text[] not null default '{}'::text[];

alter table public.student_profiles
  drop constraint if exists student_profiles_target_country_codes_iso2_check;

alter table public.student_profiles
  add constraint student_profiles_target_country_codes_iso2_check
  check (
    target_country_codes <@ array[
      'AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','CA'
    ]::text[]
  );

comment on column public.student_profiles.target_country_codes is
  'Requested study destinations as ISO 3166-1 alpha-2 codes. EU27 and CA are currently supported.';
