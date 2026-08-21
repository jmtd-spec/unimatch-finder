import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-discovery/v5168-sweden-fast-discovery.json';

const SOURCES = [
  {
    name: 'Studera',
    url: 'https://www.studera.nu/startpage/'
  },
  {
    name: 'University Admissions Sweden',
    url: 'https://www.universityadmissions.se/intl/start'
  }
];

function absoluteUrl(value, base) {
  try {
    return new URL(
      String(value).replace(/&amp;/gi, '&'),
      base
    ).href;
  } catch {
    return null;
  }
}

function extractUrls(text, base) {
  const found = [];

  const patterns = [
    /href=["']([^"']+)["']/gi,
    /src=["']([^"']+)["']/gi,
    /["'](https?:\/\/[^"'\\\s]+)["']/gi
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const url = absoluteUrl(match[1], base);

      if (url) {
        found.push(url);
      }
    }
  }

  return [...new Set(found)];
}

function classify(url) {
  const value = url.toLowerCase();

  const direct =
    /\.(csv|xlsx|xls|json|xml)(?:[?#]|$)/i.test(value);

  const api =
    /(?:\/api\/|api\.|graphql|openapi|swagger|dataset|download|export)/i
      .test(value);

  const programme =
    /programme|program|course|education|utbildning|utbildningar|search/i
      .test(value);

  return {
    direct,
    api,
    programme
  };
}

console.log('');
console.log('======================================');
console.log(' V5.168 SWEDEN FAST DISCOVERY');
console.log('======================================');

const results = [];

let requestCount = 0;

for (const source of SOURCES) {
  console.log('');
  console.log(`=== ${source.name.toUpperCase()} ===`);
  console.log(source.url);

  let response;
  let text = '';
  let error = null;

  try {
    requestCount++;

    response = await fetch(
      source.url,
      {
        redirect: 'follow',

        headers: {
          'User-Agent':
            'UniMatch-V5.168/1.0',

          Accept:
            'text/html,application/json,application/xml,text/csv,*/*'
        }
      }
    );

    text = await response.text();

  } catch (err) {
    error =
      err instanceof Error
        ? err.message
        : String(err);
  }

  if (error) {
    console.log(`ERROR: ${error}`);

    results.push({
      ...source,
      error
    });

    continue;
  }

  const type =
    response.headers.get(
      'content-type'
    ) ?? '';

  console.log(
    `HTTP:  ${response.status}`
  );

  console.log(
    `Final: ${response.url}`
  );

  console.log(
    `Type:  ${type}`
  );

  console.log(
    `Bytes: ${Buffer.byteLength(text)}`
  );

  const urls =
    extractUrls(
      text,
      response.url
    );

  const candidates =
    urls
      .map(url => ({
        url,
        ...classify(url)
      }))
      .filter(
        x =>
          x.direct ||
          x.api ||
          x.programme
      );

  const direct =
    candidates.filter(
      x => x.direct
    );

  const api =
    candidates.filter(
      x => x.api
    );

  console.log('');
  console.log('=== STRUCTURED DATA CANDIDATES ===');

  console.log(
    `URLs scanned: ${urls.length}`
  );

  console.log(
    `Direct CSV/XLSX/JSON/XML: ${direct.length}`
  );

  console.log(
    `API/export candidates:   ${api.length}`
  );

  for (
    const candidate
    of candidates.slice(0, 30)
  ) {
    console.log(
      `${candidate.direct ? 'DIRECT' : candidate.api ? 'API' : 'SIGNAL'} | ${candidate.url}`
    );
  }

  /*
   * Search useful endpoint strings embedded in JS/config
   * even when they are not href/src attributes.
   */
  const rawSignals =
    [...new Set(
      [
        ...text.matchAll(
          /(?:https?:\/\/[^"'`\s]+|\/[^"'`\s]{1,200})/g
        )
      ]
        .map(x => x[0])
        .filter(x =>
          /api|graphql|openapi|swagger|csv|xlsx|xls|json|xml|download|export|dataset/i
            .test(x)
        )
    )]
      .slice(0, 100);

  console.log('');
  console.log('=== RAW DATA/API SIGNALS ===');

  console.log(
    `Count: ${rawSignals.length}`
  );

  for (const signal of rawSignals.slice(0, 30)) {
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

    contentType:
      type,

    bytes:
      Buffer.byteLength(text),

    urlsScanned:
      urls.length,

    directStructured:
      direct,

    apiCandidates:
      api,

    candidates:
      candidates.slice(0, 100),

    rawSignals
  });
}

const directCandidates =
  results.flatMap(
    x => x.directStructured ?? []
  );

const apiCandidates =
  results.flatMap(
    x => x.apiCandidates ?? []
  );

const fastTrack =
  directCandidates.length > 0;

const apiNeedsProbe =
  !fastTrack &&
  apiCandidates.length > 0;

let status;

if (fastTrack) {
  status =
    'SWEDEN_DIRECT_STRUCTURED_SOURCE_FOUND';
} else if (apiNeedsProbe) {
  status =
    'SWEDEN_API_SIGNAL_FOUND_ONE_PROBE_ALLOWED';
} else {
  status =
    'SWEDEN_FAST_TRACK_ABANDONED';
}

console.log('');
console.log('======================================');
console.log(' V5.168 RESULT');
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
  `Fast track:          ${fastTrack}`
);

console.log(
  `Status:              ${status}`
);

const report = {
  version:
    'V5.168',

  generatedAt:
    new Date().toISOString(),

  countryCode:
    'SE',

  country:
    'Sweden',

  requestCount,

  results,

  directCandidates,

  apiCandidates,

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
console.log('🔒 TWO OFFICIAL SWEDEN GETS MAX');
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
