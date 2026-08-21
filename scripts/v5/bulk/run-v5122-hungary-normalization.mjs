import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/hungary/felvi-study-programmes.json';

const AUDIT =
  'scripts/data/v5-compliance/v5121-hungary-offline-audit.json';

const NORMALIZED =
  'scripts/data/v5-normalized/hungary-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/hungary-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/hungary-programmes.json';

const raw =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const audit =
  JSON.parse(
    fs.readFileSync(
      AUDIT,
      'utf8'
    )
  );

if (
  audit.quality_pass !== true ||
  audit.status !== 'HUNGARY_RAW_STRUCTURE_VERIFIED'
) {
  throw new Error(
    'Hungary raw audit has not passed'
  );
}

const rows =
  raw.programmes ?? [];

function clean(v) {
  const x =
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim();

  return x || null;
}

const LEVEL_MAP = {
  A: {
    level:
      'undergraduate',

    degreeType:
      'Bachelor',

    programmeType:
      'alapképzés'
  },

  M: {
    level:
      'postgraduate',

    degreeType:
      'Master',

    programmeType:
      'mesterképzés'
  },

  O: {
    level:
      'integrated',

    degreeType:
      'Integrated Master',

    programmeType:
      'osztatlan képzés'
  },

  F: {
    level:
      'short-cycle',

    degreeType:
      'Short-cycle tertiary',

    programmeType:
      'felsőoktatási szakképzés'
  }
};

const LANGUAGE_MAP = {
  magyar: 'hu',
  angol: 'en',
  német: 'de',
  francia: 'fr',
  spanyol: 'es'
};

const SCHEDULE_MAP = {
  N: 'full-time',
  L: 'part-time',
  E: 'evening',
  T: 'distance'
};

const FINANCING_MAP = {
  A: 'state-funded',
  K: 'self-funded'
};

const normalized = [];
const enrichment = [];

for (const row of rows) {
  const levelCode =
    clean(row.kepzesiSzint);

  const levelInfo =
    LEVEL_MAP[levelCode];

  const languageRaw =
    clean(row.nyelv);

  const language =
    LANGUAGE_MAP[languageRaw] ?? null;

  const scheduleCode =
    clean(row.munkarend);

  const schedule =
    SCHEDULE_MAP[scheduleCode] ?? null;

  const financingCode =
    clean(row.finanszirozas);

  const financing =
    FINANCING_MAP[financingCode] ?? null;

  const sourceIdentity =
    clean(row._sourceIdentity);

  const record = {
    source_identity:
      sourceIdentity
        ? `HU:${sourceIdentity}`
        : null,

    sourceInstitutionId:
      row._institutionId ?? null,

    sourceTrainingId:
      row._trainingId ?? null,

    countryCode:
      'HU',

    country:
      'Hungary',

    admissionsCycle:
      '2026',

    name:
      clean(row.szak),

    institution:
      clean(row.intezmeny),

    faculty:
      clean(row.kar),

    location:
      clean(row.telephely),

    levelCode,

    level:
      levelInfo?.level ?? null,

    degreeType:
      levelInfo?.degreeType ?? null,

    programmeType:
      levelInfo?.programmeType ?? null,

    language,

    languageRaw,

    studyScheduleCode:
      scheduleCode,

    studySchedule:
      schedule,

    financingCode,

    financing,

    minimumScore:
      clean(row.minpont),

    sourceDetailUrl:
      clean(row.fftMegjelenitoLink),

    sourceComparisonUrl:
      clean(row.osszehasonlitoLink),

    sourcePage:
      row._sourcePage ?? null,

    sourcePosition:
      row._sourcePosition ?? null,

    source:
      'Felvi — Szakkereső 2026'
  };

  normalized.push(
    record
  );

  if (
    !record.source_identity ||
    !record.name ||
    !record.institution ||
    !record.level ||
    !record.language ||
    !record.studySchedule ||
    !record.financing
  ) {
    enrichment.push(
      record
    );
  }
}

const enrichmentIds =
  new Set(
    enrichment.map(
      row =>
        row.source_identity
    )
  );

const matchReady =
  normalized.filter(
    row =>
      !enrichmentIds.has(
        row.source_identity
      )
  );

const identities =
  normalized
    .map(
      row =>
        row.source_identity
    )
    .filter(Boolean);

const duplicateIdentities =
  identities.length -
  new Set(
    identities
  ).size;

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

const missingLanguages =
  normalized.filter(
    row => !row.language
  ).length;

const missingSchedules =
  normalized.filter(
    row => !row.studySchedule
  ).length;

const missingFinancing =
  normalized.filter(
    row => !row.financing
  ).length;

const byLevel = {};

for (const row of normalized) {
  const key =
    row.level ?? '(missing)';

  byLevel[key] =
    (byLevel[key] || 0) + 1;
}

const institutions =
  new Set(
    normalized
      .map(
        row =>
          row.institution
      )
      .filter(Boolean)
  ).size;

const faculties =
  new Set(
    normalized
      .map(
        row =>
          row.faculty
      )
      .filter(Boolean)
  ).size;

const pass =
  normalized.length === 12058 &&
  matchReady.length === 12058 &&
  enrichment.length === 0 &&
  duplicateIdentities === 0 &&
  missingNames === 0 &&
  missingInstitutions === 0 &&
  missingLevels === 0 &&
  missingLanguages === 0 &&
  missingSchedules === 0 &&
  missingFinancing === 0;

const metadata = {
  version:
    'V5.122',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HU',

  country:
    'Hungary',

  source:
    'Felvi — Szakkereső 2026',

  normalized:
    normalized.length,

  match_ready:
    matchReady.length,

  pending_enrichment:
    enrichment.length,

  institutions,

  faculties,

  levels:
    byLevel,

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
      programmes:
        enrichment
    },
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.122 HUNGARY NORMALIZATION');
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
  `Pending enrichment:   ${enrichment.length}`
);

console.log(
  `Institutions:         ${institutions}`
);

console.log(
  `Faculties:            ${faculties}`
);

console.log('');
console.log('=== LEVELS ===');

for (
  const [level, count]
  of Object.entries(byLevel)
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
  `Missing schedules:    ${missingSchedules}`
);

console.log(
  `Missing financing:    ${missingFinancing}`
);

console.log(
  `Duplicate identities: ${duplicateIdentities}`
);

console.log('');
console.log('=== OUTPUT ===');

console.log(NORMALIZED);
console.log(MATCH_READY);
console.log(ENRICHMENT);

console.log('');

if (pass) {
  console.log(
    '✅ HUNGARY STRUCTURAL QUALITY GATE PASSED'
  );
} else {
  console.log(
    '❌ HUNGARY NORMALIZATION QUALITY GATE FAILED'
  );

  process.exitCode =
    1;
}

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 FELVI RAW PRESERVED');
console.log('🔒 NO NETWORK');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
