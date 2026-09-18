-- Programme-level prerequisite metadata for conservative academic gating.
-- Nullable by design: absence of verified data must never be interpreted as
-- absence of prerequisites.

alter table public.catalogue_programmes
  add column if not exists required_subjects text[] null,
  add column if not exists prerequisite_status text not null default 'unverified',
  add column if not exists prerequisite_source text null;

alter table public.catalogue_programmes
  drop constraint if exists catalogue_programmes_prerequisite_status_check;

alter table public.catalogue_programmes
  add constraint catalogue_programmes_prerequisite_status_check
  check (prerequisite_status in ('unverified', 'verified'));

comment on column public.catalogue_programmes.required_subjects is
  'Canonical prerequisite subject names. Populate only from verified official programme/admission sources.';
comment on column public.catalogue_programmes.prerequisite_status is
  'verified only when required_subjects are supported by prerequisite_source; otherwise unverified.';
comment on column public.catalogue_programmes.prerequisite_source is
  'Official university/admissions URL supporting the structured prerequisite subjects.';
