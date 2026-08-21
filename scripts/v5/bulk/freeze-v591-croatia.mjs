import fs from 'node:fs';

const MATCH_READY =
  'scripts/data/v5-match-ready/croatia-programmes.json';

const NORMALIZED =
  'scripts/data/v5-normalized/croatia-programmes.json';

const OUTPUT =
  'scripts/data/v5-bulk/v591-croatia-freeze-report.json';

const FROZEN_REGISTRY =
  'scripts/data/v5-bulk/frozen-countries.json';

function readArray(file) {
  const data =
    JSON.parse(
      fs.readFileSync(file, 'utf8')
    );

  if (!Array.isArray(data)) {
    throw new Error(
      `${file} is not an array`
    );
  }

  return data;
}

const matchReady =
  readArray(MATCH_READY);

const normalized =
  readArray(NORMALIZED);

const missingNames =
  matchReady.filter(
    row =>
      !row.name
  ).length;

const missingInstitutions =
  matchReady.filter(
    row =>
      !row.institution
  ).length;

const missingLevels =
  matchReady.filter(
    row =>
      !row.level
  ).length;

const missingLanguages =
  matchReady.filter(
    row =>
      !Array.isArray(row.languages) ||
      row.languages.length === 0
  ).length;

const identities =
  matchReady.map(
    row =>
      row.sourceIdentity
  );

const duplicateIdentities =
  identities.length -
  new Set(identities).size;

const institutions =
  new Set(
    matchReady
      .map(
        row =>
          row.institution
      )
      .filter(Boolean)
  );

const providers =
  new Set(
    matchReady
      .map(
        row =>
          row.provider
      )
      .filter(Boolean)
  );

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

const pendingEnrichment =
  normalized.length -
  matchReady.length;

const pass =
  normalized.length === 1906 &&
  matchReady.length === 1906 &&
  pendingEnrichment === 0 &&
  missingNames === 0 &&
  missingInstitutions === 0 &&
  missingLevels === 0 &&
  missingLanguages === 0 &&
  duplicateIdentities === 0;

console.log('');
console.log('======================================');
console.log(' V5.91 CROATIA FREEZE');
console.log('======================================');

console.log(
  `Normalized:          ${normalized.length}`
);

console.log(
  `Match ready:         ${matchReady.length}`
);

console.log(
  `Pending enrichment:  ${pendingEnrichment}`
);

console.log(
  `Institutions:        ${institutions.size}`
);

console.log(
  `Providers:           ${providers.size}`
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

if (!pass) {
  console.log('');
  console.log('❌ CROATIA NOT FROZEN');
  console.log('Quality gate failed.');
  process.exit(1);
}

const report = {
  version:
    'V5.91',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HR',

  country:
    'Croatia',

  status:
    'FROZEN',

  source:
    'Upisnik studijskih programa',

  normalized:
    normalized.length,

  match_ready:
    matchReady.length,

  pending_enrichment:
    pendingEnrichment,

  institutions:
    institutions.size,

  providers:
    providers.size,

  undergraduate,

  postgraduate,

  identity:
    'sourceIdentity = HR:USP:Šifra zapisa',

  quality_gate:
    'PASS',

  matchReady:
    MATCH_READY
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  ) + '\n'
);

let frozen = [];

if (
  fs.existsSync(
    FROZEN_REGISTRY
  )
) {
  frozen =
    JSON.parse(
      fs.readFileSync(
        FROZEN_REGISTRY,
        'utf8'
      )
    );
}

frozen =
  frozen.filter(
    row =>
      row.countryCode !== 'HR'
  );

frozen.push({
  countryCode:
    'HR',

  country:
    'Croatia',

  status:
    'FROZEN',

  matchReady:
    MATCH_READY,

  programmes:
    matchReady.length
});

fs.writeFileSync(
  FROZEN_REGISTRY,
  JSON.stringify(
    frozen,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('✅ CROATIA QUALITY GATE PASSED');
console.log('✅ CROATIA FROZEN');

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log(
  `Updated: ${FROZEN_REGISTRY}`
);

console.log('');
console.log('🔒 USP RAW PRESERVED');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
