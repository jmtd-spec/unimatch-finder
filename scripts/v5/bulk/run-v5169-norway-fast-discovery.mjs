import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-discovery/v5169-norway-fast-discovery.json';

const SOURCES = [
  {
    name: 'Study in Norway',
    url: 'https://studyinnorway.no/'
  },
  {
    name: 'Samordna opptak',
    url: 'https://www.samordnaopptak.no/info/'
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
  const urls = [];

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
        urls.push(url);
      }
    }
  }

  return [...new Set(urls)];
}

function classify(url) {
  const s =
    url.toLowerCase();

  return {
    direct:
      /\.(csv|xlsx|xls|json|xml)(?:[?#]|$)/i
        .test(s),

    api:
      /\/api\/|api\.|graphql|openapi|swagger|dataset|download|export|data\.|feed/i
        .test(s),

    programme:
      /programme|program|study|studies|utdanning|studie|course|courses|search/i
        .test(s)
  };
}

console.log('');
console.log('======================================');
console.log(' V5.169 NORWAY FAST DISCOVERY');
console.log('======================================');

const results = [];

let requestCount = 0;

for (const source of SOURCES) {
  console.log('');
  console.log(
    `=== ${source.name.toUpperCase()} ===`
  );

  console.log(
    source.url
  );

  try {
    requestCount++;

    const r =
      await fetch(
        source.url,
        {
          redirect:
            'follow',

          headers: {
            'User-Agent':
              'UniMatch-V5.169/1.0',

            Accept:
              'text/html,application/json,text/csv,application/xml,*/*'
          }
        }
      );

    const text =
      await r.text();

    const type =
      r.headers.get(
        'content-type'
      ) ?? '';

    console.log(
      `HTTP:  ${r.status}`
    );

    console.log(
      `Final: ${r.url}`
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
        r.url
      );

    const candidates =
      urls
        .map(
          url => ({
            url,
            ...classify(url)
          })
        )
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

    const rawSignals =
      [...new Set(
        [
          ...text.matchAll(
            /(?:https?:\/\/[^"'`\s]+|\/[^"'`\s]{1,200})/g
          )
        ]
          .map(
            x => x[0]
          )
          .filter(
            x =>
              /api|graphql|openapi|swagger|csv|xlsx|xls|json|xml|download|export|dataset/i
                .test(x)
          )
      )]
        .slice(
          0,
          100
        );

    console.log('');
    console.log(
      '=== STRUCTURED DATA CANDIDATES ==='
    );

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
      of candidates.slice(
        0,
        30
      )
    ) {
      console.log(
        `${
          candidate.direct
            ? 'DIRECT'
            : candidate.api
              ? 'API'
              : 'SIGNAL'
        } | ${candidate.url}`
      );
    }

    console.log('');
    console.log(
      '=== RAW DATA/API SIGNALS ==='
    );

    console.log(
      `Count: ${rawSignals.length}`
    );

    for (
      const signal
      of rawSignals.slice(
        0,
        30
      )
    ) {
      console.log(signal);
    }

    results.push({
      name:
        source.name,

      requestedUrl:
        source.url,

      http:
        r.status,

      finalUrl:
        r.url,

      contentType:
        type,

      bytes:
        Buffer.byteLength(
          text
        ),

      urlsScanned:
        urls.length,

      directStructured:
        direct,

      apiCandidates:
        api,

      candidates:
        candidates.slice(
          0,
          100
        ),

      rawSignals
    });

  } catch (error) {
    console.log(
      `ERROR: ${error.message}`
    );

    results.push({
      ...source,
      error:
        error.message
    });
  }
}

const directCandidates =
  results.flatMap(
    x =>
      x.directStructured ??
      []
  );

const apiCandidates =
  results.flatMap(
    x =>
      x.apiCandidates ??
      []
  );

const fastTrack =
  directCandidates.length > 0;

const apiNeedsProbe =
  !fastTrack &&
  apiCandidates.length > 0;

let status;

if (fastTrack) {
  status =
    'NORWAY_DIRECT_STRUCTURED_SOURCE_FOUND';
} else if (apiNeedsProbe) {
  status =
    'NORWAY_API_SIGNAL_FOUND_ONE_PROBE_ALLOWED';
} else {
  status =
    'NORWAY_FAST_TRACK_ABANDONED';
}

console.log('');
console.log('======================================');
console.log(' V5.169 RESULT');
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
    'V5.169',

  generatedAt:
    new Date().toISOString(),

  countryCode:
    'NO',

  country:
    'Norway',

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
console.log('🔒 TWO OFFICIAL NORWAY GETS MAX');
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
