import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/hungary/felvi-study-programmes.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5121-hungary-offline-audit.json';

const raw =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const rows =
  raw.programmes ?? [];

function clean(v) {
  return String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function countBy(field) {
  const map = new Map();

  for (const row of rows) {
    const value =
      clean(row[field]) || '(missing)';

    map.set(
      value,
      (map.get(value) || 0) + 1
    );
  }

  return [...map.entries()]
    .sort((a, b) => b[1] - a[1]);
}

function printCounter(title, field) {
  console.log('');
  console.log(`=== ${title} ===`);

  for (const [value, count] of countBy(field)) {
    console.log(
      `${String(count).padStart(5)} | ${value}`
    );
  }
}

console.log('');
console.log('======================================');
console.log(' V5.121 HUNGARY OFFLINE AUDIT');
console.log('======================================');

console.log(`Rows: ${rows.length}`);

const uniqueSourceIds =
  new Set(
    rows.map(
      row => clean(row._sourceIdentity)
    )
  ).size;

const uniqueDetailLinks =
  new Set(
    rows.map(
      row => clean(row.fftMegjelenitoLink)
    )
  ).size;

const institutions =
  new Set(
    rows.map(
      row => clean(row.intezmeny)
    )
  ).size;

const faculties =
  new Set(
    rows.map(
      row => clean(row.kar)
    )
  ).size;

const programmes =
  new Set(
    rows.map(
      row => clean(row.szak)
    )
  ).size;

console.log('');
console.log('=== IDENTITY ===');
console.log(
  `Unique source IDs:   ${uniqueSourceIds}`
);
console.log(
  `Unique detail links: ${uniqueDetailLinks}`
);
console.log(
  `Institutions:        ${institutions}`
);
console.log(
  `Faculties:           ${faculties}`
);
console.log(
  `Programme names:     ${programmes}`
);

printCounter(
  'LEVEL CODES',
  'kepzesiSzint'
);

printCounter(
  'STUDY SCHEDULE CODES',
  'munkarend'
);

printCounter(
  'FINANCING CODES',
  'finanszirozas'
);

printCounter(
  'LANGUAGES',
  'nyelv'
);

printCounter(
  'LOCATIONS',
  'telephely'
);

/*
 * Cross-tab level × schedule.
 */
const cross =
  new Map();

for (const row of rows) {
  const key =
    `${clean(row.kepzesiSzint)} | ${clean(row.munkarend)}`;

  cross.set(
    key,
    (cross.get(key) || 0) + 1
  );
}

console.log('');
console.log('=== LEVEL × SCHEDULE ===');

for (
  const [key, count]
  of [...cross.entries()]
    .sort((a, b) => b[1] - a[1])
) {
  console.log(
    `${String(count).padStart(5)} | ${key}`
  );
}

/*
 * Extract detail URL IDs again as an audit.
 */
const badIdentityUrls = [];

for (const row of rows) {
  const link =
    clean(row.fftMegjelenitoLink);

  const match =
    link.match(
      /\/intezmenyek\/(\d+)\/kepzesek\/(\d+)(?:\/|$|\?)/
    );

  if (!match) {
    badIdentityUrls.push(link);
  }
}

console.log('');
console.log('=== ID URL AUDIT ===');
console.log(
  `Unparseable detail URLs: ${badIdentityUrls.length}`
);

/*
 * Check whether same trainingId ever appears under
 * different institutionId values.
 */
const trainingMap =
  new Map();

for (const row of rows) {
  const trainingId =
    clean(row._trainingId);

  const institutionId =
    clean(row._institutionId);

  if (!trainingMap.has(trainingId)) {
    trainingMap.set(
      trainingId,
      new Set()
    );
  }

  trainingMap
    .get(trainingId)
    .add(institutionId);
}

const reusedTrainingIds =
  [...trainingMap.entries()]
    .filter(
      ([, institutions]) =>
        institutions.size > 1
    );

console.log(
  `Training IDs reused across institutions: ${reusedTrainingIds.length}`
);

/*
 * Programme-level duplicate audit.
 *
 * These are not errors; they tell us how many advertised rows
 * are financing/location/schedule variants of the same offering.
 */
const composites = {
  institutionProgramme:
    new Map(),

  institutionProgrammeLevel:
    new Map(),

  fullOffering:
    new Map()
};

function bump(map, key) {
  map.set(
    key,
    (map.get(key) || 0) + 1
  );
}

for (const row of rows) {
  bump(
    composites.institutionProgramme,
    [
      clean(row.intezmeny),
      clean(row.szak)
    ].join('|')
  );

  bump(
    composites.institutionProgrammeLevel,
    [
      clean(row.intezmeny),
      clean(row.szak),
      clean(row.kepzesiSzint)
    ].join('|')
  );

  bump(
    composites.fullOffering,
    [
      clean(row.intezmeny),
      clean(row.kar),
      clean(row.szak),
      clean(row.telephely),
      clean(row.nyelv),
      clean(row.kepzesiSzint),
      clean(row.munkarend),
      clean(row.finanszirozas)
    ].join('|')
  );
}

function duplicateStats(map) {
  const counts =
    [...map.values()];

  return {
    unique:
      map.size,

    duplicateOccurrences:
      counts.reduce(
        (sum, n) =>
          sum + Math.max(0, n - 1),
        0
      ),

    repeatedGroups:
      counts.filter(
        n => n > 1
      ).length
  };
}

const stats = {
  institutionProgramme:
    duplicateStats(
      composites.institutionProgramme
    ),

  institutionProgrammeLevel:
    duplicateStats(
      composites.institutionProgrammeLevel
    ),

  fullOffering:
    duplicateStats(
      composites.fullOffering
    )
};

console.log('');
console.log('=== OFFERING IDENTITY AUDIT ===');

for (
  const [name, value]
  of Object.entries(stats)
) {
  console.log('');
  console.log(name);
  console.log(
    `  unique:                ${value.unique}`
  );
  console.log(
    `  duplicate occurrences: ${value.duplicateOccurrences}`
  );
  console.log(
    `  repeated groups:        ${value.repeatedGroups}`
  );
}

/*
 * Basic structural quality.
 */
const missingNames =
  rows.filter(
    row => !clean(row.szak)
  ).length;

const missingInstitutions =
  rows.filter(
    row => !clean(row.intezmeny)
  ).length;

const missingLevels =
  rows.filter(
    row => !clean(row.kepzesiSzint)
  ).length;

const missingLanguages =
  rows.filter(
    row => !clean(row.nyelv)
  ).length;

const duplicateSourceIdentity =
  rows.length -
  uniqueSourceIds;

const pass =
  rows.length === 12058 &&
  missingNames === 0 &&
  missingInstitutions === 0 &&
  missingLevels === 0 &&
  missingLanguages === 0 &&
  duplicateSourceIdentity === 0 &&
  badIdentityUrls.length === 0;

const report = {
  version:
    'V5.121',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HU',

  country:
    'Hungary',

  raw_rows:
    rows.length,

  unique_source_ids:
    uniqueSourceIds,

  unique_detail_links:
    uniqueDetailLinks,

  institutions,

  faculties,

  programme_names:
    programmes,

  level_codes:
    Object.fromEntries(
      countBy('kepzesiSzint')
    ),

  study_schedule_codes:
    Object.fromEntries(
      countBy('munkarend')
    ),

  financing_codes:
    Object.fromEntries(
      countBy('finanszirozas')
    ),

  languages:
    Object.fromEntries(
      countBy('nyelv')
    ),

  identity_audit: {
    unparseable_detail_urls:
      badIdentityUrls.length,

    training_ids_reused_across_institutions:
      reusedTrainingIds.length,

    duplicate_source_identity:
      duplicateSourceIdentity,

    offering_composites:
      stats
  },

  quality: {
    missing_names:
      missingNames,

    missing_institutions:
      missingInstitutions,

    missing_levels:
      missingLevels,

    missing_languages:
      missingLanguages
  },

  quality_pass:
    pass,

  status:
    pass
      ? 'HUNGARY_RAW_STRUCTURE_VERIFIED'
      : 'HUNGARY_RAW_STRUCTURE_NEEDS_REVIEW'
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.121 RESULT');
console.log('======================================');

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
  `Duplicate source IDs: ${duplicateSourceIdentity}`
);
console.log(
  `Quality pass:         ${pass}`
);
console.log(
  `Status:               ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 RAW FILE NOT MODIFIED');
console.log('🔒 NO NETWORK');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
