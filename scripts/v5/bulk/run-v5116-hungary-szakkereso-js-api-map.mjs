import fs from 'node:fs';

const PAGE =
  'https://www.felvi.hu/felveteli/szakkereso_a';

const JS =
  'https://www.felvi.hu/felveteli/szakkereso_a/!Szakkereso2_A/assets/szakkereso-4ImfIBFY.js';

const OUTPUT =
  'scripts/data/v5-discovery/v5116-hungary-szakkereso-js-api-map.json';

console.log('');
console.log('======================================');
console.log(' V5.116 HUNGARY SZAKKERESO JS API MAP');
console.log('======================================');

console.log(`JS: ${JS}`);

const r =
  await fetch(JS, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.116/1.0',
      Accept:
        'application/javascript,text/javascript,*/*;q=0.5',
      Referer:
        PAGE
    }
  });

const js =
  await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(
  `Type:  ${r.headers.get('content-type') ?? '?'}`
);
console.log(
  `Bytes: ${Buffer.byteLength(js)}`
);

if (!r.ok) {
  throw new Error(
    `Felvi JS HTTP ${r.status}`
  );
}

function context(pattern, radius = 1500) {
  const results = [];

  let start = 0;

  while (true) {
    const index =
      js.toLowerCase().indexOf(
        pattern.toLowerCase(),
        start
      );

    if (index < 0) break;

    results.push(
      js.slice(
        Math.max(0, index - radius),
        Math.min(
          js.length,
          index + pattern.length + radius
        )
      )
    );

    start =
      index + pattern.length;

    if (results.length >= 20) {
      break;
    }
  }

  return results;
}

const keywords = [
  'keresesUrl',
  'api/kereses',
  'fetch(',
  'axios',
  'XMLHttpRequest',
  'pageNumber',
  'pageSize',
  'paginationSearchModel',
  'intezmeny',
  'kar',
  'telephely',
  'nyelv',
  'kepzesi_terulet',
  'kepzesi_szint',
  'munkarend',
  'finanszirozas',
  'paginate',
  'searchModel'
];

const contexts = {};

console.log('');
console.log('=== KEYWORD CONTEXT ===');

for (const keyword of keywords) {
  const hits =
    context(keyword);

  contexts[keyword] =
    hits;

  if (!hits.length) {
    continue;
  }

  console.log('');
  console.log(
    `--- ${keyword} | hits=${hits.length} ---`
  );

  for (
    const hit
    of hits.slice(0, 5)
  ) {
    console.log('');
    console.log(
      hit
        .replace(/\s+/g, ' ')
        .slice(0, 3500)
    );
  }
}

/*
 * Extract object-like identifiers near search/API code.
 */
const identifiers =
  new Set();

for (
  const m of js.matchAll(
    /\b[A-Za-z_][A-Za-z0-9_]{2,50}\b/g
  )
) {
  const value =
    m[0];

  if (
    /page|search|keres|intez|kar|telep|nyelv|kepzes|szint|munkarend|finans/i
      .test(value)
  ) {
    identifiers.add(value);
  }
}

console.log('');
console.log('=== SEARCH-RELATED IDENTIFIERS ===');

for (
  const value
  of [...identifiers]
    .sort()
    .slice(0, 200)
) {
  console.log(value);
}

/*
 * Find HTTP method fragments around the API endpoint.
 */
const apiContexts =
  context(
    'api/kereses',
    3000
  );

const methodSignals =
  [];

for (const hit of apiContexts) {
  for (
    const m of hit.matchAll(
      /method\s*:\s*["']([^"']+)["']/gi
    )
  ) {
    methodSignals.push(
      m[1].toUpperCase()
    );
  }

  for (
    const m of hit.matchAll(
      /\b(GET|POST|PUT|PATCH|DELETE)\b/g
    )
  ) {
    methodSignals.push(
      m[1].toUpperCase()
    );
  }
}

const methods =
  [...new Set(methodSignals)];

console.log('');
console.log('=== METHOD SIGNALS ===');

if (!methods.length) {
  console.log('NONE');
} else {
  for (const method of methods) {
    console.log(method);
  }
}

const report = {
  version:
    'V5.116',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HU',

  country:
    'Hungary',

  source:
    'Felvi Szakkereső 2026 JavaScript bundle',

  page_url:
    PAGE,

  js_url:
    JS,

  http_status:
    r.status,

  bytes:
    Buffer.byteLength(js),

  method_signals:
    methods,

  search_related_identifiers:
    [...identifiers].sort(),

  contexts,

  status:
    apiContexts.length
      ? 'API_REQUEST_LOGIC_FOUND'
      : 'API_REQUEST_LOGIC_NEEDS_REVIEW',

  api_called:
    false,

  programme_collection:
    false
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
console.log(' V5.116 RESULT');
console.log('======================================');

console.log(
  `API contexts:   ${apiContexts.length}`
);

console.log(
  `Method signals: ${methods.join(', ') || 'NONE'}`
);

console.log(
  `Identifiers:    ${identifiers.size}`
);

console.log(
  `Status:         ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE JS BUNDLE REQUEST ONLY');
console.log('🔒 NO SEARCH API CALL');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
