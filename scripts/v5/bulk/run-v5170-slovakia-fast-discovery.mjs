import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-discovery/v5170-slovakia-fast-discovery.json';

const SOURCES = [
  {
    name: 'Portal VS',
    url: 'https://www.portalvs.sk/en/'
  },
  {
    name: 'Register of Study Programmes',
    url: 'https://www.portalvs.sk/en/regstud/'
  }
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
      /study.?program|programme|program|studijn|studium|register|regstud|course|degree|university|college|school/i
        .test(s)
  };
}

function extractRawSignals(text) {
  const patterns = [
    /\/[^"'`\s<>]{0,160}(?:api|graphql|openapi|swagger)[^"'`\s<>]{0,160}/gi,
    /\/[^"'`\s<>]{0,160}(?:csv|xlsx|xls|json|xml|zip)[^"'`\s<>]{0,160}/gi,
    /\/[^"'`\s<>]{0,160}(?:download|export|dataset|opendata|open-data)[^"'`\s<>]{0,160}/gi
  ];

  const values = [];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      values.push(
        match[0]
          .replace(/&amp;/gi, '&')
          .trim()
      );
    }
  }

  return [...new Set(values)].slice(0, 100);
}

console.log('');
console.log('======================================');
console.log(' V5.170 SLOVAKIA FAST DISCOVERY');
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
              'UniMatch-V5.170/1.0',

            Accept:
              'text/html,application/json,text/csv,application/xml,*/*'
          }
        }
      );

    const body =
      await response.text();

    const contentType =
      response.headers.get(
        'content-type'
      ) ?? '';

    const bytes =
      Buffer.byteLength(body);

    console.log(`HTTP:  ${response.status}`);
    console.log(`Final: ${response.url}`);
    console.log(`Type:  ${contentType}`);
    console.log(`Bytes: ${bytes}`);

    const urls =
      extractUrls(
        body,
        response.url
      );

    const classified =
      urls.map(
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

    const programmeSignals =
      classified.filter(
        x => x.programme
      );

    const rawSignals =
      extractRawSignals(body);

    console.log('');
    console.log('=== STRUCTURED DATA CANDIDATES ===');

    console.log(
      `URLs scanned: ${urls.length}`
    );

    console.log(
      `Direct CSV/XLSX/JSON/XML/ZIP: ${direct.length}`
    );

    console.log(
      `API/export candidates:        ${api.length}`
    );

    console.log(
      `Programme/register signals:   ${programmeSignals.length}`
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
      `Count: ${rawSignals.length}`
    );

    for (
      const signal
      of rawSignals.slice(0, 30)
    ) {
      console.log(signal);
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

      contentType,

      bytes,

      urlsScanned:
        urls.length,

      directStructured:
        direct,

      apiCandidates:
        api,

      programmeSignals:
        programmeSignals.slice(0, 100),

      rawSignals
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
    result =>
      result.directStructured ?? []
  );

const apiCandidates =
  results.flatMap(
    result =>
      result.apiCandidates ?? []
  );

const programmeSignals =
  results.flatMap(
    result =>
      result.programmeSignals ?? []
  );

let status;

if (directCandidates.length > 0) {
  status =
    'SLOVAKIA_DIRECT_STRUCTURED_SOURCE_FOUND';
} else if (apiCandidates.length > 0) {
  status =
    'SLOVAKIA_API_SIGNAL_FOUND_ONE_PROBE_ALLOWED';
} else if (programmeSignals.length > 0) {
  status =
    'SLOVAKIA_PROGRAMME_REGISTER_FOUND_NEEDS_REVIEW';
} else {
  status =
    'SLOVAKIA_FAST_TRACK_ABANDONED';
}

const fastTrack =
  directCandidates.length > 0;

const apiNeedsProbe =
  !fastTrack &&
  apiCandidates.length > 0;

console.log('');
console.log('======================================');
console.log(' V5.170 RESULT');
console.log('======================================');

console.log(
  `Official GETs:       ${requestCount}`
);

console.log(
  `Direct data sources: ${directCandidates.length}`
);

console.log(
  `API candidates:      ${apiCandidates.length}`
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

const report = {
  version:
    'V5.170',

  generatedAt:
    new Date().toISOString(),

  countryCode:
    'SK',

  country:
    'Slovakia',

  requestCount,

  results,

  directCandidates,

  apiCandidates,

  programmeSignals,

  fastTrack,

  apiNeedsProbe,

  status
};

fs.mkdirSync(
  'scripts/data/v5-discovery',
  {
    recursive: true
  }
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
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 TWO OFFICIAL SLOVAKIA GETS MAX');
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
