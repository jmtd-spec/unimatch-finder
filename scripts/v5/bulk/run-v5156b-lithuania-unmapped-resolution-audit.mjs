import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v5156-lithuania-unmapped-provider-resolution.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5156b-lithuania-unmapped-resolution-audit.json';

console.log('');
console.log('======================================');
console.log(' V5.156B LITHUANIA UNMAPPED AUDIT');
console.log('======================================');

const state =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const rows =
  state.results ?? [];

if (rows.length !== 11) {
  throw new Error(
    `Expected 11 result rows, got ${rows.length}`
  );
}

const byStatus =
  new Map();

for (const row of rows) {
  const status =
    row.status ?? 'UNKNOWN';

  if (!byStatus.has(status)) {
    byStatus.set(
      status,
      []
    );
  }

  byStatus.get(status).push(
    row
  );
}

console.log('');
console.log('=== STATUS DISTRIBUTION ===');

for (
  const [status, items]
  of [...byStatus.entries()]
    .sort(
      (a, b) =>
        b[1].length -
        a[1].length
    )
) {
  console.log(
    `${String(items.length).padStart(3)} | ${status}`
  );
}

console.log('');
console.log('=== ALL 11 CODES ===');

for (const row of rows) {
  console.log('');

  console.log(
    `${row.nationalCode} | ${row.status}`
  );

  console.log(
    `Programme: ${
      row.programme?.programme ??
      '(unknown)'
    }`
  );

  console.log(
    `Visible rows: ${
      row.visibleRows?.length ?? 0
    }`
  );

  console.log(
    `Programme links: ${
      row.programmeLinks?.length ?? 0
    }`
  );

  console.log(
    `Provider keys: ${
      JSON.stringify(
        row.providerKeys ?? []
      )
    }`
  );

  console.log(
    `Known provider matches: ${
      JSON.stringify(
        row.knownProviderKeyMatches ?? []
      )
    }`
  );

  console.log(
    `Outside provider keys: ${
      JSON.stringify(
        row.outsideProviderKeys ?? []
      )
    }`
  );

  console.log(
    `Known title matches: ${
      JSON.stringify(
        row.knownProviderTitleMatches ?? []
      )
    }`
  );
}

/*
 * Classification into next-action buckets.
 */
const explainedKnown =
  rows.filter(
    row =>
      row.status ===
      'MATCHED_KNOWN_PROVIDER'
  );

const explainedOutside =
  rows.filter(
    row =>
      row.status ===
      'PROVIDER_OUTSIDE_52'
  );

const titleOnly =
  rows.filter(
    row =>
      row.status ===
      'KNOWN_PROVIDER_TITLE_SIGNAL_ONLY'
  );

const ambiguous =
  rows.filter(
    row =>
      row.status ===
      'AMBIGUOUS_PROVIDER_SIGNALS'
  );

const noSignal =
  rows.filter(
    row =>
      row.status ===
      'NO_PROVIDER_SIGNAL'
  );

const noRows =
  rows.filter(
    row =>
      row.status ===
      'NO_RESULT_ROWS'
  );

const technicalFailures =
  rows.filter(
    row =>
      [
        'LISTING_HTTP_FAILURE',
        'CODE_INPUT_NOT_FOUND',
        'SEARCH_CONTROL_NOT_FOUND'
      ].includes(
        row.status
      )
  );

console.log('');
console.log('=== NEXT-ACTION BUCKETS ===');

console.log(
  `Matched known provider:      ${explainedKnown.length}`
);

console.log(
  `Provider outside 52:         ${explainedOutside.length}`
);

console.log(
  `Known title signal only:     ${titleOnly.length}`
);

console.log(
  `Ambiguous provider signals:  ${ambiguous.length}`
);

console.log(
  `No provider signal:          ${noSignal.length}`
);

console.log(
  `No result rows:              ${noRows.length}`
);

console.log(
  `Technical failures:          ${technicalFailures.length}`
);

function printBucket(
  title,
  items
) {
  console.log('');
  console.log(
    `=== ${title} ===`
  );

  if (!items.length) {
    console.log('NONE');
    return;
  }

  for (const row of items) {
    console.log('');
    console.log(
      JSON.stringify(
        {
          nationalCode:
            row.nationalCode,

          programme:
            row.programme
              ?.programme ??
            null,

          providerKeys:
            row.providerKeys ??
            [],

          knownProviderKeyMatches:
            row.knownProviderKeyMatches ??
            [],

          outsideProviderKeys:
            row.outsideProviderKeys ??
            [],

          knownProviderTitleMatches:
            row.knownProviderTitleMatches ??
            [],

          visibleRows:
            row.visibleRows ??
            [],

          programmeLinks:
            row.programmeLinks ??
            [],

          status:
            row.status
        },
        null,
        2
      )
    );
  }
}

printBucket(
  'MATCHED KNOWN PROVIDERS',
  explainedKnown
);

printBucket(
  'OUTSIDE-52 PROVIDERS',
  explainedOutside
);

printBucket(
  'TITLE-ONLY SIGNALS',
  titleOnly
);

printBucket(
  'AMBIGUOUS CASES',
  ambiguous
);

printBucket(
  'NO PROVIDER SIGNAL',
  noSignal
);

printBucket(
  'NO RESULT ROWS',
  noRows
);

printBucket(
  'TECHNICAL FAILURES',
  technicalFailures
);

/*
 * Determine whether another network step is justified.
 */
const fullyClassified =
  (
    explainedKnown.length +
    explainedOutside.length
  ) === 11;

const needsTargetedDetail =
  (
    titleOnly.length +
    ambiguous.length +
    noSignal.length
  ) > 0;

const needsNoResultReview =
  noRows.length > 0;

let status =
  'LITHUANIA_11_UNMAPPED_NEED_TARGETED_REVIEW';

if (fullyClassified) {
  status =
    'LITHUANIA_11_UNMAPPED_PROVIDER_SCOPE_EXPLAINED';
} else if (
  technicalFailures.length > 0
) {
  status =
    'LITHUANIA_11_UNMAPPED_TECHNICAL_FAILURES_PRESENT';
} else if (
  needsTargetedDetail
) {
  status =
    'LITHUANIA_11_UNMAPPED_TARGETED_DETAIL_NEEDED';
} else if (
  needsNoResultReview
) {
  status =
    'LITHUANIA_11_UNMAPPED_NO_RESULT_REVIEW_NEEDED';
}

const report = {
  version:
    'V5.156B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  scope:
    11,

  statusDistribution:
    Object.fromEntries(
      [...byStatus.entries()]
        .map(
          ([status, items]) => [
            status,
            items.length
          ]
        )
    ),

  buckets: {
    matchedKnownProvider:
      explainedKnown.map(
        x => x.nationalCode
      ),

    providerOutside52:
      explainedOutside.map(
        x => x.nationalCode
      ),

    knownTitleSignalOnly:
      titleOnly.map(
        x => x.nationalCode
      ),

    ambiguousProviderSignals:
      ambiguous.map(
        x => x.nationalCode
      ),

    noProviderSignal:
      noSignal.map(
        x => x.nationalCode
      ),

    noResultRows:
      noRows.map(
        x => x.nationalCode
      ),

    technicalFailures:
      technicalFailures.map(
        x => x.nationalCode
      )
  },

  fullyClassified,

  needsTargetedDetail,

  needsNoResultReview,

  networkRequests:
    0,

  programmeDetails:
    0,

  providerDetails:
    0,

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
console.log(' V5.156B RESULT');
console.log('======================================');

console.log(
  `Scope:                11`
);

console.log(
  `Fully classified:     ${fullyClassified}`
);

console.log(
  `Needs targeted detail:${needsTargetedDetail}`
);

console.log(
  `Needs no-result review:${needsNoResultReview}`
);

console.log(
  `Technical failures:   ${technicalFailures.length}`
);

console.log(
  `Status:               ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 V5.156 RESULTS ONLY');
console.log('🔒 NO PROGRAMME DETAILS');
console.log('🔒 NO PROVIDER DETAILS');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
