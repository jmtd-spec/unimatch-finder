import fs from 'node:fs';

const DATASET =
  'https://www.data.gv.at/datasets/ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1?locale=de';

const OUTPUT =
  'scripts/data/v5-discovery/v5173c-austria-direct-distributions.json';

console.log('');
console.log('======================================');
console.log(' V5.173C AUSTRIA DIRECT DISTRIBUTIONS');
console.log('======================================');

const r = await fetch(
  DATASET,
  {
    redirect: 'follow',
    headers: {
      'User-Agent': 'UniMatch-V5.173C/1.0',
      Accept: 'text/html,application/xhtml+xml'
    }
  }
);

const html = await r.text();

console.log('');
console.log('=== DATASET PAGE ===');
console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(
    `Dataset page HTTP ${r.status}`
  );
}

function decode(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#38;/g, '&')
    .replace(/\\u002F/gi, '/')
    .replace(/\\\//g, '/');
}

const urls = [];

for (
  const m
  of html.matchAll(
    /(?:href|src)=["']([^"']+)["']/gi
  )
) {
  try {
    urls.push(
      new URL(
        decode(m[1]),
        r.url
      ).href
    );
  } catch {}
}

for (
  const m
  of html.matchAll(
    /https?:\/\/[^"'<>\\\s]+/gi
  )
) {
  urls.push(
    decode(m[0])
  );
}

const uniqueUrls =
  [...new Set(urls)];

const structured =
  uniqueUrls.filter(
    u =>
      /json|download|distribution|ressource|resource|studien|hochschul|bmwf|bmbwf/i
        .test(u) &&
      !/google|facebook|youtube|manifest\.json|favicon/i
        .test(u)
  );

console.log('');
console.log('=== STRUCTURED/DOWNLOAD URL SIGNALS ===');
console.log(`Count: ${structured.length}`);

for (
  const u
  of structured.slice(0, 100)
) {
  console.log(u);
}

/*
 * Also inspect embedded JSON / JSON-LD / hydration payloads.
 */
const rawSignals =
  [...new Set(
    [
      ...html.matchAll(
        /https?:\\?\/\\?\/[^"'<>\\\s]+/gi
      )
    ]
      .map(x =>
        decode(
          x[0]
            .replace(/\\\//g, '/')
        )
      )
      .filter(x =>
        /json|download|distribution|resource|studien/i
          .test(x)
      )
  )];

console.log('');
console.log('=== EMBEDDED URL SIGNALS ===');
console.log(`Count: ${rawSignals.length}`);

for (
  const u
  of rawSignals.slice(0, 100)
) {
  console.log(u);
}

/*
 * Look for distribution metadata around "Studiengänge".
 */
const contexts = [];

for (
  const m
  of html.matchAll(
    /Studiengänge|Studiengang|Distribution|Download/gi
  )
) {
  const start =
    Math.max(
      0,
      m.index - 1000
    );

  const end =
    Math.min(
      html.length,
      m.index + 2500
    );

  const ctx =
    html
      .slice(start, end)
      .replace(/\s+/g, ' ')
      .trim();

  if (
    !contexts.includes(ctx)
  ) {
    contexts.push(ctx);
  }
}

console.log('');
console.log('=== DISTRIBUTION CONTEXTS ===');
console.log(`Count: ${contexts.length}`);

for (
  const ctx
  of contexts.slice(0, 8)
) {
  console.log('');
  console.log(
    ctx.slice(0, 5000)
  );
}

const jsonCandidates =
  [...new Set([
    ...structured,
    ...rawSignals
  ])]
    .filter(
      u =>
        /json/i.test(u) ||
        /download|resource|distribution/i.test(u)
    );

console.log('');
console.log('=== JSON/DISTRIBUTION CANDIDATES ===');
console.log(`Count: ${jsonCandidates.length}`);

for (const u of jsonCandidates) {
  console.log(u);
}

const status =
  jsonCandidates.length > 0
    ? 'AUSTRIA_DIRECT_DISTRIBUTION_SIGNAL_FOUND'
    : 'AUSTRIA_DISTRIBUTION_URL_NEEDS_REVIEW';

const report = {
  version: 'V5.173C',
  generatedAt: new Date().toISOString(),
  countryCode: 'AT',
  country: 'Austria',

  dataset: DATASET,

  http: r.status,

  structuredSignals:
    structured,

  embeddedSignals:
    rawSignals,

  jsonCandidates,

  requests: 1,

  collection: false,
  normalization: false,
  approval: false,

  status
};

fs.mkdirSync(
  'scripts/data/v5-discovery',
  { recursive: true }
);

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
console.log(' V5.173C RESULT');
console.log('======================================');

console.log(
  `Structured signals: ${structured.length}`
);

console.log(
  `Embedded signals:   ${rawSignals.length}`
);

console.log(
  `Candidates:         ${jsonCandidates.length}`
);

console.log(
  `Status:             ${status}`
);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 ONE DATA.GV.AT DATASET GET ONLY');
console.log('🔒 ZERO PIVEAU API REQUESTS');
console.log('🔒 ZERO DISTRIBUTION DOWNLOADS');
console.log('🔒 ZERO COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 FROZEN COUNTRIES NOT TOUCHED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
