import fs from 'node:fs';

import {
  auditSourceRegistry,
} from './source-registry-loader.mjs';

const TEST_FILE =
  '/tmp/unimatch-v5-source-registry-test.json';

const testRegistry = [
  {
    country_code: 'AA',
    country: 'Allowedland',

    sources: [
      {
        source_name:
          'Approved Government API',

        compliance_status:
          'PROVISIONAL_ALLOWED',

        human_approved: true,

        collection_method:
          'OFFICIAL_API',

        api_url:
          'https://example.invalid/api',

        licence_name:
          'TEST OPEN LICENCE',
      },
    ],
  },

  {
    country_code: 'BB',
    country: 'Reviewland',

    sources: [
      {
        source_name:
          'Unreviewed Dataset',

        compliance_status:
          'REVIEW_REQUIRED',

        human_approved: false,

        collection_method:
          'OFFICIAL_DOWNLOAD',

        data_url:
          'https://example.invalid/data.csv',
      },
    ],
  },

  {
    country_code: 'CC',
    country: 'Unapprovedland',

    sources: [
      {
        source_name:
          'Research Approved But Human Pending',

        compliance_status:
          'PROVISIONAL_ALLOWED',

        human_approved: false,

        collection_method:
          'OFFICIAL_DOWNLOAD',

        data_url:
          'https://example.invalid/data.json',
      },
    ],
  },
];

fs.writeFileSync(
  TEST_FILE,
  JSON.stringify(testRegistry, null, 2)
);

const audit =
  auditSourceRegistry(TEST_FILE);

let failures = 0;

function check(condition, message) {
  if (condition) {
    console.log(`✅ ${message}`);
  } else {
    console.error(`❌ ${message}`);
    failures += 1;
  }
}

console.log('');
console.log('==========================================');
console.log(' V5.3B SOURCE LOADER TEST');
console.log('==========================================');

check(
  audit.countries === 3,
  '3 countries loaded'
);

check(
  audit.sources.length === 3,
  '3 sources discovered'
);

check(
  audit.eligible.length === 1,
  'Only 1 source eligible'
);

check(
  audit.blocked.length === 2,
  '2 unsafe/unapproved sources blocked'
);

check(
  audit.eligible[0]?.source_name ===
    'Approved Government API',
  'Human-approved API accepted'
);

check(
  audit.blocked.some(
    source =>
      source.source_name ===
      'Unreviewed Dataset'
  ),
  'REVIEW_REQUIRED source blocked'
);

check(
  audit.blocked.some(
    source =>
      source.source_name ===
      'Research Approved But Human Pending'
  ),
  'Human approval requirement enforced'
);

fs.unlinkSync(TEST_FILE);

console.log('');
console.log(`Failures: ${failures}`);

if (failures > 0) {
  process.exit(1);
}

console.log('');
console.log('✅ V5.3B registry loader operational');
console.log('✅ Collector Guard successfully connected');
console.log('✅ Human approval gate preserved');
console.log('');
console.log('🔒 NO NETWORK REQUESTS');
