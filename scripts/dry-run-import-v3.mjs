import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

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

function normalizeInstitution(name = '') {
  if (name === 'University of Warsaw - Faculty of Management') {
    return 'University of Warsaw';
  }

  return name.trim();
}

function normalizeDegreeLevel(value) {
  if (value === 'undergraduate') return 'undergraduate';
  if (value === 'postgraduate') return 'postgraduate';
  return null;
}

function countryNameFromCode(code) {
  const map = {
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

  return map[code] || null;
}

// ------------------------------------------------------------
// Existing production data
// ------------------------------------------------------------

const { data: countries, error: countriesError } = await supabase
  .from('countries')
  .select('id,name,iso_code');

if (countriesError) throw countriesError;

const { data: institutions, error: institutionsError } = await supabase
  .from('institutions')
  .select('id,name,country_id,is_verified');

if (institutionsError) throw institutionsError;

const { data: programs, error: programsError } = await supabase
  .from('programs')
  .select('id,institution_id,name,degree_level,field_of_study,is_verified');

if (programsError) throw programsError;

// ------------------------------------------------------------
// Lookups
// ------------------------------------------------------------

const countryByCode = new Map(
  countries.map(row => [row.iso_code, row])
);

const institutionByName = new Map(
  institutions.map(row => [row.name.toLowerCase(), row])
);

const programsByInstitutionAndName = new Map(
  programs.map(row => [
    `${row.institution_id}|${row.name.toLowerCase()}`,
    row
  ])
);

// ------------------------------------------------------------
// Build plan
// ------------------------------------------------------------

const plan = [];

for (const row of rows) {
  const institutionName = normalizeInstitution(row.institution);
  const degreeLevel = normalizeDegreeLevel(row.degree_level);

  const country = countryByCode.get(row.countryCode);
  const existingInstitution =
    institutionByName.get(institutionName.toLowerCase());

  let action = 'READY_CREATE';
  const reasons = [];

  const countryCanBeCreated =
    !country &&
    row.countryCode === 'NL' &&
    countryNameFromCode(row.countryCode) === 'Netherlands';

  if (!country && !countryCanBeCreated) {
    action = 'BLOCKED';
    reasons.push(
      `country_missing:${row.countryCode}:${countryNameFromCode(row.countryCode) || 'UNKNOWN'}`
    );
  }

  if (countryCanBeCreated) {
    reasons.push('country_to_create:NL:Netherlands');
  }

  if (!degreeLevel) {
    action = 'BLOCKED';
    reasons.push('degree_level_unknown');
  }

  if (!row.program_name?.trim()) {
    action = 'BLOCKED';
    reasons.push('missing_program_name');
  }

  if (!row.field_of_study?.trim()) {
    action = 'BLOCKED';
    reasons.push('missing_field_of_study');
  }

  if (!row.source_url?.trim()) {
    action = 'BLOCKED';
    reasons.push('missing_source_url');
  }

  let existingProgram = null;

  if (existingInstitution) {
    existingProgram =
      programsByInstitutionAndName.get(
        `${existingInstitution.id}|${row.program_name.toLowerCase()}`
      ) || null;

    if (existingProgram && action !== 'BLOCKED') {
      action = 'ALREADY_EXISTS';
    } else if (action !== 'BLOCKED') {
      action = 'READY_CREATE_PROGRAM';
    }
  } else if (action !== 'BLOCKED') {
    action = 'READY_CREATE_INSTITUTION_AND_PROGRAM';
  }

  plan.push({
    countryCode: row.countryCode,
    countryName: country?.name || countryNameFromCode(row.countryCode),
    institution: institutionName,
    program: row.program_name,
    degree_level: degreeLevel,
    field_of_study: row.field_of_study,
    source_url: row.source_url,
    action,
    reasons,
    existing_institution: Boolean(existingInstitution),
    existing_program: Boolean(existingProgram),
  });
}

// ------------------------------------------------------------
// Stats
// ------------------------------------------------------------

const counts = {};

for (const row of plan) {
  counts[row.action] = (counts[row.action] || 0) + 1;
}

const distinctInstitutions = new Set(
  plan.map(row => `${row.countryCode}|${row.institution}`)
);

const blockedReasons = {};

for (const row of plan) {
  for (const reason of row.reasons) {
    blockedReasons[reason] =
      (blockedReasons[reason] || 0) + 1;
  }
}

console.log('\n========================================');
console.log(' V3 SUPABASE IMPORT DRY RUN');
console.log('========================================');

console.log(`Input programs: ${rows.length}`);
console.log(`Distinct institutions: ${distinctInstitutions.size}`);
console.log(`Production institutions now: ${institutions.length}`);
console.log(`Production programs now: ${programs.length}`);

console.log('\n=== ACTIONS ===');

for (const [action, count] of Object.entries(counts)) {
  console.log(`${action}: ${count}`);
}

console.log('\n=== BLOCKED REASONS ===');

if (Object.keys(blockedReasons).length === 0) {
  console.log('none');
} else {
  for (const [reason, count] of Object.entries(blockedReasons)
    .sort((a,b) => b[1] - a[1])) {
    console.log(`${reason}: ${count}`);
  }
}

console.log('\n=== SAMPLE READY ===');

for (const row of plan
  .filter(x =>
    x.action === 'READY_CREATE_PROGRAM' ||
    x.action === 'READY_CREATE_INSTITUTION_AND_PROGRAM'
  )
  .slice(0, 30)) {

  console.log(
    `${row.countryCode} | ${row.degree_level} | ` +
    `${row.institution} | ${row.program}`
  );
}

console.log('\n=== SAMPLE BLOCKED ===');

for (const row of plan
  .filter(x => x.action === 'BLOCKED')
  .slice(0, 30)) {

  console.log(
    `${row.countryCode} | ${row.institution} | ` +
    `${row.program} | ${row.reasons.join(', ')}`
  );
}

fs.writeFileSync(
  'scripts/data/catalogue-v3-import-plan.json',
  JSON.stringify(plan, null, 2) + '\n'
);

console.log('\nOutput: scripts/data/catalogue-v3-import-plan.json');

console.log('\n✅ DRY RUN ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
