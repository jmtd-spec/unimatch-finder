import fs from 'node:fs';

const INPUT = 'scripts/data/catalogue-v3-final-clean.json';
const OUTPUT = 'scripts/data/catalogue-v3-final-approved.json';
const REJECTED = 'scripts/data/catalogue-v3-final-title-rejected.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const HARD_NOISE = [
  'contact',
  'office',
  'blog',
  'community',
  'incubator',
  'directorate',
  'centre of languages',
  'center of languages',
  'what will you learn',
  'is there an entrance exam',
  'entrance exam',
  'official awarding',
  'award of diplomas',
  'key skills for',
  'other matters related to',
];

function isRealProgramTitle(value) {
  const title = String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title || title.length < 3 || title.length > 120) {
    return false;
  }

  const lower = title.toLowerCase();

  if (HARD_NOISE.some(pattern => lower.includes(pattern))) {
    return false;
  }

  if (/[?!]$/.test(title)) {
    return false;
  }

  if (/@[a-z0-9.-]+\.[a-z]{2,}/i.test(title)) {
    return false;
  }

  const words = title.split(/\s+/);

  const sentenceLike =
    words.length > 14 &&
    /\b(is|are|will|should|can|has|have|develop|build|learn|apply)\b/i.test(title);

  if (sentenceLike) {
    return false;
  }

  return true;
}

const approved = [];
const rejected = [];

for (const row of rows) {
  if (isRealProgramTitle(row.program_name)) {
    approved.push(row);
  } else {
    rejected.push(row);
  }
}

const unique = [
  ...new Map(
    approved.map(row => [
      [
        row.institution,
        row.program_name,
        row.degree_level
      ]
        .map(x => String(x || '').toLowerCase().trim())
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
  REJECTED,
  JSON.stringify(rejected, null, 2) + '\n'
);

const universities = new Set(
  unique.map(x => x.institution)
);

const byCountry = {};
const byLevel = {};
const byField = {};

for (const row of unique) {
  byCountry[row.countryCode] =
    (byCountry[row.countryCode] || 0) + 1;

  byLevel[row.degree_level || 'unknown'] =
    (byLevel[row.degree_level || 'unknown'] || 0) + 1;

  byField[row.field_of_study || 'Other'] =
    (byField[row.field_of_study || 'Other'] || 0) + 1;
}

console.log('\n========================================');
console.log(' V3 FINAL APPROVED CATALOGUE');
console.log('========================================');

console.log(`Input: ${rows.length}`);
console.log(`Approved: ${unique.length}`);
console.log(`Rejected by title test: ${rejected.length}`);
console.log(`Universities: ${universities.size}`);

console.log('\n=== BY LEVEL ===');
for (const [k,v] of Object.entries(byLevel).sort())
  console.log(`${k}: ${v}`);

console.log('\n=== BY COUNTRY ===');
for (const [k,v] of Object.entries(byCountry).sort())
  console.log(`${k}: ${v}`);

console.log('\n=== BY FIELD ===');
for (const [k,v] of Object.entries(byField)
  .sort((a,b) => b[1] - a[1]))
  console.log(`${k}: ${v}`);

console.log('\nOutput:', OUTPUT);

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
