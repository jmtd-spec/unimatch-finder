import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/lithuania/aikos-study-programmes.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5160c-lithuania-multidisciplinary-audit.json';

function clean(v = '') {
  return String(v ?? '').replace(/\s+/g, ' ').trim();
}

function uniqueNonEmpty(values = []) {
  return [...new Set(
    values
      .map(v => clean(v))
      .filter(Boolean)
  )];
}

console.log('');
console.log('======================================');
console.log(' V5.160C LITHUANIA MULTIDISCIPLINARY');
console.log('======================================');

if (!fs.existsSync(INPUT)) {
  throw new Error(`Missing input: ${INPUT}`);
}

const raw = JSON.parse(fs.readFileSync(INPUT, 'utf8'));

const rows = Array.isArray(raw)
  ? raw
  : (
      raw.programmes ??
      raw.rows ??
      raw.data ??
      []
    );

console.log('');
console.log('=== INPUT ===');
console.log(`Canonical rows: ${rows.length}`);

const byCode = new Map();

for (const row of rows) {
  const code = clean(
    row.nationalCode ??
    row.programmeCode ??
    row.code
  );

  if (!code) continue;

  if (!byCode.has(code)) {
    byCode.set(code, []);
  }

  byCode.get(code).push(row);
}

const programmes = [];

for (const [nationalCode, sourceRows] of byCode) {
  const names = uniqueNonEmpty(
    sourceRows.map(row =>
      row.name ??
      row.programmeName ??
      row.title
    )
  );

  const groupOfStudyFields = uniqueNonEmpty(
    sourceRows.map(row =>
      row.groupOfStudyField
    )
  );

  const fieldsOfStudies = uniqueNonEmpty(
    sourceRows.map(row =>
      row.fieldOfStudies
    )
  );

  const isMultidisciplinary =
    groupOfStudyFields.length > 1 ||
    fieldsOfStudies.length > 1;

  programmes.push({
    nationalCode,
    names,
    sourceRowCount: sourceRows.length,

    groupOfStudyFields,
    fieldsOfStudies,

    groupOfStudyField:
      groupOfStudyFields.length === 1
        ? groupOfStudyFields[0]
        : null,

    fieldOfStudies:
      fieldsOfStudies.length === 1
        ? fieldsOfStudies[0]
        : null,

    isMultidisciplinary
  });
}

const multidisciplinary =
  programmes.filter(p => p.isMultidisciplinary);

const nameConflicts =
  programmes.filter(p => p.names.length > 1);

console.log('');
console.log('=== PROGRAMME IDENTITIES ===');
console.log(`Unique national codes: ${programmes.length}`);

console.log('');
console.log('=== MULTIDISCIPLINARY ===');
console.log(`Programmes: ${multidisciplinary.length}`);

for (const p of multidisciplinary) {
  console.log('');
  console.log(
    `${p.nationalCode} | ${p.names.join(' / ')}`
  );
  console.log(
    `Groups: ${JSON.stringify(p.groupOfStudyFields)}`
  );
  console.log(
    `Fields: ${JSON.stringify(p.fieldsOfStudies)}`
  );
}

console.log('');
console.log('=== NAME CONFLICTS ===');
console.log(`Count: ${nameConflicts.length}`);

const expectedMultidisciplinary = 24;

const qualityPass =
  programmes.length === 1407 &&
  multidisciplinary.length === expectedMultidisciplinary &&
  nameConflicts.length === 0;

const status = qualityPass
  ? 'LITHUANIA_MULTIDISCIPLINARY_METADATA_CONFIRMED'
  : 'LITHUANIA_MULTIDISCIPLINARY_METADATA_NEEDS_REVIEW';

const report = {
  version: 'V5.160C',
  countryCode: 'LT',
  country: 'Lithuania',

  input: {
    canonicalRows: rows.length,
    uniqueNationalCodes: programmes.length
  },

  multidisciplinary: {
    count: multidisciplinary.length,
    expected: expectedMultidisciplinary,
    programmes: multidisciplinary
  },

  nameConflicts: nameConflicts.map(p => ({
    nationalCode: p.nationalCode,
    names: p.names
  })),

  qualityPass,
  status,

  safeguards: {
    offlineOnly: true,
    networkRequests: 0,
    normalizationWrites: false,
    providerChanges: false,
    automaticApproval: false,
    supabaseTouched: false,
    appTsxTouched: false,
    matchingTouched: false
  }
};

fs.mkdirSync(
  'scripts/data/v5-compliance',
  { recursive: true }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.160C RESULT');
console.log('======================================');
console.log(`Unique codes:              ${programmes.length}`);
console.log(`Multidisciplinary:         ${multidisciplinary.length}`);
console.log(`Expected multidisciplinary:${expectedMultidisciplinary}`);
console.log(`Name conflicts:            ${nameConflicts.length}`);
console.log(`Quality pass:              ${qualityPass}`);
console.log(`Status:                    ${status}`);
console.log('');
console.log(`Created: ${OUTPUT}`);
console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 AUDIT ONLY');
console.log('🔒 NO NORMALIZATION WRITES');
console.log('🔒 NO PROVIDER CHANGES');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
