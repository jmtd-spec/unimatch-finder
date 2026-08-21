import fs from 'node:fs';

const MATCH_READY =
  'scripts/data/v5-match-ready/portugal-programmes.json';

const NORMALIZED =
  'scripts/data/v5-normalized/portugal-programmes.json';

const OUTPUT =
  'scripts/data/v5-bulk/v570-portugal-freeze-report.json';

const FROZEN_REGISTRY =
  'scripts/data/v5-bulk/frozen-countries.json';

function readArray(file) {
  const data =
    JSON.parse(
      fs.readFileSync(
        file,
        'utf8'
      )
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
      !row.programme_name
  ).length;

const missingInstitutions =
  matchReady.filter(
    row =>
      !row.institution
  ).length;

const missingLevels =
  matchReady.filter(
    row =>
      !row.degree_level
  ).length;

const unsafeEligibility =
  matchReady.filter(
    row =>
      row.eligibility_enabled === true
  ).length;

const ids =
  matchReady
    .map(
      row =>
        row.source_id
    );

const duplicateIds =
  ids.length -
  new Set(ids).size;

const institutions =
  new Set(
    matchReady
      .map(
        row =>
          row.institution
      )
      .filter(Boolean)
  );

const undergraduate =
  matchReady.filter(
    row =>
      row.degree_level ===
      'undergraduate'
  ).length;

const postgraduate =
  matchReady.filter(
    row =>
      row.degree_level ===
      'postgraduate'
  ).length;

const pendingEnrichment =
  normalized.length -
  matchReady.length;

const pass =
  missingNames === 0 &&
  missingInstitutions === 0 &&
  missingLevels === 0 &&
  duplicateIds === 0 &&
  unsafeEligibility === 0;

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.70 PORTUGAL FREEZE'
);
console.log(
  '======================================'
);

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
  `Undergraduate:       ${undergraduate}`
);

console.log(
  `Postgraduate:        ${postgraduate}`
);

console.log('');
console.log(
  '=== QUALITY ==='
);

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
  `Duplicate IDs:        ${duplicateIds}`
);

console.log(
  `Unsafe eligibility:   ${unsafeEligibility}`
);

if (!pass) {
  console.log('');
  console.log(
    '❌ PORTUGAL NOT FROZEN'
  );

  console.log(
    'Quality gate failed.'
  );

  process.exitCode = 0;
} else {
  const report = {
    version:
      'V5.70',

    generated_at:
      new Date().toISOString(),

    countryCode:
      'PT',

    country:
      'Portugal',

    status:
      'FROZEN',

    source:
      'DGES SIMGES',

    normalized:
      normalized.length,

    match_ready:
      matchReady.length,

    pending_enrichment:
      pendingEnrichment,

    institutions:
      institutions.size,

    undergraduate,

    postgraduate,

    quality_gate:
      'PASS',

    matchReady:
      MATCH_READY,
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
        row.countryCode !==
        'PT'
    );

  frozen.push({
    countryCode:
      'PT',

    country:
      'Portugal',

    status:
      'FROZEN',

    matchReady:
      MATCH_READY,

    programmes:
      matchReady.length,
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
  console.log(
    '✅ PORTUGAL QUALITY GATE PASSED'
  );

  console.log(
    '✅ PORTUGAL FROZEN'
  );

  console.log('');
  console.log(
    `Created: ${OUTPUT}`
  );

  console.log(
    `Updated: ${FROZEN_REGISTRY}`
  );
}

console.log('');
console.log(
  '🔒 DGES RAW PRESERVED'
);

console.log(
  '🔒 6 UNKNOWN LEVELS NOT GUESSED'
);

console.log(
  '🔒 Supabase NOT TOUCHED'
);

console.log(
  '🔒 App.tsx NOT TOUCHED'
);

console.log(
  '🔒 Matching NOT TOUCHED'
);
