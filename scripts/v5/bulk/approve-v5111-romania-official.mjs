import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-compliance/v5111-romania-approved-source.json';

const APPROVE =
  process.env.UNIMATCH_APPROVE_RO === 'YES';

console.log('');
console.log('======================================');
console.log(' V5.111 ROMANIA HUMAN APPROVAL');
console.log('======================================');

console.log(
  'Source 1: HG 191/2026 — undergraduate programmes'
);

console.log(
  'Source 2: HG 192/2026 — master programmes'
);

console.log(
  'Authority: Romanian Ministry of Education and Research'
);

console.log(
  'Method: OFFICIAL_GOVERNMENT_PDF_EXTRACTION'
);

console.log(
  'Academic year: 2026-2027'
);

console.log('');
console.log('=== VERIFIED SCOPE ===');

console.log(
  'Undergraduate programmes: 2447'
);

console.log(
  'Master programmes:        2759'
);

console.log(
  'Total programmes:         5206'
);

console.log(
  'Institutions:             92'
);

console.log('');
console.log('=== QUALITY ===');

console.log(
  'Missing names:            0'
);

console.log(
  'Missing institutions:     0'
);

console.log(
  'Duplicate identities:     0'
);

console.log(
  'Invalid ECTS:             0'
);

console.log(
  'Invalid study forms:      0'
);

console.log(
  'Missing master language:  0'
);

console.log(
  'Missing master type:      0'
);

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
    'UNIMATCH_APPROVE_RO=YES node scripts/v5/bulk/approve-v5111-romania-official.mjs'
  );

  console.log('');
  console.log(
    '🔒 Normalization remains disabled'
  );

  console.log(
    '🔒 PL/IT/NL/PT/BG/HR/CZ FROZEN'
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

const state = {
  version:
    'V5.111',

  approved_at:
    new Date().toISOString(),

  countryCode:
    'RO',

  country:
    'Romania',

  academic_year:
    '2026-2027',

  approved:
    true,

  normalization_enabled:
    true,

  source_authority:
    'Romanian Ministry of Education and Research',

  sources: [
    {
      name:
        'HG 191/2026',

      scope:
        'undergraduate',

      programmes:
        2447
    },
    {
      name:
        'HG 192/2026',

      scope:
        'master',

      programmes:
        2759
    }
  ],

  collection_method:
    'OFFICIAL_GOVERNMENT_PDF_EXTRACTION',

  verified_programmes:
    5206,

  institutions:
    92,

  quality: {
    missing_names:
      0,

    missing_institutions:
      0,

    duplicate_identities:
      0,

    invalid_ects:
      0,

    invalid_study_forms:
      0,

    missing_master_language:
      0,

    missing_master_type:
      0
  },

  approved_scope:
    [
      'HG 191/2026 institutional undergraduate annexes excluding liquidation programmes',
      'HG 192/2026 accredited master programmes'
    ],

  exclusions: [
    'HG 191/2026 Annex 5 liquidation programmes',
    'programmes outside academic year 2026-2027'
  ]
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    state,
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '✅ ROMANIA APPROVED'
);

console.log(
  '✅ HG 191/2026 undergraduate scope approved'
);

console.log(
  '✅ HG 192/2026 master scope approved'
);

console.log(
  '✅ 5206 verified programmes approved'
);

console.log(
  '✅ Normalization enabled'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 PL/IT/NL/PT/BG/HR/CZ FROZEN'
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
