import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v548-si-hu-dataset-verification.json';

const OUTPUT =
  'scripts/data/v5-compliance/v549-slovenia-approved-source.json';

const data =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const candidate =
  data.slovenia?.preferred_candidate;

if (!candidate) {
  throw new Error(
    'Slovenia verified candidate missing'
  );
}

if (
  candidate.endpoint_verified !== true
) {
  throw new Error(
    'Slovenia candidate not verified'
  );
}

const APPROVE =
  process.env.UNIMATCH_APPROVE_SI === 'YES';

console.log('');
console.log('======================================');
console.log(' V5.49 SLOVENIA HUMAN APPROVAL');
console.log('======================================');

console.log(
  `Source: ${candidate.label}`
);

console.log(
  `URL:    ${candidate.url}`
);

console.log(
  'Method: OFFICIAL_DOWNLOAD'
);

console.log(
  'Scope:  Exact verified 2025/2026 XLSX only'
);

if (!APPROVE) {
  console.log('');
  console.log('No approval performed.');
  console.log('');
  console.log('To approve this exact resource:');
  console.log('');
  console.log(
    'UNIMATCH_APPROVE_SI=YES node scripts/v5/bulk/approve-v549-slovenia.mjs'
  );

  console.log('');
  console.log('🔒 Collection remains disabled');

  process.exitCode = 0;
} else {
  const output = {
    version:
      'V5.49',

    approved_at:
      new Date().toISOString(),

    countryCode:
      'SI',

    country:
      'Slovenia',

    source_name:
      'Slovenia Higher Education Enrolment Programme Register',

    collection_method:
      'OFFICIAL_DOWNLOAD',

    exact_resource:
      candidate.url,

    resource_label:
      candidate.label,

    academic_year:
      '2025/2026',

    approved_scope:
      'Exact official XLSX university-programme resource only',

    human_approved:
      true,

    endpoint_verified:
      true,

    collection_enabled:
      true,
  };

  fs.writeFileSync(
    OUTPUT,
    JSON.stringify(
      output,
      null,
      2
    ) + '\n'
  );

  console.log('');
  console.log('✅ SLOVENIA APPROVED');
  console.log('✅ Exact resource only');
  console.log('✅ Collection enabled');

  console.log('');
  console.log(
    `Created: ${OUTPUT}`
  );
}

console.log('');
console.log('🔒 PL/IT/NL FROZEN');
console.log('🔒 FR DEFERRED');
console.log('🔒 HU STILL DISCOVERY');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
