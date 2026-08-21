import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v527-compliance-evidence.json';

const OUTPUT =
  'scripts/data/v5-compliance/v528-approval-registry.json';

const data = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const rows =
  data.sources ?? [];

/*
 * V5.28 is a HUMAN-APPROVAL STAGING REGISTRY.
 *
 * IMPORTANT:
 * This script itself approves NOTHING.
 */

const VERIFIED_OPEN_SOURCES = {
  FR: {
    decision:
      'READY_FOR_HUMAN_APPROVAL',

    collection_method:
      'OFFICIAL_API',

    licence_name:
      'Open Data Commons Open Database License (ODbL)',

    evidence:
      [
        'Official Onisep higher-education training datasets identify Licence ODBL.',
        'Official Onisep portal exposes API/download access for higher-education programme datasets.',
      ],

    exact_scope:
      'Onisep open-data higher-education programme/action datasets only',

    attribution_required:
      true,
  },

  NL: {
    decision:
      'READY_FOR_HUMAN_APPROVAL',

    collection_method:
      'OFFICIAL_API',

    licence_name:
      'Creative Commons Attribution',

    evidence:
      [
        'Official DUO HO Opleidingsoverzicht identifies Creative Commons Attribution licence.',
        'Official DUO resource exposes CKAN/DataStore API and downloadable formats.',
      ],

    exact_scope:
      'DUO HO Opleidingsoverzicht official dataset/API only',

    attribution_required:
      true,
  },
};

const output = [];

for (const row of rows) {
  const verified =
    VERIFIED_OPEN_SOURCES[
      row.countryCode
    ];

  if (verified) {
    output.push({
      countryCode:
        row.countryCode,

      country:
        row.country,

      source_name:
        row.source_name,

      source_url:
        row.source_url,

      review_result:
        verified.decision,

      collection_method:
        verified.collection_method,

      licence_name:
        verified.licence_name,

      exact_scope:
        verified.exact_scope,

      evidence:
        verified.evidence,

      attribution_required:
        verified.attribution_required,

      /*
       * CRITICAL:
       * Still requires explicit human approval.
       */
      compliance_status:
        'PROVISIONAL_ALLOWED',

      human_approved:
        false,

      collection_enabled:
        false,

      approval_scope_confirmed:
        false,

      programme_collection_performed:
        false,
    });

    continue;
  }

  output.push({
    countryCode:
      row.countryCode,

    country:
      row.country,

    source_name:
      row.source_name,

    source_url:
      row.source_url,

    review_result:
      'REVIEW_REQUIRED',

    collection_method:
      row.candidate_collection_method,

    licence_name:
      null,

    exact_scope:
      null,

    evidence:
      [],

    attribution_required:
      null,

    compliance_status:
      'REVIEW_REQUIRED',

    human_approved:
      false,

    collection_enabled:
      false,

    approval_scope_confirmed:
      false,

    programme_collection_performed:
      false,
  });
}

const ready =
  output.filter(
    row =>
      row.review_result ===
      'READY_FOR_HUMAN_APPROVAL'
  );

const review =
  output.filter(
    row =>
      row.review_result ===
      'REVIEW_REQUIRED'
  );

const report = {
  version:
    'V5.28',

  generated_at:
    new Date().toISOString(),

  policy: {
    automatic_human_approval:
      false,

    programme_collection:
      false,

    exact_scope_required:
      true,

    attribution_must_be_preserved:
      true,
  },

  summary: {
    sources:
      output.length,

    ready_for_human_approval:
      ready.length,

    review_required:
      review.length,

    human_approved:
      0,

    collection_enabled:
      0,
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
  ' V5.28 HUMAN APPROVAL REGISTRY'
);
console.log(
  '======================================'
);

console.log(
  `Sources:                  ${output.length}`
);

console.log(
  `Ready for approval:       ${ready.length}`
);

console.log(
  `Still review required:    ${review.length}`
);

console.log(
  'Human approved:           0'
);

console.log(
  'Collection enabled:       0'
);

console.log('');
console.log(
  '=== READY FOR HUMAN APPROVAL ==='
);

for (const row of ready) {
  console.log('');
  console.log(
    `${row.countryCode} | ${row.country}`
  );

  console.log(
    `  Source:  ${row.source_name}`
  );

  console.log(
    `  Method:  ${row.collection_method}`
  );

  console.log(
    `  Licence: ${row.licence_name}`
  );

  console.log(
    `  Scope:   ${row.exact_scope}`
  );

  console.log(
    `  Attribution: ${row.attribution_required}`
  );
}

console.log('');
console.log(
  '=== STILL REVIEW REQUIRED ==='
);

for (const row of review) {
  console.log(
    `${row.countryCode} | ${row.country} | ${row.collection_method}`
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 NO HUMAN APPROVAL CREATED'
);
console.log(
  '🔒 NO COLLECTION ENABLED'
);
console.log(
  '🔒 NO PROGRAMME DOWNLOAD'
);
console.log(
  '🔒 PL/IT FROZEN'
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
