import {
  assertSourceApproved,
  getCollectionTarget,
  buildProvenance,
} from './collector-guard.mjs';

let passed = 0;
let failed = 0;

function expectBlocked(name, source) {
  try {
    assertSourceApproved(source);

    console.error(`❌ ${name}: SHOULD HAVE BEEN BLOCKED`);
    failed += 1;
  } catch (error) {
    console.log(`✅ ${name}: BLOCKED`);
    console.log(`   ${error.message}`);
    passed += 1;
  }
}

function expectAllowed(name, source) {
  try {
    assertSourceApproved(source);

    console.log(`✅ ${name}: ALLOWED`);
    console.log(`   Target: ${getCollectionTarget(source)}`);

    passed += 1;
  } catch (error) {
    console.error(`❌ ${name}: SHOULD HAVE BEEN ALLOWED`);
    console.error(`   ${error.message}`);

    failed += 1;
  }
}

/*
 * TEST 1
 * Source still under review.
 */
expectBlocked(
  'REVIEW_REQUIRED source',
  {
    source_name: 'Test Review Source',
    compliance_status: 'REVIEW_REQUIRED',
    human_approved: false,
    collection_method: 'OFFICIAL_API',
    api_url: 'https://example.invalid/api',
  }
);

/*
 * TEST 2
 * Research says provisional allowed,
 * but NO human approval.
 */
expectBlocked(
  'No human approval',
  {
    source_name: 'Test Unapproved Source',
    compliance_status: 'PROVISIONAL_ALLOWED',
    human_approved: false,
    collection_method: 'OFFICIAL_API',
    api_url: 'https://example.invalid/api',
  }
);

/*
 * TEST 3
 * API approved by human.
 */
const approvedApi = {
  country_code: 'XX',

  source_name: 'Test Official API',

  compliance_status:
    'PROVISIONAL_ALLOWED',

  human_approved: true,

  collection_method:
    'OFFICIAL_API',

  api_url:
    'https://example.invalid/api',

  licence_name:
    'TEST OPEN LICENCE',
};

expectAllowed(
  'Human-approved official API',
  approvedApi
);

/*
 * TEST 4
 * Download approved by human.
 */
expectAllowed(
  'Human-approved official download',
  {
    country_code: 'XX',

    source_name:
      'Test Official Download',

    compliance_status:
      'PROVISIONAL_ALLOWED',

    human_approved: true,

    collection_method:
      'OFFICIAL_DOWNLOAD',

    data_url:
      'https://example.invalid/programmes.json',

    licence_name:
      'TEST OPEN LICENCE',
  }
);

/*
 * TEST 5
 * Crawl without robots approval.
 */
expectBlocked(
  'Crawl without robots approval',
  {
    source_name:
      'Test Crawl Source',

    compliance_status:
      'PROVISIONAL_ALLOWED',

    human_approved: true,

    collection_method:
      'PERMITTED_CRAWL',

    homepage_url:
      'https://example.invalid',

    terms_checked: true,

    robots: {
      crawl_status: 'UNCLEAR',
    },
  }
);

/*
 * TEST 6
 * Crawl with robots but without terms review.
 */
expectBlocked(
  'Crawl without terms review',
  {
    source_name:
      'Test Crawl Source 2',

    compliance_status:
      'PROVISIONAL_ALLOWED',

    human_approved: true,

    collection_method:
      'PERMITTED_CRAWL',

    homepage_url:
      'https://example.invalid',

    terms_checked: false,

    robots: {
      crawl_status: 'ALLOWED',
    },
  }
);

/*
 * TEST 7
 * Fully approved permitted crawl.
 *
 * NOTE:
 * This is only a unit-test object.
 * NO real website is contacted.
 */
expectAllowed(
  'Fully approved permitted crawl',
  {
    country_code: 'XX',

    source_name:
      'Test Permitted Crawl',

    compliance_status:
      'PROVISIONAL_ALLOWED',

    human_approved: true,

    collection_method:
      'PERMITTED_CRAWL',

    homepage_url:
      'https://example.invalid',

    terms_checked: true,

    robots: {
      crawl_status: 'ALLOWED',
    },

    licence_name:
      'TEST LICENCE',
  }
);

console.log('');
console.log('=== PROVENANCE TEST ===');

console.log(
  JSON.stringify(
    buildProvenance(approvedApi),
    null,
    2
  )
);

console.log('');
console.log('======================================');
console.log(' V5.3A COLLECTOR GUARD TEST');
console.log('======================================');
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);

if (failed > 0) {
  process.exit(1);
}

console.log('');
console.log('✅ Compliance guard operational');
console.log('✅ Human approval mandatory');
console.log('✅ REVIEW_REQUIRED blocked');
console.log('✅ Unapproved sources blocked');
console.log('✅ Unsafe crawl blocked');
console.log('✅ Provenance generated');
console.log('');
console.log('🔒 NO NETWORK REQUESTS PERFORMED');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching engine untouched');
