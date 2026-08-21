import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v530b-fr-exact-dataset.json';

const OUTPUT =
  'scripts/data/v5-compliance/v530c-safe-collection-state.json';

const data = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const sources =
  (data.sources ?? [])
    .map(row => {
      /*
       * France was incorrectly considered collection-ready
       * because the verifier detected programme terminology
       * in an HTML dataset page.
       *
       * OFFICIAL_API must point to a machine-readable API,
       * not to an HTML catalogue page.
       */
      if (row.countryCode === 'FR') {
        return {
          ...row,

          status:
            'EXACT_API_ENDPOINT_REQUIRED',

          endpoint_verified:
            false,

          exact_dataset_verified:
            false,

          collection_enabled:
            false,

          exact_endpoint:
            null,

          previous_html_candidate:
            row.exact_endpoint ?? null,

          correction_reason:
            'Previous endpoint was an HTML Onisep dataset page, not a verified machine-readable OFFICIAL_API endpoint.',
        };
      }

      /*
       * Netherlands remains unchanged.
       */
      return row;
    });

const enabled =
  sources.filter(
    row =>
      row.collection_enabled === true
  );

const unsafe =
  enabled.filter(row =>
    row.human_approved !== true ||
    row.endpoint_verified !== true ||
    row.exact_dataset_verified !== true
  );

if (unsafe.length) {
  throw new Error(
    'Unsafe collection state detected'
  );
}

const report = {
  version:
    'V5.30C',

  generated_at:
    new Date().toISOString(),

  correction: {
    france_html_false_positive_removed:
      true,

    france_approval_preserved:
      true,

    netherlands_ready_state_preserved:
      true,
  },

  summary: {
    sources:
      sources.length,

    collection_enabled:
      enabled.length,

    france_enabled:
      sources.find(
        row =>
          row.countryCode === 'FR'
      )?.collection_enabled === true,

    netherlands_enabled:
      sources.find(
        row =>
          row.countryCode === 'NL'
      )?.collection_enabled === true,
  },

  sources,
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
console.log(
  '======================================'
);
console.log(
  ' V5.30C SAFE COLLECTION STATE'
);
console.log(
  '======================================'
);

for (const row of sources) {
  console.log('');
  console.log(
    `${row.countryCode} | ${row.country}`
  );

  console.log(
    `  Approved: ${row.human_approved}`
  );

  console.log(
    `  Verified: ${row.endpoint_verified}`
  );

  console.log(
    `  Enabled:  ${row.collection_enabled}`
  );

  console.log(
    `  Status:   ${row.status}`
  );
}

console.log('');
console.log(
  `Collection-ready sources: ${enabled.length}`
);

console.log('');
console.log(
  '✅ FR approval preserved'
);
console.log(
  '✅ FR collection locked'
);
console.log(
  '✅ NL collection state preserved'
);
console.log(
  '🔒 No collection performed'
);
