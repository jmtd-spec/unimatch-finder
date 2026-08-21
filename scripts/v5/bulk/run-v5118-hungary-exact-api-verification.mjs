import fs from 'node:fs';

const PAGE =
  'https://www.felvi.hu/felveteli/szakkereso_a';

const OUTPUT =
  'scripts/data/v5-compliance/v5118-hungary-api-verification.json';

console.log('');
console.log('======================================');
console.log(' V5.118 HUNGARY EXACT API VERIFICATION');
console.log('======================================');

/*
 * Load page only to recover deployed endpoint.
 */
const pageResponse = await fetch(PAGE, {
  redirect: 'follow',
  headers: {
    'User-Agent': 'UniMatch-V5.118/1.0',
    Accept: 'text/html,application/xhtml+xml'
  }
});

const html = await pageResponse.text();

if (!pageResponse.ok) {
  throw new Error(
    `Felvi page HTTP ${pageResponse.status}`
  );
}

const m =
  html.match(
    /["']?keresesUrl["']?\s*:\s*["']([^"']+)["']/i
  );

if (!m?.[1]) {
  throw new Error('keresesUrl not found');
}

const endpoint =
  new URL(
    m[1],
    pageResponse.url
  ).href;

/*
 * Exact model observed in deployed bundle.
 *
 * We deliberately verify page 2 instead of page 1:
 * - still bounded
 * - confirms pagination actually works
 * - avoids merely repeating V5.117
 */
const requestBody = {
  kepzesiSzintek: [],
  szakNev: null,
  intezmenyId: null,
  karId: null,
  munkarendek: [],
  finanszirozasok: [],
  telephelyek: [],
  nyelvek: [],
  kepzesiTeruletek: [],
  erettsegiKovetelmenyek: [],
  pageNumber: 2
};

console.log(`Endpoint: ${endpoint}`);
console.log('');
console.log('=== REQUEST ===');
console.log(
  JSON.stringify(
    requestBody,
    null,
    2
  )
);

const response = await fetch(
  endpoint,
  {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'User-Agent': 'UniMatch-V5.118/1.0',
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Referer: pageResponse.url
    },
    body: JSON.stringify(
      requestBody
    )
  }
);

const text =
  await response.text();

console.log('');
console.log('=== RESPONSE ===');
console.log(`HTTP: ${response.status}`);
console.log(
  `Type: ${response.headers.get('content-type') ?? '?'}`
);
console.log(
  `Bytes: ${Buffer.byteLength(text)}`
);

let json;

try {
  json =
    JSON.parse(text);
} catch {
  throw new Error(
    'Response was not valid JSON'
  );
}

const data =
  json?.data;

const rows =
  Array.isArray(data?.talalatok)
    ? data.talalatok
    : [];

console.log('');
console.log('=== DATASET ===');
console.log(
  `Envelope code:      ${json?.code ?? 'ABSENT'}`
);
console.log(
  `Status:             ${json?.status ?? 'ABSENT'}`
);
console.log(
  `Total count:        ${data?.totalCount ?? 'ABSENT'}`
);
console.log(
  `Current page:       ${data?.currentPageNumber ?? 'ABSENT'}`
);
console.log(
  `Number of pages:    ${data?.numberOfPages ?? 'ABSENT'}`
);
console.log(
  `Rows:               ${rows.length}`
);

const expectedFields = [
  'intezmeny',
  'kar',
  'fftMegjelenitoLink',
  'szak',
  'telephely',
  'nyelv',
  'kepzesiSzint',
  'munkarend',
  'finanszirozas',
  'minpont',
  'osszehasonlitoLink'
];

console.log('');
console.log('=== FIELD COVERAGE ===');

const coverage = {};

for (
  const field
  of expectedFields
) {
  const present =
    rows.filter(
      row =>
        row &&
        Object.prototype.hasOwnProperty.call(
          row,
          field
        ) &&
        row[field] !== null &&
        row[field] !== ''
    ).length;

  coverage[field] =
    present;

  console.log(
    `${field.padEnd(24)} ${present}/${rows.length}`
  );
}

console.log('');
console.log('=== FIRST ROWS ===');

for (
  const row
  of rows.slice(0, 8)
) {
  console.log('');
  console.log(
    JSON.stringify(
      row,
      null,
      2
    )
  );
}

/*
 * Identity candidates.
 */
function clean(v) {
  return String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

const detailLinks =
  rows
    .map(
      row =>
        clean(
          row.fftMegjelenitoLink
        )
    )
    .filter(Boolean);

const comparisonLinks =
  rows
    .map(
      row =>
        clean(
          row.osszehasonlitoLink
        )
    )
    .filter(Boolean);

const compositeIdentities =
  rows.map(
    row =>
      [
        clean(row.intezmeny),
        clean(row.kar),
        clean(row.szak),
        clean(row.telephely),
        clean(row.nyelv),
        clean(row.kepzesiSzint),
        clean(row.munkarend),
        clean(row.finanszirozas)
      ].join('|')
  );

console.log('');
console.log('=== IDENTITY AUDIT ===');

console.log(
  `Detail links present:  ${detailLinks.length}/${rows.length}`
);

console.log(
  `Unique detail links:   ${new Set(detailLinks).size}`
);

console.log(
  `Compare links present: ${comparisonLinks.length}/${rows.length}`
);

console.log(
  `Unique compare links:  ${new Set(comparisonLinks).size}`
);

console.log(
  `Unique composites:     ${new Set(compositeIdentities).size}/${rows.length}`
);

/*
 * Try to extract numeric/string identifiers from detail URLs.
 */
const detailIdSamples = [];

for (
  const link
  of detailLinks
) {
  const matches = [
    ...link.matchAll(
      /(?:id|kepzes|meghirdetes|fft|azon|kod)[=/]([A-Za-z0-9_-]+)/gi
    )
  ];

  for (
    const match
    of matches
  ) {
    detailIdSamples.push({
      link,
      token: match[1]
    });
  }

  if (
    detailIdSamples.length >= 20
  ) {
    break;
  }
}

console.log('');
console.log('=== DETAIL LINK ID SIGNALS ===');

if (!detailIdSamples.length) {
  console.log('NONE');
} else {
  for (
    const row
    of detailIdSamples.slice(0, 20)
  ) {
    console.log(
      `${row.token} | ${row.link}`
    );
  }
}

const pass =
  response.ok &&
  json?.code === 200 &&
  data?.totalCount === 12058 &&
  data?.currentPageNumber === 2 &&
  data?.numberOfPages === 402 &&
  rows.length === 30 &&
  expectedFields.every(
    field =>
      rows.every(
        row =>
          Object.prototype.hasOwnProperty.call(
            row,
            field
          )
      )
  );

const report = {
  version:
    'V5.118',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HU',

  country:
    'Hungary',

  source:
    'Felvi Szakkereso 2026',

  exact_endpoint:
    endpoint,

  collection_method:
    'OFFICIAL_JSON_API',

  verified_page:
    2,

  total_records:
    data?.totalCount ?? null,

  number_of_pages:
    data?.numberOfPages ?? null,

  page_size:
    rows.length,

  field_coverage:
    coverage,

  identity_audit: {
    detail_links_present:
      detailLinks.length,

    unique_detail_links:
      new Set(detailLinks).size,

    comparison_links_present:
      comparisonLinks.length,

    unique_comparison_links:
      new Set(comparisonLinks).size,

    unique_composites:
      new Set(
        compositeIdentities
      ).size
  },

  endpoint_verified:
    response.ok &&
    json?.code === 200,

  dataset_verified:
    pass,

  programme_collection:
    false,

  pagination_collection:
    false,

  automatic_approval:
    false,

  status:
    pass
      ? 'EXACT_OFFICIAL_API_VERIFIED'
      : 'API_VERIFICATION_NEEDS_REVIEW'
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
console.log(' V5.118 RESULT');
console.log('======================================');

console.log(
  `Endpoint verified: ${report.endpoint_verified}`
);

console.log(
  `Dataset verified:  ${report.dataset_verified}`
);

console.log(
  `Total records:     ${report.total_records}`
);

console.log(
  `Pages:             ${report.number_of_pages}`
);

console.log(
  `Page size:         ${report.page_size}`
);

console.log(
  `Status:            ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 VERIFICATION ONLY');
console.log('🔒 ONE PAGE-2 API POST ONLY');
console.log('🔒 NO BULK COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
