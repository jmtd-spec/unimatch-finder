import fs from 'node:fs';

const VIABILITY =
  'scripts/data/v5-compliance/v5144-lithuania-xlsx-viability-audit.json';

const PROVIDERS =
  'scripts/data/v5-compliance/v5146c-lithuania-higher-ed-provider-identity.json';

const KEYS =
  'scripts/data/v5-discovery/v5151-lithuania-higher-ed-provider-key-resolution.json';

const KTU =
  'scripts/data/v5-discovery/v5147g-lithuania-ktu-programmes-xlsx-probe.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5152-lithuania-approved-source.json';

const APPROVE =
  process.env.UNIMATCH_APPROVE_LT === 'YES';

function read(path) {
  return JSON.parse(
    fs.readFileSync(path, 'utf8')
  );
}

console.log('');
console.log('======================================');
console.log(' V5.152 LITHUANIA HUMAN APPROVAL');
console.log('======================================');

const viability = read(VIABILITY);
const providers = read(PROVIDERS);
const keys = read(KEYS);
const ktu = read(KTU);

const programmeRows =
  viability.rows ?? 0;

const programmeViable =
  viability.programmeLevelViable === true &&
  viability.structurePass === true &&
  programmeRows === 1439;

const providerRows =
  providers.rows ?? 0;

const providerIdentityStable =
  providers.allRowsHaveStableIdentity === true &&
  providerRows === 52;

const resolvedProviders =
  keys.resolvedCount ?? 0;

const providerKeysComplete =
  keys.complete === true &&
  keys.identitiesUnique === true &&
  resolvedProviders === 52 &&
  keys.pendingReviewCount === 0 &&
  keys.failedCount === 0;

const ktuVerified =
  ktu.status === 'KTU_XLSX_EXPECTED_PROGRAMME_FOUND' &&
  ktu.expectedProgramme?.present === true &&
  (ktu.programmeCodeCoverage?.rowsWithProgrammeCode ?? 0) > 0;

const allVerified =
  programmeViable &&
  providerIdentityStable &&
  providerKeysComplete &&
  ktuVerified;

console.log('');
console.log('=== OFFICIAL PROGRAMME SOURCE ===');
console.log(`Programme rows:       ${programmeRows}`);
console.log(`Programme viable:     ${programmeViable}`);

console.log('');
console.log('=== HIGHER-ED PROVIDER SCOPE ===');
console.log(`Providers:            ${providerRows}`);
console.log(`Identity stable:      ${providerIdentityStable}`);

console.log('');
console.log('=== PROVIDER KEYS ===');
console.log(`Resolved:             ${resolvedProviders}`);
console.log(`Complete:             ${keys.complete === true}`);
console.log(`Unique:               ${keys.identitiesUnique === true}`);
console.log(`Pending review:       ${keys.pendingReviewCount ?? 0}`);
console.log(`Failed:               ${keys.failedCount ?? 0}`);

console.log('');
console.log('=== PROVIDER → PROGRAMME METHOD ===');
console.log(`KTU verified:         ${ktuVerified}`);
console.log(
  `KTU programme rows:   ${
    ktu.programmeCodeCoverage?.rowsWithProgrammeCode ?? 0
  }`
);
console.log(
  `KTU unique codes:     ${
    ktu.programmeCodeCoverage?.uniqueProgrammeCodes ?? 0
  }`
);
console.log(
  `6213PX003 recovered:  ${
    ktu.expectedProgramme?.present === true
  }`
);

console.log('');
console.log('=== GLOBAL VERIFICATION ===');
console.log(`All gates verified:   ${allVerified}`);

if (!allVerified) {
  console.log('');
  console.log('❌ LITHUANIA APPROVAL BLOCKED');
  console.log('');
  console.log('🔒 COLLECTION REMAINS DISABLED');
  console.log('🔒 NO NETWORK');
  console.log('🔒 NO NORMALIZATION');
  console.log('🔒 NO APPROVAL');
  process.exit(1);
}

if (!APPROVE) {
  console.log('');
  console.log('No approval performed.');
  console.log('');
  console.log('To approve:');
  console.log('');
  console.log(
    'UNIMATCH_APPROVE_LT=YES node scripts/v5/bulk/approve-v5152-lithuania-provider-enrichment.mjs'
  );

  console.log('');
  console.log('🔒 COLLECTION REMAINS DISABLED');
  console.log('🔒 OFFLINE ONLY');
  console.log('🔒 NO NORMALIZATION');
  console.log('🔒 NO APPROVAL');
  console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
  console.log('🔒 Supabase NOT TOUCHED');
  console.log('🔒 App.tsx NOT TOUCHED');
  console.log('🔒 Matching NOT TOUCHED');

  process.exit(0);
}

const approval = {
  version: 'V5.152',
  generated_at: new Date().toISOString(),

  countryCode: 'LT',
  country: 'Lithuania',
  status: 'APPROVED',

  programmeSource: {
    name: 'AIKOS Study Programmes',
    method: 'OFFICIAL_XLSX_EXPORT',
    programmes: programmeRows,
    sourceScope: 'AIKOS Study Programmes registry'
  },

  providerSource: {
    name: 'AIKOS Education Providers',
    higherEducationProviders: providerRows,
    providerKeysResolved: resolvedProviders,
    identityMethod: 'EXACT_NORMALIZED_TITLE',
    identitiesUnique: true
  },

  providerProgrammeMapping: {
    method: 'AIKOS InstProgListEn official XLSX export',
    verifiedProvider: 'Kaunas University of Technology',
    verifiedProviderKey: '88603090113',
    expectedProgrammeRecovered: '6213PX003',
    methodVerified: true
  },

  approvedCollectionScope: {
    providers: 52,
    providerDetailRequestsMax: 52,
    providerProgrammeExportsMax: 52,
    programmeDetails: 0,
    pagination: false,
    source: 'AIKOS only'
  },

  normalizationEnabled: false,
  automaticApproval: false
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(approval, null, 2) + '\n'
);

console.log('');
console.log('✅ LITHUANIA SOURCE APPROVED');
console.log('✅ AIKOS Study Programmes XLSX approved');
console.log('✅ 1439 programme registry rows approved');
console.log('✅ 52 higher-ed providers approved');
console.log('✅ 52 unique AIKOS provider keys approved');
console.log('✅ InstProgListEn provider-programme XLSX method approved');
console.log('✅ Provider enrichment collection enabled');

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 APPROVED SCOPE ONLY');
console.log('🔒 52 PROVIDERS MAX');
console.log('🔒 AIKOS ONLY');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROGRAMME DETAIL CRAWL');
console.log('🔒 NORMALIZATION STILL DISABLED');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
