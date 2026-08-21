/**
 * UniMatch V5.57B
 * SWITZERLAND PXWEB ROOT SCHEMA INSPECTION
 *
 * V5.57 found:
 *   HTTP 200
 *   JSON
 *   648 root objects
 *
 * But our generic parser did not understand their shape.
 *
 * This script inspects the actual PxWeb object schema.
 *
 * ONE metadata request only.
 * NO table query.
 * NO programme collection.
 */

import fs from 'node:fs';

const ROOT =
  'https://www.pxweb.bfs.admin.ch/api/v1/en/';

const OUTPUT =
  'scripts/data/v5-discovery/v557b-switzerland-root-schema.json';

console.log('');
console.log('======================================');
console.log(' V5.57B SWITZERLAND ROOT SCHEMA');
console.log('======================================');

const response =
  await fetch(
    ROOT,
    {
      redirect: 'follow',

      headers: {
        'User-Agent':
          'UniMatch-V5.57B-PxWeb-schema/1.0',

        Accept:
          'application/json',
      },
    }
  );

console.log(
  `HTTP: ${response.status}`
);

console.log(
  `Content-Type: ${
    response.headers.get('content-type') ?? '?'
  }`
);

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

console.log(
  `Objects: ${data.length}`
);

const keyCounts =
  new Map();

for (const row of data) {
  if (
    !row ||
    typeof row !== 'object'
  ) {
    continue;
  }

  for (
    const key of Object.keys(row)
  ) {
    keyCounts.set(
      key,
      (keyCounts.get(key) ?? 0) + 1
    );
  }
}

console.log('');
console.log('=== FIELD FREQUENCY ===');

for (
  const [key, count]
  of [...keyCounts.entries()]
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(4)} | ${key}`
  );
}

console.log('');
console.log('=== FIRST 30 RAW OBJECTS ===');

for (
  let i = 0;
  i < Math.min(
    30,
    data.length
  );
  i++
) {
  console.log('');
  console.log(`#${i + 1}`);

  console.log(
    JSON.stringify(
      data[i],
      null,
      2
    )
  );
}

/*
 * Build searchable text from ALL primitive fields instead of
 * assuming PxWeb field names.
 */
function primitiveText(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return '';
  }

  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value
      .map(primitiveText)
      .join(' ');
  }

  if (
    typeof value === 'object'
  ) {
    return Object.values(value)
      .map(primitiveText)
      .join(' ');
  }

  return '';
}

const KEYWORDS = [
  'higher education',
  'university',
  'universities',
  'tertiary',
  'student',
  'students',
  'study',
  'studies',
  'programme',
  'program',
  'degree',
  'graduate',
  'education',
];

const matches = [];

for (
  const row of data
) {
  const text =
    primitiveText(row)
      .replace(/\s+/g, ' ')
      .trim();

  const lower =
    text.toLowerCase();

  const found =
    KEYWORDS.filter(
      keyword =>
        lower.includes(
          keyword.toLowerCase()
        )
    );

  if (found.length) {
    matches.push({
      row,
      text,
      matches:
        found,
      score:
        found.length * 100,
    });
  }
}

matches.sort(
  (a, b) =>
    b.score - a.score
);

console.log('');
console.log('=== KEYWORD MATCHES ===');

console.log(
  `Matches: ${matches.length}`
);

for (
  const row
  of matches.slice(
    0,
    80
  )
) {
  console.log('');
  console.log(
    `[${row.score}] ${row.text.slice(0, 500)}`
  );

  console.log(
    `  keywords=${row.matches.join(', ')}`
  );

  console.log(
    `  raw=${JSON.stringify(row.row)}`
  );
}

const report = {
  version:
    'V5.57B',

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

  field_frequency:
    Object.fromEntries(
      [...keyCounts.entries()]
    ),

  sample:
    data.slice(
      0,
      30
    ),

  keyword_matches:
    matches,

  status:
    matches.length
      ? 'SEARCHABLE_ROOT_OBJECTS_FOUND'
      : 'ROOT_SCHEMA_IDENTIFIED_NO_ENGLISH_KEYWORDS',

  programme_collection:
    false,

  table_query:
    false,

  automatic_approval:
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
console.log(' V5.57B RESULT');
console.log('======================================');

console.log(
  `Root objects: ${data.length}`
);

console.log(
  `Fields:       ${keyCounts.size}`
);

console.log(
  `Matches:      ${matches.length}`
);

console.log(
  `Status:       ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ROOT METADATA ONLY');
console.log('🔒 NO TABLE QUERY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL FROZEN');
console.log('🔒 FR/SI DEFERRED');
console.log('🔒 HU DISCOVERY');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
