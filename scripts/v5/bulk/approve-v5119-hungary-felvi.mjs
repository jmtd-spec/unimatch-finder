import fs from 'node:fs';

const VERIFY =
  'scripts/data/v5-compliance/v5118-hungary-api-verification.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5119-hungary-approved-source.json';

const APPROVE =
  process.env.UNIMATCH_APPROVE_HU === 'YES';

const state =
  JSON.parse(
    fs.readFileSync(
      VERIFY,
      'utf8'
    )
  );

console.log('');
console.log('======================================');
console.log(' V5.119 HUNGARY HUMAN APPROVAL');
console.log('======================================');

console.log(
  'Source: Felvi — Szakkereső 2026'
);

console.log(
  `Endpoint: ${state.exact_endpoint}`
);

console.log(
  'Method: OFFICIAL_JSON_API'
);

console.log(
  `Records: ${state.total_records}`
);

console.log(
  `Pages:   ${state.number_of_pages}`
);

console.log(
  `Page size: ${state.page_size}`
);

console.log('');
console.log('=== VERIFICATION ===');

console.log(
  `Endpoint verified: ${state.endpoint_verified}`
);

console.log(
  `Dataset verified:  ${state.dataset_verified}`
);

console.log(
  `Total records:     ${state.total_records}`
);

console.log(
  `Pages:             ${state.number_of_pages}`
);

console.log('');
console.log('=== IDENTITY ===');

console.log(
  'Primary source identity: fftMegjelenitoLink'
);

console.log(
  'Embedded identity pattern: /intezmenyek/{institutionId}/kepzesek/{kepzesId}'
);

console.log(
  'Fallback composite: institution + faculty + programme + location + language + level + schedule + financing'
);

if (
  state.endpoint_verified !== true ||
  state.dataset_verified !== true
) {
  throw new Error(
    'V5.118 verification did not pass'
  );
}

if (!APPROVE) {
  console.log('');
  console.log(
    'No approval performed.'
  );

  console.log('');
  console.log(
    'To approve:'
  );

  console.log('');
  console.log(
    'UNIMATCH_APPROVE_HU=YES node scripts/v5/bulk/approve-v5119-hungary-felvi.mjs'
  );

  console.log('');
  console.log(
    '🔒 Collection remains disabled'
  );

  console.log(
    '🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN'
  );

  console.log(
    '🔒 Supabase NOT TOUCHED'
  );

  console.log(
    '🔒 App.tsx NOT TOUCHED'
  );

  console.log(
    '🔒 Matching NOT TOUCHED'
  );

  process.exit(0);
}

const approval = {
  version:
    'V5.119',

  approved_at:
    new Date().toISOString(),

  countryCode:
    'HU',

  country:
    'Hungary',

  approved:
    true,

  collection_enabled:
    true,

  source_name:
    'Felvi — Szakkereső 2026',

  source_authority:
    'Oktatási Hivatal / Felvi',

  exact_endpoint:
    state.exact_endpoint,

  collection_method:
    'OFFICIAL_JSON_API',

  verified_records:
    state.total_records,

  verified_pages:
    state.number_of_pages,

  verified_page_size:
    state.page_size,

  identity: {
    primary:
      'fftMegjelenitoLink',

    embedded_pattern:
      '/intezmenyek/{institutionId}/kepzesek/{kepzesId}',

    fallback_fields: [
      'intezmeny',
      'kar',
      'szak',
      'telephely',
      'nyelv',
      'kepzesiSzint',
      'munkarend',
      'finanszirozas'
    ]
  },

  approved_fields: [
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
  ],

  exclusions: [
    'No detail-page crawling',
    'No inferred programme metadata',
    'No automatic normalization before raw quality audit'
  ]
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    approval,
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '✅ HUNGARY APPROVED'
);

console.log(
  '✅ Felvi Szakkereső 2026 scope only'
);

console.log(
  '✅ Official JSON API approved'
);

console.log(
  `✅ ${state.total_records} advertised rows approved for collection`
);

console.log(
  '✅ Collection enabled'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN'
);

console.log(
  '🔒 Supabase NOT TOUCHED'
);

console.log(
  '🔒 App.tsx NOT TOUCHED'
);

console.log(
  '🔒 Matching NOT TOUCHED'
);
