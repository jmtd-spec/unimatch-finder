import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const EXECUTE = process.argv.includes('--execute');

const INPUT = 'scripts/data/catalogue-v3-importable.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }
);

const COUNTRY_NAMES = {
  BG: 'Bulgaria',
  DE: 'Germany',
  ES: 'Spain',
  FI: 'Finland',
  FR: 'France',
  HU: 'Hungary',
  IT: 'Italy',
  NL: 'Netherlands',
  PL: 'Poland',
  RO: 'Romania',
};

function normalizeInstitution(name = '') {
  if (name === 'University of Warsaw - Faculty of Management') {
    return 'University of Warsaw';
  }

  return String(name).trim();
}

function validLevel(value) {
  return value === 'undergraduate' ||
    value === 'postgraduate';
}

function clean(value = '') {
  return String(value)
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------
// Only import rows with a supported degree level.
// ------------------------------------------------------------

const importRows = rows.filter(row =>
  validLevel(row.degree_level) &&
  row.program_name &&
  row.field_of_study &&
  row.source_url
);

const skipped = rows.filter(row =>
  !importRows.includes(row)
);

console.log('\n========================================');
console.log(' V3 PRODUCTION IMPORT');
console.log('========================================');

console.log(`Mode: ${EXECUTE ? 'EXECUTE' : 'DRY RUN'}`);
console.log(`Input: ${rows.length}`);
console.log(`Importable now: ${importRows.length}`);
console.log(`Skipped: ${skipped.length}`);

// ------------------------------------------------------------
// Countries
// ------------------------------------------------------------

const { data: existingCountries, error: countryReadError } =
  await supabase
    .from('countries')
    .select('id,name,iso_code');

if (countryReadError) throw countryReadError;

const countryMap = new Map(
  existingCountries.map(x => [x.iso_code, x])
);

const neededCodes = [
  ...new Set(importRows.map(x => x.countryCode))
];

for (const code of neededCodes) {
  if (countryMap.has(code)) continue;

  const name = COUNTRY_NAMES[code];

  if (!name) {
    throw new Error(`Unsupported country code: ${code}`);
  }

  console.log(`COUNTRY CREATE | ${code} | ${name}`);

  if (!EXECUTE) continue;

  const { data, error } = await supabase
    .from('countries')
    .insert({
      name,
      iso_code: code,
      region: 'Europe',
      region_bloc: 'EU/EEA',
    })
    .select('id,name,iso_code')
    .single();

  if (error) throw error;

  countryMap.set(code, data);
}

// Reload countries after execute.
if (EXECUTE) {
  const { data, error } = await supabase
    .from('countries')
    .select('id,name,iso_code');

  if (error) throw error;

  countryMap.clear();

  for (const country of data) {
    countryMap.set(country.iso_code, country);
  }
}

// ------------------------------------------------------------
// Existing institutions
// ------------------------------------------------------------

const { data: existingInstitutions, error: institutionReadError } =
  await supabase
    .from('institutions')
    .select('id,name,country_id,is_verified');

if (institutionReadError) throw institutionReadError;

const institutionMap = new Map(
  existingInstitutions.map(x => [
    x.name.toLowerCase(),
    x
  ])
);

let institutionsCreated = 0;
let programsCreated = 0;
let programsExisting = 0;

// ------------------------------------------------------------
// Institutions + programmes
// ------------------------------------------------------------

for (const row of importRows) {
  const institutionName =
    normalizeInstitution(row.institution);

  let institution =
    institutionMap.get(
      institutionName.toLowerCase()
    );

  if (!institution) {
    const country =
      countryMap.get(row.countryCode);

    if (!country && EXECUTE) {
      throw new Error(
        `Country unavailable: ${row.countryCode}`
      );
    }

    console.log(
      `INSTITUTION CREATE | ` +
      `${row.countryCode} | ${institutionName}`
    );

    if (EXECUTE) {
      const website =
        row.officialDomain
          ? `https://${row.officialDomain}`
          : row.source_url;

      const { data, error } = await supabase
        .from('institutions')
        .insert({
          name: institutionName,
          country_id: country.id,
          source_url: website,
          last_verified_at: new Date().toISOString(),
          is_verified: true,
        })
        .select('id,name,country_id,is_verified')
        .single();

      if (error) throw error;

      institution = data;

      institutionMap.set(
        institutionName.toLowerCase(),
        data
      );

      institutionsCreated++;
    } else {
      // Synthetic dry-run identity.
      institution = {
        id: `dry:${institutionName}`,
        name: institutionName,
      };

      institutionMap.set(
        institutionName.toLowerCase(),
        institution
      );
    }
  }

  // Existing programme check.
  let existingProgram = null;

  if (EXECUTE) {
    const { data, error } = await supabase
      .from('programs')
      .select('id,name')
      .eq('institution_id', institution.id)
      .ilike('name', clean(row.program_name))
      .limit(1);

    if (error) throw error;

    existingProgram = data?.[0] || null;
  }

  if (existingProgram) {
    programsExisting++;
    continue;
  }

  console.log(
    `PROGRAM CREATE | ` +
    `${row.countryCode} | ` +
    `${institutionName} | ` +
    `${row.degree_level} | ` +
    `${clean(row.program_name)}`
  );

  if (!EXECUTE) continue;

  const { error } = await supabase
    .from('programs')
    .insert({
      institution_id: institution.id,
      name: clean(row.program_name),
      degree_level: row.degree_level,
      field_of_study: row.field_of_study,
      language:
        /\b(in dutch|dutch)\b/i.test(row.program_name)
          ? 'Other'
          : /\b(in german|german)\b/i.test(row.program_name)
            ? 'Other'
            : 'English',
      tuition_amount: null,
      tuition_currency: 'EUR',
      next_intake_date: null,
      application_url: row.source_url,
      source_url: row.source_url,
      last_verified_at: new Date().toISOString(),
      is_verified: true,
    });

  if (error) throw error;

  programsCreated++;
}

// ------------------------------------------------------------
// Summary
// ------------------------------------------------------------

console.log('\n========================================');
console.log(' IMPORT SUMMARY');
console.log('========================================');

console.log(`Mode: ${EXECUTE ? 'EXECUTE' : 'DRY RUN'}`);
console.log(`Eligible programmes: ${importRows.length}`);
console.log(`Skipped unknown/incomplete: ${skipped.length}`);

if (EXECUTE) {
  console.log(`Institutions created: ${institutionsCreated}`);
  console.log(`Programs created: ${programsCreated}`);
  console.log(`Programs already existed: ${programsExisting}`);
}

if (!EXECUTE) {
  console.log('\n✅ DRY RUN COMPLETE');
  console.log('✅ NOTHING WRITTEN TO SUPABASE');
  console.log('Run with --execute only after review.');
} else {
  console.log('\n✅ PRODUCTION IMPORT COMPLETE');
}
