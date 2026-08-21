import fs from 'node:fs';

const PAGE =
  'https://www.felvi.hu/felveteli/szakkereso_a';

const JS =
  'https://www.felvi.hu/felveteli/szakkereso_a/!Szakkereso2_A/assets/tom-select.complete-DyC4VGY0.js';

const OUTPUT =
  'scripts/data/v5-discovery/v5116b-hungary-http-helper-map.json';

console.log('');
console.log('======================================');
console.log(' V5.116B HUNGARY HTTP HELPER MAP');
console.log('======================================');
console.log(`JS: ${JS}`);

const r = await fetch(JS, {
  redirect: 'follow',
  headers: {
    'User-Agent': 'UniMatch-V5.116B/1.0',
    Accept: 'application/javascript,text/javascript,*/*;q=0.5',
    Referer: PAGE
  }
});

const js = await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Type:  ${r.headers.get('content-type') ?? '?'}`);
console.log(`Bytes: ${Buffer.byteLength(js)}`);

if (!r.ok) {
  throw new Error(`Felvi helper JS HTTP ${r.status}`);
}

function contextsFor(pattern, radius = 1800, limit = 20) {
  const out = [];
  const lower = js.toLowerCase();
  const needle = pattern.toLowerCase();

  let pos = 0;

  while (true) {
    const idx = lower.indexOf(needle, pos);
    if (idx < 0) break;

    out.push(
      js.slice(
        Math.max(0, idx - radius),
        Math.min(js.length, idx + needle.length + radius)
      )
    );

    pos = idx + needle.length;

    if (out.length >= limit) break;
  }

  return out;
}

console.log('');
console.log('=== EXPORT TAIL ===');

const exportMatches = [
  ...js.matchAll(/export\s*\{[^}]{0,3000}\}/g)
];

if (!exportMatches.length) {
  console.log('NONE');
} else {
  for (const m of exportMatches.slice(-5)) {
    console.log('');
    console.log(m[0]);
  }
}

const keywords = [
  'fetch(',
  'JSON.stringify',
  'Content-Type',
  'application/json',
  'method:',
  'POST',
  'GET',
  'async function',
  'response.json',
  '.json()'
];

const contexts = {};

console.log('');
console.log('=== HTTP CONTEXTS ===');

for (const keyword of keywords) {
  const hits = contextsFor(keyword);
  contexts[keyword] = hits;

  console.log('');
  console.log(`--- ${keyword} | hits=${hits.length} ---`);

  if (!hits.length) {
    console.log('NONE');
    continue;
  }

  for (const hit of hits.slice(0, 5)) {
    console.log('');
    console.log(
      hit
        .replace(/\s+/g, ' ')
        .slice(0, 5000)
    );
  }
}

/*
 * Look specifically for small functions containing fetch().
 */
const fetchFunctions = [];

for (const m of js.matchAll(/fetch\s*\(/g)) {
  const idx = m.index ?? 0;

  fetchFunctions.push(
    js.slice(
      Math.max(0, idx - 2500),
      Math.min(js.length, idx + 3500)
    )
  );
}

console.log('');
console.log('=== FETCH FUNCTION CANDIDATES ===');
console.log(`Count: ${fetchFunctions.length}`);

for (const hit of fetchFunctions.slice(0, 10)) {
  console.log('');
  console.log(
    hit
      .replace(/\s+/g, ' ')
      .slice(0, 6000)
  );
}

const methodSignals = new Set();

for (const hit of fetchFunctions) {
  for (
    const m of hit.matchAll(
      /method\s*:\s*["']([^"']+)["']/gi
    )
  ) {
    methodSignals.add(m[1].toUpperCase());
  }
}

const jsonStringify =
  js.includes('JSON.stringify');

const applicationJson =
  /application\/json/i.test(js);

const report = {
  version: 'V5.116B',
  generated_at: new Date().toISOString(),

  countryCode: 'HU',
  country: 'Hungary',

  source:
    'Felvi Szakkereso shared JavaScript helper bundle',

  js_url: JS,
  http_status: r.status,
  bytes: Buffer.byteLength(js),

  fetch_occurrences:
    fetchFunctions.length,

  method_signals:
    [...methodSignals],

  json_stringify_signal:
    jsonStringify,

  application_json_signal:
    applicationJson,

  export_blocks:
    exportMatches.map(m => m[0]),

  contexts,

  api_called: false,
  programme_collection: false,

  status:
    fetchFunctions.length
      ? 'HTTP_HELPER_FOUND'
      : 'HTTP_HELPER_NEEDS_REVIEW'
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.116B RESULT');
console.log('======================================');
console.log(`Fetch occurrences: ${fetchFunctions.length}`);
console.log(
  `Method signals:    ${[...methodSignals].join(', ') || 'NONE'}`
);
console.log(`JSON.stringify:     ${jsonStringify}`);
console.log(`application/json:   ${applicationJson}`);
console.log(`Status:             ${report.status}`);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 ONE STATIC JS REQUEST ONLY');
console.log('🔒 NO SEARCH API CALL');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
