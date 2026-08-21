import 'dotenv/config';

const supabaseUrl =
  process.env.VITE_SUPABASE_URL;

const supabaseAnonKey =
  process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'FAIL: VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY missing'
  );
  process.exit(1);
}

const { createClient } = await import(
  '@supabase/supabase-js'
);

const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey,
);

const { data, error } = await supabase
  .from('catalogue_programmes')
  .select(`
    id,
    name,
    country_code,
    matching_level,
    field_of_study,
    study_language,
    source_url,
    primary_provider_id,
    provider:catalogue_providers!catalogue_programmes_primary_provider_id_fkey(
      name,
      city
    ),
    offerings:catalogue_offerings(
      location,
      study_language,
      tuition_numeric,
      tuition_raw,
      tuition_currency,
      application_deadline,
      source_url
    )
  `)
  .not('matching_level', 'is', null)
  .limit(20);

if (error) {
  console.error('QUERY FAIL');
  console.error(error);
  process.exit(1);
}

console.log('QUERY PASS');
console.log('Rows:', data?.length ?? 0);
console.log();

for (const row of data ?? []) {
  console.log({
    id: row.id,
    name: row.name,
    country_code: row.country_code,
    matching_level: row.matching_level,
    provider: row.provider,
    offerings_count:
      Array.isArray(row.offerings)
        ? row.offerings.length
        : 0,
  });
}
