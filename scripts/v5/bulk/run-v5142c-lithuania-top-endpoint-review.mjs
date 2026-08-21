import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v5142b-lithuania-endpoint-ranking.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5142c-lithuania-top-endpoint-review.json';

console.log('');
console.log('======================================');
console.log(' V5.142C LITHUANIA TOP ENDPOINT REVIEW');
console.log('======================================');

const data =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const ranked =
  data.rankedEndpoints ?? [];

const high =
  data.highConfidence ?? [];

console.log('');
console.log('=== HIGH CONFIDENCE ENDPOINTS ===');
console.log(
  `Count: ${high.length}`
);

for (
  let i = 0;
  i < high.length;
  i++
) {
  const item =
    high[i];

  console.log('');
  console.log(
    `#${i + 1}`
  );

  console.log(
    `Score:  ${item.score}`
  );

  console.log(
    `Source: ${item.source}`
  );

  console.log(
    `Type:   ${item.type ?? ''}`
  );

  console.log(
    `Value:  ${item.value}`
  );
}

/*
 * Also show the next 15 ranked signals so we can see
 * whether the "high confidence" items are merely JS/static
 * resources or genuine runtime endpoints.
 */
console.log('');
console.log('=== TOP 20 RANKED ===');

for (
  const item
  of ranked.slice(0, 20)
) {
  console.log('');
  console.log(
    `SCORE ${String(item.score).padStart(3)} | ${item.value}`
  );

  console.log(
    `  Source: ${item.source}`
  );
}

/*
 * Search associated contexts from original V5.142.
 */
const ORIGINAL =
  'scripts/data/v5-discovery/v5142-lithuania-endpoint-search-url-discovery.json';

const original =
  JSON.parse(
    fs.readFileSync(
      ORIGINAL,
      'utf8'
    )
  );

const contexts =
  original.networkContexts ?? [];

const review = [];

console.log('');
console.log('=== HIGH-CONFIDENCE CONTEXTS ===');

for (
  const endpoint
  of high
) {
  const value =
    String(
      endpoint.value ?? ''
    );

  /*
   * Derive useful tokens from URL/path.
   */
  const tokens =
    value
      .split(
        /[/?&=._%-]+/
      )
      .filter(
        x =>
          x.length >= 5 &&
          !/^(https|www|aikos|smm|layouts)$/i.test(
            x
          )
      );

  const matches =
    contexts.filter(
      ctx => {
        const text =
          String(
            ctx.context ?? ''
          ).toLowerCase();

        return tokens.some(
          token =>
            text.includes(
              token.toLowerCase()
            )
        );
      }
    );

  console.log('');
  console.log('--------------------------------------');
  console.log(
    `ENDPOINT: ${value}`
  );

  console.log(
    `SCORE:    ${endpoint.score}`
  );

  console.log(
    `CONTEXTS: ${matches.length}`
  );

  for (
    const ctx
    of matches.slice(0, 8)
  ) {
    console.log('');
    console.log(
      `--- ${ctx.source} | ${ctx.term} ---`
    );

    console.log(
      String(
        ctx.context ?? ''
      )
        .replace(/\s+/g, ' ')
        .slice(0, 12000)
    );
  }

  review.push({
    endpoint,
    tokens,
    contexts:
      matches.slice(0, 20)
  });
}

/*
 * Classification:
 *
 * static asset:
 *   JS/CSS/etc
 *
 * detail:
 *   ObjectFormResult / ObjectFormSubsearchResult
 *
 * callback:
 *   ResultsCPB/SearchByFragment etc
 *
 * direct endpoint candidate:
 *   ashx/asmx/svc/api without being only a static asset
 */
function classify(value = '') {
  const s =
    value.toLowerCase();

  if (
    /\.js(?:\?|$)/i.test(value) ||
    /\.css(?:\?|$)/i.test(value)
  ) {
    return 'STATIC_ASSET';
  }

  if (
    /objectformsubsearchresult/i.test(s)
  ) {
    return 'DETAIL_SUBSEARCH';
  }

  if (
    /objectformresult/i.test(s)
  ) {
    return 'DETAIL_PAGE';
  }

  if (
    /resultscpb|searchbyfragment|actionscpb/i.test(s)
  ) {
    return 'CALLBACK_SIGNAL';
  }

  if (
    /\/api\/|\.ashx|\.asmx|\.svc/i.test(s)
  ) {
    return 'DIRECT_ENDPOINT_CANDIDATE';
  }

  return 'OTHER';
}

const classifications =
  high.map(
    item => ({
      ...item,
      classification:
        classify(
          item.value
        )
    })
  );

console.log('');
console.log('=== CLASSIFICATION ===');

for (
  const item
  of classifications
) {
  console.log(
    `${item.classification.padEnd(28)} | score=${item.score} | ${item.value}`
  );
}

const direct =
  classifications.filter(
    x =>
      x.classification ===
      'DIRECT_ENDPOINT_CANDIDATE'
  );

let status;

if (
  direct.length === 1
) {
  status =
    'ONE_DIRECT_ENDPOINT_WORTH_PROBING';
} else if (
  direct.length > 1
) {
  status =
    'MULTIPLE_DIRECT_ENDPOINTS_NEED_SELECTION';
} else {
  status =
    'NO_DIRECT_ENDPOINT_WORTH_PROBING';
}

const report = {
  version:
    'V5.142C',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  networkRequests:
    0,

  highConfidence:
    classifications,

  directCandidates:
    direct,

  review,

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
console.log(' V5.142C RESULT');
console.log('======================================');

console.log(
  `High confidence:   ${high.length}`
);

console.log(
  `Direct endpoints:  ${direct.length}`
);

console.log(
  `Status:            ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 ZERO ENDPOINT PROBES');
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
