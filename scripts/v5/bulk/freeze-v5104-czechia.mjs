import fs from 'node:fs';

const NORMALIZED =
  'scripts/data/v5-normalized/czechia-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/czechia-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/czechia-programmes.json';

const REPORT =
  'scripts/data/v5-bulk/v5104-czechia-freeze-report.json';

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
console.log(' V5.104 CZECHIA FREEZE');
console.log('======================================');

const missingNames =
  normalized.filter(
    row =>
      !clean(row.name)
  ).length;

const missingLevels =
  normalized.filter(
    row =>
      !clean(row.level)
  ).length;

const missingLanguages =
  normalized.filter(
    row =>
      !clean(row.language)
  ).length;

const missingInstitutions =
  normalized.filter(
    row =>
      !clean(row.institution)
  ).length;

const identities =
  normalized.map(
    row =>
      row.source_identity
  );

const uniqueIdentities =
  new Set(
    identities
  ).size;

const duplicateIdentities =
  normalized.length -
  uniqueIdentities;

const repaired =
  normalized.filter(
    row =>
      row.csvRepaired === true
  ).length;

const institutions =
  new Set(
    matchReady
      .map(
        row =>
          clean(row.institution)
      )
      .filter(Boolean)
  ).size;

const undergraduate =
  matchReady.filter(
    row =>
      row.level ===
      'undergraduate'
  ).length;

const postgraduate =
  matchReady.filter(
    row =>
      row.level ===
      'postgraduate'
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
  `Missing languages:    ${missingLanguages}`
);

console.log(
  `Duplicate identities: ${duplicateIdentities}`
);

console.log(
  `CSV repaired:         ${repaired}`
);

const pass =
  normalized.length === 5134 &&
  matchReady.length === 5129 &&
  pending.length === 5 &&
  missingNames === 0 &&
  missingInstitutions === 5 &&
  missingLevels === 0 &&
  missingLanguages === 0 &&
  duplicateIdentities === 0 &&
  repaired === 65 &&
  undergraduate + postgraduate ===
    matchReady.length;

if (!pass) {
  console.log('');
  console.log(
    '❌ CZECHIA FREEZE QUALITY GATE FAILED'
  );

  process.exit(1);
}

const report = {
  version:
    'V5.104',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'CZ',

  country:
    'Czechia',

  status:
    'FROZEN',

  source:
    'MŠMT Register of Higher Education Institutions and Study Programmes',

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

  missing_languages:
    missingLanguages,

  duplicate_identities:
    duplicateIdentities,

  csv_repaired:
    repaired,

  matchReady:
    MATCH_READY,

  enrichment:
    ENRICHMENT,

  notes: [
    '5 official records have no institution in the MŠMT export and remain pending enrichment.',
    'No missing institution was guessed.',
    '23 exact official duplicate occurrences remain preserved through source_identity.',
    '65 malformed CSV records were repaired using the verified deterministic OV-field rule.'
  ]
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

if (
  fs.existsSync(
    FROZEN
  )
) {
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

const existing =
  frozen.findIndex(
    row =>
      row.countryCode === 'CZ'
  );

const entry = {
  countryCode:
    'CZ',

  country:
    'Czechia',

  status:
    'FROZEN',

  matchReady:
    MATCH_READY,

  programmes:
    matchReady.length,

  pendingEnrichment:
    pending.length
};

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
  '✅ CZECHIA QUALITY GATE PASSED'
);

console.log(
  '✅ CZECHIA FROZEN'
);

console.log('');
console.log(
  `Created: ${REPORT}`
);

console.log(
  `Updated: ${FROZEN}`
);

console.log('');
console.log('🔒 MŠMT RAW PRESERVED');
console.log('🔒 5 MISSING INSTITUTIONS REMAIN PENDING');
console.log('🔒 23 OFFICIAL DUPLICATE OCCURRENCES PRESERVED');
console.log('🔒 65 VERIFIED CSV REPAIRS PRESERVED');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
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
