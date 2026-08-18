import fs from 'node:fs';

const PROGRAMS =
  'scripts/data/catalogue-v3-final-programs.json';

const POLICY =
  'scripts/data/catalogue-v3-route-policy.json';

const OUTPUT =
  'scripts/data/catalogue-v3-production-ready.json';

const REVIEW =
  'scripts/data/catalogue-v3-production-review.json';

const programs = JSON.parse(
  fs.readFileSync(PROGRAMS, 'utf8')
);

const policy = JSON.parse(
  fs.readFileSync(POLICY, 'utf8')
);

// ------------------------------------------------------------
// Route policy lookup
// ------------------------------------------------------------

const policyMap = new Map(
  policy.map(x => [
    `${x.institution}|${x.route}`.toLowerCase(),
    x.policy
  ])
);

function routeFromUrl(value = '') {
  try {
    const url = new URL(value);
    return url.pathname.replace(/\/+$/, '') || '/';
  } catch {
    return '';
  }
}

// ------------------------------------------------------------
// HARD NOISE
// ------------------------------------------------------------

// JavaScript does not support /x.
// Build equivalent regex safely.
const BAD_TITLE_RE = new RegExp(
  [
    'education fairs?',
    'rankings?',
    'news',
    'events?',
    'conference',
    'open day',
    'webinar',
    'admission',
    'admissions',
    'how to apply',
    'application',
    'deadline',
    'faculty of',
    'department of',
    'research',
    'institute',
    'laboratory',
    'student life',
    'scholarship',
    'tuition',
    'staff',
    'vacancies',
    'sustainability report',
    'accreditation',
    'technology transfer',
    'programme finder',
    'program finder',
    'usmle',
    'competition',
    'why study',
    'read more',
    'learn more'
  ].join('|'),
  'i'
);

const DEGREE_SIGNAL =
  /\b(bachelor(?:'s)?|master(?:'s)?|bsc|msc|ba|ma|beng|meng|mba|llm|degree)\b/i;

const FIELD_RE = new RegExp(
  [
    'engineering',
    'computer',
    'informatics',
    'artificial intelligence',
    'data science',
    'cybersecurity',
    'business',
    'management',
    'economics',
    'finance',
    'accounting',
    'marketing',
    'law',
    'architecture',
    'construction',
    'mathematics',
    'physics',
    'chemistry',
    'biology',
    'biotechnology',
    'medicine',
    'pharmacy',
    'health',
    'psychology',
    'political science',
    'international relations',
    'communication',
    'logistics',
    'supply chain',
    'agriculture',
    'sustainability',
    'environment',
    'design',
    'education'
  ].join('|'),
  'i'
);

// ------------------------------------------------------------
// CLASSIFICATION
// ------------------------------------------------------------

function classify(row) {
  const title =
    String(
      row.program_name ??
      row.programCandidate ??
      ''
    ).trim();

  const sourceUrl =
    row.source_url ?? '';

  const route =
    routeFromUrl(sourceUrl);

  const routePolicy =
    policyMap.get(
      `${row.institution}|${route}`.toLowerCase()
    ) ?? 'neutral';

  if (!title || title.length < 4)
    return { status: 'reject', reason: 'empty-title' };

  if (title.length > 140)
    return { status: 'reject', reason: 'title-too-long' };

  if (BAD_TITLE_RE.test(title))
    return { status: 'reject', reason: 'title-noise' };

  if (routePolicy === 'blocked')
    return { status: 'reject', reason: 'blocked-route' };

  const hasDegree = DEGREE_SIGNAL.test(title);
  const hasField = FIELD_RE.test(title);

  // Best case:
  // catalogue/programme route + plausible academic title.
  if (
    routePolicy === 'trusted' &&
    (hasDegree || hasField)
  ) {
    return {
      status: 'accept',
      reason: 'trusted-route+academic-title'
    };
  }

  // Strong title even when route is not yet trusted.
  if (hasDegree && hasField) {
    return {
      status: 'accept',
      reason: 'strong-academic-title'
    };
  }

  if (
    routePolicy === 'review' &&
    hasField
  ) {
    return {
      status: 'review',
      reason: 'review-route'
    };
  }

  return {
    status: 'review',
    reason: 'insufficient-structural-confidence'
  };
}

const accepted = [];
const review = [];
const rejected = [];

for (const row of programs) {
  const decision = classify(row);

  const enriched = {
    ...row,
    quality_status: decision.status,
    quality_reason: decision.reason
  };

  if (decision.status === 'accept')
    accepted.push(enriched);
  else if (decision.status === 'review')
    review.push(enriched);
  else
    rejected.push(enriched);
}

// ------------------------------------------------------------
// DEDUPLICATION
// ------------------------------------------------------------

function dedupe(rows) {
  return [
    ...new Map(
      rows.map(row => [
        [
          row.institution,
          row.program_name,
          row.degree_level
        ]
          .map(x => String(x ?? '').toLowerCase().trim())
          .join('|'),
        row
      ])
    ).values()
  ];
}

const production = dedupe(accepted);

// ------------------------------------------------------------
// STATS
// ------------------------------------------------------------

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(production, null, 2) + '\n'
);

fs.writeFileSync(
  REVIEW,
  JSON.stringify(review, null, 2) + '\n'
);

const universities =
  new Set(production.map(x => x.institution));

const countries = {};
const fields = {};

for (const row of production) {
  countries[row.countryCode] =
    (countries[row.countryCode] || 0) + 1;

  fields[row.field_area] =
    (fields[row.field_area] || 0) + 1;
}

console.log('\n========================================');
console.log(' V3 PRODUCTION QUALITY GATE');
console.log('========================================');

console.log(`Input: ${programs.length}`);
console.log(`Production ready: ${production.length}`);
console.log(`Review: ${review.length}`);
console.log(`Rejected: ${rejected.length}`);
console.log(`Universities: ${universities.size}`);

console.log('\n=== BY COUNTRY ===');

for (const [k,v] of Object.entries(countries).sort())
  console.log(`${k}: ${v}`);

console.log('\n=== BY FIELD ===');

for (const [k,v] of
  Object.entries(fields).sort((a,b) => b[1]-a[1]))
  console.log(`${k}: ${v}`);

console.log('\n=== UNIVERSITY COVERAGE ===');

const coverage = {};

for (const row of production)
  coverage[row.institution] =
    (coverage[row.institution] || 0) + 1;

for (const [name,count] of
  Object.entries(coverage).sort((a,b) => b[1]-a[1]))
  console.log(`${name}: ${count}`);

console.log('\n=== RANDOM QUALITY SAMPLE ===');

for (const row of production
  .sort(() => Math.random() - 0.5)
  .slice(0, 50)) {

  console.log(
    `${row.countryCode} | ` +
    `${row.degree_level ?? 'unknown'} | ` +
    `${row.institution} | ` +
    `${row.program_name}`
  );
}

console.log('\nOutputs:');
console.log(`- ${OUTPUT}`);
console.log(`- ${REVIEW}`);

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
