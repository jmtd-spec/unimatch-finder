import fs from 'node:fs';

const JS =
  'https://www.aikos.smm.lt/_layouts/15/asw.aikos.registersearch/asw.registersearch.js?rev=rakwJzbtzOkVLlCWkFVy5A%3D%3D';

const OUTPUT =
  'scripts/data/v5-discovery/v5140b-lithuania-search-js-map.json';

function clean(v = '') {
  return String(v)
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.140B LITHUANIA SEARCH JS MAP');
console.log('======================================');

const r = await fetch(JS, {
  redirect: 'follow',
  headers: {
    'User-Agent': 'UniMatch-V5.140B/1.0',
    Accept: 'application/javascript,text/javascript,*/*;q=0.5'
  }
});

const js = await r.text();

console.log('');
console.log('=== RESPONSE ===');
console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Type:  ${r.headers.get('content-type') ?? ''}`);
console.log(`Bytes: ${Buffer.byteLength(js)}`);

if (!r.ok) {
  throw new Error(`HTTP ${r.status}`);
}

const TERMS = [
  'FilterFieldsRegister',
  'FilterParameters',
  'FilterExecuted',
  'ResultsCBP',
  'PerformCallback',
  'search',
  'addField',
  'getFilter',
  'getValue',
  'JSON.stringify'
];

const contexts = {};

console.log('');
console.log('=== EXACT CONTEXTS ===');

for (const term of TERMS) {
  const hits = [];
  let pos = 0;

  while (true) {
    const idx =
      js.toLowerCase().indexOf(
        term.toLowerCase(),
        pos
      );

    if (idx < 0) break;

    hits.push(
      js.slice(
        Math.max(0, idx - 2500),
        Math.min(
          js.length,
          idx + term.length + 5000
        )
      )
    );

    pos = idx + term.length;

    if (hits.length >= 20) break;
  }

  contexts[term] = hits;

  console.log('');
  console.log(`--- ${term} | hits=${hits.length} ---`);

  for (const hit of hits.slice(0, 8)) {
    console.log('');
    console.log(clean(hit).slice(0, 10000));
  }
}

/*
 * Extract function bodies heuristically.
 */
const functions = [];

for (
  const m of js.matchAll(
    /(?:function\s+([A-Za-z0-9_$]+)\s*\([^)]*\)|([A-Za-z0-9_$.]+)\s*=\s*function\s*\([^)]*\))\s*\{/g
  )
) {
  const name =
    m[1] ??
    m[2] ??
    'anonymous';

  const start =
    m.index;

  const preview =
    js.slice(
      start,
      Math.min(
        js.length,
        start + 12000
      )
    );

  if (
    /filter|search|callback|parameter|field/i.test(
      name + ' ' + preview.slice(0, 3000)
    )
  ) {
    functions.push({
      name,
      preview
    });
  }
}

console.log('');
console.log('=== RELEVANT FUNCTIONS ===');
console.log(`Count: ${functions.length}`);

for (const f of functions.slice(0, 50)) {
  console.log('');
  console.log(`--- ${f.name} ---`);
  console.log(clean(f.preview).slice(0, 10000));
}

/*
 * Search specifically for assignments to FilterParameters.
 */
const filterAssignments = [];

for (
  const m of js.matchAll(
    /.{0,1000}FilterParameters.{0,3000}/gi
  )
) {
  filterAssignments.push(m[0]);
}

console.log('');
console.log('=== FILTERPARAMETERS ASSIGNMENTS ===');
console.log(`Count: ${filterAssignments.length}`);

for (const x of filterAssignments.slice(0, 20)) {
  console.log('');
  console.log(clean(x).slice(0, 10000));
}

/*
 * Search for callback construction.
 */
const callbackSignals = [];

for (
  const m of js.matchAll(
    /.{0,1500}(?:PerformCallback|BeginCallback|EndCallback|ResultsCBP).{0,3500}/gi
  )
) {
  callbackSignals.push(m[0]);
}

console.log('');
console.log('=== CALLBACK CONSTRUCTION ===');
console.log(`Count: ${callbackSignals.length}`);

for (const x of callbackSignals.slice(0, 20)) {
  console.log('');
  console.log(clean(x).slice(0, 10000));
}

const hasFilterRegister =
  /FilterFieldsRegister/i.test(js);

const hasFilterParameters =
  /FilterParameters/i.test(js);

const hasCallback =
  /PerformCallback|ResultsCBP/i.test(js);

const status =
  hasFilterRegister &&
  (hasFilterParameters || hasCallback)
    ? 'SEARCH_SERIALIZATION_SIGNALS_FOUND'
    : 'SEARCH_SERIALIZATION_NEEDS_REVIEW';

const report = {
  version: 'V5.140B',
  generated_at: new Date().toISOString(),

  countryCode: 'LT',
  country: 'Lithuania',

  source: JS,

  http: r.status,
  bytes: Buffer.byteLength(js),

  contexts,

  relevantFunctions:
    functions.map(x => ({
      name: x.name,
      preview: x.preview
    })),

  filterAssignments,
  callbackSignals,

  hasFilterRegister,
  hasFilterParameters,
  hasCallback,

  networkRequests: 1,
  listingRequests: 0,
  searchRequests: 0,
  callbackRequests: 0,
  paginationRequests: 0,
  detailRequests: 0,
  programmeCollection: false,

  status
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.140B RESULT');
console.log('======================================');

console.log(`FilterFieldsRegister: ${hasFilterRegister}`);
console.log(`FilterParameters:     ${hasFilterParameters}`);
console.log(`Callback signals:     ${hasCallback}`);
console.log(`Relevant functions:   ${functions.length}`);
console.log(`Status:               ${status}`);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 ONE STATIC JS GET ONLY');
console.log('🔒 ZERO LISTING REQUESTS');
console.log('🔒 SEARCH NOT EXECUTED');
console.log('🔒 ZERO CALLBACK REQUESTS');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 ZERO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
