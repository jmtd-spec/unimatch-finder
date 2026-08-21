import fs from 'node:fs';

const NORMALIZED =
  'scripts/data/v5-normalized/hungary-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/hungary-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/hungary-programmes.json';

const REPORT =
  'scripts/data/v5-bulk/v5123-hungary-freeze-report.json';

const FROZEN =
  'scripts/data/v5-bulk/frozen-countries.json';

const normalizedData =
  JSON.parse(
    fs.readFileSync(
      NORMALIZED,
      'utf8'
    )
  );

const matchReadyData =
  JSON.parse(
    fs.readFileSync(
      MATCH_READY,
      'utf8'
    )
  );

const enrichmentData =
  JSON.parse(
    fs.readFileSync(
      ENRICHMENT,
      'utf8'
    )
  );

const normalized =
  normalizedData.programmes ?? [];

const matchReady =
  matchReadyData.programmes ?? [];

const pending =
  enrichmentData.programmes ?? [];

function clean(v) {
  return String(v ?? '').trim();
}

console.log('');
console.log('======================================');
console.log(' V5.123 HUNGARY FREEZE');
console.log('======================================');

const missingNames =
  normalized.filter(
    row => !clean(row.name)
  ).length;

const missingInstitutions =
  normalized.filter(
    row => !clean(row.institution)
  ).length;

const missingLevels =
  normalized.filter(
    row => !clean(row.level)
  ).length;

const missingLanguages =
  normalized.filter(
    row => !clean(row.language)
  ).length;

const missingSchedules =
  normalized.filter(
    row => !clean(row.studySchedule)
  ).length;

const missingFinancing =
  normalized.filter(
    row => !clean(row.financing)
  ).length;

const identities =
  normalized
    .map(
      row => clean(row.source_identity)
    )
    .filter(Boolean);

const duplicateIdentities =
  identities.length -
  new Set(identities).size;

const institutions =
  new Set(
    normalized
      .map(row => clean(row.institution))
      .filter(Boolean)
  ).size;

const faculties =
  new Set(
    normalized
      .map(row => clean(row.faculty))
      .filter(Boolean)
  ).size;

const levels = {};

for (const row of matchReady) {
  const level =
    clean(row.level) || '(missing)';

  levels[level] =
    (levels[level] || 0) + 1;
}

console.log(
  `Normalized:          ${normalized.length}`
);

console.log(
  `Match ready:         ${matchReady.length}`
);

console.log(
  `Pending enrichment:  ${pending.length}`
);

console.log(
  `Institutions:        ${institutions}`
);

console.log(
  `Faculties:           ${faculties}`
);

console.log('');
console.log('=== LEVELS ===');

for (
  const [level, count]
  of Object.entries(levels)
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
console.log('=== QUALITY ===');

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

const pass =
  normalized.length === 12058 &&
  matchReady.length === 12058 &&
  pending.length === 0 &&
  institutions === 62 &&
  faculties === 177 &&
  levels.postgraduate === 4460 &&
  levels.undergraduate === 3954 &&
  levels.integrated === 3272 &&
  levels['short-cycle'] === 372 &&
  missingNames === 0 &&
  missingInstitutions === 0 &&
  missingLevels === 0 &&
  missingLanguages === 0 &&
  missingSchedules === 0 &&
  missingFinancing === 0 &&
  duplicateIdentities === 0;

if (!pass) {
  console.log('');
  console.log(
    '❌ HUNGARY FREEZE QUALITY GATE FAILED'
  );

  process.exit(1);
}

const report = {
  version:
    'V5.123',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HU',

  country:
    'Hungary',

  status:
    'FROZEN',

  source:
    'Felvi — Szakkereső 2026',

  normalized:
    normalized.length,

  match_ready:
    matchReady.length,

  pending_enrichment:
    pending.length,

  institutions,

  faculties,

  levels,

  quality: {
    missing_names:
      missingNames,

    missing_institutions:
      missingInstitutions,

    missing_levels:
      missingLevels,

    missing_languages:
      missingLanguages,

    missing_schedules:
      missingSchedules,

    missing_financing:
      missingFinancing,

    duplicate_identities:
      duplicateIdentities
  },

  matchReady:
    MATCH_READY
};

fs.writeFileSync(
  REPORT,
  JSON.stringify(
    report,
    null,
    2
  ) + '\n'
);

let frozen = [];

if (fs.existsSync(FROZEN)) {
  frozen =
    JSON.parse(
      fs.readFileSync(
        FROZEN,
        'utf8'
      )
    );
}

if (!Array.isArray(frozen)) {
  throw new Error(
    'frozen-countries.json must contain an array'
  );
}

const entry = {
  countryCode:
    'HU',

  country:
    'Hungary',

  status:
    'FROZEN',

  matchReady:
    MATCH_READY,

  programmes:
    matchReady.length
};

const existing =
  frozen.findIndex(
    row =>
      row.countryCode === 'HU'
  );

if (existing >= 0) {
  frozen[existing] =
    entry;
} else {
  frozen.push(
    entry
  );
}

fs.writeFileSync(
  FROZEN,
  JSON.stringify(
    frozen,
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '✅ HUNGARY QUALITY GATE PASSED'
);

console.log(
  '✅ HUNGARY FROZEN'
);

console.log('');
console.log(
  `Created: ${REPORT}`
);

console.log(
  `Updated: ${FROZEN}`
);

console.log('');
console.log('🔒 FELVI RAW PRESERVED');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');

console.log('');
console.log('=== FROZEN COUNTRIES ===');

console.log(
  JSON.stringify(
    frozen,
    null,
    2
  )
);
