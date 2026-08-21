import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-discovery/v5171-slovenia-fast-discovery.json';

const SOURCES = [
  {
    name: 'eVŠ Study Programmes',
    url: 'https://portal.evs.gov.si/'
  },
  {
    name: 'Study in Slovenia',
    url: 'https://studyinslovenia.si/'
  }
];

const EXTERNAL_NOISE = [
  'google.com',
  'googleapis.com',
  'gstatic.com',
  'googletagmanager.com',
  'google-analytics.com',
  'facebook.com',
  'youtube.com'
];

function absoluteUrl(value, base) {
  try {
    return new URL(
      String(value)
        .replace(/&amp;/gi, '&')
        .trim(),
      base
    ).href;
  } catch {
    return null;
  }
}

function isNoise(url) {
  try {
    const host =
      new URL(url).hostname.toLowerCase();

    return EXTERNAL_NOISE.some(
      x =>
        host === x ||
        host.endsWith(`.${x}`)
    );
  } catch {
    return false;
  }
}

function extractUrls(text, base) {
  const values = [];

  const patterns = [
    /href=["']([^"']+)["']/gi,
    /src=["']([^"']+)["']/gi,
    /["'](https?:\/\/[^"'\\\s]+)["']/gi
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const url =
        absoluteUrl(
          match[1],
          base
        );

      if (url) {
        values.push(url);
      }
    }
  }

  return [...new Set(values)];
}

function classify(url) {
  const s = url.toLowerCase();

  return {
    direct:
      /\.(csv|xlsx|xls|json|xml|zip)(?:[?#]|$)/i
        .test(s),

    api:
      /\/api(?:\/|[?#]|$)|api\.|graphql|openapi|swagger|dataset|download|export|opendata|open-data|data\./i
        .test(s),

    programme:
      /program|programme|study|studij|izobra|course|degree|visok|faculty|university|school|evs/i
        .test(s)
  };
}

function rawSignals(text) {
  const values = [];

  const patterns = [
    /(?:https?:\/\/|\/)[^"'`\s<>]{0,200}(?:api|graphql|openapi|swagger)[^"'`\s<>]{0,200}/gi,
    /(?:https?:\/\/|\/)[^"'`\s<>]{0,200}(?:csv|xlsx|xls|json|xml|zip)[^"'`\s<>]{0,200}/gi,
    /(?:https?:\/\/|\/)[^"'`\s<>]{0,200}(?:download|export|dataset|opendata|open-data)[^"'`\s<>]{0,200}/gi
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      values.push(
        match[0]
          .replace(/&amp;/gi, '&')
          .trim()
      );
    }
  }

  return [...new Set(values)]
    .filter(
      value => {
        try {
          if (
            /^https?:\/\//i.test(value) &&
            isNoise(value)
          ) {
            return false;
          }
        } catch {}

        return true;
      }
    )
    .slice(0, 100);
}

console.log('');
console.log('======================================');
console.log(' V5.171 SLOVENIA FAST DISCOVERY');
console.log('======================================');

const results = [];
let requestCount = 0;

for (const source of SOURCES) {
  console.log('');
  console.log(`=== ${source.name.toUpperCase()} ===`);
  console.log(source.url);

  try {
    requestCount++;

    const response =
      await fetch(
        source.url,
        {
          redirect: 'follow',
          headers: {
            'User-Agent':
              'UniMatch-V5.171/1.0',
            Accept:
              'text/html,application/json,text/csv,application/xml,*/*'
          }
        }
      );

    const body =
      await response.text();

    const type =
      response.headers.get(
        'content-type'
      ) ?? '';

    console.log(`HTTP:  ${response.status}`);
    console.log(`Final: ${response.url}`);
    console.log(`Type:  ${type}`);
    console.log(
      `Bytes: ${Buffer.byteLength(body)}`
    );

    const urls =
      extractUrls(
        body,
        response.url
      );

    const classified =
      urls
        .filter(
          url =>
            !isNoise(url)
        )
        .map(
          url => ({
            url,
            ...classify(url)
          })
        );

    const direct =
      classified.filter(
        x => x.direct
      );

    const api =
      classified.filter(
        x => x.api
      );

    const programme =
      classified.filter(
        x => x.programme
      );

    const raw =
      rawSignals(body);

    console.log('');
    console.log('=== STRUCTURED DATA CANDIDATES ===');

    console.log(
      `URLs scanned: ${urls.length}`
    );

    console.log(
      `Direct CSV/XLSX/JSON/XML/ZIP: ${direct.length}`
    );

    console.log(
      `Real API/export candidates:   ${api.length}`
    );

    console.log(
      `Programme signals:            ${programme.length}`
    );

    for (
      const item
      of classified
        .filter(
          x =>
            x.direct ||
            x.api ||
            x.programme
        )
        .slice(0, 40)
    ) {
      const label =
        item.direct
          ? 'DIRECT'
          : item.api
            ? 'API'
            : 'SIGNAL';

      console.log(
        `${label} | ${item.url}`
      );
    }

    console.log('');
    console.log('=== RAW DATA/API SIGNALS ===');

    console.log(
      `Count: ${raw.length}`
    );

    for (const x of raw.slice(0, 30)) {
      console.log(x);
    }

    results.push({
      name:
        source.name,

      requestedUrl:
        source.url,

      http:
        response.status,

      finalUrl:
        response.url,

      contentType:
        type,

      bytes:
        Buffer.byteLength(body),

      directStructured:
        direct,

      apiCandidates:
        api,

      programmeSignals:
        programme.slice(0, 100),

      rawSignals:
        raw
    });

  } catch (error) {
    console.log(
      `ERROR: ${error.message}`
    );

    results.push({
      name:
        source.name,

      requestedUrl:
        source.url,

      error:
        error.message
    });
  }
}

const directCandidates =
  results.flatMap(
    x => x.directStructured ?? []
  );

const apiCandidates =
  results.flatMap(
    x => x.apiCandidates ?? []
  );

const programmeSignals =
  results.flatMap(
    x => x.programmeSignals ?? []
  );

let status;

if (directCandidates.length) {
  status =
    'SLOVENIA_DIRECT_STRUCTURED_SOURCE_FOUND';
} else if (apiCandidates.length) {
  status =
    'SLOVENIA_REAL_API_SIGNAL_FOUND';
} else if (programmeSignals.length) {
  status =
    'SLOVENIA_HTML_PROGRAMME_SOURCE_ONLY';
} else {
  status =
    'SLOVENIA_FAST_TRACK_ABANDONED';
}

const fastTrack =
  directCandidates.length > 0 ||
  apiCandidates.length > 0;

console.log('');
console.log('======================================');
console.log(' V5.171 RESULT');
console.log('======================================');

console.log(
  `Official GETs:       ${requestCount}`
);

console.log(
  `Direct data sources: ${directCandidates.length}`
);

console.log(
  `Real API candidates: ${apiCandidates.length}`
);

console.log(
  `Programme signals:   ${programmeSignals.length}`
);

console.log(
  `Fast track:          ${fastTrack}`
);

console.log(
  `Status:              ${status}`
);

fs.mkdirSync(
  'scripts/data/v5-discovery',
  { recursive: true }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify({
    version:
      'V5.171',

    generatedAt:
      new Date().toISOString(),

    countryCode:
      'SI',

    country:
      'Slovenia',

    requestCount,

    results,

    directCandidates,

    apiCandidates,

    programmeSignals,

    fastTrack,

    status
  }, null, 2) + '\n'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 TWO OFFICIAL SLOVENIA GETS MAX');
console.log('🔒 GOOGLE/RECAPTCHA EXCLUDED FROM API SIGNALS');
console.log('🔒 ZERO API PROBES');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 FROZEN COUNTRIES NOT TOUCHED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
