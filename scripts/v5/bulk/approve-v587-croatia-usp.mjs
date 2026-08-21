import fs from 'node:fs';

const VERIFY =
  'scripts/data/v5-discovery/v586b-croatia-csv-exact-export.json';

const OUTPUT =
  'scripts/data/v5-compliance/v587-croatia-approved-source.json';

const APPROVE =
  process.env.UNIMATCH_APPROVE_HR === 'YES';

const state =
  JSON.parse(
    fs.readFileSync(
      VERIFY,
      'utf8'
    )
  );

console.log('');
console.log('======================================');
console.log(' V5.87 CROATIA HUMAN APPROVAL');
console.log('======================================');

console.log('Source: Upisnik studijskih programa');
console.log('Register: https://hko.srce.hr/usp/index');
console.log('Search:   GET /usp/pretrazivanje');
console.log('Export:   POST /usp/createCsv');
console.log('Method:   OFFICIAL_REGISTER_CSV_EXPORT');

console.log('');
console.log('=== VERIFICATION ===');

console.log(
  `Bounded CSV verified: ${
    state.status ===
    'OFFICIAL_BOUNDED_CSV_EXPORT_VERIFIED'
  }`
);

console.log(
  `Bounded results:      ${state.unique_sifre ?? '?'}`
);

console.log(
  `CSV HTTP:             ${state.export_http ?? '?'}`
);

console.log(
  `CSV detected:         ${state.looks_csv === true}`
);

if (
  state.status !==
    'OFFICIAL_BOUNDED_CSV_EXPORT_VERIFIED' ||
  state.export_http !== 200 ||
  state.looks_csv !== true ||
  !(Number(state.unique_sifre) > 0)
) {
  throw new Error(
    'V5.86B verification not satisfied'
  );
}

if (!APPROVE) {
  console.log('');
  console.log('No approval performed.');

  console.log('');
  console.log('To approve:');

  console.log('');
  console.log(
    'UNIMATCH_APPROVE_HR=YES node scripts/v5/bulk/approve-v587-croatia-usp.mjs'
  );

  console.log('');
  console.log('🔒 Collection remains disabled');
  console.log('🔒 PL/IT/NL/PT/BG FROZEN');
  console.log('🔒 RO DEFERRED');
  console.log('🔒 Supabase NOT TOUCHED');
  console.log('🔒 App.tsx NOT TOUCHED');
  console.log('🔒 Matching NOT TOUCHED');

  process.exit(0);
}

const approved = {
  version:
    'V5.87',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HR',

  country:
    'Croatia',

  source_name:
    'Upisnik studijskih programa',

  source_url:
    'https://hko.srce.hr/usp/index',

  search_endpoint:
    'https://hko.srce.hr/usp/pretrazivanje',

  export_endpoint:
    'https://hko.srce.hr/usp/createCsv',

  collection_method:
    'OFFICIAL_REGISTER_CSV_EXPORT',

  verified_bounded_query:
    'informatika',

  verified_bounded_programmes:
    Number(
      state.unique_sifre
    ),

  bounded_export_http:
    state.export_http,

  bounded_csv_verified:
    true,

  human_approved:
    true,

  collection_enabled:
    true,

  approved_scope:
    'Official Croatian Register of Study Programmes and its CSV export mechanism only',

  collection_rules: {
    preserve_official_rows:
      true,

    deduplicate_export_sifre:
      true,

    deduplicate_programmes_during_collection:
      false,

    normalize_during_collection:
      false
  },

  status:
    'APPROVED_FOR_COLLECTION'
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    approved,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('✅ CROATIA APPROVED');
console.log('✅ USP register scope only');
console.log('✅ Official CSV export approved');
console.log('✅ Collection enabled');

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 RO DEFERRED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
