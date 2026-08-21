import fs from 'node:fs';

const SEARCH =
  'https://www.data.gv.at/katalog/?searchterm=Studieng%C3%A4nge';

const OUTPUT =
  'scripts/data/v5-discovery/v5173-austria-open-data-fast-discovery.json';

const UA =
  'UniMatch-V5.173/1.0';

function uniq(values) {
  return [...new Set(values.filter(Boolean))];
}

function absolute(base, value) {
  try {
    return new URL(value, base).href;
  } catch {
    return null;
  }
}

function cleanUrl(value = '') {
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&#38;/gi, '&')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.173 AUSTRIA OPEN DATA FAST DISCOVERY');
console.log('======================================');

console.log('');
console.log('=== STEP 1: DATA.GV.AT SEARCH ===');
console.log(SEARCH);

const r = await fetch(SEARCH, {
  headers: {
    'User-Agent': UA,
    Accept: 'text/html,application/xhtml+xml'
  },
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
  throw new Error(
    `data.gv.at search HTTP ${r.status}`
  );
}

/*
 * Collect every URL exposed by the search page.
 */
const urls = [];

for (
  const match of html.matchAll(
    /(?:href|src)=["']([^"']+)["']/gi
  )
) {
  urls.push(
    absolute(
      r.url,
      cleanUrl(match[1])
    )
  );
}

for (
  const match of html.matchAll(
    /https?:\/\/[^"'<>\\\s]+/gi
  )
) {
  urls.push(
    cleanUrl(match[0])
  );
}

const uniqueUrls =
  uniq(urls);

/*
 * Real structured resources only.
 */
const structured =
  uniqueUrls.filter(url =>
    /\.(?:csv|json|xlsx?|xml|zip)(?:[?#]|$)/i
      .test(url)
  );

/*
 * Dataset/catalog candidates.
 * Exclude static assets and generic navigation.
 */
const datasetCandidates =
  uniqueUrls.filter(url => {
    if (
      /\.(?:css|js|png|jpg|jpeg|svg|gif|ico|woff2?)(?:[?#]|$)/i
        .test(url)
    ) {
      return false;
    }

    return (
      /data\.gv\.at/i.test(url) &&
      /(?:dataset|katalog|package|resource|stud|hochschul|univers|bildung)/i
        .test(url)
    );
  });

console.log('');
console.log('=== DIRECT STRUCTURED RESOURCES ===');
console.log(`Count: ${structured.length}`);

for (
  const url
  of structured.slice(0, 50)
) {
  console.log(url);
}

console.log('');
console.log('=== DATASET CANDIDATES ===');
console.log(`Count: ${datasetCandidates.length}`);

for (
  const url
  of datasetCandidates.slice(0, 50)
) {
  console.log(url);
}

/*
 * Search snippets in the HTML itself.
 */
const programmeSignals = [];

for (
  const match of html.matchAll(
    /.{0,100}(?:studiengang|studiengänge|studium|hochschule|universität|fachhochschule).{0,180}/gi
  )
) {
  const value =
    match[0]
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  if (value) {
    programmeSignals.push(value);
  }
}

const signals =
  uniq(programmeSignals);

console.log('');
console.log('=== HIGHER-ED SIGNALS ===');
console.log(`Count: ${signals.length}`);

for (
  const value
  of signals.slice(0, 30)
) {
  console.log(value);
}

/*
 * Allow exactly one second GET.
 *
 * Priority:
 *   1. direct structured resource
 *   2. likely dataset page
 */
const probeUrl =
  structured[0] ??
  datasetCandidates.find(url =>
    url !== SEARCH &&
    url !== r.url &&
    !/[?&]searchterm=/i.test(url)
  ) ??
  null;

let probe = null;

if (probeUrl) {
  console.log('');
  console.log('=== STEP 2: ONE CANDIDATE PROBE ===');
  console.log(probeUrl);

  const pr = await fetch(probeUrl, {
    headers: {
      'User-Agent': UA,
      Accept:
        'application/json,text/csv,application/xml,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/html,*/*'
    },
    redirect: 'follow'
  });

  const body =
    Buffer.from(
      await pr.arrayBuffer()
    );

  const type =
    pr.headers.get('content-type') ?? '';

  const preview =
    body
      .subarray(0, 2000)
      .toString('utf8');

  const zip =
    body.length >= 4 &&
    body[0] === 0x50 &&
    body[1] === 0x4b;

  const json =
    /application\/(?:[^;]+\+)?json/i
      .test(type) ||
    /^[\s]*[\[{]/.test(preview);

  const csv =
    /(?:text\/csv|application\/csv)/i
      .test(type) ||
    (
      /[,;]/.test(preview) &&
      /\n/.test(preview) &&
      !/<html/i.test(preview)
    );

  const xml =
    /(?:application|text)\/xml/i
      .test(type) ||
    /^\s*<\?xml/i.test(preview);

  const xlsx =
    zip &&
    (
      /spreadsheetml/i.test(type) ||
      /\.xlsx(?:[?#]|$)/i.test(pr.url)
    );

  const htmlResponse =
    /text\/html/i.test(type) ||
    /<html/i.test(preview);

  probe = {
    requestedUrl: probeUrl,
    finalUrl: pr.url,
    http: pr.status,
    contentType: type,
    bytes: body.length,
    json,
    csv,
    xml,
    xlsx,
    zip,
    html: htmlResponse
  };

  console.log(`HTTP:  ${pr.status}`);
  console.log(`Final: ${pr.url}`);
  console.log(`Type:  ${type}`);
  console.log(`Bytes: ${body.length}`);

  console.log('');
  console.log('=== FORMAT DETECTION ===');
  console.log(`JSON: ${json}`);
  console.log(`CSV:  ${csv}`);
  console.log(`XML:  ${xml}`);
  console.log(`XLSX: ${xlsx}`);
  console.log(`ZIP:  ${zip}`);
  console.log(`HTML: ${htmlResponse}`);
}

const directUsable =
  Boolean(
    probe &&
    probe.http >= 200 &&
    probe.http < 300 &&
    (
      probe.json ||
      probe.csv ||
      probe.xml ||
      probe.xlsx ||
      probe.zip
    )
  );

const discoverySignal =
  structured.length > 0 ||
  (
    datasetCandidates.length > 0 &&
    signals.length > 0
  );

let status;

if (directUsable) {
  status =
    'AUSTRIA_STRUCTURED_HIGHER_ED_SOURCE_FOUND';
} else if (discoverySignal) {
  status =
    'AUSTRIA_DATASET_SIGNAL_NEEDS_ONE_TARGETED_REVIEW';
} else {
  status =
    'AUSTRIA_FAST_TRACK_ABANDONED';
}

const report = {
  version: 'V5.173',

  generatedAt:
    new Date().toISOString(),

  countryCode: 'AT',
  country: 'Austria',

  search: {
    url: SEARCH,
    http: r.status,
    finalUrl: r.url,
    bytes: Buffer.byteLength(html)
  },

  urlsScanned:
    uniqueUrls.length,

  directStructured:
    structured,

  datasetCandidates,

  higherEducationSignalCount:
    signals.length,

  higherEducationSignals:
    signals,

  probe,

  requests:
    1 + (probe ? 1 : 0),

  directUsable,
  discoverySignal,

  collection: false,
  pagination: false,
  normalization: false,
  approval: false,

  status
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
console.log(' V5.173 RESULT');
console.log('======================================');

console.log(
  `Official GETs:       ${report.requests}`
);

console.log(
  `URLs scanned:        ${uniqueUrls.length}`
);

console.log(
  `Structured sources:  ${structured.length}`
);

console.log(
  `Dataset candidates:  ${datasetCandidates.length}`
);

console.log(
  `Higher-ed signals:   ${signals.length}`
);

console.log(
  `Direct usable:       ${directUsable}`
);

console.log(
  `Status:              ${status}`
);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 TWO AUSTRIAN OPEN-DATA GETS MAX');
console.log('🔒 ONE SEARCH PAGE MAX');
console.log('🔒 ONE CANDIDATE PROBE MAX');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO PROGRAMME DETAILS');
console.log('🔒 ZERO BULK COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 FROZEN COUNTRIES NOT TOUCHED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
