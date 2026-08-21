import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v5142-lithuania-endpoint-search-url-discovery.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5142b-lithuania-endpoint-ranking.json';

console.log('');
console.log('======================================');
console.log(' V5.142B LITHUANIA ENDPOINT RANKING');
console.log('======================================');

const data =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const candidates =
  data.endpointCandidates ?? [];

const contexts =
  data.networkContexts ?? [];

function score(value = '') {
  const s =
    String(value).toLowerCase();

  let points = 0;

  if (s.includes('/api/')) points += 10;
  if (s.includes('.ashx')) points += 9;
  if (s.includes('.asmx')) points += 9;
  if (s.includes('.svc')) points += 9;

  if (s.includes('searchbyfragment')) points += 8;
  if (s.includes('registersearch')) points += 7;

  if (s.includes('ajax')) points += 6;
  if (s.includes('search')) points += 5;

  if (s.includes('fragment')) points += 5;
  if (s.includes('classifier')) points += 3;

  if (s.includes('objectformresult')) points -= 5;
  if (s.includes('objectformsubsearchresult')) points -= 4;

  if (s.includes('.js')) points -= 3;
  if (s.includes('.css')) points -= 5;
  if (s.includes('.png')) points -= 10;
  if (s.includes('.jpg')) points -= 10;

  return points;
}

const ranked =
  candidates
    .map(item => ({
      ...item,
      score:
        score(item.value)
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        String(a.value)
          .localeCompare(
            String(b.value)
          )
    );

console.log('');
console.log('=== RANKED ENDPOINTS ===');

for (
  const item
  of ranked
) {
  console.log('');
  console.log(
    `SCORE ${String(item.score).padStart(3)}`
  );

  console.log(
    `Source: ${item.source}`
  );

  console.log(
    `Value:  ${item.value}`
  );
}

/*
 * Find network contexts around the strongest terms.
 */
const HIGH_VALUE_TERMS = [
  'SearchByFragment',
  '/api/',
  '.ashx',
  '.asmx',
  '.svc',
  'ajax',
  'RegisterSearch',
  'ActionsCPB'
];

const highContexts =
  contexts.filter(
    item =>
      HIGH_VALUE_TERMS.some(
        term =>
          String(
            item.term ?? ''
          )
            .toLowerCase()
            .includes(
              term.toLowerCase()
            ) ||
          String(
            item.context ?? ''
          )
            .toLowerCase()
            .includes(
              term.toLowerCase()
            )
      )
  );

console.log('');
console.log('=== HIGH-VALUE NETWORK CONTEXTS ===');

for (
  const item
  of highContexts
) {
  console.log('');
  console.log(
    `--- ${item.source} | ${item.term} ---`
  );

  console.log(
    String(
      item.context ?? ''
    )
      .replace(/\s+/g, ' ')
      .slice(0, 12000)
  );
}

/*
 * Query parameters associated with search-like signals.
 */
const querySignals =
  data.querySignals ?? [];

const relevantQueries =
  querySignals.filter(
    item =>
      /search|query|term|filter|code|fragment|program|page|id|key/i
        .test(
          item.value ?? ''
        )
  );

console.log('');
console.log('=== RELEVANT QUERY SIGNALS ===');

if (!relevantQueries.length) {
  console.log('NONE');
}

for (
  const item
  of relevantQueries
) {
  console.log(
    `${item.source} | ${item.value}`
  );
}

/*
 * Direct AJAX/function-call candidates.
 */
const callSignals = [];

for (
  const item
  of contexts
) {
  const text =
    String(
      item.context ?? ''
    );

  const matches = [
    ...text.matchAll(
      /(?:fetch|\$\.ajax|\$\.get|\$\.post|XMLHttpRequest|open)\s*\([^)]{0,3000}\)/gi
    )
  ];

  for (
    const m
    of matches
  ) {
    callSignals.push({
      source:
        item.source,

      term:
        item.term,

      call:
        m[0]
          .replace(/\s+/g, ' ')
          .slice(0, 6000)
    });
  }
}

const uniqueCalls =
  [
    ...new Map(
      callSignals.map(
        item => [
          `${item.source}|${item.call}`,
          item
        ]
      )
    ).values()
  ];

console.log('');
console.log('=== DIRECT NETWORK CALLS ===');

if (!uniqueCalls.length) {
  console.log('NONE');
}

for (
  const item
  of uniqueCalls
) {
  console.log('');
  console.log(
    `${item.source} | ${item.term}`
  );
  console.log(
    item.call
  );
}

const strong =
  ranked.filter(
    x =>
      x.score >= 8
  );

let status =
  'ENDPOINT_CANDIDATES_NEED_REVIEW';

if (
  strong.length === 1
) {
  status =
    'SINGLE_HIGH_CONFIDENCE_ENDPOINT';
} else if (
  strong.length > 1
) {
  status =
    'MULTIPLE_HIGH_CONFIDENCE_ENDPOINTS';
}

const report = {
  version:
    'V5.142B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  networkRequests:
    0,

  endpointCandidates:
    candidates.length,

  rankedEndpoints:
    ranked,

  highConfidence:
    strong,

  relevantQueries,

  directNetworkCalls:
    uniqueCalls,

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
console.log(' V5.142B RESULT');
console.log('======================================');

console.log(
  `Candidates:       ${candidates.length}`
);

console.log(
  `High confidence:  ${strong.length}`
);

console.log(
  `Direct calls:     ${uniqueCalls.length}`
);

console.log(
  `Status:           ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 SEARCH NOT EXECUTED');
console.log('🔒 ZERO CALLBACK REQUESTS');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 ZERO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
