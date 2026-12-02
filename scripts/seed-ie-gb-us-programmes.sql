-- Seed initial, source-linked programmes for Ireland, the United Kingdom,
-- and the United States. No tuition, admission thresholds, or deadlines are
-- supplied because these vary by course and applicant.
--
-- Run against Supabase with:
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f scripts/seed-ie-gb-us-programmes.sql
--
-- Writes to the legacy schema.sql tables (countries/institutions/programs)
-- and, when present, the catalogue_* tables queried by the current UI.
-- Safe to re-run: deterministic IDs are derived from the seed slugs.

BEGIN;

CREATE TEMP TABLE seed_universities (
    slug text PRIMARY KEY,
    country_code text NOT NULL,
    country_name text NOT NULL,
    region text NOT NULL,
    region_bloc text NOT NULL,
    institution_name text NOT NULL,
    city text NOT NULL,
    website text NOT NULL
) ON COMMIT DROP;

INSERT INTO seed_universities VALUES
    ('galway', 'IE', 'Ireland', 'Europe', 'EU/EEA', 'University of Galway', 'Galway', 'https://www.universityofgalway.ie/'),
    ('trinity', 'IE', 'Ireland', 'Europe', 'EU/EEA', 'Trinity College Dublin', 'Dublin', 'https://www.tcd.ie/'),
    ('ucd', 'IE', 'Ireland', 'Europe', 'EU/EEA', 'University College Dublin', 'Dublin', 'https://www.ucd.ie/'),
    ('ucc', 'IE', 'Ireland', 'Europe', 'EU/EEA', 'University College Cork', 'Cork', 'https://www.ucc.ie/'),
    ('manchester', 'GB', 'United Kingdom', 'Europe', 'none', 'University of Manchester', 'Manchester', 'https://www.manchester.ac.uk/'),
    ('edinburgh', 'GB', 'United Kingdom', 'Europe', 'none', 'University of Edinburgh', 'Edinburgh', 'https://www.ed.ac.uk/'),
    ('leeds', 'GB', 'United Kingdom', 'Europe', 'none', 'University of Leeds', 'Leeds', 'https://www.leeds.ac.uk/'),
    ('kings', 'GB', 'United Kingdom', 'Europe', 'none', 'King''s College London', 'London', 'https://www.kcl.ac.uk/'),
    ('asu', 'US', 'United States', 'North America', 'none', 'Arizona State University', 'Tempe', 'https://www.asu.edu/'),
    ('purdue', 'US', 'United States', 'North America', 'none', 'Purdue University', 'West Lafayette', 'https://www.purdue.edu/'),
    ('illinois', 'US', 'United States', 'North America', 'none', 'University of Illinois Urbana-Champaign', 'Urbana-Champaign', 'https://illinois.edu/'),
    ('northeastern', 'US', 'United States', 'North America', 'none', 'Northeastern University', 'Boston', 'https://www.northeastern.edu/');

CREATE TEMP TABLE seed_programmes (
    university_slug text NOT NULL REFERENCES seed_universities(slug),
    slug text PRIMARY KEY,
    name text NOT NULL,
    degree text NOT NULL,
    matching_level text NOT NULL CHECK (matching_level IN ('undergraduate', 'postgraduate')),
    field_of_study text NOT NULL,
    source_url text NOT NULL,
    currency text NOT NULL
) ON COMMIT DROP;

INSERT INTO seed_programmes VALUES
    ('galway', 'galway-bsc-computer-science-it', 'Bachelor of Science (Computer Science and Information Technology)', 'BSc', 'undergraduate', 'Computer Science', 'https://www.universityofgalway.ie/courses/undergraduate-courses/computer-science-and-information-technology.html', 'EUR'),
    ('galway', 'galway-msc-applied-psychology', 'Applied Psychology (MSc)', 'MSc', 'postgraduate', 'Applied Psychology', 'https://www.universityofgalway.ie/courses/taught-postgraduate-courses/applied-psychology.html', 'EUR'),
    ('trinity', 'trinity-ba-computer-science', 'Computer Science', 'BA (Moderatorship)', 'undergraduate', 'Computer Science', 'https://www.tcd.ie/courses/undergraduate/courses/computer-science/', 'EUR'),
    ('trinity', 'trinity-msc-electronic-information-engineering', 'Electronic Information Engineering', 'MSc', 'postgraduate', 'Electronic Information Engineering', 'https://www.tcd.ie/courses/postgraduate/courses/electronic-information-engineering-msc--pgraddip--pgradcert/', 'EUR'),
    ('ucd', 'ucd-bsc-computer-science', 'Computer Science', 'BSc', 'undergraduate', 'Computer Science', 'https://www.ucd.ie/courses/bsc-computer-science', 'EUR'),
    ('ucd', 'ucd-msc-computer-science-negotiated-learning', 'Computer Science (Negotiated Learning)', 'MSc', 'postgraduate', 'Computer Science', 'https://www.ucd.ie/graduatecourses/', 'EUR'),
    ('ucc', 'ucc-bsc-computer-science', 'Computer Science', 'BSc (Hons)', 'undergraduate', 'Computer Science', 'https://www.ucc.ie/en/ck401/', 'EUR'),
    ('ucc', 'ucc-msc-biotechnology', 'Biotechnology', 'MSc', 'postgraduate', 'Biotechnology', 'https://www.ucc.ie/en/ckr01/', 'EUR'),

    ('manchester', 'manchester-bsc-computer-science', 'BSc Computer Science', 'BSc', 'undergraduate', 'Computer Science', 'https://www.manchester.ac.uk/study/undergraduate/courses/2027/00560/bsc-computer-science/', 'GBP'),
    ('manchester', 'manchester-msc-advanced-computer-science', 'MSc Advanced Computer Science', 'MSc', 'postgraduate', 'Computer Science', 'https://www.cs.manchester.ac.uk/study/masters/', 'GBP'),
    ('edinburgh', 'edinburgh-bsc-computer-science', 'Computer Science', 'BSc', 'undergraduate', 'Computer Science', 'https://study.ed.ac.uk/programmes/undergraduate-a-z', 'GBP'),
    ('edinburgh', 'edinburgh-msc-artificial-intelligence', 'Artificial Intelligence MSc', 'MSc', 'postgraduate', 'Artificial Intelligence', 'https://study.ed.ac.uk/programmes/postgraduate-taught/107-artificial-intelligence', 'GBP'),
    ('leeds', 'leeds-bsc-computer-science', 'Computer Science', 'BSc', 'undergraduate', 'Computer Science', 'https://courses.leeds.ac.uk/', 'GBP'),
    ('leeds', 'leeds-msc-data-science-analytics', 'Data Science and Analytics', 'MSc', 'postgraduate', 'Data Science and Analytics', 'https://courses.leeds.ac.uk/', 'GBP'),
    ('kings', 'kings-bsc-computer-science', 'Computer Science BSc', 'BSc', 'undergraduate', 'Computer Science', 'https://www.kcl.ac.uk/study/undergraduate/courses/computer-science-bsc', 'GBP'),
    ('kings', 'kings-msc-artificial-intelligence', 'Artificial Intelligence MSc', 'MSc', 'postgraduate', 'Artificial Intelligence', 'https://www.kcl.ac.uk/study/postgraduate-taught/courses/artificial-intelligence-msc', 'GBP'),

    ('asu', 'asu-bs-computer-science', 'Computer Science, BS', 'BS', 'undergraduate', 'Computer Science', 'https://degrees.asu.edu/bachelors/major/ASU00/ESCSEBS/computer-science', 'USD'),
    ('asu', 'asu-ms-computer-science', 'Computer Science, MS', 'MS', 'postgraduate', 'Computer Science', 'https://degrees.asu.edu/masters-phd/', 'USD'),
    ('purdue', 'purdue-bs-computer-science', 'Computer Science, BS', 'BS', 'undergraduate', 'Computer Science', 'https://www.cs.purdue.edu/undergraduate/curriculum/bachelor.html', 'USD'),
    ('purdue', 'purdue-ms-computer-science', 'Computer Science, MS', 'MS', 'postgraduate', 'Computer Science', 'https://www.cs.purdue.edu/graduate/curriculum/masters.html', 'USD'),
    ('illinois', 'illinois-bs-computer-science', 'Computer Science, BS', 'BS', 'undergraduate', 'Computer Science', 'https://catalog.illinois.edu/undergraduate/engineering/computer-science-bs/', 'USD'),
    ('illinois', 'illinois-master-computer-science', 'Master of Computer Science', 'MCS', 'postgraduate', 'Computer Science', 'https://cs.illinois.edu/academics/graduate/professional-mcs', 'USD'),
    ('northeastern', 'northeastern-bs-computer-science', 'Computer Science, BS', 'BS', 'undergraduate', 'Computer Science', 'https://www.khoury.northeastern.edu/programs/', 'USD'),
    ('northeastern', 'northeastern-ms-computer-science', 'Computer Science, MS', 'MS', 'postgraduate', 'Computer Science', 'https://www.khoury.northeastern.edu/programs/', 'USD');

DO $$
DECLARE
    has_legacy boolean := to_regclass('public.countries') IS NOT NULL
        AND to_regclass('public.institutions') IS NOT NULL
        AND to_regclass('public.programs') IS NOT NULL;
    has_catalogue boolean := to_regclass('public.catalogue_countries') IS NOT NULL
        AND to_regclass('public.catalogue_providers') IS NOT NULL
        AND to_regclass('public.catalogue_programmes') IS NOT NULL;
BEGIN
    IF NOT has_legacy AND NOT has_catalogue THEN
        RAISE EXCEPTION
            'Neither schema.sql tables nor the current catalogue_* tables are present';
    END IF;

    IF has_legacy THEN
        INSERT INTO public.countries (name, iso_code, region, region_bloc)
        SELECT DISTINCT country_name, country_code, region, region_bloc
        FROM seed_universities
        ON CONFLICT (iso_code) DO UPDATE
        SET name = EXCLUDED.name,
            region = EXCLUDED.region,
            region_bloc = EXCLUDED.region_bloc;

        INSERT INTO public.institutions (
            id, name, country_id, city, institution_type, source_tier
        )
        SELECT
            md5('unimatch-ie-gb-us-v1:provider:' || u.slug)::uuid,
            u.institution_name,
            c.id,
            u.city,
            CASE WHEN u.slug = 'northeastern' THEN 'private' ELSE 'public' END,
            1
        FROM seed_universities u
        JOIN public.countries c ON c.iso_code = u.country_code
        ON CONFLICT (id) DO UPDATE
        SET name = EXCLUDED.name,
            country_id = EXCLUDED.country_id,
            city = EXCLUDED.city,
            institution_type = EXCLUDED.institution_type,
            source_tier = EXCLUDED.source_tier;

        INSERT INTO public.programs (
            id, institution_id, name, degree_level, field_of_study,
            language, tuition_currency, application_url
        )
        SELECT
            md5('unimatch-ie-gb-us-v1:programme:' || p.slug)::uuid,
            md5('unimatch-ie-gb-us-v1:provider:' || u.slug)::uuid,
            p.name,
            p.matching_level,
            p.field_of_study,
            'English',
            p.currency,
            p.source_url
        FROM seed_programmes p
        JOIN seed_universities u ON u.slug = p.university_slug
        ON CONFLICT (id) DO UPDATE
        SET institution_id = EXCLUDED.institution_id,
            name = EXCLUDED.name,
            degree_level = EXCLUDED.degree_level,
            field_of_study = EXCLUDED.field_of_study,
            language = EXCLUDED.language,
            tuition_currency = EXCLUDED.tuition_currency,
            application_url = EXCLUDED.application_url;
    END IF;

    IF has_catalogue THEN
        INSERT INTO public.catalogue_countries (
            code, name, dataset_status, match_ready_path
        )
        SELECT DISTINCT country_code, country_name, 'FROZEN', NULL
        FROM seed_universities
        ON CONFLICT (code) DO UPDATE
        SET name = EXCLUDED.name;

        INSERT INTO public.catalogue_providers (
            id, country_code, name, city, website, source_metadata
        )
        SELECT
            md5('unimatch-ie-gb-us-v1:provider:' || u.slug)::uuid,
            u.country_code,
            u.institution_name,
            u.city,
            u.website,
            jsonb_build_object('seed_batch', 'ie-gb-us-programmes-v1', 'source_url', u.website)
        FROM seed_universities u
        ON CONFLICT (id) DO UPDATE
        SET country_code = EXCLUDED.country_code,
            name = EXCLUDED.name,
            city = EXCLUDED.city,
            website = EXCLUDED.website,
            source_metadata = EXCLUDED.source_metadata;

        INSERT INTO public.catalogue_programmes (
            id, country_code, source_programme_id, source_identity_type,
            source_identity, primary_provider_id, name, degree, study_level,
            matching_level, field_of_study, study_language, source_url,
            source_metadata
        )
        SELECT
            md5('unimatch-ie-gb-us-v1:programme:' || p.slug)::uuid,
            u.country_code,
            NULL,
            'explicit_single',
            jsonb_build_object('official_url', p.source_url),
            md5('unimatch-ie-gb-us-v1:provider:' || u.slug)::uuid,
            p.name,
            p.degree,
            p.matching_level,
            p.matching_level,
            to_jsonb(p.field_of_study),
            to_jsonb('English'::text),
            p.source_url,
            jsonb_build_object(
                'seed_batch', 'ie-gb-us-programmes-v1',
                'source_type', 'official_university_catalogue'
            )
        FROM seed_programmes p
        JOIN seed_universities u ON u.slug = p.university_slug
        ON CONFLICT (id) DO UPDATE
        SET country_code = EXCLUDED.country_code,
            source_identity_type = EXCLUDED.source_identity_type,
            source_identity = EXCLUDED.source_identity,
            primary_provider_id = EXCLUDED.primary_provider_id,
            name = EXCLUDED.name,
            degree = EXCLUDED.degree,
            study_level = EXCLUDED.study_level,
            matching_level = EXCLUDED.matching_level,
            field_of_study = EXCLUDED.field_of_study,
            study_language = EXCLUDED.study_language,
            source_url = EXCLUDED.source_url,
            source_metadata = EXCLUDED.source_metadata;
    END IF;

    IF has_legacy AND (
        SELECT count(*)
        FROM public.programs
        WHERE id IN (
            SELECT md5('unimatch-ie-gb-us-v1:programme:' || slug)::uuid
            FROM seed_programmes
        )
    ) <> 24 THEN
        RAISE EXCEPTION 'Legacy programme seed verification failed';
    END IF;

    IF has_catalogue AND (
        SELECT count(*)
        FROM public.catalogue_programmes
        WHERE source_metadata->>'seed_batch' = 'ie-gb-us-programmes-v1'
          AND matching_level IN ('undergraduate', 'postgraduate')
    ) <> 24 THEN
        RAISE EXCEPTION 'Catalogue programme seed verification failed';
    END IF;
END
$$;

COMMIT;
