import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v5157-lithuania-targeted-programme-provider-resolution.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5157b-lithuania-unresolved-five-audit.json';

console.log('');
console.log('======================================');
console.log(' V5.157B LITHUANIA UNRESOLVED FIVE');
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

const resolvedStatuses =
  new Set([
    'TARGETED_PROGRAMME_MATCHED_KNOWN_PROVIDER',
    'TARGETED_PROGRAMME_PROVIDER_OUTSIDE_52',
    'TARGETED_PROGRAMME_MIXED_PROVIDER_SCOPE'
  ]);

const resolved =
  rows.filter(
    row =>
      resolvedStatuses.has(
        row.status
      )
  );

const unresolved =
  rows.filter(
    row =>
      !resolvedStatuses.has(
        row.status
      )
  );

console.log('');
console.log('=== COUNTS ===');

console.log(
  `Input rows:   ${rows.length}`
);

console.log(
  `Resolved:     ${resolved.length}`
);

console.log(
  `Unresolved:   ${unresolved.length}`
);

if (unresolved.length !== 5) {
  throw new Error(
    `Expected exactly 5 unresolved cases, got ${unresolved.length}`
  );
}

const statusCounts =
  new Map();

for (const row of unresolved) {
  statusCounts.set(
    row.status,
    (
      statusCounts.get(
        row.status
      ) ?? 0
    ) + 1
  );
}

console.log('');
console.log('=== UNRESOLVED STATUS DISTRIBUTION ===');

for (
  const [status, count]
  of [...statusCounts.entries()]
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(3)} | ${status}`
  );
}

console.log('');
console.log('=== UNRESOLVED DETAILS ===');

for (const row of unresolved) {
  console.log('');

  console.log(
    JSON.stringify(
      {
        nationalCode:
          row.nationalCode,

        programme:
          row.programme,

        programmeKey:
          row.programmeKey ??
          null,

        codePresent:
          row.codePresent ??
          null,

        displayedProviderTotal:
          row.displayedProviderTotal ??
          null,

        parsedProviders:
          row.parsedProviders ??
          [],

        knownProviderCount:
          row.knownProviderCount ??
          null,

        outsideProviderCount:
          row.outsideProviderCount ??
          null,

        providerSubsearchUrl:
          row.providerSubsearchUrl ??
          null,

        status:
          row.status,

        error:
          row.error ??
          null
      },
      null,
      2
    )
  );
}

/*
 * Classify why each unresolved case failed.
 */
const buckets = {
  noProviderRows: [],
  subsearchNeedsReview: [],
  subsearchFailure: [],
  programmeDetailFailure: [],
  codeMismatch: [],
  programmeKeyNotDeterministic: [],
  other: []
};

for (const row of unresolved) {
  switch (row.status) {
    case 'TARGETED_PROGRAMME_NO_PROVIDER_ROWS':
      buckets.noProviderRows.push(row);
      break;

    case 'PROVIDER_SUBSEARCH_NEEDS_REVIEW':
      buckets.subsearchNeedsReview.push(row);
      break;

    case 'PROVIDER_SUBSEARCH_FAILURE':
      buckets.subsearchFailure.push(row);
      break;

    case 'PROGRAMME_DETAIL_FAILURE':
      buckets.programmeDetailFailure.push(row);
      break;

    case 'PROGRAMME_DETAIL_CODE_MISMATCH':
      buckets.codeMismatch.push(row);
      break;

    case 'PROGRAMME_KEY_NOT_DETERMINISTIC':
      buckets.programmeKeyNotDeterministic.push(row);
      break;

    default:
      buckets.other.push(row);
      break;
  }
}

console.log('');
console.log('=== FAILURE BUCKETS ===');

for (
  const [name, items]
  of Object.entries(buckets)
) {
  console.log(
    `${String(items.length).padStart(3)} | ${name}`
  );
}

/*
 * Detect cases where subsearch returned a displayed total
 * but parser got zero providers.
 */
const parserSuspicion =
  unresolved.filter(
    row =>
      Number.isFinite(
        row.displayedProviderTotal
      ) &&
      row.displayedProviderTotal > 0 &&
      (
        row.parsedProviders?.length ??
        0
      ) === 0
  );

console.log('');
console.log('=== PARSER SUSPICION ===');

console.log(
  `Cases: ${parserSuspicion.length}`
);

for (const row of parserSuspicion) {
  console.log(
    `${row.nationalCode} | total=${row.displayedProviderTotal}`
  );
}

/*
 * Cases where provider subsearch itself appears empty.
 */
const genuinelyEmpty =
  unresolved.filter(
    row =>
      row.status ===
        'TARGETED_PROGRAMME_NO_PROVIDER_ROWS' &&
      (
        row.displayedProviderTotal === 0 ||
        row.displayedProviderTotal === null
      )
  );

console.log('');
console.log('=== POSSIBLY EMPTY PROVIDER SUBSEARCH ===');

console.log(
  `Cases: ${genuinelyEmpty.length}`
);

for (const row of genuinelyEmpty) {
  console.log(
    `${row.nationalCode} | ${
      row.programme ?? ''
    }`
  );
}

/*
 * Determine best next step.
 */
let nextStep =
  'MANUAL_REVIEW_REQUIRED';

if (
  parserSuspicion.length === unresolved.length
) {
  nextStep =
    'FIX_PROVIDER_SUBSEARCH_PARSER_OFFLINE';
} else if (
  buckets.noProviderRows.length ===
    unresolved.length
) {
  nextStep =
    'EMPTY_PROVIDER_SUBSEARCHES_NEED_POLICY_REVIEW';
} else if (
  buckets.subsearchNeedsReview.length > 0
) {
  nextStep =
    'SUBSEARCH_SIGNAL_AUDIT_REQUIRED';
} else if (
  buckets.subsearchFailure.length > 0 ||
  buckets.programmeDetailFailure.length > 0
) {
  nextStep =
    'TARGETED_RETRY_REQUIRED';
}

const report = {
  version:
    'V5.157B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  inputRows:
    rows.length,

  resolvedCount:
    resolved.length,

  unresolvedCount:
    unresolved.length,

  statusDistribution:
    Object.fromEntries(
      statusCounts
    ),

  unresolved,

  buckets:
    Object.fromEntries(
      Object.entries(
        buckets
      ).map(
        ([name, items]) => [
          name,
          items.map(
            x => x.nationalCode
          )
        ]
      )
    ),

  parserSuspicion:
    parserSuspicion.map(
      x => x.nationalCode
    ),

  possiblyEmpty:
    genuinelyEmpty.map(
      x => x.nationalCode
    ),

  nextStep,

  networkRequests:
    0,

  programmeDetails:
    0,

  providerSubsearches:
    0,

  normalization:
    false,

  automaticApproval:
    false,

  status:
    'LITHUANIA_FIVE_UNRESOLVED_CASES_CLASSIFIED'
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
console.log(' V5.157B RESULT');
console.log('======================================');

console.log(
  `Resolved from 11:   ${resolved.length}`
);

console.log(
  `Unresolved:         ${unresolved.length}`
);

console.log(
  `Parser suspicion:   ${parserSuspicion.length}`
);

console.log(
  `Possibly empty:     ${genuinelyEmpty.length}`
);

console.log(
  `Next step:          ${nextStep}`
);

console.log(
  `Status:             LITHUANIA_FIVE_UNRESOLVED_CASES_CLASSIFIED`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 FIVE UNRESOLVED CASES ONLY');
console.log('🔒 NO RETRIES');
console.log('🔒 NO PROGRAMME DETAILS');
console.log('🔒 NO PROVIDER SUBSEARCHES');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
