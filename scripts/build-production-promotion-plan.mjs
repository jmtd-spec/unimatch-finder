import fs from 'node:fs';

const input =
  'scripts/data/final-promotion-candidates.json';

const output =
  'scripts/data/production-promotion-plan.json';

const rows = JSON.parse(
  fs.readFileSync(input, 'utf8')
);

const metadata = JSON.parse(
  fs.readFileSync(
    'scripts/data/verified-program-metadata.json',
    'utf8'
  )
);

const metadataMap = new Map(
  metadata.map(row => [
    `${row.institution}::${row.program}`,
    row
  ])
);

const DEGREE_LEVELS = new Set([
  'undergraduate',
  'postgraduate'
]);

function clean(value) {
  const v = String(value ?? '').trim();
  return v || null;
}

function tuitionValue(row) {
  const raw = row?.tuition?.value;

  if (!raw) return {
    amount: null,
    currency: null,
    display: 'Check university website'
  };

  const match = String(raw).match(
    /([\d,.]+)\s*(EUR|USD|GBP)/i
  );

  if (!match) return {
    amount: null,
    currency: null,
    display: 'Check university website'
  };

  let n = match[1];

  if (n.includes(',') && !n.includes('.')) {
    const parts = n.split(',');

    if (parts.at(-1)?.length === 3) {
      n = n.replace(/,/g, '');
    } else {
      n = n.replace(',', '.');
    }
  } else {
    n = n.replace(/,/g, '');
  }

  const amount = Number(n);

  if (!Number.isFinite(amount)) {
    return {
      amount: null,
      currency: null,
      display: 'Check university website'
    };
  }

  return {
    amount,
    currency: match[2].toUpperCase(),
    display: `${amount} ${match[2].toUpperCase()}`
  };
}

const plan = [];

for (const row of rows) {
  const override = metadataMap.get(
    `${row.university_name}::${row.program_name}`
  ) || {};

  const degree =
    clean(override.degree_level) ||
    clean(row.degree_level) ||
    clean(row.degreeLevel);

  const field =
    clean(override.field_of_study) ||
    clean(row.field_of_study) ||
    clean(row.fieldOfStudy);

  const language =
    clean(override.language) ||
    clean(row.language);

  const country =
    clean(row.countryCode);

  const institution =
    clean(row.university_name);

  const program =
    clean(row.program_name);

  const sourceUrl =
    clean(row.source_url);

  const blockers = [];

  if (!country)
    blockers.push('missing_country');

  if (!institution)
    blockers.push('missing_institution');

  if (!program)
    blockers.push('missing_program_name');

  if (!sourceUrl)
    blockers.push('missing_source_url');

  if (!degree)
    blockers.push('missing_degree_level');
  else if (!DEGREE_LEVELS.has(degree))
    blockers.push('invalid_degree_level');

  if (!field)
    blockers.push('missing_field_of_study');

  if (!language)
    blockers.push('missing_language');

  const tuition = tuitionValue(row);

  plan.push({
    countryCode: country,
    institution,
    program,

    degree_level: degree,
    field_of_study: field,
    language,

    tuition_amount: tuition.amount,
    tuition_currency: tuition.currency,
    tuition_display: tuition.display,

    source_url: sourceUrl,

    action:
      blockers.length === 0
        ? 'READY'
        : 'BLOCKED',

    blockers
  });
}

fs.writeFileSync(
  output,
  JSON.stringify(plan, null, 2) + '\n'
);

const ready =
  plan.filter(x => x.action === 'READY');

const blocked =
  plan.filter(x => x.action === 'BLOCKED');

console.log('');
console.log('========================================');
console.log(' GENERIC PRODUCTION PROMOTION PLAN');
console.log('========================================');
console.log(`Input candidates: ${plan.length}`);
console.log(`READY: ${ready.length}`);
console.log(`BLOCKED: ${blocked.length}`);

console.log('');
console.log('=== READY ===');

for (const row of ready) {
  console.log(
    `✅ ${row.countryCode} | ` +
    `${row.institution} | ${row.program}`
  );

  console.log(
    `   ${row.degree_level} | ` +
    `${row.field_of_study} | ${row.language}`
  );

  console.log(
    `   tuition: ${row.tuition_display}`
  );
}

console.log('');
console.log('=== BLOCKED ===');

for (const row of blocked) {
  console.log(
    `⛔ ${row.countryCode || '?'} | ` +
    `${row.institution || '?'} | ` +
    `${row.program || '?'}`
  );

  console.log(
    `   ${row.blockers.join(', ')}`
  );
}

console.log('');
console.log('✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
