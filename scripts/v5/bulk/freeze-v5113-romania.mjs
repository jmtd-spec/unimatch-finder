import fs from 'node:fs';

const NORMALIZED =
  'scripts/data/v5-normalized/romania-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/romania-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/romania-programmes.json';

const REPORT =
  'scripts/data/v5-bulk/v5113-romania-freeze-report.json';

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
console.log(' V5.113 ROMANIA FREEZE');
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

const identities =
  normalized.map(
    row => row.source_identity
  );

const uniqueIdentities =
  new Set(
    identities
  ).size;

const duplicateIdentities =
  normalized.length -
  uniqueIdentities;

const invalidEcts =
  normalized.filter(
    row =>
      ![
        60, 90, 120,
        180, 240, 300, 360
      ].includes(row.ects)
  ).length;

const institutions =
  new Set(
    normalized
      .map(row => clean(row.institution))
      .filter(Boolean)
  ).size;

const undergraduate =
  matchReady.filter(
    row =>
      row.level === 'undergraduate'
  ).length;

const postgraduate =
  matchReady.filter(
    row =>
      row.level === 'postgraduate'
  ).length;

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
  `Undergraduate:       ${undergraduate}`
);

console.log(
  `Postgraduate:        ${postgraduate}`
);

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
  `Duplicate identities: ${duplicateIdentities}`
);

console.log(
  `Invalid ECTS:         ${invalidEcts}`
);

const pass =
  normalized.length === 5206 &&
  matchReady.length === 5206 &&
  pending.length === 0 &&
  institutions === 92 &&
  undergraduate === 2447 &&
  postgraduate === 2759 &&
  missingNames === 0 &&
  missingInstitutions === 0 &&
  missingLevels === 0 &&
  duplicateIdentities === 0 &&
  invalidEcts === 0;

if (!pass) {
  console.log('');
  console.log(
    '❌ ROMANIA FREEZE QUALITY GATE FAILED'
  );

  process.exit(1);
}

const report = {
  version:
    'V5.113',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'RO',

  country:
    'Romania',

  status:
    'FROZEN',

  academic_year:
    '2026-2027',

  sources: [
    'HG 191/2026',
    'HG 192/2026'
  ],

  normalized:
    normalized.length,

  match_ready:
    matchReady.length,

  pending_enrichment:
    pending.length,

  institutions,

  undergraduate,

  postgraduate,

  missing_names:
    missingNames,

  missing_institutions:
    missingInstitutions,

  missing_levels:
    missingLevels,

  duplicate_identities:
    duplicateIdentities,

  invalid_ects:
    invalidEcts,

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
    'RO',

  country:
    'Romania',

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
      row.countryCode === 'RO'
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
  '✅ ROMANIA QUALITY GATE PASSED'
);

console.log(
  '✅ ROMANIA FROZEN'
);

console.log('');
console.log(
  `Created: ${REPORT}`
);

console.log(
  `Updated: ${FROZEN}`
);

console.log('');
console.log('🔒 HG 191/2026 + HG 192/2026 RAW PRESERVED');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ FROZEN');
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
