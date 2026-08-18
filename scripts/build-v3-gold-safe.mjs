import fs from 'node:fs';

const INPUT = 'scripts/data/catalogue-v3-refined.json';
const OUTPUT = 'scripts/data/catalogue-v3-gold-safe.json';
const REVIEW = 'scripts/data/catalogue-v3-gold-safe-review.json';

const rows = JSON.parse(fs.readFileSync(INPUT, 'utf8'));

function clean(value = '') {
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;|&#0*39;|&apos;|&#8217;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const noisePatterns = [
  'what will you learn',
  'is there an entrance exam',
  'entrance exam',
  'assessing english language',
  'language proficiency',
  'candidates should',
  'applicants should',
  'background in',
  'search results for',
  'official awarding',
  'award of diplomas',
  'awarding of diplomas',
  'memorandum in support',
  'master class',
  'conference',
  'competition',
  'open day',
  'webinar',
  'meeting with students',
  'was presented',
  'was held',
  'how to apply',
  'admission procedure',
  'application procedure',
  'required documents',
  'sustainability report',
  'research submenu',
  'faculty submenu',
  'read more',
  'learn more',
  'why this programme'
];

const noiseRegex = new RegExp(
  noisePatterns
    .map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|'),
  'i'
);

const academicRegex = new RegExp(
  [
    'engineering',
    'computer',
    'informatics',
    'data science',
    'artificial intelligence',
    'cyber',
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
    'statistics',
    'physics',
    'chemistry',
    'biology',
    'biotechnology',
    'medicine',
    'medical',
    'pharmacy',
    'health',
    'psychology',
    'international relations',
    'political science',
    'communication',
    'logistics',
    'supply chain',
    'sustainability',
    'environment',
    'agriculture',
    'design'
  ].join('|'),
  'i'
);

const degreeRegex =
  /\b(bachelor|master|bsc|msc|ba|ma|beng|meng|bba|mba|llm)\b/i;

function decision(row) {
  const title = clean(row.program_name);

  if (!title || title.length < 3) {
    return ['review', 'empty'];
  }

  if (title.length > 130) {
    return ['review', 'too-long'];
  }

  if (noiseRegex.test(title)) {
    return ['review', 'noise'];
  }

  if (/[?!]$/.test(title)) {
    return ['review', 'question'];
  }

  const words = title.split(/\s+/);

  if (degreeRegex.test(title) && academicRegex.test(title)) {
    return ['accept', 'degree+academic'];
  }

  if (academicRegex.test(title) && words.length <= 10) {
    return ['accept', 'concise-academic'];
  }

  return ['review', 'needs-review'];
}

const accepted = [];
const review = [];

for (const original of rows) {
  const row = {
    ...original,
    program_name: clean(original.program_name),
    field_of_study: original.field_of_study || 'Other'
  };

  const [status, reason] = decision(row);

  row.gold_reason = reason;

  if (status === 'accept') {
    accepted.push(row);
  } else {
    review.push(row);
  }
}

const unique = [
  ...new Map(
    accepted.map(row => [
      [
        row.institution,
        row.program_name,
        row.degree_level
      ]
        .map(value => clean(value).toLowerCase())
        .join('|'),
      row
    ])
  ).values()
];

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(unique, null, 2) + '\n'
);

fs.writeFileSync(
  REVIEW,
  JSON.stringify(review, null, 2) + '\n'
);

const universities = new Set(unique.map(row => row.institution));

const byField = {};
const byCountry = {};
const byLevel = {};

for (const row of unique) {
  const field = row.field_of_study || 'Other';
  const country = row.countryCode || 'UNKNOWN';
  const level = row.degree_level || 'unknown';

  byField[field] = (byField[field] || 0) + 1;
  byCountry[country] = (byCountry[country] || 0) + 1;
  byLevel[level] = (byLevel[level] || 0) + 1;
}

console.log('\n========================================');
console.log(' V3 GOLD SAFE');
console.log('========================================');

console.log(`Input: ${rows.length}`);
console.log(`Accepted: ${unique.length}`);
console.log(`Review: ${review.length}`);
console.log(`Universities: ${universities.size}`);

console.log('\n=== BY LEVEL ===');
for (const [key, value] of Object.entries(byLevel).sort()) {
  console.log(`${key}: ${value}`);
}

console.log('\n=== BY COUNTRY ===');
for (const [key, value] of Object.entries(byCountry).sort()) {
  console.log(`${key}: ${value}`);
}

console.log('\n=== BY FIELD ===');
for (const [key, value] of Object.entries(byField)
  .sort((a, b) => b[1] - a[1])) {
  console.log(`${key}: ${value}`);
}

console.log('\n=== RANDOM SAMPLE ===');

for (const row of [...unique]
  .sort(() => Math.random() - 0.5)
  .slice(0, 40)) {
  console.log(
    `${row.countryCode} | ` +
    `${row.degree_level} | ` +
    `${row.institution} | ` +
    `${row.field_of_study} | ` +
    `${row.program_name}`
  );
}

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
