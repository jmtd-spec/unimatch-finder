import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v5150-lithuania-provider-browser-probe.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5150b-lithuania-provider-exact-title-audit.json';

const TARGET =
  'Kaunas University of Technology';

const EXPECTED_KEY =
  '88603090113';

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

console.log('');
console.log('======================================');
console.log(' V5.150B PROVIDER EXACT TITLE AUDIT');
console.log('======================================');

const state =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const links =
  state.providerLinks ?? [];

console.log('');
console.log('=== INPUT ===');

console.log(
  `Provider links: ${links.length}`
);

console.log(
  `Target:         ${TARGET}`
);

const targetNorm =
  norm(TARGET);

const audited =
  links.map(
    item => {
      let key = null;

      try {
        key =
          new URL(
            item.href
          ).searchParams.get(
            'key'
          );
      } catch {}

      const text =
        clean(
          item.text
        );

      return {
        text,
        href:
          item.href,

        key,

        normalized:
          norm(text),

        exact:
          norm(text) ===
          targetNorm,

        contains:
          norm(text).includes(
            targetNorm
          )
      };
    }
  );

console.log('');
console.log('=== ALL PROVIDER RESULTS ===');

for (
  const item
  of audited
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

const exact =
  audited.filter(
    x => x.exact
  );

const contains =
  audited.filter(
    x => x.contains
  );

console.log('');
console.log('=== EXACT NORMALIZED TITLE ===');

console.log(
  `Count: ${exact.length}`
);

for (
  const item
  of exact
) {
  console.log('');
  console.log(
    `${item.key} | ${item.text}`
  );
}

console.log('');
console.log('=== CONTAINS TARGET ===');

console.log(
  `Count: ${contains.length}`
);

for (
  const item
  of contains
) {
  console.log(
    `${item.key} | ${item.text}`
  );
}

const exactKeys =
  [
    ...new Set(
      exact
        .map(
          x => x.key
        )
        .filter(Boolean)
    )
  ];

const expectedPresent =
  exactKeys.includes(
    EXPECTED_KEY
  );

const deterministic =
  exact.length === 1 &&
  exactKeys.length === 1 &&
  expectedPresent;

let status =
  'PROVIDER_TITLE_IDENTITY_NEEDS_REVIEW';

if (
  deterministic
) {
  status =
    'PROVIDER_EXACT_TITLE_KEY_DETERMINISTIC';
} else if (
  exact.length === 1 &&
  exactKeys.length === 1
) {
  status =
    'PROVIDER_EXACT_TITLE_SINGLE_KEY_UNEXPECTED';
} else if (
  exact.length > 1
) {
  status =
    'PROVIDER_EXACT_TITLE_AMBIGUOUS';
} else if (
  exact.length === 0
) {
  status =
    'PROVIDER_EXACT_TITLE_NOT_FOUND';
}

const report = {
  version:
    'V5.150B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  target:
    TARGET,

  expectedKey:
    EXPECTED_KEY,

  inputProviderLinks:
    links.length,

  audited,

  exactMatches:
    exact,

  exactKeys,

  expectedPresent,

  deterministic,

  networkRequests:
    0,

  browserRequests:
    0,

  searches:
    0,

  providerDetails:
    0,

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
console.log(' V5.150B RESULT');
console.log('======================================');

console.log(
  `Input links:       ${links.length}`
);

console.log(
  `Contains matches:  ${contains.length}`
);

console.log(
  `Exact matches:     ${exact.length}`
);

console.log(
  `Exact keys:        ${JSON.stringify(exactKeys)}`
);

console.log(
  `Expected key:      ${expectedPresent}`
);

console.log(
  `Deterministic:     ${deterministic}`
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
console.log('🔒 ZERO BROWSER SEARCHES');
console.log('🔒 DISAMBIGUATION ONLY');
console.log('🔒 NO COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
