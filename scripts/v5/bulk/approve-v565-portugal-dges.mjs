import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-compliance/v565-portugal-approved-source.json';

const APPROVE =
  process.env.UNIMATCH_APPROVE_PT === 'YES';

console.log('');
console.log('======================================');
console.log(' V5.65 PORTUGAL HUMAN APPROVAL');
console.log('======================================');

console.log('Source: DGES SIMGES Cursos e Instituições');
console.log('Method: OFFICIAL_WEB_REGISTER');
console.log('Scope: Active higher-education courses and official course detail pages');
console.log('Country: Portugal');

if (!APPROVE) {
  console.log('');
  console.log('No approval performed.');
  console.log('');
  console.log('To approve:');
  console.log('');
  console.log(
    'UNIMATCH_APPROVE_PT=YES node scripts/v5/bulk/approve-v565-portugal-dges.mjs'
  );

  console.log('');
  console.log('🔒 Collection remains disabled');
  process.exitCode = 0;
} else {
  const state = {
    version: 'V5.65',
    approved_at: new Date().toISOString(),

    countryCode: 'PT',
    country: 'Portugal',

    source_name:
      'DGES SIMGES Cursos e Instituições',

    source_url:
      'https://www.dges.gov.pt/simges/public/www/cursos_instituicoes',

    autocomplete_url:
      'https://www.dges.gov.pt/simges/public/www/autocomplete_curso',

    detail_url_pattern:
      'https://www.dges.gov.pt/simges/public/www/cursos/{id}',

    collection_method:
      'OFFICIAL_WEB_REGISTER',

    approved_scope:
      'Active higher-education courses returned by the official DGES SIMGES course register and their official detail pages only.',

    verified_fields: [
      'registration_code',
      'program_name',
      'ects',
      'status',
      'institution',
      'degree_or_diploma',
      'course_code',
      'education_area',
      'locality',
      'accreditation',
    ],

    human_approved: true,
    collection_enabled: true,

    frozen_countries: [
      'PL',
      'IT',
      'NL',
    ],

    deferred_countries: [
      'FR',
      'SI',
      'CH',
    ],

    blocked_countries: [
      'DE',
    ],
  };

  fs.writeFileSync(
    OUTPUT,
    JSON.stringify(
      state,
      null,
      2
    ) + '\n'
  );

  console.log('');
  console.log('✅ PORTUGAL APPROVED');
  console.log('✅ DGES scope only');
  console.log('✅ Collection enabled');
  console.log('');
  console.log(`Created: ${OUTPUT}`);
}

console.log('');
console.log('🔒 PL/IT/NL FROZEN');
console.log('🔒 FR/SI/CH DEFERRED');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
