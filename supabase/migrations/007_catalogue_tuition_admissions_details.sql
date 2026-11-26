-- Preserve programme and provider fee/admissions fallbacks with their source links.
-- Safe to apply repeatedly.

alter table public.catalogue_offerings
  add column if not exists tuition_details text,
  add column if not exists tuition_url text,
  add column if not exists application_url text;

alter table public.catalogue_providers
  add column if not exists admissions_url text,
  add column if not exists tuition_numeric numeric,
  add column if not exists tuition_raw text,
  add column if not exists tuition_currency text,
  add column if not exists tuition_details text,
  add column if not exists tuition_url text;

alter table public.scraped_data_staging
  add column if not exists tuition_details text,
  add column if not exists tuition_url text,
  add column if not exists admissions_url text;

comment on column public.catalogue_offerings.tuition_details is
  'Official tuition context, including audience, preparatory fees, payment splits, and fee periods.';
comment on column public.catalogue_offerings.tuition_url is
  'Official source for programme-specific tuition information.';
comment on column public.catalogue_offerings.application_url is
  'Official programme-specific application or admissions procedure URL.';
comment on column public.catalogue_providers.admissions_url is
  'Official university-level admissions procedure fallback URL.';
comment on column public.catalogue_providers.tuition_numeric is
  'University-level tuition amount fallback when programme-specific fees are unavailable.';
comment on column public.catalogue_providers.tuition_raw is
  'Official university-level tuition amount or range, preserved as published.';
comment on column public.catalogue_providers.tuition_details is
  'Official university-level tuition information used when programme fees are unavailable.';
comment on column public.catalogue_providers.tuition_url is
  'Official university-level tuition page fallback URL.';
