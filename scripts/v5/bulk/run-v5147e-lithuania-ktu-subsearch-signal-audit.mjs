import fs from 'node:fs';

const PROVIDER_KEY =
  '88603090113';

const PROVIDER_URL =
  `https://www.aikos.smm.lt/en/Study/_layouts/15/Asw.Aikos.RegisterSearch/ObjectFormResult.aspx?o=INST&f=InstEn&key=${PROVIDER_KEY}&pt=of`;

const OUTPUT =
  'scripts/data/v5-discovery/v5147e-lithuania-ktu-subsearch-signal-audit.json';

function decode(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x2f;/gi, '/')
    .replace(/&#47;/gi, '/');
}

function clean(v = '') {
  return decode(
    String(v)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.147E KTU SUBSEARCH SIGNAL AUDIT');
console.log('======================================');

console.log('');
console.log('=== REQUEST ===');
console.log(PROVIDER_URL);

const r =
  await fetch(
    PROVIDER_URL,
    {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch-V5.147E/1.0',

        Accept:
          'text/html,application/xhtml+xml'
      }
    }
  );

const html =
  await r.text();

console.log('');
console.log('=== RESPONSE ===');

console.log(
  `HTTP:  ${r.status}`
);

console.log(
  `Final: ${r.url}`
);

console.log(
  `Bytes: ${Buffer.byteLength(html)}`
);

if (!r.ok) {
  throw new Error(
    `Provider HTTP ${r.status}`
  );
}

/*
 * Raw search terms.
 */
const TERMS = [
  'ObjectFormSubsearchResult',
  'searchCode',
  'InstProg',
  'InstProgList',
  'Programmes and certificates',
  'programmes',
  'certificates',
  '11704',
  'ro=',
  'pt=osr'
];

const contexts = {};

console.log('');
console.log('=== RAW SIGNAL CONTEXTS ===');

for (const term of TERMS) {
  const hits = [];

  const lower =
    html.toLowerCase();

  const needle =
    term.toLowerCase();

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
        Math.max(
          0,
          idx - 2500
        ),
        Math.min(
          html.length,
          idx + needle.length + 5000
        )
      )
    );

    pos =
      idx + needle.length;

    if (hits.length >= 20) {
      break;
    }
  }

  contexts[term] =
    hits;

  console.log('');
  console.log(
    `--- ${term} | hits=${hits.length} ---`
  );

  for (
    const hit
    of hits.slice(0, 10)
  ) {
    console.log('');
    console.log(
      hit
        .replace(/\s+/g, ' ')
        .slice(0, 12000)
    );
  }
}

/*
 * Extract every SubsearchResult URL regardless of anchor text.
 */
const rawCandidates = [];

for (
  const m
  of html.matchAll(
    /(?:https?:\/\/[^"'<>\\\s]+)?[^"'<>\\\s]*ObjectFormSubsearchResult\.aspx[^"'<>\\\s]*/gi
  )
) {
  let value =
    decode(
      m[0]
    );

  try {
    value =
      new URL(
        value,
        r.url
      ).href;
  } catch {}

  rawCandidates.push(
    value
  );
}

const uniqueCandidates =
  [...new Set(rawCandidates)];

console.log('');
console.log('=== SUBSEARCH URL CANDIDATES ===');

console.log(
  `Count: ${uniqueCandidates.length}`
);

for (
  const url
  of uniqueCandidates
) {
  console.log('');
  console.log(url);
}

/*
 * Parse candidate query parameters.
 */
const parsed = [];

for (
  const value
  of uniqueCandidates
) {
  try {
    const u =
      new URL(
        value,
        r.url
      );

    parsed.push({
      url:
        u.href,

      o:
        u.searchParams.get('o'),

      f:
        u.searchParams.get('f'),

      key:
        u.searchParams.get('key'),

      searchCode:
        u.searchParams.get('searchCode') ??
        u.searchParams.get('searchcode'),

      ro:
        u.searchParams.get('ro'),

      pt:
        u.searchParams.get('pt'),

      ctx_of:
        u.searchParams.get('ctx_of')
    });
  } catch {}
}

console.log('');
console.log('=== PARSED SUBSEARCH CANDIDATES ===');

for (
  const item
  of parsed
) {
  console.log('');
  console.log(
    JSON.stringify(
      item,
      null,
      2
    )
  );
}

/*
 * Search all hrefs, onclicks and JS strings for programme-like
 * provider subsearches.
 */
const programmeCandidates = [];

for (
  const item
  of parsed
) {
  const signal =
    [
      item.searchCode,
      item.url
    ]
      .filter(Boolean)
      .join(' ');

  if (
    /prog|program/i.test(
      signal
    )
  ) {
    programmeCandidates.push(
      item
    );
  }
}

/*
 * Also extract direct searchCode assignments.
 */
const searchCodes =
  [
    ...html.matchAll(
      /searchCode\s*[:=]\s*["']([^"']+)["']/gi
    )
  ].map(
    m => m[1]
  );

for (
  const m
  of html.matchAll(
    /[?&]searchCode=([^&"'<>\\\s]+)/gi
  )
) {
  searchCodes.push(
    decodeURIComponent(
      m[1]
    )
  );
}

const uniqueSearchCodes =
  [...new Set(searchCodes)];

console.log('');
console.log('=== SEARCHCODE SIGNALS ===');

if (!uniqueSearchCodes.length) {
  console.log('NONE');
}

for (
  const code
  of uniqueSearchCodes
) {
  console.log(code);
}

console.log('');
console.log('=== PROGRAMME-LIKE SUBSEARCHES ===');

console.log(
  `Count: ${programmeCandidates.length}`
);

for (
  const item
  of programmeCandidates
) {
  console.log('');
  console.log(
    JSON.stringify(
      item,
      null,
      2
    )
  );
}

/*
 * A usable candidate must:
 * - be an INST subsearch
 * - use current provider key
 * - be programme-like
 */
const exactCandidates =
  programmeCandidates.filter(
    item =>
      String(
        item.o ?? ''
      ).toUpperCase() === 'INST' &&
      item.key === PROVIDER_KEY
  );

console.log('');
console.log('=== EXACT KTU PROGRAMME CANDIDATES ===');

console.log(
  `Count: ${exactCandidates.length}`
);

for (
  const item
  of exactCandidates
) {
  console.log('');
  console.log(
    item.url
  );
}

let status =
  'KTU_PROGRAMME_SUBSEARCH_NEEDS_REVIEW';

if (
  exactCandidates.length === 1
) {
  status =
    'KTU_PROGRAMME_SUBSEARCH_EXACT_URL_FOUND';
} else if (
  exactCandidates.length > 1
) {
  status =
    'MULTIPLE_KTU_PROGRAMME_SUBSEARCHES_FOUND';
} else if (
  programmeCandidates.length > 0
) {
  status =
    'PROGRAMME_SUBSEARCH_SIGNAL_FOUND_NOT_EXACT';
}

const report = {
  version:
    'V5.147E',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  provider: {
    name:
      'Kaunas University of Technology',

    key:
      PROVIDER_KEY
  },

  rawSubsearchCandidates:
    uniqueCandidates,

  parsedSubsearchCandidates:
    parsed,

  searchCodes:
    uniqueSearchCodes,

  programmeCandidates,

  exactCandidates,

  requests: {
    providerDetail:
      1
  },

  subsearchRequests:
    0,

  pagination:
    false,

  collection:
    false,

  normalization:
    false,

  automaticApproval:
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
console.log(' V5.147E RESULT');
console.log('======================================');

console.log(
  `Subsearch candidates: ${uniqueCandidates.length}`
);

console.log(
  `Search codes:         ${uniqueSearchCodes.length}`
);

console.log(
  `Programme candidates: ${programmeCandidates.length}`
);

console.log(
  `Exact KTU candidates: ${exactCandidates.length}`
);

console.log(
  `Status:               ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE KTU PROVIDER DETAIL GET');
console.log('🔒 PROVIDER KEY 88603090113 ONLY');
console.log('🔒 SUBSEARCH NOT EXECUTED');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO SECOND PROVIDER');
console.log('🔒 NO COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
