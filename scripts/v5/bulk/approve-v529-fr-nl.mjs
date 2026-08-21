/**
 * UniMatch V5.29
 * EXPLICIT HUMAN APPROVAL — FR + NL
 *
 * This script approves ONLY the exact scopes already staged
 * in V5.28.
 *
 * IMPORTANT:
 * - Approval != programme collection
 * - collection_enabled remains false
 * - no network request
 * - no Supabase
 * - no App.tsx
 * - no matching changes
 *
 * Running this script with:
 *
 *   UNIMATCH_APPROVE_FR_NL=YES
 *
 * constitutes the explicit human approval action.
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v528-approval-registry.json';

const OUTPUT =
  'scripts/data/v5-compliance/v529-approved-sources.json';

const REQUIRED_CONFIRMATION =
  'YES';

if (
  process.env.UNIMATCH_APPROVE_FR_NL !==
  REQUIRED_CONFIRMATION
) {
  console.log('');
  console.log(
    '======================================'
  );
  console.log(
    ' V5.29 HUMAN APPROVAL REQUIRED'
  );
  console.log(
    '======================================'
  );

  console.log('');
  console.log(
    'No source has been approved.'
  );

  console.log('');
  console.log(
    'To explicitly approve the exact FR/NL scopes:'
  );

  console.log('');
  console.log(
    'UNIMATCH_APPROVE_FR_NL=YES node scripts/v5/bulk/approve-v529-fr-nl.mjs'
  );

  console.log('');
  console.log(
    '🔒 No modification performed'
  );

  process.exit(0);
}

const data = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const rows =
  data.sources ?? [];

const APPROVED_CODES =
  new Set([
    'FR',
    'NL',
  ]);

const allowedScopes = {
  FR:
    'Onisep open-data higher-education programme/action datasets only',

  NL:
    'DUO HO Opleidingsoverzicht official dataset/API only',
};

const output =
  rows.map(row => {
    if (
      !APPROVED_CODES.has(
        row.countryCode
      )
    ) {
      return {
        ...row,

        /*
         * Everything else remains locked.
         */
        human_approved:
          false,

        collection_enabled:
          false,
      };
    }

    if (
      row.review_result !==
      'READY_FOR_HUMAN_APPROVAL'
    ) {
      throw new Error(
        `${row.countryCode} is not READY_FOR_HUMAN_APPROVAL`
      );
    }

    if (
      row.compliance_status !==
      'PROVISIONAL_ALLOWED'
    ) {
      throw new Error(
        `${row.countryCode} is not PROVISIONAL_ALLOWED`
      );
    }

    if (
      row.exact_scope !==
      allowedScopes[row.countryCode]
    ) {
      throw new Error(
        `${row.countryCode} approval scope mismatch`
      );
    }

    if (
      row.collection_method !==
      'OFFICIAL_API'
    ) {
      throw new Error(
        `${row.countryCode} expected OFFICIAL_API`
      );
    }

    if (
      !row.licence_name
    ) {
      throw new Error(
        `${row.countryCode} licence missing`
      );
    }

    return {
      ...row,

      review_result:
        'HUMAN_APPROVED',

      human_approved:
        true,

      approval_scope_confirmed:
        true,

      approved_at:
        new Date()
          .toISOString(),

      approval_basis:
        'Explicit execution of UniMatch V5.29 approval command.',

      /*
       * CRITICAL:
       *
       * Collection remains disabled until the exact
       * programme endpoint / query is verified.
       */
      collection_enabled:
        false,

      programme_collection_performed:
        false,
    };
  });

const approved =
  output.filter(
    row =>
      row.human_approved === true
  );

const enabled =
  output.filter(
    row =>
      row.collection_enabled === true
  );

if (
  approved.length !== 2
) {
  throw new Error(
    `Expected exactly 2 approved sources, got ${approved.length}`
  );
}

if (
  enabled.length !== 0
) {
  throw new Error(
    'Collection must remain disabled at V5.29'
  );
}

const report = {
  version:
    'V5.29',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    explicit_human_approval:
      true,

    exact_scope_only:
      true,

    collection_enabled:
      false,

    programme_collection:
      false,
  },

  summary: {
    sources:
      output.length,

    human_approved:
      approved.length,

    collection_enabled:
      enabled.length,

    still_review_required:
      output.filter(
        row =>
          row.human_approved !== true
      ).length,
  },

  sources:
    output,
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
  ' V5.29 EXPLICIT SOURCE APPROVAL'
);
console.log(
  '======================================'
);

for (const row of approved) {
  console.log('');
  console.log(
    `✅ ${row.countryCode} | ${row.country}`
  );

  console.log(
    `   Source:  ${row.source_name}`
  );

  console.log(
    `   Method:  ${row.collection_method}`
  );

  console.log(
    `   Licence: ${row.licence_name}`
  );

  console.log(
    `   Scope:   ${row.exact_scope}`
  );

  console.log(
    `   Attribution required: ${row.attribution_required}`
  );

  console.log(
    `   Human approved: ${row.human_approved}`
  );

  console.log(
    `   Collection enabled: ${row.collection_enabled}`
  );
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' SAFETY'
);
console.log(
  '======================================'
);

console.log(
  `Human approved:     ${approved.length}`
);

console.log(
  `Collection enabled: ${enabled.length}`
);

console.log(
  'Programme downloads: 0'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 Approval scope limited to FR/NL official open-data sources'
);
console.log(
  '🔒 Collection still disabled'
);
console.log(
  '🔒 Remaining six sources still REVIEW_REQUIRED'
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
