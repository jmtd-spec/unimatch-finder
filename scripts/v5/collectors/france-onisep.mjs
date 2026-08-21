import fs from 'node:fs';
import path from 'node:path';

const STATE =
  'scripts/data/v5-compliance/v536-fr-collection-state.json';

const OUTPUT =
  'scripts/data/v5-raw/france/onisep-programmes.json';

const state =
  JSON.parse(
    fs.readFileSync(
      STATE,
      'utf8'
    )
  );

const source =
  (state.sources ?? [])
    .find(
      row =>
        row.countryCode === 'FR'
    );

if (!source) {
  throw new Error(
    'France source missing'
  );
}

if (
  source.human_approved !== true ||
  source.endpoint_verified !== true ||
  source.exact_dataset_verified !== true ||
  source.collection_enabled !== true
) {
  throw new Error(
    'France collection state is not approved/verified/enabled'
  );
}

const API =
  source.exact_endpoint;

if (!API) {
  throw new Error(
    'France exact endpoint missing'
  );
}

/*
 * Onisep accepts the endpoint with small page sizes.
 * V5.37 received HTTP 403 with size=500.
 *
 * Use a conservative adaptive sequence instead of assuming
 * a large page size is supported.
 */
const PAGE_SIZES = [
  100,
  50,
  25,
  10,
];

const DELAY_MS =
  250;

const TIMEOUT_MS =
  30000;

const MAX_PAGES =
  5000;

const MAX_RETRIES =
  3;

function sleep(ms) {
  return new Promise(
    resolve =>
      setTimeout(
        resolve,
        ms
      )
  );
}

async function requestPage(
  from,
  size
) {
  const url =
    new URL(API);

  url.searchParams.set(
    'size',
    String(size)
  );

  url.searchParams.set(
    'from',
    String(from)
  );

  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () =>
        controller.abort(),
      TIMEOUT_MS
    );

  try {
    const response =
      await fetch(
        url.href,
        {
          redirect:
            'follow',

          headers: {
            'User-Agent':
              'UniMatch-Onisep-approved-collector/1.1',

            Accept:
              'application/json',
          },

          signal:
            controller.signal,
        }
      );

    const body =
      await response.text();

    let json =
      null;

    try {
      json =
        JSON.parse(body);
    } catch {
      // handled below
    }

    return {
      ok:
        response.ok,

      status:
        response.status,

      statusText:
        response.statusText,

      contentType:
        response.headers.get(
          'content-type'
        ) ?? '',

      url:
        url.href,

      json,

      bodySample:
        body.slice(
          0,
          1000
        ),
    };

  } finally {
    clearTimeout(timer);
  }
}

async function choosePageSize() {
  console.log('');
  console.log(
    '=== PAGE SIZE NEGOTIATION ==='
  );

  for (
    const size of PAGE_SIZES
  ) {
    console.log(
      `Testing size=${size}...`
    );

    const result =
      await requestPage(
        0,
        size
      );

    console.log(
      `  HTTP=${result.status}`
    );

    if (
      result.ok &&
      Array.isArray(
        result.json?.results
      )
    ) {
      console.log(
        `✅ Accepted page size: ${size}`
      );

      return {
        size,

        firstPage:
          result,
      };
    }

    if (
      result.status === 403
    ) {
      console.log(
        `  size=${size} rejected with 403; trying smaller page`
      );

      await sleep(
        DELAY_MS
      );

      continue;
    }

    console.log(
      `  Response sample: ${result.bodySample}`
    );

    throw new Error(
      `Unexpected Onisep response during page-size negotiation: HTTP ${result.status}`
    );
  }

  throw new Error(
    'Onisep rejected every conservative page size (100/50/25/10)'
  );
}

async function fetchPage(
  from,
  size
) {
  let attempt = 0;

  while (
    attempt <
    MAX_RETRIES
  ) {
    attempt++;

    const result =
      await requestPage(
        from,
        size
      );

    if (
      result.ok &&
      Array.isArray(
        result.json?.results
      )
    ) {
      return {
        total:
          Number(
            result.json.total ??
            0
          ),

        size:
          Number(
            result.json.size ??
            size
          ),

        from:
          Number(
            result.json.from ??
            from
          ),

        results:
          result.json.results,

        url:
          result.url,
      };
    }

    console.log(
      `  attempt=${attempt} HTTP=${result.status}`
    );

    if (
      result.status === 403
    ) {
      throw new Error(
        `Onisep returned 403 at from=${from}, size=${size}. Stop rather than bypass server policy.`
      );
    }

    if (
      attempt <
      MAX_RETRIES
    ) {
      await sleep(
        1000 * attempt
      );

      continue;
    }

    throw new Error(
      `Onisep request failed after ${MAX_RETRIES} attempts: HTTP ${result.status}`
    );
  }
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.37B FRANCE ONISEP COLLECTOR'
);
console.log(
  '======================================'
);

console.log(
  `Source: ${source.source_name}`
);

console.log(
  `Endpoint: ${API}`
);

console.log(
  'Human approved: true'
);

console.log(
  'Endpoint verified: true'
);

console.log(
  'Collection enabled: true'
);

/*
 * Determine a server-accepted bounded page size first.
 */
const negotiation =
  await choosePageSize();

const SIZE =
  negotiation.size;

const firstJson =
  negotiation.firstPage.json;

const all = [
  ...firstJson.results,
];

let expectedTotal =
  Number(
    firstJson.total ??
    0
  );

let page = 1;

let from =
  Number(
    firstJson.from ??
    0
  ) +
  firstJson.results.length;

console.log('');
console.log(
  '======================================'
);
console.log(
  ' COLLECTION'
);
console.log(
  '======================================'
);

console.log(
  `API total:  ${expectedTotal}`
);

console.log(
  `Page size:  ${SIZE}`
);

console.log(
  `Page 1: received=${firstJson.results.length} accumulated=${all.length}`
);

while (
  expectedTotal === 0 ||
  all.length <
    expectedTotal
) {
  page++;

  if (
    page >
    MAX_PAGES
  ) {
    throw new Error(
      'Safety stop: MAX_PAGES exceeded'
    );
  }

  await sleep(
    DELAY_MS
  );

  console.log(
    `Fetching page ${page} | from=${from} | size=${SIZE}`
  );

  const result =
    await fetchPage(
      from,
      SIZE
    );

  const received =
    result.results.length;

  if (
    expectedTotal === 0 &&
    result.total > 0
  ) {
    expectedTotal =
      result.total;
  }

  all.push(
    ...result.results
  );

  console.log(
    `  received=${received} accumulated=${all.length}`
  );

  if (
    received === 0
  ) {
    break;
  }

  from +=
    received;

  if (
    received <
    SIZE
  ) {
    break;
  }
}

const countMatches =
  expectedTotal === 0 ||
  all.length ===
    expectedTotal;

const output = {
  metadata: {
    version:
      'V5.37B',

    countryCode:
      'FR',

    country:
      'France',

    collected_at:
      new Date()
        .toISOString(),

    source_name:
      source.source_name,

    dataset_id:
      source.dataset_id,

    source_method:
      'OFFICIAL_API',

    source_license:
      source.licence_name ??
      'Open Data Commons Open Database License (ODbL)',

    attribution_required:
      true,

    api:
      API,

    page_size:
      SIZE,

    pages:
      page,

    api_total:
      expectedTotal,

    collected_records:
      all.length,

    complete:
      countMatches,
  },

  programmes:
    all,
};

fs.mkdirSync(
  path.dirname(
    OUTPUT
  ),
  {
    recursive:
      true,
  }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    output,
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' COLLECTION COMPLETE'
);
console.log(
  '======================================'
);

console.log(
  `Records:  ${all.length}`
);

console.log(
  `API total:${expectedTotal}`
);

console.log(
  `Pages:    ${page}`
);

console.log(
  `Page size:${SIZE}`
);

console.log(
  `Complete: ${countMatches}`
);

console.log(
  `Output:   ${OUTPUT}`
);

console.log('');

if (
  countMatches
) {
  console.log(
    '✅ FRANCE RAW COLLECTION COMPLETE'
  );
} else {
  console.log(
    '⚠️ FRANCE COLLECTION COUNT MISMATCH'
  );
}

console.log('');
console.log(
  '🔒 Official Onisep API only'
);
console.log(
  '🔒 No 403 bypass attempted'
);
console.log(
  '🔒 PL/IT/NL frozen'
);
console.log(
  '🔒 Supabase untouched'
);
console.log(
  '🔒 App.tsx untouched'
);
console.log(
  '🔒 Matching untouched'
);
