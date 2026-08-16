-- ============================================================================
-- University Matching Platform — Supabase Schema
-- Translates the Matching Engine Technical Spec (Section 2) into deployable
-- Postgres/Supabase tables, with Row Level Security and starter seed data.
--
-- HOW TO RUN: Supabase Dashboard -> SQL Editor -> New query -> paste this
-- entire file -> Run. Safe to run once on an empty project.
--
-- IMPORTANT: Seed data marked "PLACEHOLDER" is NOT verified real-world data.
-- It exists only to test the schema end-to-end. Do not present it to real
-- students as fact — replace with verified data per the Data Access
-- Strategy document before launch.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Reference tables
-- ----------------------------------------------------------------------------

create table countries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  iso_code text not null unique,
  region text,
  region_bloc text check (region_bloc in ('Africa', 'EU/EEA', 'none')) default 'none',
  created_at timestamptz not null default now()
);

create table grading_scales (
  id uuid primary key default gen_random_uuid(),
  name text not null, -- e.g. "0-20 scale", "WAEC letter grade", "Percentage"
  created_at timestamptz not null default now()
);

create table qualification_types (
  id uuid primary key default gen_random_uuid(),
  country_id uuid not null references countries(id) on delete cascade,
  name text not null, -- e.g. "Baccalauréat", "GCE A-Level", "WAEC/WASSCE"
  level text not null check (level in ('secondary', 'undergraduate', 'postgraduate')),
  typical_duration_years numeric,
  grading_scale_id uuid not null references grading_scales(id),
  medium_of_instruction text not null check (medium_of_instruction in ('English', 'French', 'Bilingual', 'Other')),
  created_at timestamptz not null default now()
);

create table grade_conversion_map (
  id uuid primary key default gen_random_uuid(),
  grading_scale_id uuid not null references grading_scales(id) on delete cascade,
  source_grade text not null, -- e.g. "A1", "14", "Assez Bien"
  canonical_percentage numeric not null check (canonical_percentage between 0 and 100),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. Institutions and programs
-- ----------------------------------------------------------------------------

create table institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country_id uuid not null references countries(id),
  city text,
  latitude numeric,
  longitude numeric,
  recognition_status text,
  institution_type text, -- public / private
  eter_id text, -- links back to the ETER record, per Data Access Strategy
  source_tier int check (source_tier in (1, 2, 3)),
  created_at timestamptz not null default now()
);

create table programs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references institutions(id) on delete cascade,
  name text not null,
  degree_level text not null check (degree_level in ('undergraduate', 'postgraduate')),
  field_of_study text not null,
  language text not null check (language in ('English', 'French', 'Bilingual', 'Other')),
  duration_months int,
  tuition_amount numeric,
  tuition_currency text default 'EUR',
  next_intake_date date,
  application_opens_date date,
  application_url text,
  language_waiver_countries uuid[] default '{}', -- array of country_id with explicit waivers
  created_at timestamptz not null default now()
);

create table admission_requirements (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null unique references programs(id) on delete cascade,
  min_grade_canonical numeric not null check (min_grade_canonical between 0 and 100),
  required_tests jsonb default '[]',
  language_cert_required jsonb default '{}',
  required_documents jsonb default '[]',
  last_verified_at timestamptz,
  confidence_score numeric check (confidence_score between 0 and 1) default 0.5,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. Students, orders, results, reports
-- ----------------------------------------------------------------------------

create table students (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  whatsapp_number text,
  created_at timestamptz not null default now()
);

create table student_profiles (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  home_country_id uuid not null references countries(id),
  qualification_type_id uuid not null references qualification_types(id),
  raw_grades jsonb default '{}',
  test_scores jsonb default '{}',
  degree_level_target text check (degree_level_target in ('undergraduate', 'postgraduate')),
  fields_of_interest text[] default '{}',
  target_countries uuid[] default '{}',
  language_cert_held jsonb default '{}',
  created_at timestamptz not null default now()
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  amount numeric not null,
  currency text not null default 'EUR',
  payment_status text not null check (payment_status in ('pending', 'paid', 'failed', 'refunded')) default 'pending',
  payment_ref text, -- real Stripe payment_intent id, verified server-side
  created_at timestamptz not null default now()
);

create table match_results (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  program_id uuid not null references programs(id),
  composite_score numeric not null,
  grade_margin numeric not null,
  tier text not null check (tier in ('Easy', 'Moderate', 'Hard')),
  rank int not null,
  created_at timestamptz not null default now()
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  pdf_path text,
  emailed_at timestamptz,
  whatsapp_sent_at timestamptz,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. Embassies
-- ----------------------------------------------------------------------------

create table embassies (
  id uuid primary key default gen_random_uuid(),
  home_country_id uuid not null references countries(id),
  destination_country_id uuid not null references countries(id),
  city text,
  address text,
  contact_info text,
  is_verified boolean not null default false, -- true only once a human has confirmed this is real/current
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 5. Indexes
-- ----------------------------------------------------------------------------

create index idx_qualification_types_country on qualification_types(country_id);
create index idx_grade_conversion_map_scale on grade_conversion_map(grading_scale_id);
create index idx_institutions_country on institutions(country_id);
create index idx_programs_institution on programs(institution_id);
create index idx_admission_requirements_program on admission_requirements(program_id);
create index idx_embassies_pair on embassies(home_country_id, destination_country_id);
create index idx_student_profiles_student on student_profiles(student_id);
create index idx_orders_student on orders(student_id);
create index idx_match_results_order on match_results(order_id);

-- ----------------------------------------------------------------------------
-- 6. Row Level Security
--
-- Reference/catalog tables (countries, qualification_types, institutions,
-- programs, admission_requirements, embassies, grading_scales,
-- grade_conversion_map) are safe for public read access via the anon key —
-- this is the data the matching UI needs to query directly from the browser.
--
-- Tables containing personal or payment data (students, student_profiles,
-- orders, match_results, reports) are locked down. No public policy is
-- created for them. Writes to these tables should go through a Supabase
-- Edge Function using the service_role key (never exposed to the browser),
-- which is also where Stripe payment status should be verified server-side
-- before an order is marked "paid" — do not trust a client-side redirect
-- alone to unlock content.
-- ----------------------------------------------------------------------------

alter table countries enable row level security;
alter table grading_scales enable row level security;
alter table qualification_types enable row level security;
alter table grade_conversion_map enable row level security;
alter table institutions enable row level security;
alter table programs enable row level security;
alter table admission_requirements enable row level security;
alter table embassies enable row level security;

create policy "Public read access" on countries for select using (true);
create policy "Public read access" on grading_scales for select using (true);
create policy "Public read access" on qualification_types for select using (true);
create policy "Public read access" on grade_conversion_map for select using (true);
create policy "Public read access" on institutions for select using (true);
create policy "Public read access" on programs for select using (true);
create policy "Public read access" on admission_requirements for select using (true);
create policy "Public read access" on embassies for select using (true);

alter table students enable row level security;
alter table student_profiles enable row level security;
alter table orders enable row level security;
alter table match_results enable row level security;
alter table reports enable row level security;
-- Intentionally no policies added for these five tables: default-deny.
-- Access them only via a service_role Edge Function.

-- ============================================================================
-- SEED DATA — Tier 1 countries, qualification types, and a small set of
-- sample institutions/programs, per the Matching Engine Technical Spec.
-- PLACEHOLDER values (tuition, min grades, embassy addresses) are for
-- testing the pipeline only — not verified, not for production display.
-- ============================================================================

-- Grading scales
insert into grading_scales (id, name) values
  ('00000000-0000-0000-0000-000000000001', 'Scale 0-20'),
  ('00000000-0000-0000-0000-000000000002', 'WAEC/GCE letter grade'),
  ('00000000-0000-0000-0000-000000000003', 'Percentage 0-100');

-- Countries: African Tier 1 sources + initial EU/EEA sources + European destinations
insert into countries (id, name, iso_code, region, region_bloc) values
  ('10000000-0000-0000-0000-000000000001', 'Nigeria', 'NG', 'West Africa', 'Africa'),
  ('10000000-0000-0000-0000-000000000002', 'Cameroon', 'CM', 'Central Africa', 'Africa'),
  ('10000000-0000-0000-0000-000000000003', 'Ghana', 'GH', 'West Africa', 'Africa'),
  ('10000000-0000-0000-0000-000000000004', 'Kenya', 'KE', 'East Africa', 'Africa'),
  ('10000000-0000-0000-0000-000000000005', 'Senegal', 'SN', 'West Africa', 'Africa'),
  ('10000000-0000-0000-0000-000000000006', 'Côte d''Ivoire', 'CI', 'West Africa', 'Africa'),
  ('10000000-0000-0000-0000-000000000007', 'Romania', 'RO', 'Europe', 'EU/EEA'),
  ('10000000-0000-0000-0000-000000000008', 'Poland', 'PL', 'Europe', 'EU/EEA'),
  ('10000000-0000-0000-0000-000000000009', 'Bulgaria', 'BG', 'Europe', 'EU/EEA'),
  -- Destination countries appearing in current sample programs
  ('20000000-0000-0000-0000-000000000001', 'North Macedonia', 'MK', 'Europe', 'none'),
  ('20000000-0000-0000-0000-000000000002', 'Italy', 'IT', 'Europe', 'EU/EEA'),
  ('20000000-0000-0000-0000-000000000003', 'Germany', 'DE', 'Europe', 'EU/EEA'),
  ('20000000-0000-0000-0000-000000000004', 'Spain', 'ES', 'Europe', 'EU/EEA'),
  ('20000000-0000-0000-0000-000000000005', 'Finland', 'FI', 'Europe', 'EU/EEA'),
  ('20000000-0000-0000-0000-000000000006', 'Serbia', 'RS', 'Europe', 'none');

-- Qualification types (matches src/data/qualifications.ts in the frontend)
insert into qualification_types (country_id, name, level, typical_duration_years, grading_scale_id, medium_of_instruction) values
  ('10000000-0000-0000-0000-000000000001', 'WAEC / WASSCE', 'secondary', 3, '00000000-0000-0000-0000-000000000002', 'English'),
  ('10000000-0000-0000-0000-000000000001', 'NECO', 'secondary', 3, '00000000-0000-0000-0000-000000000002', 'English'),
  ('10000000-0000-0000-0000-000000000002', 'Baccalauréat', 'secondary', 3, '00000000-0000-0000-0000-000000000001', 'French'),
  ('10000000-0000-0000-0000-000000000002', 'GCE Advanced Level', 'secondary', 2, '00000000-0000-0000-0000-000000000002', 'English'),
  ('10000000-0000-0000-0000-000000000002', 'Licence (Bachelor)', 'undergraduate', 3, '00000000-0000-0000-0000-000000000001', 'French'),
  ('10000000-0000-0000-0000-000000000002', 'Master 1', 'postgraduate', 1, '00000000-0000-0000-0000-000000000001', 'French'),
  ('10000000-0000-0000-0000-000000000002', 'Master 2', 'postgraduate', 1, '00000000-0000-0000-0000-000000000001', 'French'),
  ('10000000-0000-0000-0000-000000000003', 'WASSCE', 'secondary', 3, '00000000-0000-0000-0000-000000000002', 'English'),
  ('10000000-0000-0000-0000-000000000004', 'KCSE', 'secondary', 4, '00000000-0000-0000-0000-000000000002', 'English'),
  ('10000000-0000-0000-0000-000000000005', 'Baccalauréat', 'secondary', 3, '00000000-0000-0000-0000-000000000001', 'French'),
  ('10000000-0000-0000-0000-000000000006', 'Baccalauréat', 'secondary', 3, '00000000-0000-0000-0000-000000000001', 'French'),
  ('10000000-0000-0000-0000-000000000007', 'Bacalaureat', 'secondary', 4, '00000000-0000-0000-0000-000000000001', 'Bilingual'),
  ('10000000-0000-0000-0000-000000000008', 'Matura', 'secondary', 3, '00000000-0000-0000-0000-000000000003', 'Bilingual'),
  ('10000000-0000-0000-0000-000000000009', 'Diploma za sredno obrazovanie', 'secondary', 4, '00000000-0000-0000-0000-000000000001', 'Bilingual');

-- Grade conversion map — PLACEHOLDER bands, not verified against official
-- equivalency guidance. Replace before production per Section 3 of the spec.
insert into grade_conversion_map (grading_scale_id, source_grade, canonical_percentage) values
  ('00000000-0000-0000-0000-000000000001', '20', 100),
  ('00000000-0000-0000-0000-000000000001', '16', 80),
  ('00000000-0000-0000-0000-000000000001', '14', 70),
  ('00000000-0000-0000-0000-000000000001', '12', 60),
  ('00000000-0000-0000-0000-000000000001', '10', 50),
  ('00000000-0000-0000-0000-000000000003', '100', 100),
  ('00000000-0000-0000-0000-000000000003', '80', 80),
  ('00000000-0000-0000-0000-000000000003', '60', 60),
  ('00000000-0000-0000-0000-000000000002', 'A1', 95),
  ('00000000-0000-0000-0000-000000000002', 'B2', 80),
  ('00000000-0000-0000-0000-000000000002', 'B3', 75),
  ('00000000-0000-0000-0000-000000000002', 'C4', 65),
  ('00000000-0000-0000-0000-000000000002', 'C6', 55);

-- Sample institutions and programs — PLACEHOLDER, same set as
-- src/data/sampleUniversities.ts in the frontend, for pipeline testing only.
insert into institutions (id, name, country_id, city, institution_type, source_tier) values
  ('30000000-0000-0000-0000-000000000001', 'South East European University', '20000000-0000-0000-0000-000000000001', 'Tetovo', 'private', 3),
  ('30000000-0000-0000-0000-000000000002', 'University of Bologna', '20000000-0000-0000-0000-000000000002', 'Bologna', 'public', 1),
  ('30000000-0000-0000-0000-000000000003', 'University of Bucharest', '10000000-0000-0000-0000-000000000007', 'Bucharest', 'public', 1),
  ('30000000-0000-0000-0000-000000000004', 'Sorbonne University', '20000000-0000-0000-0000-000000000002', 'Paris', 'public', 1),
  ('30000000-0000-0000-0000-000000000005', 'Technical University of Munich', '20000000-0000-0000-0000-000000000003', 'Munich', 'public', 1),
  ('30000000-0000-0000-0000-000000000006', 'University of Warsaw', '10000000-0000-0000-0000-000000000008', 'Warsaw', 'public', 1);

insert into programs (id, institution_id, name, degree_level, field_of_study, language, tuition_amount, tuition_currency, application_url) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Computer Science BSc', 'undergraduate', 'computer science', 'English', 2300, 'EUR', null),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 'Mechanical Engineering BSc', 'undergraduate', 'mechanical engineering', 'English', 2000, 'EUR', null),
  ('40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000003', 'Civil Engineering BSc', 'undergraduate', 'civil engineering', 'Bilingual', 2700, 'EUR', null),
  ('40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000004', 'Civil Engineering BSc', 'undergraduate', 'civil engineering', 'French', 3400, 'EUR', null),
  ('40000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000005', 'Civil Engineering BSc', 'undergraduate', 'civil engineering', 'English', 0, 'EUR', null),
  ('40000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000006', 'Computer Science BSc', 'undergraduate', 'computer science', 'English', 2500, 'EUR', null);

insert into admission_requirements (program_id, min_grade_canonical, confidence_score, required_documents) values
  ('40000000-0000-0000-0000-000000000001', 35, 0.3, '["Passport", "Diploma / Transcript", "Letter of motivation"]'),
  ('40000000-0000-0000-0000-000000000002', 45, 0.3, '["Passport", "Diploma / Transcript", "Letter of motivation"]'),
  ('40000000-0000-0000-0000-000000000003', 42, 0.3, '["Passport", "Diploma / Transcript", "CV"]'),
  ('40000000-0000-0000-0000-000000000004', 68, 0.3, '["Passport", "Diploma / Transcript", "Letter of recommendation"]'),
  ('40000000-0000-0000-0000-000000000005', 60, 0.3, '["Passport", "Diploma / Transcript", "Letter of motivation"]'),
  ('40000000-0000-0000-0000-000000000006', 50, 0.3, '["Passport", "Diploma / Transcript", "Language proficiency proof"]');

-- Embassies — addresses intentionally left NULL and is_verified = false.
-- These rows exist so the home_country x destination_country lookup
-- structure can be tested, but no address should be shown to a real
-- student until a human has verified it and set is_verified = true.
insert into embassies (home_country_id, destination_country_id, city, is_verified) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', null, false), -- Nigeria -> N. Macedonia
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', null, false), -- Nigeria -> Italy
  ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000007', null, false), -- Nigeria -> Romania
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', null, false), -- Nigeria -> Germany
  ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', null, false), -- Cameroon -> N. Macedonia
  ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', null, false), -- Cameroon -> Italy
  ('10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000007', null, false), -- Cameroon -> Romania
  ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', null, false), -- Cameroon -> Germany
  ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', null, false), -- Ghana -> N. Macedonia
  ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', null, false), -- Ghana -> Italy
  ('10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', null, false), -- Kenya -> N. Macedonia
  ('10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', null, false); -- Kenya -> Italy

-- ============================================================================
-- End of schema + seed. Next step: point the frontend's Supabase client at
-- these tables instead of the local sampleUniversities.ts / qualifications.ts
-- files, and move order creation + payment verification into a Supabase
-- Edge Function using the service_role key.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 8. Scraper staging table
--
-- The compliance-gated crawler (scraper.py) writes here, NOT directly into
-- admission_requirements/programs. A human reviews rows here and manually
-- promotes verified ones into the real tables. This is the review queue
-- referenced in the Data Access Strategy document (Section 6, "Low-confidence
-- extractions are flagged for human review before being published").
-- ----------------------------------------------------------------------------

create table scraped_data_staging (
  id uuid primary key default gen_random_uuid(),
  university_name text not null,
  source_url text not null,
  status text not null,
  tuition_amount_min text,
  tuition_amount_max text,
  tuition_currency text,
  min_grade_note text,
  required_documents text,
  application_deadline text,
  next_intake text,
  language_cert_required text,
  confidence_note text,
  reviewed boolean not null default false,
  reviewed_by text,
  scraped_at timestamptz not null default now()
);

alter table scraped_data_staging enable row level security;
-- No public policy — service_role only (the scraper script and your own review access).

