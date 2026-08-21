import fs from 'node:fs';

const ROOT =
  'https://www.pxweb.bfs.admin.ch/api/v1/en/';

const OUTPUT =
  'scripts/data/v5-discovery/v557c-switzerland-root-object-map.json';

const response =
  await fetch(ROOT, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.57C-PxWeb-root-map/1.0',
      Accept:
        'application/json',
    },
  });

if (!response.ok) {
  throw new Error(
    `BFS HTTP ${response.status}`
  );
}

const data =
  await response.json();

if (!Array.isArray(data)) {
  throw new Error(
    'PxWeb root is not an array'
  );
}

console.log('');
console.log('======================================');
console.log(' V5.57C SWITZERLAND ROOT OBJECT MAP');
console.log('======================================');

console.log(
  `Objects: ${data.length}`
);

const keys =
  [...new Set(
    data.flatMap(row =>
      row &&
      typeof row === 'object'
        ? Object.keys(row)
        : []
    )
  )];

console.log('');
console.log('=== EXACT FIELDS ===');

for (const key of keys) {
  console.log(`• ${key}`);
}

const valueSummary = {};

for (const key of keys) {
  const values =
    data
      .map(row => row?.[key])
      .filter(
        value =>
          value !== undefined &&
          value !== null
      );

  const distinct =
    [...new Set(
      values.map(value =>
        typeof value === 'object'
          ? JSON.stringify(value)
          : String(value)
      )
    )];

  valueSummary[key] = {
    values:
      values.length,
    distinct:
      distinct.length,
    sample:
      distinct.slice(0, 30),
  };
}

console.log('');
console.log('=== FIELD VALUE SUMMARY ===');

for (const key of keys) {
  const summary =
    valueSummary[key];

  console.log('');
  console.log(key);

  console.log(
    `  values:   ${summary.values}`
  );

  console.log(
    `  distinct: ${summary.distinct}`
  );

  console.log(
    '  sample:'
  );

  for (
    const value
    of summary.sample.slice(0, 15)
  ) {
    console.log(
      `    ${value}`
    );
  }
}

console.log('');
console.log('=== FIRST 10 OBJECTS ===');

for (
  let i = 0;
  i < Math.min(10, data.length);
  i++
) {
  console.log(
    `${String(i + 1).padStart(3)} | ${JSON.stringify(data[i])}`
  );
}

const report = {
  version:
    'V5.57C',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'CH',

  country:
    'Switzerland',

  root:
    ROOT,

  objects:
    data.length,

  fields:
    keys,

  field_value_summary:
    valueSummary,

  sample:
    data.slice(0, 10),

  status:
    'ROOT_OBJECT_SCHEMA_MAPPED',

  child_requests:
    0,

  table_queries:
    0,

  programme_collection:
    false,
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
console.log(' V5.57C RESULT');
console.log('======================================');

console.log(
  `Fields: ${keys.join(', ')}`
);

console.log(
  'Status: ROOT_OBJECT_SCHEMA_MAPPED'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE ROOT REQUEST ONLY');
console.log('🔒 NO CHILD TRAVERSAL');
console.log('🔒 NO TABLE QUERY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 PL/IT/NL FROZEN');
console.log('🔒 FR/SI DEFERRED');
console.log('🔒 HU DISCOVERY');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
