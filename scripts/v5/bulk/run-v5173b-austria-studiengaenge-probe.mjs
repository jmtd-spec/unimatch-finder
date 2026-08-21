import fs from 'node:fs';

const DATASET_ID =
  'ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1';

const API =
  `https://qs.data.gv.at/api/hub/repo/datasets/${DATASET_ID}/distributions?valueType=metadata&limit=100`;

const OUTPUT =
  'scripts/data/v5-discovery/v5173b-austria-studiengaenge-probe.json';

console.log('');
console.log('======================================');
console.log(' V5.173B AUSTRIA STUDIENGÄNGE PROBE');
console.log('======================================');

console.log('');
console.log('=== PIVEAU DISTRIBUTIONS API ===');
console.log(API);

const r = await fetch(API, {
  headers: {
    'User-Agent': 'UniMatch-V5.173B/2.0',
    'Accept': 'application/json'
  },
  redirect: 'follow'
});

const text = await r.text();

console.log('');
console.log('=== RESPONSE ===');
console.log(`HTTP:  ${r.status}`);
console.log(`Type:  ${r.headers.get('content-type') ?? ''}`);
console.log(`Bytes: ${Buffer.byteLength(text)}`);

let json = null;

try {
  json = JSON.parse(text);
} catch {}

console.log(`JSON:  ${json !== null}`);

if (!r.ok || json === null) {
  throw new Error(
    `Piveau distributions API failed: HTTP ${r.status}`
  );
}

const items =
  Array.isArray(json)
    ? json
    : (
        json.result ??
        json.items ??
        json.results ??
        json['hydra:member'] ??
        []
      );

console.log('');
console.log('=== DISTRIBUTIONS ===');
console.log(`Count: ${items.length}`);

function walkUrls(value, out = []) {
  if (value == null) return out;

  if (typeof value === 'string') {
    if (/^https?:\/\//i.test(value)) {
      out.push(value);
    }
    return out;
  }

  if (Array.isArray(value)) {
    for (const x of value) {
      walkUrls(x, out);
    }
    return out;
  }

  if (typeof value === 'object') {
    for (const x of Object.values(value)) {
      walkUrls(x, out);
    }
  }

  return out;
}

const candidates = [];

for (let i = 0; i < items.length; i++) {
  const item = items[i];

  const urls =
    [...new Set(
      walkUrls(item)
    )];

  console.log('');
  console.log(`--- DISTRIBUTION ${i + 1} ---`);

  console.log(
    JSON.stringify(
      item,
      null,
      2
    ).slice(0, 6000)
  );

  for (const url of urls) {
    const lower = url.toLowerCase();

    if (
      /\.json(?:[?#]|$)/i.test(lower) ||
      /download|distribution|resource|studien/i.test(lower)
    ) {
      candidates.push(url);
    }
  }
}

const uniqueCandidates =
  [...new Set(candidates)];

console.log('');
console.log('=== DOWNLOAD CANDIDATES ===');
console.log(`Count: ${uniqueCandidates.length}`);

for (const url of uniqueCandidates) {
  console.log(url);
}

/*
 * One probe only: pick first non-data.gv metadata URL
 * if possible.
 */
const target =
  uniqueCandidates.find(
    url =>
      !/qs\.data\.gv\.at\/api\/hub\/repo/i.test(url)
  ) ??
  uniqueCandidates[0] ??
  null;

if (!target) {
  const report = {
    version: 'V5.173B',
    countryCode: 'AT',
    country: 'Austria',
    datasetId: DATASET_ID,
    distributions: items.length,
    downloadCandidates: [],
    status: 'AUSTRIA_DISTRIBUTIONS_FOUND_NO_DOWNLOAD_URL'
  };

  fs.writeFileSync(
    OUTPUT,
    JSON.stringify(report, null, 2) + '\n'
  );

  console.log('');
  console.log('======================================');
  console.log(' V5.173B RESULT');
  console.log('======================================');
  console.log('Status: AUSTRIA_DISTRIBUTIONS_FOUND_NO_DOWNLOAD_URL');

  process.exit(0);
}

console.log('');
console.log('=== ONE DISTRIBUTION PROBE ===');
console.log(target);

const dr = await fetch(target, {
  headers: {
    'User-Agent': 'UniMatch-V5.173B/2.0',
    'Accept': 'application/json,*/*'
  },
  redirect: 'follow'
});

const body = await dr.text();

console.log(`HTTP:  ${dr.status}`);
console.log(`Final: ${dr.url}`);
console.log(`Type:  ${dr.headers.get('content-type') ?? ''}`);
console.log(`Bytes: ${Buffer.byteLength(body)}`);

let data = null;

try {
  data = JSON.parse(body);
} catch {}

const jsonOk =
  data !== null;

console.log(`JSON:  ${jsonOk}`);

let rowCount = null;
let sample = null;

if (Array.isArray(data)) {
  rowCount = data.length;
  sample = data.slice(0, 3);
} else if (
  data &&
  typeof data === 'object'
) {
  const arrays =
    Object.entries(data)
      .filter(([, value]) =>
        Array.isArray(value)
      )
      .sort(
        (a, b) =>
          b[1].length - a[1].length
      );

  if (arrays.length) {
    rowCount = arrays[0][1].length;
    sample = arrays[0][1].slice(0, 3);
  } else {
    sample = data;
  }
}

console.log('');
console.log('=== SAMPLE ===');

console.log(
  JSON.stringify(
    sample,
    null,
    2
  ).slice(0, 10000)
);

const serialized =
  JSON.stringify(data ?? {});

const hasProgramme =
  /studium|studiengang|study|programme|program|bezeichnung|name/i
    .test(serialized);

const hasInstitution =
  /universit|hochschule|fachhochschule|institution|anbieter|erhalter/i
    .test(serialized);

const hasIdentity =
  /id|kennzahl|code|studiumid/i
    .test(serialized);

const viable =
  dr.ok &&
  jsonOk &&
  hasProgramme &&
  hasIdentity;

const status =
  viable
    ? 'AUSTRIA_STUDIENGAENGE_JSON_VIABLE'
    : 'AUSTRIA_STUDIENGAENGE_JSON_NEEDS_REVIEW';

const report = {
  version: 'V5.173B',
  generatedAt: new Date().toISOString(),

  countryCode: 'AT',
  country: 'Austria',

  datasetId: DATASET_ID,

  distributions: items.length,
  downloadCandidates: uniqueCandidates,

  probe: {
    url: dr.url,
    http: dr.status,
    bytes: Buffer.byteLength(body),
    json: jsonOk,
    rowCount,
    hasProgramme,
    hasInstitution,
    hasIdentity
  },

  requests: 2,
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
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.173B RESULT');
console.log('======================================');

console.log(`Distributions:   ${items.length}`);
console.log(`Download URLs:   ${uniqueCandidates.length}`);
console.log(`JSON:            ${jsonOk}`);
console.log(`Rows:            ${rowCount ?? 'UNKNOWN'}`);
console.log(`Programme:       ${hasProgramme}`);
console.log(`Institution:     ${hasInstitution}`);
console.log(`Identity:        ${hasIdentity}`);
console.log(`Viable:          ${viable}`);
console.log(`Status:          ${status}`);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 ONE PIVEAU METADATA GET');
console.log('🔒 ONE DISTRIBUTION GET MAX');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO BULK COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 FROZEN COUNTRIES NOT TOUCHED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
