import fs from 'node:fs';

const VERIFY =
  'scripts/data/v5-compliance/v576-bulgaria-api-verification.json';

const OUTPUT =
  'scripts/data/v5-compliance/v577-bulgaria-approved-source.json';

const APPROVE =
  process.env.UNIMATCH_APPROVE_BG === 'YES';

const state =
  JSON.parse(
    fs.readFileSync(
      VERIFY,
      'utf8'
    )
  );

console.log('');
console.log('======================================');
console.log(' V5.77 BULGARIA HUMAN APPROVAL');
console.log('======================================');

console.log(`Source:   ${state.source_name}`);
console.log(`Endpoint: ${state.exact_endpoint}`);
console.log(`Method:   ${state.collection_method}`);
console.log(`Records:  ${state.verified_total}`);

if (
  state.endpoint_verified !== true ||
  state.dataset_verified !== true
) {
  throw new Error(
    'V5.76 verification not satisfied'
  );
}

if (!APPROVE) {
  console.log('');
  console.log('No approval performed.');
  console.log('');
  console.log('To approve:');
  console.log('');
  console.log(
    'UNIMATCH_APPROVE_BG=YES node scripts/v5/bulk/approve-v577-bulgaria-nacid.mjs'
  );

  console.log('');
  console.log('🔒 Collection remains disabled');
  console.log('🔒 PL/IT/NL/PT FROZEN');
  console.log('🔒 RO DEFERRED');
  console.log('🔒 Supabase NOT TOUCHED');
  console.log('🔒 App.tsx NOT TOUCHED');
  console.log('🔒 Matching NOT TOUCHED');

  process.exit(0);
}

const approved = {
  version:
    'V5.77',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'BG',

  country:
    'Bulgaria',

  source_name:
    state.source_name,

  source_url:
    state.source_url,

  collection_method:
    'OFFICIAL_API',

  exact_endpoint:
    state.exact_endpoint,

  verified_total:
    state.verified_total,

  endpoint_verified:
    true,

  dataset_verified:
    true,

  human_approved:
    true,

  collection_enabled:
    true,

  approved_scope:
    'NACID public higher-education specialities register only',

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
console.log('✅ BULGARIA APPROVED');
console.log('✅ NACID API scope only');
console.log('✅ Collection enabled');

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 PL/IT/NL/PT FROZEN');
console.log('🔒 RO DEFERRED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
