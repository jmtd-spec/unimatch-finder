import fs from 'node:fs';

const ROOT_FILE =
  'scripts/data/v5-discovery/v557c-switzerland-root-object-map.json';

const OUTPUT =
  'scripts/data/v5-discovery/v557d-switzerland-db-metadata-probe.json';

const API_ROOT =
  'https://www.pxweb.bfs.admin.ch/api/v1/en/';

const data =
  JSON.parse(
    fs.readFileSync(
      ROOT_FILE,
      'utf8'
    )
  );

const ids =
  (data.sample ?? [])
    .map(row => row.dbid)
    .filter(Boolean);

if (!ids.length) {
  throw new Error(
    'No dbid sample found in V5.57C output'
  );
}

const KEYWORDS = [
  'education',
  'higher education',
  'university',
  'universities',
  'student',
  'students',
  'study',
  'studies',
  'degree',
  'graduate',
  'graduates',
  'tertiary',
];

async function fetchJson(url) {
  const response =
    await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch-V5.57D-PxWeb-metadata/1.0',
        Accept:
          'application/json',
      },
    });

  const type =
    response.headers.get(
      'content-type'
    ) ?? '';

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      content_type: type,
      json: null,
    };
  }

  let json = null;

  try {
    json =
      await response.json();
  } catch {}

  return {
    ok: true,
    status: response.status,
    content_type: type,
    json,
  };
}

function primitiveText(value) {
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

console.log('');
console.log('======================================');
console.log(' V5.57D SWITZERLAND DB METADATA PROBE');
console.log('======================================');

console.log(
  `Sample dbids: ${ids.length}`
);

const results = [];

for (const dbid of ids) {
  const url =
    `${API_ROOT}${encodeURIComponent(dbid)}`;

  console.log('');
  console.log(
    `Probe: ${dbid}`
  );

  const response =
    await fetchJson(url);

  console.log(
    `HTTP: ${response.status}`
  );

  if (
    !response.ok ||
    !response.json
  ) {
    results.push({
      dbid,
      url,
      status:
        'METADATA_UNAVAILABLE',
      http_status:
        response.status,
    });

    continue;
  }

  const text =
    primitiveText(
      response.json
    )
      .replace(/\s+/g, ' ')
      .trim();

  const lower =
    text.toLowerCase();

  const matches =
    KEYWORDS.filter(
      keyword =>
        lower.includes(
          keyword.toLowerCase()
        )
    );

  const variables =
    Array.isArray(
      response.json.variables
    )
      ? response.json.variables
          .map(row => ({
            code:
              row.code ?? null,
            text:
              row.text ?? null,
            values:
              Array.isArray(
                row.values
              )
                ? row.values.length
                : null,
          }))
      : [];

  console.log(
    `Title: ${
      response.json.title ??
      response.json.text ??
      '?'
    }`
  );

  console.log(
    `Variables: ${variables.length}`
  );

  console.log(
    `Keyword matches: ${matches.join(', ') || 'NONE'}`
  );

  results.push({
    dbid,
    url,

    status:
      matches.length
        ? 'HIGHER_EDUCATION_SIGNAL'
        : 'NO_HIGHER_EDUCATION_SIGNAL',

    title:
      response.json.title ??
      response.json.text ??
      null,

    description:
      response.json.description ??
      null,

    variables,

    keyword_matches:
      matches,

    metadata:
      response.json,
  });
}

const relevant =
  results.filter(
    row =>
      row.status ===
      'HIGHER_EDUCATION_SIGNAL'
  );

const report = {
  version:
    'V5.57D',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'CH',

  country:
    'Switzerland',

  sample_size:
    ids.length,

  relevant_count:
    relevant.length,

  relevant,

  results,

  programme_collection:
    false,

  table_data_queries:
    0,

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
console.log(' V5.57D RESULT');
console.log('======================================');

console.log(
  `Relevant dbids: ${relevant.length}`
);

for (const row of relevant) {
  console.log('');
  console.log(
    `${row.dbid} | ${row.title ?? '?'}`
  );

  console.log(
    `Matches: ${row.keyword_matches.join(', ')}`
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 METADATA ONLY');
console.log('🔒 NO TABLE DATA QUERY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL FROZEN');
console.log('🔒 FR/SI DEFERRED');
console.log('🔒 HU DISCOVERY');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
