-- 005_source_pipeline_staging.sql
-- Adds provenance/change-detection fields to the existing staging table.
-- Safe to run repeatedly.

alter table scraped_data_staging
  add column if not exists source_type text,
  add column if not exists institution_hint text,
  add column if not exists program_hint text,
  add column if not exists page_title text,
  add column if not exists http_status integer,
  add column if not exists robots_allowed boolean,
  add column if not exists content_hash text,
  add column if not exists raw_text text,
  add column if not exists extracted_payload jsonb default '{}'::jsonb,
  add column if not exists fetched_at timestamptz,
  add column if not exists error_message text;

create index if not exists idx_scraped_staging_source_url
  on scraped_data_staging(source_url);

create index if not exists idx_scraped_staging_content_hash
  on scraped_data_staging(content_hash);

create index if not exists idx_scraped_staging_review_queue
  on scraped_data_staging(reviewed, fetched_at desc);

-- RLS should already be enabled with no anon/public policy.
-- Keep this table server-side only.
