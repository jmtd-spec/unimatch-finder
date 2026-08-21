import fs from 'node:fs';

const PAGE =
  'https://www.ug.dk/videregaaendeuddannelse/studievaelgeren';

const OUTPUT =
  'scripts/data/v5-discovery/v5172-denmark-fast-discovery.json';

console.log('');
console.log('======================================');
console.log(' V5.172 DENMARK FAST DISCOVERY');
console.log('======================================');

const headers = {
  'User-Agent': 'UniMatch-V5.172/1.0',
  'Accept': 'text/html,application/xhtml+xml'
};

function absolute(base, value) {
  try {
    return new URL(value, base).href;
  } catch {
    return null;
  }
}

function uniq(values) {
  return [...new Set(values.filter(Boolean))];
}

console.log('');
console.log('=== STEP 1: UG STUDIEVÆLGEREN ===');

const r = await fetch(PAGE, {
  headers,
  redirect: 'follow'
});

const html = await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(
  `Type:  ${r.headers.get('content-type') ?? ''}`
);
console.log(
  `Bytes: ${Buffer.byteLength(html)}`
);

if (!r.ok) {
  throw new Error(`UG HTTP ${r.status}`);
}

/*
 * Extract URLs appearing directly in HTML.
 */
const rawUrls = [];

for (
  const match of html.matchAll(
    /(?:href|src)=["']([^"']+)["']/gi
  )
) {
  rawUrls.push(
    absolute(r.url, match[1])
  );
}

for (
  const match of html.matchAll(
    /https?:\/\/[^"'<>\\\s]+/gi
  )
) {
  rawUrls.push(match[0]);
}

const urls = uniq(rawUrls);

/*
 * Reject obvious irrelevant assets.
 */
const dataCandidates = urls.filter(url =>
  /\.(?:json|csv|xlsx?|xml|zip)(?:[?#]|$)/i.test(url) ||
  /(?:api|graphql|export|download|dataset|data|search)/i.test(url)
);

console.log('');
console.log('=== HTML DATA CANDIDATES ===');
console.log(`URLs scanned: ${urls.length}`);
console.log(`Candidates:   ${dataCandidates.length}`);

for (const url of dataCandidates.slice(0, 50)) {
  console.log(url);
}

/*
 * Find JS bundles. We allow exactly ONE JS GET.
 */
const jsCandidates = urls.filter(url =>
  /\.js(?:[?#]|$)/i.test(url) &&
  new URL(url).hostname.endsWith('ug.dk')
);

console.log('');
console.log('=== JS CANDIDATES ===');
console.log(`Count: ${jsCandidates.length}`);

for (const url of jsCandidates.slice(0, 20)) {
  console.log(url);
}

let jsUrl = null;
let jsText = '';
let jsHttp = null;

if (jsCandidates.length > 0) {
  /*
   * Prefer a script whose URL itself suggests the
   * study selector/application; otherwise first JS.
   */
  jsUrl =
    jsCandidates.find(url =>
      /studie|vaelg|uddann|app|main|bundle/i.test(url)
    ) ??
    jsCandidates[0];

  console.log('');
  console.log('=== STEP 2: ONE JS GET ===');
  console.log(jsUrl);

  const jr = await fetch(jsUrl, {
    headers: {
      'User-Agent': 'UniMatch-V5.172/1.0',
      'Accept': '*/*'
    },
    redirect: 'follow'
  });

  jsHttp = jr.status;
  jsText = await jr.text();

  console.log(`HTTP:  ${jr.status}`);
  console.log(
    `Bytes: ${Buffer.byteLength(jsText)}`
  );
}

/*
 * Search HTML + at most one JS bundle.
 */
const corpus =
  `${html}\n${jsText}`;

const endpointPatterns = [
  /https?:\/\/[^"'`\s\\]+/gi,
  /\/api\/[^"'`\s\\]+/gi,
  /\/api[^"'`\s\\]*/gi,
  /\/graphql[^"'`\s\\]*/gi,
  /\/[^"'`\s\\]*(?:search|uddannelse|education|programme|program)[^"'`\s\\]*/gi
];

const signals = [];

for (const pattern of endpointPatterns) {
  for (const match of corpus.matchAll(pattern)) {
    let value = match[0]
      .replace(/[),.;]+$/, '')
      .trim();

    if (!value) continue;

    /*
     * Remove obvious generic/static noise.
     */
    if (
      /googleapis|googletagmanager|facebook|youtube|doubleclick/i
        .test(value)
    ) {
      continue;
    }

    signals.push(value);
  }
}

const endpointSignals =
  uniq(signals);

const strongSignals =
  endpointSignals.filter(value =>
    /api|graphql|search|uddannelse|education|programme|program/i
      .test(value) &&
    !/\.(?:css|png|jpg|jpeg|svg|woff2?|ico)(?:[?#]|$)/i
      .test(value)
);

console.log('');
console.log('=== ENDPOINT SIGNALS ===');
console.log(`Candidates: ${endpointSignals.length}`);

for (const value of endpointSignals.slice(0, 80)) {
  console.log(value);
}

console.log('');
console.log('=== STRONG DATA SIGNALS ===');
console.log(`Count: ${strongSignals.length}`);

for (const value of strongSignals.slice(0, 50)) {
  console.log(value);
}

const directStructured =
  dataCandidates.filter(url =>
    /\.(?:json|csv|xlsx?|xml|zip)(?:[?#]|$)/i.test(url)
  );

const fastTrack =
  directStructured.length > 0 ||
  strongSignals.some(value =>
    /api|graphql/i.test(value)
  );

const status =
  fastTrack
    ? 'DENMARK_FAST_TRACK_DATA_SIGNAL_FOUND'
    : 'DENMARK_FAST_TRACK_ABANDONED';

const report = {
  version: 'V5.172',
  generatedAt: new Date().toISOString(),

  countryCode: 'DK',
  country: 'Denmark',

  page: {
    url: PAGE,
    http: r.status,
    finalUrl: r.url,
    bytes: Buffer.byteLength(html)
  },

  js: {
    requested: Boolean(jsUrl),
    url: jsUrl,
    http: jsHttp,
    bytes: Buffer.byteLength(jsText)
  },

  urlsScanned: urls.length,
  dataCandidates,
  directStructured,
  endpointSignals,
  strongSignals,

  requests:
    1 + (jsUrl ? 1 : 0),

  fastTrack,

  collection: false,
  pagination: false,
  normalization: false,
  approval: false,

  status
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.172 RESULT');
console.log('======================================');

console.log(
  `Official GETs:       ${report.requests}`
);

console.log(
  `Direct data sources: ${directStructured.length}`
);

console.log(
  `Strong signals:      ${strongSignals.length}`
);

console.log(
  `Fast track:          ${fastTrack}`
);

console.log(
  `Status:              ${status}`
);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 TWO UG GETS MAX');
console.log('🔒 ONE HTML PAGE MAX');
console.log('🔒 ONE STATIC JS GET MAX');
console.log('🔒 ZERO API PROBES');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO PROGRAMME DETAILS');
console.log('🔒 ZERO PROGRAMME COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 FROZEN COUNTRIES NOT TOUCHED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
