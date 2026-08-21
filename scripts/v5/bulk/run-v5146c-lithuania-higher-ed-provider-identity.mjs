import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v5146b-lithuania-higher-ed-provider-scope.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5146c-lithuania-higher-ed-provider-identity.json';

console.log('');
console.log('======================================');
console.log(' V5.146C LITHUANIA HIGHER-ED IDENTITY');
console.log('======================================');

const data =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const rows =
  data?.higherEducation?.sample ?? [];

console.log('');
console.log('=== INPUT ===');
console.log(
  `Higher-ed sample rows: ${rows.length}`
);

function clean(v = '') {
  return String(v)
    .replace(/\s+/g, ' ')
    .trim();
}

function norm(v = '') {
  return clean(v)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[„“”"'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const enriched =
  rows.map(
    (row, i) => ({
      index: i + 1,

      legalEntityCode:
        clean(
          row['Code of legal entity'] ??
          row.legalEntityCode
        ),

      title:
        clean(
          row.Title ??
          row.title
        ),

      address:
        clean(
          row.Address ??
          row.address
        ),

      municipality:
        clean(
          row.Municipality ??
          row.municipality
        ),

      group:
        clean(
          row.Group ??
          row.group
        ),

      mainType:
        clean(
          row['Main type'] ??
          row.mainType
        )
    })
  );

const withCode =
  enriched.filter(
    x => x.legalEntityCode
  );

const withoutCode =
  enriched.filter(
    x => !x.legalEntityCode
  );

console.log('');
console.log('=== CODE COVERAGE ===');

console.log(
  `With legal code:    ${withCode.length}`
);

console.log(
  `Without legal code: ${withoutCode.length}`
);

/*
 * Composite identity audit for missing-code rows.
 */
function identityStats(list, fn) {
  const map =
    new Map();

  for (const item of list) {
    const key =
      fn(item);

    if (!map.has(key)) {
      map.set(
        key,
        []
      );
    }

    map.get(key).push(
      item
    );
  }

  const duplicates =
    [...map.entries()]
      .filter(
        ([key, items]) =>
          key &&
          items.length > 1
      );

  return {
    unique:
      map.size,

    duplicateGroups:
      duplicates.length,

    duplicates
  };
}

const titleStats =
  identityStats(
    withoutCode,
    x => norm(x.title)
  );

const titleAddressStats =
  identityStats(
    withoutCode,
    x =>
      `${norm(x.title)}|${norm(x.address)}`
  );

const titleMunicipalityStats =
  identityStats(
    withoutCode,
    x =>
      `${norm(x.title)}|${norm(x.municipality)}`
  );

console.log('');
console.log('=== MISSING-CODE IDENTITY ===');

console.log(
  `Title unique keys:             ${titleStats.unique}`
);

console.log(
  `Title duplicate groups:        ${titleStats.duplicateGroups}`
);

console.log(
  `Title+address unique keys:     ${titleAddressStats.unique}`
);

console.log(
  `Title+address duplicate groups:${titleAddressStats.duplicateGroups}`
);

console.log(
  `Title+municipality dup groups: ${titleMunicipalityStats.duplicateGroups}`
);

/*
 * Print every missing-code candidate.
 */
console.log('');
console.log('=== MISSING LEGAL CODE PROVIDERS ===');

for (const item of withoutCode) {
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
 * Potential higher-ed semantic false positives.
 *
 * We do not reject automatically.
 */
const strongHigherEd =
  enriched.filter(
    x =>
      /higher education|university|college|academy/i
        .test(
          `${x.group} ${x.mainType}`
        )
  );

const weakByClassification =
  enriched.filter(
    x =>
      !/higher education|university|college|academy/i
        .test(
          `${x.group} ${x.mainType}`
        )
  );

console.log('');
console.log('=== CLASSIFICATION CONFIDENCE ===');

console.log(
  `Strong classification signal: ${strongHigherEd.length}`
);

console.log(
  `Weak classification signal:   ${weakByClassification.length}`
);

if (weakByClassification.length) {
  console.log('');
  console.log('--- WEAK SIGNAL ROWS ---');

  for (
    const item
    of weakByClassification
  ) {
    console.log(
      JSON.stringify(item)
    );
  }
}

/*
 * Duplicate/near-duplicate title check across all higher-ed rows.
 */
const byNormTitle =
  new Map();

for (const item of enriched) {
  const key =
    norm(item.title);

  if (!byNormTitle.has(key)) {
    byNormTitle.set(
      key,
      []
    );
  }

  byNormTitle.get(key).push(
    item
  );
}

const repeatedTitles =
  [...byNormTitle.entries()]
    .filter(
      ([key, items]) =>
        key &&
        items.length > 1
    );

console.log('');
console.log('=== REPEATED NORMALIZED TITLES ===');

console.log(
  `Groups: ${repeatedTitles.length}`
);

for (
  const [key, items]
  of repeatedTitles
) {
  console.log('');
  console.log(
    `TITLE KEY: ${key}`
  );

  for (
    const item
    of items
  ) {
    console.log(
      JSON.stringify(item)
    );
  }
}

/*
 * Viability decision.
 *
 * A missing legal code is acceptable for enrichment staging
 * only if title+address identity is unique.
 */
const missingCodeResolvable =
  withoutCode.length > 0 &&
  titleAddressStats.duplicateGroups === 0;

const allRowsHaveStableIdentity =
  withCode.length +
  (
    missingCodeResolvable
      ? withoutCode.length
      : 0
  ) === enriched.length;

let status =
  'HIGHER_ED_PROVIDER_IDENTITY_NEEDS_REVIEW';

if (
  allRowsHaveStableIdentity &&
  withoutCode.length === 0
) {
  status =
    'HIGHER_ED_PROVIDER_IDENTITY_COMPLETE';
} else if (
  allRowsHaveStableIdentity
) {
  status =
    'HIGHER_ED_PROVIDER_IDENTITY_STABLE_WITH_FALLBACK';
}

const report = {
  version:
    'V5.146C',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  rows:
    enriched.length,

  legalCode: {
    present:
      withCode.length,

    missing:
      withoutCode.length
  },

  fallbackIdentity: {
    titleDuplicates:
      titleStats.duplicateGroups,

    titleAddressDuplicates:
      titleAddressStats.duplicateGroups,

    titleMunicipalityDuplicates:
      titleMunicipalityStats.duplicateGroups,

    missingCodeResolvable
  },

  classification: {
    strong:
      strongHigherEd.length,

    weak:
      weakByClassification.length
  },

  repeatedNormalizedTitles:
    repeatedTitles.length,

  allRowsHaveStableIdentity,

  networkRequests:
    0,

  providerCollection:
    false,

  programmeCollection:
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
console.log(' V5.146C RESULT');
console.log('======================================');

console.log(
  `Higher-ed rows:           ${enriched.length}`
);

console.log(
  `Legal codes present:      ${withCode.length}`
);

console.log(
  `Legal codes missing:      ${withoutCode.length}`
);

console.log(
  `Title+address duplicates: ${titleAddressStats.duplicateGroups}`
);

console.log(
  `Fallback identity stable: ${missingCodeResolvable}`
);

console.log(
  `Stable identities total:  ${allRowsHaveStableIdentity}`
);

console.log(
  `Status:                   ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 IDENTITY AUDIT ONLY');
console.log('🔒 NO PROVIDER DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME REQUESTS');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
