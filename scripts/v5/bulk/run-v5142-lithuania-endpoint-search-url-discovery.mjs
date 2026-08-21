import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const JS_URLS = [
  'https://www.aikos.smm.lt/_layouts/15/asw.aikos.registersearch/asw.registersearch.js?rev=rakwJzbtzOkVLlCWkFVy5A%3D%3D',
  'https://www.aikos.smm.lt/_layouts/15/asw.aikos.registersearch/asw.classifierpicker.js?rev=iDeQKrP%2FvP%2F8dJppLbwa%2Fg%3D%3D',
  'https://www.aikos.smm.lt/_layouts/15/pn.listfilter.webpart/listfilterwp.js'
];

const OUTPUT =
  'scripts/data/v5-discovery/v5142-lithuania-endpoint-search-url-discovery.json';

console.log('');
console.log('======================================');
console.log(' V5.142 LITHUANIA ENDPOINT DISCOVERY');
console.log('======================================');

function clean(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

const sources = [];

/*
 * One listing GET.
 */
const pageResponse =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.142/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const html =
  await pageResponse.text();

console.log('');
console.log('=== LISTING ===');
console.log(`HTTP:  ${pageResponse.status}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!pageResponse.ok) {
  throw new Error(
    `Listing HTTP ${pageResponse.status}`
  );
}

sources.push({
  name: 'listing',
  url: pageResponse.url,
  text: html
});

/*
 * Static JS only.
 */
console.log('');
console.log('=== STATIC JS ===');

for (const url of JS_URLS) {
  const r =
    await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch-V5.142/1.0',

        Accept:
          'application/javascript,text/javascript,*/*;q=0.5',

        Referer:
          PAGE
      }
    });

  const text =
    await r.text();

  console.log(
    `${r.status} | ${Buffer.byteLength(text)} | ${url}`
  );

  if (r.ok) {
    sources.push({
      name: url,
      url,
      text
    });
  }
}

/*
 * URL extraction.
 */
const urlSignals = [];

for (const source of sources) {
  const text =
    source.text;

  /*
   * Absolute URLs.
   */
  for (
    const m
    of text.matchAll(
      /https?:\/\/[^\s"'<>\\)]+/gi
    )
  ) {
    urlSignals.push({
      source:
        source.name,

      type:
        'absolute',

      value:
        clean(m[0])
    });
  }

  /*
   * Relative URLs / endpoints.
   */
  for (
    const m
    of text.matchAll(
      /["'](\/[^"'<>]{3,300})["']/g
    )
  ) {
    const value =
      clean(m[1]);

    if (
      /search|register|aikos|api|ajax|ashx|asmx|aspx|svc|webmethod|fragment|action|program/i
        .test(value)
    ) {
      urlSignals.push({
        source:
          source.name,

        type:
          'relative',

        value
      });
    }
  }
}

const uniqueUrls =
  [
    ...new Map(
      urlSignals.map(
        x => [
          `${x.source}|${x.type}|${x.value}`,
          x
        ]
      )
    ).values()
  ];

console.log('');
console.log('=== URL SIGNALS ===');

for (
  const signal
  of uniqueUrls.slice(0, 300)
) {
  console.log(
    `${signal.source} | ${signal.type} | ${signal.value}`
  );
}

/*
 * Network-call contexts.
 */
const NETWORK_TERMS = [
  'fetch(',
  '$.ajax',
  '$.get(',
  '$.post(',
  'XMLHttpRequest',
  'WebMethod',
  'PageMethods',
  '.asmx',
  '.ashx',
  '/api/',
  'SearchByFragment',
  'ActionsCPB',
  'RegisterSearch',
  'ObjectFormResult',
  'ObjectFormSubsearchResult'
];

const contexts = [];

for (const source of sources) {
  const lower =
    source.text.toLowerCase();

  for (
    const term
    of NETWORK_TERMS
  ) {
    const needle =
      term.toLowerCase();

    let pos = 0;

    while (true) {
      const idx =
        lower.indexOf(
          needle,
          pos
        );

      if (idx < 0) break;

      contexts.push({
        source:
          source.name,

        term,

        context:
          source.text.slice(
            Math.max(0, idx - 2200),
            Math.min(
              source.text.length,
              idx + needle.length + 4500
            )
          )
      });

      pos =
        idx + needle.length;

      if (
        contexts.filter(
          x =>
            x.source === source.name &&
            x.term === term
        ).length >= 20
      ) {
        break;
      }
    }
  }
}

console.log('');
console.log('=== NETWORK CALL CONTEXTS ===');

for (
  const item
  of contexts
) {
  console.log('');
  console.log(
    `--- ${item.source} | ${item.term} ---`
  );

  console.log(
    clean(
      item.context
    ).slice(0, 10000)
  );
}

/*
 * Parameter / query-string signals.
 */
const querySignals = [];

for (const source of sources) {
  for (
    const m
    of source.text.matchAll(
      /[?&][A-Za-z0-9_.-]{1,80}=[^"'&<>\s]{0,200}/g
    )
  ) {
    querySignals.push({
      source:
        source.name,

      value:
        clean(m[0])
    });
  }
}

const uniqueQuerySignals =
  [
    ...new Map(
      querySignals.map(
        x => [
          `${x.source}|${x.value}`,
          x
        ]
      )
    ).values()
  ];

console.log('');
console.log('=== QUERY PARAMETER SIGNALS ===');

for (
  const item
  of uniqueQuerySignals.slice(0, 300)
) {
  console.log(
    `${item.source} | ${item.value}`
  );
}

/*
 * Search for direct navigation/window.location construction.
 */
const navigationSignals = [];

for (const source of sources) {
  for (
    const re
    of [
      /window\.location[^;]{0,2000}/gi,
      /location\.href[^;]{0,2000}/gi,
      /document\.location[^;]{0,2000}/gi,
      /open\s*\([^)]{0,2000}\)/gi
    ]
  ) {
    for (
      const m
      of source.text.matchAll(re)
    ) {
      navigationSignals.push({
        source:
          source.name,

        value:
          clean(m[0])
      });
    }
  }
}

console.log('');
console.log('=== NAVIGATION SIGNALS ===');

for (
  const item
  of navigationSignals.slice(0, 100)
) {
  console.log(
    `${item.source} | ${item.value}`
  );
}

/*
 * Endpoint candidates.
 */
const candidates =
  uniqueUrls.filter(
    x =>
      /search|registersearch|fragment|api|ajax|ashx|asmx|svc|program/i
        .test(x.value)
  );

console.log('');
console.log('=== ENDPOINT CANDIDATES ===');

for (
  const item
  of candidates.slice(0, 200)
) {
  console.log(
    `${item.source} | ${item.value}`
  );
}

const status =
  candidates.length > 0 ||
  contexts.length > 0
    ? 'ENDPOINT_SIGNALS_FOUND'
    : 'NO_DIRECT_ENDPOINT_SIGNAL';

const report = {
  version:
    'V5.142',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  sources:
    sources.map(
      x => ({
        name:
          x.name,

        url:
          x.url,

        bytes:
          Buffer.byteLength(
            x.text
          )
      })
    ),

  urlSignals:
    uniqueUrls,

  networkContexts:
    contexts.map(
      x => ({
        source:
          x.source,

        term:
          x.term,

        context:
          clean(
            x.context
          ).slice(
            0,
            12000
          )
      })
    ),

  querySignals:
    uniqueQuerySignals,

  navigationSignals,

  endpointCandidates:
    candidates,

  requests: {
    listing:
      1,

    staticJs:
      sources.length - 1,

    total:
      sources.length
  },

  searchRequests:
    0,

  callbackRequests:
    0,

  paginationRequests:
    0,

  detailRequests:
    0,

  programmeCollection:
    false,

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
console.log(' V5.142 RESULT');
console.log('======================================');

console.log(
  `Sources inspected:    ${sources.length}`
);

console.log(
  `URL signals:          ${uniqueUrls.length}`
);

console.log(
  `Network contexts:     ${contexts.length}`
);

console.log(
  `Endpoint candidates:  ${candidates.length}`
);

console.log(
  `Status:               ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE LISTING GET');
console.log('🔒 STATIC JS GETS ONLY');
console.log('🔒 SEARCH NOT EXECUTED');
console.log('🔒 ZERO CALLBACK REQUESTS');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 ZERO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 CALLBACK SEARCH PATH ABANDONED');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
