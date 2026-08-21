/**
 * UniMatch V5.102
 * CZECHIA — OFFLINE RAW QUALITY AUDIT
 *
 * INPUT
 * -----
 * scripts/data/v5-raw/czechia/msmt-study-programmes.json
 *
 * SAFETY
 * ------
 * - offline only
 * - no network
 * - no normalization
 * - no data modification
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/czechia/msmt-study-programmes.json';

const data =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const rows =
  data.programmes ?? [];

function clean(v) {
  return String(v ?? '').trim();
}

function countPresent(field) {
  return rows.filter(
    row =>
      clean(row[field])
  ).length;
}

function dist(field) {
  const out = {};

  for (const row of rows) {
    const key =
      clean(row[field]) ||
      '(missing)';

    out[key] =
      (out[key] ?? 0) + 1;
  }

  return Object.entries(out)
    .sort(
      (a, b) =>
        b[1] - a[1]
    );
}

function levelFromType(type) {
  switch (
    clean(type)
      .toLocaleLowerCase('cs')
  ) {
    case 'bakalářský':
      return 'undergraduate';

    case 'magisterský':
    case 'navazující magisterský':
    case 'doktorský':
      return 'postgraduate';

    default:
      return null;
  }
}

console.log('');
console.log('======================================');
console.log(' V5.102 CZECHIA OFFLINE QUALITY AUDIT');
console.log('======================================');

console.log(
  `Programmes: ${rows.length}`
);

console.log(
  `Source:     ${data.source}`
);

console.log(
  `Encoding:   ${data.encoding}`
);

console.log(
  `Repaired:   ${data.repaired_records}`
);

console.log(
  `Pending institutions: ${data.missing_institutions}`
);

/*
 * FIELD COVERAGE
 */
const fields = [
  'source_identity',
  'source_row',
  'source_kind',
  'programme_name',
  'combined_name',
  'programme_type',
  'institution',
  'faculty',
  'fs',
  'isced_f',
  'sds',
  'language',
  'profile',
  'region',
  'accreditation_valid_until',
  'canonical_row_hash'
];

console.log('');
console.log('=== FIELD COVERAGE ===');

for (const field of fields) {
  const count =
    countPresent(field);

  const pct =
    rows.length
      ? (
          count /
          rows.length *
          100
        ).toFixed(2)
      : '0.00';

  console.log(
    `${field.padEnd(30)} ${String(count).padStart(4)} / ${rows.length} | ${pct}%`
  );
}

/*
 * IDENTITIES
 */
const identities =
  rows.map(
    row =>
      row.source_identity
  );

const uniqueIdentities =
  new Set(
    identities
  ).size;

const hashes =
  rows.map(
    row =>
      row.canonical_row_hash
  );

const uniqueHashes =
  new Set(
    hashes
  ).size;

const duplicateHashOccurrences =
  hashes.length -
  uniqueHashes;

console.log('');
console.log('=== IDENTITY INTEGRITY ===');

console.log(
  `Rows:                     ${rows.length}`
);

console.log(
  `Unique source identities: ${uniqueIdentities}`
);

console.log(
  `Duplicate identities:     ${rows.length - uniqueIdentities}`
);

console.log(
  `Unique canonical hashes:  ${uniqueHashes}`
);

console.log(
  `Duplicate hash occurrences: ${duplicateHashOccurrences}`
);

/*
 * REPAIR AUDIT
 */
const repaired =
  rows.filter(
    row =>
      row.csv_repaired === true
  );

const repairDist = {};

for (const row of repaired) {
  const key =
    String(
      row.csv_repair_merge_index
    );

  repairDist[key] =
    (repairDist[key] ?? 0) + 1;
}

console.log('');
console.log('=== CSV REPAIRS ===');

console.log(
  `Repaired records: ${repaired.length}`
);

for (
  const [index, count]
  of Object.entries(
    repairDist
  ).sort(
    (a, b) =>
      Number(a[0]) -
      Number(b[0])
  )
) {
  console.log(
    `${String(count).padStart(4)} | merge index ${index}`
  );
}

/*
 * PROGRAMME TYPES
 */
console.log('');
console.log('=== PROGRAMME TYPES ===');

for (
  const [name, count]
  of dist('programme_type')
) {
  console.log(
    `${String(count).padStart(5)} | ${name}`
  );
}

/*
 * LEVELS
 */
const levelDist = {};

let missingLevel = 0;

for (const row of rows) {
  const level =
    levelFromType(
      row.programme_type
    );

  if (!level) {
    missingLevel++;
    continue;
  }

  levelDist[level] =
    (levelDist[level] ?? 0) + 1;
}

console.log('');
console.log('=== DERIVABLE LEVELS ===');

for (
  const [level, count]
  of Object.entries(
    levelDist
  ).sort(
    (a, b) =>
      b[1] - a[1]
  )
) {
  console.log(
    `${String(count).padStart(5)} | ${level}`
  );
}

console.log(
  `${String(missingLevel).padStart(5)} | (missing)`
);

/*
 * LANGUAGES
 */
console.log('');
console.log('=== LANGUAGES ===');

for (
  const [name, count]
  of dist('language')
) {
  console.log(
    `${String(count).padStart(5)} | ${name}`
  );
}

/*
 * SDS
 */
console.log('');
console.log('=== SDS ===');

for (
  const [name, count]
  of dist('sds')
) {
  console.log(
    `${String(count).padStart(5)} | ${name}`
  );
}

/*
 * ISCED
 */
console.log('');
console.log('=== ISCED-F TOP 25 ===');

for (
  const [name, count]
  of dist('isced_f')
    .slice(0, 25)
) {
  console.log(
    `${String(count).padStart(5)} | ${name}`
  );
}

/*
 * PENDING INSTITUTION
 */
const pendingInstitution =
  rows.filter(
    row =>
      !clean(
        row.institution
      )
  );

console.log('');
console.log('=== PENDING INSTITUTION ENRICHMENT ===');

console.log(
  `Count: ${pendingInstitution.length}`
);

for (
  const row
  of pendingInstitution
) {
  console.log('');
  console.log(
    JSON.stringify(
      {
        source_row:
          row.source_row,

        source_identity:
          row.source_identity,

        programme_name:
          row.programme_name,

        combined_name:
          row.combined_name,

        programme_type:
          row.programme_type,

        faculty:
          row.faculty,

        fs:
          row.fs,

        isced_f:
          row.isced_f,

        sds:
          row.sds,

        language:
          row.language,

        profile:
          row.profile,

        region:
          row.region,

        accreditation_valid_until:
          row.accreditation_valid_until
      },
      null,
      2
    )
  );
}

/*
 * EXACT DUPLICATE HASH GROUPS
 */
const groups =
  new Map();

for (const row of rows) {
  const key =
    row.canonical_row_hash;

  if (!groups.has(key)) {
    groups.set(
      key,
      []
    );
  }

  groups
    .get(key)
    .push(row);
}

const duplicateGroups =
  [...groups.values()]
    .filter(
      group =>
        group.length > 1
    );

console.log('');
console.log('=== EXACT DUPLICATE GROUPS ===');

console.log(
  `Groups: ${duplicateGroups.length}`
);

console.log(
  `Duplicate occurrences beyond first: ${
    duplicateGroups.reduce(
      (sum, group) =>
        sum +
        group.length -
        1,
      0
    )
  }`
);

for (
  const group
  of duplicateGroups.slice(
    0,
    10
  )
) {
  console.log('');

  console.log(
    `Hash: ${group[0].canonical_row_hash}`
  );

  console.log(
    `Rows: ${group.map(x => x.source_row).join(', ')}`
  );

  console.log(
    JSON.stringify(
      {
        programme_name:
          group[0].programme_name,

        programme_type:
          group[0].programme_type,

        institution:
          group[0].institution,

        faculty:
          group[0].faculty,

        language:
          group[0].language
      },
      null,
      2
    )
  );
}

/*
 * QUALITY GATE
 */
const missingNames =
  rows.filter(
    row =>
      !clean(
        row.programme_name
      )
  ).length;

const missingTypes =
  rows.filter(
    row =>
      !clean(
        row.programme_type
      )
  ).length;

const missingLanguages =
  rows.filter(
    row =>
      !clean(
        row.language
      )
  ).length;

const missingIsced =
  rows.filter(
    row =>
      !clean(
        row.isced_f
      )
  ).length;

const invalidIdentity =
  rows.length -
  uniqueIdentities;

const pass =
  rows.length === 5134 &&
  repaired.length === 65 &&
  pendingInstitution.length === 5 &&
  duplicateHashOccurrences === 23 &&
  uniqueIdentities === 5134 &&
  missingNames === 0 &&
  missingTypes === 0 &&
  missingLanguages === 0 &&
  missingLevel === 0 &&
  invalidIdentity === 0;

console.log('');
console.log('=== QUALITY GATE ===');

console.log(
  `Missing names:         ${missingNames}`
);

console.log(
  `Missing types:         ${missingTypes}`
);

console.log(
  `Missing languages:     ${missingLanguages}`
);

console.log(
  `Missing ISCED-F:       ${missingIsced}`
);

console.log(
  `Missing derived level: ${missingLevel}`
);

console.log(
  `Missing institutions:  ${pendingInstitution.length}`
);

console.log(
  `Duplicate identities:  ${invalidIdentity}`
);

console.log(
  `Structural pass:       ${pass}`
);

console.log('');
console.log('======================================');
console.log(' V5.102 RESULT');
console.log('======================================');

console.log(
  `Raw programmes:      ${rows.length}`
);

console.log(
  `Repaired:            ${repaired.length}`
);

console.log(
  `Exact dup occurrences:${duplicateHashOccurrences}`
);

console.log(
  `Unique identities:   ${uniqueIdentities}`
);

console.log(
  `Pending enrichment:  ${pendingInstitution.length}`
);

console.log(
  `Derived levels OK:   ${missingLevel === 0}`
);

console.log(
  `Quality pass:        ${pass}`
);

console.log(
  `Status: ${
    pass
      ? 'CZECHIA_RAW_QUALITY_VERIFIED'
      : 'CZECHIA_RAW_QUALITY_NEEDS_REVIEW'
  }`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 RAW FILE NOT MODIFIED');
console.log('🔒 NO NETWORK');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
