import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const OUTPUT =
  'scripts/data/v5-discovery/v5134-lithuania-all-callback-map.json';

function clean(v = '') {
  return String(v)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.134 LITHUANIA ALL CALLBACK MAP');
console.log('======================================');

const r = await fetch(PAGE, {
  redirect: 'follow',
  headers: {
    'User-Agent': 'UniMatch-V5.134/1.0',
    Accept: 'text/html,application/xhtml+xml'
  }
});

const html = await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(`AIKOS HTTP ${r.status}`);
}

/*
 * Find exact "All" / ChangePageSize callback contexts.
 */
const patterns = [
  'ChangePageSize',
  'PerformCallback',
  'SearchResult.PerformCallback',
  '__CALLBACKID',
  '__CALLBACKPARAM',
  'WebForm_DoCallback',
  'SearchResult'
];

const contexts = {};

console.log('');
console.log('=== CALLBACK CONTEXTS ===');

for (const pattern of patterns) {
  const found = [];
  const lower = html.toLowerCase();
  const needle = pattern.toLowerCase();

  let pos = 0;

  while (true) {
    const idx = lower.indexOf(needle, pos);

    if (idx < 0) break;

    found.push(
      html.slice(
        Math.max(0, idx - 1800),
        Math.min(html.length, idx + needle.length + 3000)
      )
    );

    pos = idx + needle.length;

    if (found.length >= 20) break;
  }

  contexts[pattern] = found;

  console.log('');
  console.log(`--- ${pattern} | hits=${found.length} ---`);

  for (const value of found.slice(0, 5)) {
    console.log('');
    console.log(
      value
        .replace(/\s+/g, ' ')
        .slice(0, 6000)
    );
  }
}

/*
 * Inputs needed for ASP.NET callback reconstruction.
 */
const hiddenInputs = [];

for (
  const m of html.matchAll(
    /<input\b([^>]*type=["']hidden["'][^>]*)>/gi
  )
) {
  const tag = m[1];

  const name =
    tag.match(/\bname=["']([^"']+)["']/i)?.[1] ?? null;

  const id =
    tag.match(/\bid=["']([^"']+)["']/i)?.[1] ?? null;

  const value =
    tag.match(/\bvalue=["']([^"']*)["']/i)?.[1] ?? '';

  if (
    name &&
    (
      /VIEWSTATE|EVENTVALIDATION|CALLBACK|SearchResult|DX/i.test(name) ||
      /VIEWSTATE|EVENTVALIDATION|CALLBACK|SearchResult|DX/i.test(id ?? '')
    )
  ) {
    hiddenInputs.push({
      name,
      id,
      valueLength: value.length,
      valuePrefix: value.slice(0, 120)
    });
  }
}

console.log('');
console.log('=== RELEVANT HIDDEN INPUTS ===');

for (const input of hiddenInputs) {
  console.log(JSON.stringify(input));
}

/*
 * SearchResult JS object initialization.
 */
const initializers = [];

for (
  const m of html.matchAll(
    /(?:var\s+dxo\s*=\s*new\s+ASPxClientGridView|new\s+ASPxClientGridView)[\s\S]{0,10000}/gi
  )
) {
  initializers.push(
    m[0].slice(0, 10000)
  );
}

console.log('');
console.log('=== GRID INITIALIZER CANDIDATES ===');

console.log(`Count: ${initializers.length}`);

for (const value of initializers.slice(0, 5)) {
  console.log('');
  console.log(
    value
      .replace(/\s+/g, ' ')
      .slice(0, 10000)
  );
}

/*
 * Extract obvious callback function bodies.
 */
const callbackSnippets = [];

for (
  const m of html.matchAll(
    /(?:callBack|callback|PerformCallback)\s*=\s*function\s*\([^)]*\)\s*\{[\s\S]{0,5000}?\}/gi
  )
) {
  callbackSnippets.push(
    m[0]
  );
}

console.log('');
console.log('=== CALLBACK FUNCTION CANDIDATES ===');

console.log(`Count: ${callbackSnippets.length}`);

for (const value of callbackSnippets.slice(0, 10)) {
  console.log('');
  console.log(
    value
      .replace(/\s+/g, ' ')
      .slice(0, 7000)
  );
}

/*
 * Exact All signal.
 */
const allSignals = [];

for (
  const m of html.matchAll(
    /ChangePageSize[^"'<>]{0,250}-1[^"'<>]{0,250}/gi
  )
) {
  allSignals.push(
    clean(m[0])
  );
}

console.log('');
console.log('=== ALL PAGE-SIZE SIGNALS ===');

if (!allSignals.length) {
  console.log('NONE');
}

for (const value of [...new Set(allSignals)]) {
  console.log(value);
}

const hasChangePageSize =
  /ChangePageSize/i.test(html);

const hasMinusOne =
  /value=["']-1["']/i.test(html);

const hasPerformCallback =
  /SearchResult\.PerformCallback/i.test(html);

const report = {
  version: 'V5.134',

  generated_at: new Date().toISOString(),

  countryCode: 'LT',
  country: 'Lithuania',

  source:
    'AIKOS Study Programmes listing',

  page: PAGE,

  httpStatus: r.status,
  bytes: Buffer.byteLength(html),

  hasChangePageSize,
  hasAllMinusOne: hasMinusOne,
  hasSearchResultPerformCallback:
    hasPerformCallback,

  hiddenInputs,

  contexts,

  gridInitializers:
    initializers,

  callbackFunctions:
    callbackSnippets,

  allSignals:
    [...new Set(allSignals)],

  callbackExecuted:
    false,

  paginationFollowed:
    false,

  programmeCollection:
    false,

  status:
    hasChangePageSize &&
    hasMinusOne &&
    hasPerformCallback
      ? 'ALL_CALLBACK_SIGNAL_VERIFIED'
      : 'CALLBACK_MAPPING_NEEDS_REVIEW'
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.134 RESULT');
console.log('======================================');

console.log(
  `ChangePageSize:   ${hasChangePageSize}`
);

console.log(
  `All value -1:     ${hasMinusOne}`
);

console.log(
  `PerformCallback:  ${hasPerformCallback}`
);

console.log(
  `Hidden inputs:    ${hiddenInputs.length}`
);

console.log(
  `Status:           ${report.status}`
);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 ONE LISTING PAGE GET ONLY');
console.log('🔒 CALLBACK NOT EXECUTED');
console.log('🔒 NO PAGE-SIZE CHANGE');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
