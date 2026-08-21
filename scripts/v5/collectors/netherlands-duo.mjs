import fs from 'node:fs';
import path from 'node:path';

const STATE =
  'scripts/data/v5-compliance/v530c-safe-collection-state.json';

const OUTPUT =
  'scripts/data/v5-raw/netherlands/duo-ho-opleidingen.json';

const state = JSON.parse(
  fs.readFileSync(
    STATE,
    'utf8'
  )
);

const source =
  (state.sources ?? [])
    .find(
      row =>
        row.countryCode === 'NL'
    );

if (!source) {
  throw new Error(
    'Netherlands source missing'
  );
}

if (
  source.human_approved !== true
) {
  throw new Error(
    'Netherlands source not human-approved'
  );
}

if (
  source.collection_enabled !== true
) {
  throw new Error(
    'Netherlands collection is not enabled'
  );
}

if (
  source.collection_method !==
  'OFFICIAL_API'
) {
  throw new Error(
    'Expected OFFICIAL_API'
  );
}

const verificationUrl =
  source.verification_url ??
  source.exact_endpoint;

if (!verificationUrl) {
  throw new Error(
    'Verified DUO endpoint missing'
  );
}

const url =
  new URL(
    verificationUrl
  );

/*
 * Remove bounded V5.30 verification parameters.
 */
url.searchParams.delete(
  'limit'
);

url.searchParams.delete(
  'offset'
);

const API =
  url.href;

const LIMIT =
  1000;

const DELAY_MS =
  200;

const TIMEOUT_MS =
  30000;

function sleep(ms) {
  return new Promise(
    resolve =>
      setTimeout(
        resolve,
        ms
      )
  );
}

async function fetchPage(
  offset
) {
  const endpoint =
    new URL(API);

  endpoint.searchParams.set(
    'limit',
    String(LIMIT)
  );

  endpoint.searchParams.set(
    'offset',
    String(offset)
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
        endpoint.href,
        {
          redirect:
            'follow',

          headers: {
            'User-Agent':
              'UniMatch-DUO-approved-collector/1.0',

            Accept:
              'application/json',
          },

          signal:
            controller.signal,
        }
      );

    if (!response.ok) {
      throw new Error(
        `DUO HTTP ${response.status} ${response.statusText}`
      );
    }

    const json =
      await response.json();

    if (
      json?.success !== true
    ) {
      throw new Error(
        'DUO API returned success=false'
      );
    }

    const records =
      json?.result?.records;

    if (
      !Array.isArray(
        records
      )
    ) {
      throw new Error(
        'DUO records missing'
      );
    }

    return {
      records,

      total:
        Number(
          json?.result?.total ??
          0
        ),

      fields:
        json?.result?.fields ??
        [],

      url:
        endpoint.href,
    };

  } finally {
    clearTimeout(
      timer
    );
  }
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.31 NETHERLANDS DUO COLLECTOR'
);
console.log(
  '======================================'
);

console.log(
  `Source: ${source.source_name}`
);

console.log(
  `Method: ${source.collection_method}`
);

console.log(
  `Human approved: ${source.human_approved}`
);

console.log(
  `Collection enabled: ${source.collection_enabled}`
);

console.log('');
console.log(
  'Guard: APPROVED STATE'
);

const all = [];

let offset = 0;
let page = 0;
let expectedTotal =
  null;

let fields =
  [];

while (true) {
  page++;

  console.log(
    `Fetching page ${page} | offset=${offset}`
  );

  const result =
    await fetchPage(
      offset
    );

  if (
    page === 1
  ) {
    expectedTotal =
      result.total;

    fields =
      result.fields;

    console.log(
      `API total: ${expectedTotal}`
    );
  }

  const received =
    result.records.length;

  all.push(
    ...result.records
  );

  console.log(
    `  received=${received} accumulated=${all.length}`
  );

  if (
    received === 0
  ) {
    break;
  }

  offset +=
    received;

  if (
    expectedTotal > 0 &&
    all.length >=
      expectedTotal
  ) {
    break;
  }

  if (
    received < LIMIT
  ) {
    break;
  }

  await sleep(
    DELAY_MS
  );
}

if (
  expectedTotal > 0 &&
  all.length !==
    expectedTotal
) {
  console.log('');
  console.log(
    `⚠️ API total=${expectedTotal}, collected=${all.length}`
  );
}

const output = {
  metadata: {
    version:
      'V5.31',

    countryCode:
      'NL',

    country:
      'Netherlands',

    collected_at:
      new Date()
        .toISOString(),

    source_name:
      source.source_name,

    source_method:
      source.collection_method,

    source_license:
      source.licence_name,

    attribution_required:
      source.attribution_required ===
      true,

    approved_scope:
      source.approved_scope ??
      source.exact_scope,

    api:
      API,

    pages:
      page,

    api_total:
      expectedTotal,

    collected_records:
      all.length,

    fields,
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
  `Records: ${all.length}`
);

console.log(
  `Pages:   ${page}`
);

console.log(
  `Output:  ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 Official DUO API only'
);
console.log(
  '🔒 France NOT collected'
);
console.log(
  '🔒 PL/IT frozen'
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
