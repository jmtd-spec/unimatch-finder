import fs from 'node:fs';

const CONFIG =
  'scripts/v5/bulk/country-config.mjs';

const MATCH_READY =
  'scripts/data/v5-match-ready/netherlands-programmes.json';

const OUTPUT =
  'scripts/data/v5-bulk/v533-freeze-report.json';

if (!fs.existsSync(MATCH_READY)) {
  throw new Error(
    `Missing Netherlands catalogue: ${MATCH_READY}`
  );
}

const programmes =
  JSON.parse(
    fs.readFileSync(
      MATCH_READY,
      'utf8'
    )
  );

if (!Array.isArray(programmes)) {
  throw new Error(
    'Netherlands match-ready catalogue is invalid'
  );
}

const bad =
  programmes.filter(row =>
    !row.program_name ||
    !row.institution ||
    !row.degree_level ||
    row.academic_match_enabled !== true ||
    row.eligibility_ready === true
  );

if (bad.length) {
  throw new Error(
    `Netherlands cannot be frozen: ${bad.length} unsafe rows`
  );
}

const universities =
  new Set(
    programmes.map(
      row => row.institution
    )
  );

const report = {
  version:
    'V5.33',

  frozen_at:
    new Date().toISOString(),

  countryCode:
    'NL',

  country:
    'Netherlands',

  status:
    'FROZEN',

  match_ready:
    MATCH_READY,

  programmes:
    programmes.length,

  universities:
    universities.size,

  quality_gate:
    'PASS',

  source:
    'DUO RIO HO Opleidingsoverzicht',

  licence:
    'Creative Commons Attribution',

  safety: {
    supabase_touched:
      false,

    app_touched:
      false,

    matching_touched:
      false,
  },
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
  ' V5.33 NETHERLANDS FREEZE'
);
console.log(
  '======================================'
);

console.log(
  `Programmes: ${programmes.length}`
);

console.log(
  `Universities/providers: ${universities.size}`
);

console.log(
  'Quality gate: PASS'
);

console.log(
  'Status: FROZEN'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '✅ Netherlands frozen'
);
console.log(
  '🔒 Catalogue preserved'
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
