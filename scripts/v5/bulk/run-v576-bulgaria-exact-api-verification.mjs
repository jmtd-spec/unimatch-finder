/**
 * UniMatch V5.76
 * BULGARIA — NACID EXACT API VERIFICATION
 *
 * PURPOSE
 * -------
 * Verify the exact official NACID API endpoint and schema.
 *
 * NO catalogue collection.
 * NO automatic approval.
 */

import fs from 'node:fs';

const ENDPOINT =
  'https://rvu.nacid.bg/api/RuPublic/Speciality/Filtered';

const OUTPUT =
  'scripts/data/v5-compliance/v576-bulgaria-api-verification.json';

const REQUEST = {
  limit: 10,
  offset: 0,
  currentPage: 1,
  loadAll: false,

  specialityName: null,
  educationalQualificationId: null
};

console.log('');
console.log('======================================');
console.log(' V5.76 BULGARIA EXACT API VERIFICATION');
console.log('======================================');

console.log(`Endpoint: ${ENDPOINT}`);

const r =
  await fetch(
    ENDPOINT,
    {
      method: 'POST',

      headers: {
        'User-Agent':
          'UniMatch-V5.76-Bulgaria-verification/1.0',

        Accept:
          'application/json',

        'Content-Type':
          'application/json',

        Origin:
          'https://rvu.nacid.bg',

        Referer:
          'https://rvu.nacid.bg/'
      },

      body:
        JSON.stringify(REQUEST)
    }
  );

const text =
  await r.text();

console.log(`HTTP: ${r.status}`);
console.log(
  `Content-Type: ${
    r.headers.get('content-type') ?? '?'
  }`
);

if (!r.ok) {
  throw new Error(
    `NACID HTTP ${r.status}`
  );
}

let json;

try {
  json =
    JSON.parse(text);
} catch {
  throw new Error(
    'NACID response is not JSON'
  );
}

const rows =
  Array.isArray(json.result)
    ? json.result
    : [];

console.log('');
console.log(`Total:   ${json.totalCount ?? '?'}`);
console.log(`Results: ${rows.length}`);

if (!rows.length) {
  throw new Error(
    'NACID returned no verification rows'
  );
}

const first =
  rows[0];

console.log('');
console.log('=== FIRST RECORD KEYS ===');

console.log(
  Object.keys(first)
    .join(', ')
);

console.log('');
console.log('=== FIELD COVERAGE SAMPLE ===');

const fields = [
  'specialityId',
  'name',
  'nameAlt',
  'educationalQualificationId',
  'duration',
  'organizationLotId',
  'organization',
  'parentOrganization',
  'organizationSpecialityLanguages'
];

for (const field of fields) {
  const present =
    rows.filter(row =>
      row[field] !== null &&
      row[field] !== undefined
    ).length;

  console.log(
    `${field.padEnd(34)} ${present}/${rows.length}`
  );
}

console.log('');
console.log('=== QUALIFICATIONS SAMPLE ===');

const qualificationCounts = {};

for (const row of rows) {
  const key =
    row.educationalQualification?.nameAlt ??
    row.educationalQualification?.name ??
    '(missing)';

  qualificationCounts[key] =
    (qualificationCounts[key] ?? 0) + 1;
}

for (
  const [key, count]
  of Object.entries(qualificationCounts)
) {
  console.log(
    `${count} | ${key}`
  );
}

const verified =
  r.status === 200 &&
  /application\/json/i.test(
    r.headers.get('content-type') ?? ''
  ) &&
  Number(json.totalCount) > 0 &&
  rows.length > 0 &&
  rows.every(row =>
    row.specialityId !== null &&
    row.specialityId !== undefined &&
    row.name
  );

const report = {
  version:
    'V5.76',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'BG',

  country:
    'Bulgaria',

  source_name:
    'NACID Register of Higher Education Institutions',

  source_url:
    'https://rvu.nacid.bg/',

  collection_method:
    'OFFICIAL_API',

  exact_endpoint:
    ENDPOINT,

  request_method:
    'POST',

  verified_total:
    json.totalCount,

  verification_sample_size:
    rows.length,

  schema_fields:
    Object.keys(first),

  endpoint_verified:
    verified,

  dataset_verified:
    verified,

  human_approved:
    false,

  collection_enabled:
    false,

  status:
    verified
      ? 'EXACT_OFFICIAL_API_VERIFIED'
      : 'VERIFICATION_FAILED'
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.76 RESULT');
console.log('======================================');

console.log(
  `Endpoint verified: ${report.endpoint_verified}`
);

console.log(
  `Dataset verified:  ${report.dataset_verified}`
);

console.log(
  `Total records:     ${report.verified_total}`
);

console.log(
  `Status:            ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 VERIFICATION ONLY');
console.log('🔒 NO BULK COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT FROZEN');
console.log('🔒 RO DEFERRED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
