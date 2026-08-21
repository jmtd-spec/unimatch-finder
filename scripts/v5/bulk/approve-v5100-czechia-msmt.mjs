import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-compliance/v5100-czechia-approved-source.json';

const APPROVE =
  process.env.UNIMATCH_APPROVE_CZ === 'YES';

console.log('');
console.log('======================================');
console.log(' V5.100 CZECHIA HUMAN APPROVAL');
console.log('======================================');

console.log(
  'Source: MŠMT Register of Higher Education Institutions and Study Programmes'
);

console.log(
  'Endpoint: https://regvssp.msmt.cz/registrvssp/csplist.aspx'
);

console.log(
  'Method: OFFICIAL_WEB_REGISTER_CSV_EXPORT'
);

console.log(
  'Official logical records: 5134'
);

console.log(
  'Structurally valid:        5134'
);

console.log(
  'Match ready before enrichment: 5129'
);

console.log(
  'Pending institution enrichment: 5'
);

console.log(
  'Encoding: Windows-1250'
);

console.log(
  'CSV repair rule: 65 deterministic OV-field repairs'
);

console.log(
  'Unresolved repairs: 0'
);

if (!APPROVE) {
  console.log('');
  console.log('No approval performed.');

  console.log('');
  console.log('To approve:');

  console.log('');
  console.log(
    'UNIMATCH_APPROVE_CZ=YES node scripts/v5/bulk/approve-v5100-czechia-msmt.mjs'
  );

  console.log('');
  console.log('🔒 Collection remains disabled');
  console.log('🔒 5 missing institutions NOT GUESSED');
  console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
  console.log('🔒 Supabase NOT TOUCHED');
  console.log('🔒 App.tsx NOT TOUCHED');
  console.log('🔒 Matching NOT TOUCHED');

  process.exit(0);
}

const approval = {
  version:
    'V5.100',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'CZ',

  country:
    'Czechia',

  status:
    'APPROVED',

  source_name:
    'MŠMT Register of Higher Education Institutions and Study Programmes',

  source_url:
    'https://regvssp.msmt.cz/registrvssp/csplist.aspx',

  collection_method:
    'OFFICIAL_WEB_REGISTER_CSV_EXPORT',

  encoding:
    'windows-1250',

  expected_logical_records:
    5134,

  structurally_valid:
    5134,

  match_ready_before_enrichment:
    5129,

  pending_institution_enrichment:
    5,

  deterministic_csv_repairs:
    65,

  unresolved_repairs:
    0,

  repair_scope:
    'OV1-OV5 embedded semicolon repair only',

  institution_policy:
    'Missing institutions remain null and pending enrichment; never guessed',

  approved:
    true,

  collection_enabled:
    true
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    approval,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('✅ CZECHIA APPROVED');
console.log('✅ MŠMT register scope only');
console.log('✅ Official CSV export approved');
console.log('✅ 5134 logical records approved');
console.log('✅ 5 pending institution rows preserved');
console.log('✅ Collection enabled');

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 5 missing institutions NOT GUESSED');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
