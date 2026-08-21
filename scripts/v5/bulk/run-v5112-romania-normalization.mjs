import fs from 'node:fs';
import crypto from 'node:crypto';

const INPUT =
  'scripts/data/v5-discovery/romania/v5109c-romania-programmes-raw.json';

const APPROVAL =
  'scripts/data/v5-compliance/v5111-romania-approved-source.json';

const NORMALIZED =
  'scripts/data/v5-normalized/romania-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/romania-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/romania-programmes.json';

const raw =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const approval =
  JSON.parse(
    fs.readFileSync(APPROVAL, 'utf8')
  );

if (
  approval.approved !== true ||
  approval.normalization_enabled !== true
) {
  throw new Error(
    'Romania source not approved for normalization'
  );
}

function clean(v) {
  const x =
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim();

  return x || null;
}

function sha256(v) {
  return crypto
    .createHash('sha256')
    .update(v)
    .digest('hex');
}

function languageCode(raw) {
  const x =
    clean(raw)?.toLowerCase();

  const map = {
    'română': 'ro',
    'engleză': 'en',
    'franceză': 'fr',
    'germană': 'de',
    'maghiară': 'hu',
    'spaniolă': 'es',
    'italiană': 'it'
  };

  return map[x] ?? null;
}

function degreeType(level, row) {
  if (level === 'undergraduate') {
    return 'Bachelor';
  }

  if (level === 'postgraduate') {
    return 'Master';
  }

  return null;
}

const normalized = [];

/*
 * LICENTA
 */
for (const row of raw.licenta ?? []) {
  const name =
    clean(row.programme_raw);

  const institution =
    clean(row.institution);

  const level =
    'undergraduate';

  const identityPayload =
    [
      'RO',
      'LIC',
      institution,
      name,
      clean(row.study_form),
      String(row.ects ?? ''),
      clean(row.accreditation_status),
      String(row.source_page ?? ''),
      String(row.source_line ?? '')
    ].join('|');

  normalized.push({
    source_identity:
      `RO:LIC:${sha256(identityPayload)}`,

    countryCode:
      'RO',

    country:
      'Romania',

    academicYear:
      '2026-2027',

    name,

    institution,

    level,

    degreeType:
      degreeType(level, row),

    programmeType:
      'Licență',

    studyForm:
      clean(row.study_form),

    ects:
      row.ects ?? null,

    language:
      null,

    accreditationStatus:
      clean(row.accreditation_status),

    capacity:
      row.capacity ?? null,

    source:
      'HG 191/2026',

    sourcePage:
      row.source_page ?? null,

    sourceLine:
      row.source_line ?? null
  });
}

/*
 * MASTER
 */
for (const row of raw.master ?? []) {
  const name =
    clean(row.programme_raw);

  const institution =
    clean(row.institution);

  const level =
    'postgraduate';

  const identityPayload =
    [
      'RO',
      'MAS',
      institution,
      name,
      clean(row.study_form),
      String(row.ects ?? ''),
      clean(row.language_raw),
      clean(row.programme_type),
      String(row.source_page ?? ''),
      String(row.source_line_start ?? ''),
      String(row.source_line_end ?? '')
    ].join('|');

  normalized.push({
    source_identity:
      `RO:MAS:${sha256(identityPayload)}`,

    countryCode:
      'RO',

    country:
      'Romania',

    academicYear:
      '2026-2027',

    name,

    institution,

    level,

    degreeType:
      degreeType(level, row),

    programmeType:
      'Master',

    masterType:
      clean(row.programme_type),

    studyForm:
      clean(row.study_form),

    ects:
      row.ects ?? null,

    language:
      languageCode(
        row.language_raw
      ),

    languageRaw:
      clean(row.language_raw),

    capacity:
      row.capacity ?? null,

    source:
      'HG 192/2026',

    sourcePage:
      row.source_page ?? null,

    sourceLineStart:
      row.source_line_start ?? null,

    sourceLineEnd:
      row.source_line_end ?? null
  });
}

const identities =
  normalized.map(
    row => row.source_identity
  );

const uniqueIdentities =
  new Set(identities).size;

const missingNames =
  normalized.filter(
    row => !row.name
  ).length;

const missingInstitutions =
  normalized.filter(
    row => !row.institution
  ).length;

const missingLevels =
  normalized.filter(
    row => !row.level
  ).length;

const duplicateIdentities =
  normalized.length -
  uniqueIdentities;

const badEcts =
  normalized.filter(
    row =>
      ![
        60, 90, 120,
        180, 240, 300, 360
      ].includes(row.ects)
  ).length;

const matchReady =
  normalized.filter(
    row =>
      row.name &&
      row.institution &&
      row.level &&
      row.ects
  );

const enrichment =
  normalized.filter(
    row =>
      !(
        row.name &&
        row.institution &&
        row.level &&
        row.ects
      )
  );

const undergrad =
  normalized.filter(
    row =>
      row.level ===
      'undergraduate'
  ).length;

const postgrad =
  normalized.filter(
    row =>
      row.level ===
      'postgraduate'
  ).length;

const institutions =
  new Set(
    normalized
      .map(row => row.institution)
      .filter(Boolean)
  ).size;

const pass =
  normalized.length === 5206 &&
  matchReady.length === 5206 &&
  enrichment.length === 0 &&
  undergrad === 2447 &&
  postgrad === 2759 &&
  missingNames === 0 &&
  missingInstitutions === 0 &&
  missingLevels === 0 &&
  duplicateIdentities === 0 &&
  badEcts === 0;

const meta = {
  version:
    'V5.112',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'RO',

  country:
    'Romania',

  academic_year:
    '2026-2027',

  normalized:
    normalized.length,

  match_ready:
    matchReady.length,

  pending_enrichment:
    enrichment.length,

  institutions,

  undergraduate:
    undergrad,

  postgraduate:
    postgrad,

  quality_pass:
    pass
};

fs.writeFileSync(
  NORMALIZED,
  JSON.stringify(
    {
      ...meta,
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
      ...meta,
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
      ...meta,
      programmes:
        enrichment
    },
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.112 ROMANIA NORMALIZATION');
console.log('======================================');

console.log(
  `Normalized:           ${normalized.length}`
);

console.log(
  `Match ready:          ${matchReady.length}`
);

console.log(
  `Pending enrichment:   ${enrichment.length}`
);

console.log(
  `Institutions:         ${institutions}`
);

console.log(
  `Undergraduate:        ${undergrad}`
);

console.log(
  `Postgraduate:         ${postgrad}`
);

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
  `Duplicate identities: ${duplicateIdentities}`
);

console.log(
  `Invalid ECTS:         ${badEcts}`
);

console.log('');
console.log('=== OUTPUT ===');

console.log(NORMALIZED);
console.log(MATCH_READY);
console.log(ENRICHMENT);

console.log('');

if (!pass) {
  console.log(
    '❌ ROMANIA NORMALIZATION QUALITY GATE FAILED'
  );

  process.exitCode = 1;
} else {
  console.log(
    '✅ ROMANIA STRUCTURAL QUALITY GATE PASSED'
  );
}

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 HG 191/2026 + HG 192/2026 RAW PRESERVED');
console.log('🔒 NO NETWORK');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
