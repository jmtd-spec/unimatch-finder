import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const OUTPUT =
  'scripts/data/v5-discovery/v5137-lithuania-gotopage-map.json';

console.log('');
console.log('======================================');
console.log(' V5.137 LITHUANIA GOTOPAGE MAP');
console.log('======================================');

const r =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.137/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const html =
  await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(
    `AIKOS listing HTTP ${r.status}`
  );
}

function clean(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/*
 * Collect JS sources from the page.
 */
const scripts =
  [
    ...html.matchAll(
      /<script\b[^>]*src=["']([^"']+)["']/gi
    )
  ]
    .map(m => {
      try {
        return new URL(
          clean(m[1]),
          r.url
        ).href;
      } catch {
        return null;
      }
    })
    .filter(Boolean);

console.log('');
console.log('=== SCRIPT SOURCES ===');

for (const src of scripts) {
  console.log(src);
}

/*
 * Look in inline page HTML first.
 */
const inlinePatterns = [
  'GotoPage',
  'PerformCallback',
  'ChangePageSize',
  'PAGER',
  'PageIndex'
];

const inlineContexts = {};

console.log('');
console.log('=== INLINE CONTEXTS ===');

for (const pattern of inlinePatterns) {
  const hits = [];
  const lower = html.toLowerCase();
  const needle = pattern.toLowerCase();

  let pos = 0;

  while (true) {
    const idx =
      lower.indexOf(
        needle,
        pos
      );

    if (idx < 0) {
      break;
    }

    hits.push(
      html.slice(
        Math.max(0, idx - 1800),
        Math.min(
          html.length,
          idx + needle.length + 2500
        )
      )
    );

    pos =
      idx + needle.length;

    if (hits.length >= 20) {
      break;
    }
  }

  inlineContexts[pattern] =
    hits;

  console.log('');
  console.log(
    `--- ${pattern} | hits=${hits.length} ---`
  );

  for (
    const hit
    of hits.slice(0, 5)
  ) {
    console.log('');
    console.log(
      clean(hit).slice(0, 6000)
    );
  }
}

/*
 * DevExpress client methods are usually loaded from DXR.axd.
 * Inspect only script sources whose URL looks relevant.
 *
 * Static JS requests only; no programme/listing pagination.
 */
const candidateScripts =
  scripts.filter(
    src =>
      /DXR\.axd|GridView|ASPx|RegisterSearch|javascript/i
        .test(src)
  );

console.log('');
console.log('=== CANDIDATE STATIC JS ===');
console.log(
  `Count: ${candidateScripts.length}`
);

const staticResults = [];

for (
  const src
  of candidateScripts.slice(0, 20)
) {
  console.log('');
  console.log(`GET ${src}`);

  let sr;

  try {
    sr =
      await fetch(
        src,
        {
          redirect: 'follow',
          headers: {
            'User-Agent':
              'UniMatch-V5.137/1.0',
            Accept:
              'application/javascript,text/javascript,*/*;q=0.5',
            Referer:
              PAGE
          }
        }
      );
  } catch (error) {
    console.log(
      `ERROR: ${error.message}`
    );
    continue;
  }

  const js =
    await sr.text();

  console.log(
    `HTTP ${sr.status} | bytes=${Buffer.byteLength(js)}`
  );

  const contexts = [];

  for (
    const keyword
    of [
      'GotoPage',
      'PerformCallback',
      'ChangePageSize',
      'PageIndex'
    ]
  ) {
    const lower =
      js.toLowerCase();

    const needle =
      keyword.toLowerCase();

    let pos = 0;

    while (true) {
      const idx =
        lower.indexOf(
          needle,
          pos
        );

      if (idx < 0) {
        break;
      }

      contexts.push({
        keyword,
        context:
          js.slice(
            Math.max(0, idx - 1800),
            Math.min(
              js.length,
              idx + needle.length + 3000
            )
          )
      });

      pos =
        idx + needle.length;

      if (
        contexts.filter(
          x => x.keyword === keyword
        ).length >= 10
      ) {
        break;
      }
    }
  }

  if (contexts.length) {
    console.log('');
    console.log('MATCHES FOUND');

    for (
      const item
      of contexts.slice(0, 20)
    ) {
      console.log('');
      console.log(
        `--- ${item.keyword} ---`
      );

      console.log(
        clean(item.context)
          .slice(0, 7000)
      );
    }
  }

  staticResults.push({
    url:
      src,

    http:
      sr.status,

    bytes:
      Buffer.byteLength(js),

    contexts:
      contexts.map(
        x => ({
          keyword:
            x.keyword,

          context:
            clean(
              x.context
            ).slice(0, 10000)
        })
      )
  });
}

/*
 * Extract obvious function definitions from all gathered contexts.
 */
const functionCandidates = [];

for (
  const result
  of staticResults
) {
  for (
    const item
    of result.contexts
  ) {
    const c =
      item.context;

    for (
      const regex
      of [
        /GotoPage\s*[:=]\s*function\s*\([^)]*\)\s*\{[\s\S]{0,4000}?\}/gi,
        /\.GotoPage\s*=\s*function\s*\([^)]*\)\s*\{[\s\S]{0,4000}?\}/gi,
        /PerformCallback\s*[:=]\s*function\s*\([^)]*\)\s*\{[\s\S]{0,4000}?\}/gi
      ]
    ) {
      for (
        const m
        of c.matchAll(regex)
      ) {
        functionCandidates.push(
          clean(m[0])
        );
      }
    }
  }
}

console.log('');
console.log('=== FUNCTION CANDIDATES ===');

const uniqueFunctions =
  [...new Set(functionCandidates)];

console.log(
  `Count: ${uniqueFunctions.length}`
);

for (
  const fn
  of uniqueFunctions.slice(0, 30)
) {
  console.log('');
  console.log(fn);
}

/*
 * Derive signals only, no pagination performed.
 */
const allText =
  staticResults
    .flatMap(
      x => x.contexts
    )
    .map(
      x => x.context
    )
    .join('\n');

const callbackArgSignals =
  [
    ...allText.matchAll(
      /(?:GotoPage|PageIndex|PAGER)[^"'<>]{0,300}/gi
    )
  ]
    .map(
      m => clean(m[0])
    );

console.log('');
console.log('=== CALLBACK ARG SIGNALS ===');

if (!callbackArgSignals.length) {
  console.log('NONE');
}

for (
  const signal
  of [...new Set(callbackArgSignals)].slice(0, 100)
) {
  console.log(signal);
}

const gotopageFound =
  /GotoPage/i.test(
    allText
  );

const performCallbackFound =
  /PerformCallback/i.test(
    allText
  );

const report = {
  version:
    'V5.137',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS + static DevExpress JS',

  listingRequests:
    1,

  staticJsRequests:
    staticResults.length,

  paginationRequests:
    0,

  scriptSources:
    scripts,

  candidateScripts:
    candidateScripts,

  staticResults,

  functionCandidates:
    uniqueFunctions,

  callbackArgSignals:
    [...new Set(
      callbackArgSignals
    )],

  gotopageFound,

  performCallbackFound,

  programmeCollection:
    false,

  status:
    gotopageFound
      ? 'GOTOPAGE_LOGIC_FOUND'
      : 'GOTOPAGE_LOGIC_NEEDS_REVIEW'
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
console.log(' V5.137 RESULT');
console.log('======================================');

console.log(
  `Listing requests: ${1}`
);

console.log(
  `Static JS GETs:   ${staticResults.length}`
);

console.log(
  `GotoPage found:   ${gotopageFound}`
);

console.log(
  `PerformCallback:  ${performCallbackFound}`
);

console.log(
  `Functions:        ${uniqueFunctions.length}`
);

console.log(
  `Status:           ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE LISTING GET');
console.log('🔒 STATIC JS REQUESTS ONLY');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 ZERO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
