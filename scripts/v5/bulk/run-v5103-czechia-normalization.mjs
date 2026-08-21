/**
 * UniMatch V5.103
 * CZECHIA — OFFLINE NORMALIZATION
 *
 * INPUT
 * -----
 * scripts/data/v5-raw/czechia/msmt-study-programmes.json
 *
 * OUTPUT
 * ------
 * scripts/data/v5-normalized/czechia-programmes.json
 * scripts/data/v5-match-ready/czechia-programmes.json
 * scripts/data/v5-enrichment/czechia-programmes.json
 *
 * SAFETY
 * ------
 * - offline only
 * - official source values preserved
 * - no institution guessing
 * - exact official duplicates preserved
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/czechia/msmt-study-programmes.json';

const NORMALIZED =
  'scripts/data/v5-normalized/czechia-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/czechia-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/czechia-programmes.json';

const source =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const rows =
  source.programmes ?? [];

function clean(v) {
  const x = String(v ?? '').trim();
  return x || null;
}

function levelFromType(type) {
  switch (
    String(type ?? '')
      .trim()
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

function degreeType(type) {
  switch (
    String(type ?? '')
      .trim()
      .toLocaleLowerCase('cs')
  ) {
    case 'bakalářský':
      return 'Bachelor';

    case 'magisterský':
      return 'Master';

    case 'navazující magisterský':
      return 'Follow-up Master';

    case 'doktorský':
      return 'Doctoral';

    default:
      return null;
  }
}

const normalized =
  rows.map(row => {
    const level =
      levelFromType(
        row.programme_type
      );

    return {
      source_identity:
        row.source_identity,

      source_row:
        row.source_row,

      countryCode:
        'CZ',

      country:
        'Czechia',

      name:
        clean(row.programme_name),

      combinedName:
        clean(row.combined_name),

      institution:
        clean(row.institution),

      faculty:
        clean(row.faculty),

      level,

      degreeType:
        degreeType(
          row.programme_type
        ),

      programmeType:
        clean(row.programme_type),

      language:
        clean(row.language),

      iscedF:
        clean(row.isced_f),

      sds:
        clean(row.sds),

      studyForms:
        clean(row.fs),

      profile:
        clean(row.profile),

      region:
        clean(row.region),

      accreditationValidUntil:
        clean(
          row.accreditation_valid_until
        ),

      newAccreditation:
        clean(
          row.new_accreditation
        ),

      sourceKind:
        clean(row.source_kind),

      subjectAreas: [
        [row.ov1, row.ov1_share],
        [row.ov2, row.ov2_share],
        [row.ov3, row.ov3_share],
        [row.ov4, row.ov4_share],
        [row.ov5, row.ov5_share]
      ]
        .filter(
          ([name]) =>
            clean(name)
        )
        .map(
          ([name, share]) => ({
            name:
              clean(name),

            share:
              clean(share)
          })
        ),

      source:
        'MŠMT Register of Higher Education Institutions and Study Programmes',

      sourceMethod:
        'OFFICIAL_WEB_REGISTER_CSV_EXPORT',

      sourceEncoding:
        'windows-1250',

      csvRepaired:
        row.csv_repaired === true,

      canonicalRowHash:
        row.canonical_row_hash,

      duplicateOrdinal:
        row.duplicate_ordinal
    };
  });

const pending =
  normalized.filter(
    row =>
      !row.institution
  );

const matchReady =
  normalized.filter(
    row =>
      row.institution &&
      row.name &&
      row.level &&
      row.language
  );

/*
 * Integrity checks
 */
const identities =
  normalized.map(
    row =>
      row.source_identity
  );

const uniqueIdentities =
  new Set(
    identities
  ).size;

const missingNames =
  normalized.filter(
    row =>
      !row.name
  ).length;

const missingInstitutions =
  normalized.filter(
    row =>
      !row.institution
  ).length;

const missingLevels =
  normalized.filter(
    row =>
      !row.level
  ).length;

const missingLanguages =
  normalized.filter(
    row =>
      !row.language
  ).length;

const duplicateIdentities =
  normalized.length -
  uniqueIdentities;

const repaired =
  normalized.filter(
    row =>
      row.csvRepaired
  ).length;

const levelCounts = {};

for (const row of normalized) {
  const key =
    row.level || '(missing)';

  levelCounts[key] =
    (levelCounts[key] ?? 0) + 1;
}

const typeCounts = {};

for (const row of normalized) {
  const key =
    row.programmeType ||
    '(missing)';

  typeCounts[key] =
    (typeCounts[key] ?? 0) + 1;
}

const pass =
  normalized.length === 5134 &&
  matchReady.length === 5129 &&
  pending.length === 5 &&
  repaired === 65 &&
  missingNames === 0 &&
  missingInstitutions === 5 &&
  missingLevels === 0 &&
  missingLanguages === 0 &&
  duplicateIdentities === 0;

const metadata = {
  version:
    'V5.103',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'CZ',

  country:
    'Czechia',

  source:
    source.source,

  raw_programmes:
    rows.length,

  normalized:
    normalized.length,

  match_ready:
    matchReady.length,

  pending_enrichment:
    pending.length,

  quality_pass:
    pass
};

fs.writeFileSync(
  NORMALIZED,
  JSON.stringify(
    {
      ...metadata,
      programmes:
        normalized
    },
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  MATCH_READY,
  JSON.stringify(
    {
      ...metadata,
      programmes:
        matchReady
    },
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  ENRICHMENT,
  JSON.stringify(
    {
      ...metadata,
      reason:
        'missing_institution',

      programmes:
        pending
    },
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.103 CZECHIA NORMALIZATION');
console.log('======================================');

console.log(
  `Raw collected:        ${rows.length}`
);

console.log(
  `Normalized:           ${normalized.length}`
);

console.log(
  `Match ready:          ${matchReady.length}`
);

console.log(
  `Pending enrichment:   ${pending.length}`
);

console.log('');
console.log('=== LEVELS ===');

for (
  const [level, count]
  of Object.entries(levelCounts)
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(5)} | ${level}`
  );
}

console.log('');
console.log('=== PROGRAMME TYPES ===');

for (
  const [type, count]
  of Object.entries(typeCounts)
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(5)} | ${type}`
  );
}

console.log('');
console.log('=== QUALITY GATE ===');

console.log(
  `Missing names:        ${missingNames}`
);

console.log(
  `Missing institutions: ${missingInstitutions}`
);

console.log(
  `Missing levels:       ${missingLevels}`
);

console.log(
  `Missing languages:    ${missingLanguages}`
);

console.log(
  `Duplicate identities: ${duplicateIdentities}`
);

console.log(
  `CSV repaired:         ${repaired}`
);

console.log('');
console.log('=== OUTPUT ===');

console.log(NORMALIZED);
console.log(MATCH_READY);
console.log(ENRICHMENT);

console.log('');

if (!pass) {
  console.log(
    '❌ CZECHIA NORMALIZATION QUALITY GATE FAILED'
  );

  process.exitCode = 1;
} else {
  console.log(
    '✅ CZECHIA STRUCTURAL QUALITY GATE PASSED'
  );
}

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 MŠMT RAW PRESERVED');
console.log('🔒 5 MISSING INSTITUTIONS NOT GUESSED');
console.log('🔒 EXACT OFFICIAL DUPLICATES PRESERVED');
console.log('🔒 NO NETWORK');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
