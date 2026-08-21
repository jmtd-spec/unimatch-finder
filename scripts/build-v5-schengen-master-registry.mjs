import fs from 'node:fs';

const READY =
  'scripts/data/catalogue-v4-2-match-ready.json';

const PENDING =
  'scripts/data/catalogue-v4-2-needs-level.json';

const OUTPUT =
  'scripts/data/catalogue-v5-schengen-master-registry.json';

const ready = JSON.parse(
  fs.readFileSync(READY, 'utf8')
);

const pending = JSON.parse(
  fs.readFileSync(PENDING, 'utf8')
);

/*
  Current Schengen area: 29 countries.
  We deliberately do NOT assign academic priorities here.

  V5 philosophy:
  COUNTRY
      ↓
  UNIVERSITIES
      ↓
  OFFICIAL PROGRAMME CATALOGUES
      ↓
  PROGRAMMES
      ↓
  CLEAN / CLASSIFY
      ↓
  MATCHING ENGINE
*/

const SCHENGEN = [
  ['AT', 'Austria'],
  ['BE', 'Belgium'],
  ['BG', 'Bulgaria'],
  ['HR', 'Croatia'],
  ['CZ', 'Czechia'],
  ['DK', 'Denmark'],
  ['EE', 'Estonia'],
  ['FI', 'Finland'],
  ['FR', 'France'],
  ['DE', 'Germany'],
  ['GR', 'Greece'],
  ['HU', 'Hungary'],
  ['IS', 'Iceland'],
  ['IT', 'Italy'],
  ['LV', 'Latvia'],
  ['LI', 'Liechtenstein'],
  ['LT', 'Lithuania'],
  ['LU', 'Luxembourg'],
  ['MT', 'Malta'],
  ['NL', 'Netherlands'],
  ['NO', 'Norway'],
  ['PL', 'Poland'],
  ['PT', 'Portugal'],
  ['RO', 'Romania'],
  ['SK', 'Slovakia'],
  ['SI', 'Slovenia'],
  ['ES', 'Spain'],
  ['SE', 'Sweden'],
  ['CH', 'Switzerland'],
];

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function countryCode(row) {
  return clean(
    row.countryCode ??
    row.country_code ??
    row.country
  ).toUpperCase();
}

function universityName(row) {
  return clean(
    row.institution ??
    row.university_name ??
    row.university
  );
}

const registry = [];

for (const [code, country] of SCHENGEN) {

  const readyRows = ready.filter(
    row => countryCode(row) === code
  );

  const pendingRows = pending.filter(
    row => countryCode(row) === code
  );

  const allRows = [
    ...readyRows,
    ...pendingRows,
  ];

  const universities = [
    ...new Set(
      allRows
        .map(universityName)
        .filter(Boolean)
    )
  ].sort();

  const fields = {};

  for (const row of allRows) {
    const field =
      clean(row.field_of_study) || 'Other';

    fields[field] =
      (fields[field] || 0) + 1;
  }

  registry.push({
    country_code: code,
    country,

    existing: {
      match_ready: readyRows.length,
      needs_enrichment: pendingRows.length,
      total_preserved: allRows.length,
      universities: universities.length,
    },

    university_names: universities,

    academic_families: fields,

    discovery: {
      status:
        allRows.length === 0
          ? 'NOT_STARTED'
          : 'EXPAND',

      university_registry_complete: false,

      official_catalogues_discovered: 0,

      programmes_discovered: 0,

      notes: '',
    },
  });
}

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(registry, null, 2) + '\n'
);

console.log('');
console.log('==========================================================');
console.log(' V5 SCHENGEN MASTER REGISTRY');
console.log('==========================================================');

console.log(`Schengen countries: ${registry.length}`);

console.log('');

console.log(
  'COUNTRY'.padEnd(22) +
  'CODE'.padEnd(7) +
  'READY'.padStart(8) +
  'PENDING'.padStart(10) +
  'TOTAL'.padStart(8) +
  'UNIS'.padStart(7) +
  ' STATUS'.padStart(14)
);

console.log('-'.repeat(76));

for (const row of registry) {

  console.log(
    row.country.padEnd(22) +
    row.country_code.padEnd(7) +
    String(row.existing.match_ready).padStart(8) +
    String(row.existing.needs_enrichment).padStart(10) +
    String(row.existing.total_preserved).padStart(8) +
    String(row.existing.universities).padStart(7) +
    row.discovery.status.padStart(14)
  );
}

const represented =
  registry.filter(
    row => row.existing.total_preserved > 0
  );

const missing =
  registry.filter(
    row => row.existing.total_preserved === 0
  );

const allUniversities =
  new Set(
    registry.flatMap(
      row => row.university_names
    )
  );

console.log('');
console.log('=== GLOBAL ===');

console.log(
  `Countries represented: ${represented.length}/29`
);

console.log(
  `Countries not started: ${missing.length}/29`
);

console.log(
  `Known universities:    ${allUniversities.size}`
);

console.log(
  `MATCH READY:           ${ready.length}`
);

console.log(
  `Pending enrichment:    ${pending.length}`
);

console.log(
  `Total preserved:       ${ready.length + pending.length}`
);

console.log('');
console.log('=== COUNTRIES TO DISCOVER ===');

for (const row of missing) {
  console.log(
    `• ${row.country} (${row.country_code})`
  );
}

console.log('');
console.log('=== V5 COLLECTION POLICY ===');
console.log('✓ No academic field targeting');
console.log('✓ No programme quota per field');
console.log('✓ No programme quota per country');
console.log('✓ Collect broad university catalogues');
console.log('✓ Preserve legitimate programmes');
console.log('✓ Missing tuition does NOT reject');
console.log('✓ Missing intake does NOT reject');
console.log('✓ Missing language does NOT reject');
console.log('✓ Missing grade threshold does NOT reject');
console.log('✓ Unknown degree level goes to enrichment');
console.log('✓ Obvious navigation/articles/noise rejected');
console.log('✓ Matching engine decides relevance later');

console.log('');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
console.log('🔒 Production website untouched');

console.log('');
console.log(`Created: ${OUTPUT}`);
