import fs from 'node:fs';

const INPUT = 'scripts/data/catalogue-v3-gold-safe.json';
const OUTPUT = 'scripts/data/catalogue-v3-final-clean.json';
const REVIEW = 'scripts/data/catalogue-v3-final-review.json';

const rows = JSON.parse(fs.readFileSync(INPUT, 'utf8'));

function clean(value = '') {
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;|&#039;|&apos;|&#8217;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const noisePhrases = [
  'complete first-cycle',
  'complete second-cycle',
  'during your studies submenu',
  'courses of study submenu',
  'centre of languages',
  'center of languages',
  'other matters related to',
  'contact:',
  'admission criteria',
  'entrance exam',
  'candidates should',
  'applicants should',
  'required documents',
  'how to apply',
  'apply contact',
  'official awarding',
  'award of diplomas',
  'conference',
  'competition',
  'master class',
  'open day',
  'webinar',
  'meeting with students',
  'was presented',
  'was held',
  'news'
];

const noiseRegex = new RegExp(
  noisePhrases
    .map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|'),
  'i'
);

function inferField(title) {
  const t = title.toLowerCase();

  if (/\blaw\b|legal|llm/.test(t))
    return 'Law';

  if (/civil engineering|structural engineering|construction engineering|building engineering|infrastructure/.test(t))
    return 'Civil Engineering / Construction';

  if (/computer engineering|computer science|software engineering|informatics|data science|artificial intelligence|cyber|machine learning/.test(t))
    return 'Computer Science / IT';

  if (/mechanical|mechatronic|robotic|automotive/.test(t))
    return 'Mechanical / Mechatronics Engineering';

  if (/electrical|electronic|telecommunication|embedded/.test(t))
    return 'Electrical / Electronic Engineering';

  if (/chemical engineering|biochemical engineering|process engineering/.test(t))
    return 'Chemical Engineering';

  if (/industrial engineering|manufacturing engineering|production engineering/.test(t))
    return 'Industrial Engineering';

  if (/architecture|urban planning|urbanism/.test(t))
    return 'Architecture / Urban Planning';

  if (/business|management|marketing|finance|accounting|economics|logistics|supply chain|entrepreneurship/.test(t))
    return 'Business / Management';

  if (/environment|sustainability|renewable energy|climate/.test(t))
    return 'Environment / Sustainability';

  if (/biology|biotechnology|molecular|biomedical|microbiology|genetics/.test(t))
    return 'Life Sciences / Biotechnology';

  if (/medicine|medical|pharmacy|public health|dentistry|nursing/.test(t))
    return 'Health / Medicine';

  if (/chemistry/.test(t))
    return 'Chemistry';

  if (/physics|quantum/.test(t))
    return 'Physics';

  if (/mathematics|statistics/.test(t))
    return 'Mathematics / Statistics';

  if (/psychology/.test(t))
    return 'Psychology';

  if (/international relations|political science|public policy/.test(t))
    return 'Political Science / International Relations';

  if (/communication|media|journalism/.test(t))
    return 'Communication / Media';

  if (/agriculture|agricultural|food science/.test(t))
    return 'Agriculture / Food Science';

  if (/\bengineering\b/.test(t))
    return 'Engineering';

  return null;
}

function inferLevel(title, existing) {
  const t = title.toLowerCase();

  const ug = /\bbachelor\b|\bbsc\b|\bbeng\b|\bba\b/.test(t);
  const pg = /\bmaster\b|\bmsc\b|\bmeng\b|\bmba\b|\bllm\b|\bma\b/.test(t);

  if (ug && !pg) return 'undergraduate';
  if (pg && !ug) return 'postgraduate';

  return existing || 'unknown';
}

const accepted = [];
const review = [];

for (const original of rows) {
  const title = clean(original.program_name);

  if (
    !title ||
    title.length < 3 ||
    title.length > 125 ||
    noiseRegex.test(title) ||
    /https?:\/\/|@[a-z0-9.-]+\.[a-z]{2,}/i.test(title)
  ) {
    review.push({
      ...original,
      final_reason: 'noise-or-prose'
    });
    continue;
  }

  const inferredField = inferField(title);

  accepted.push({
    ...original,
    program_name: title,
    degree_level: inferLevel(title, original.degree_level),
    field_of_study: inferredField || original.field_of_study || 'Other',
    final_status: 'accepted'
  });
}

const unique = [
  ...new Map(
    accepted.map(row => [
      [
        row.institution,
        row.program_name,
        row.degree_level
      ]
        .map(x => clean(x).toLowerCase())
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

const universities = new Set(unique.map(x => x.institution));

const byField = {};
const byCountry = {};
const byLevel = {};

for (const row of unique) {
  byField[row.field_of_study] =
    (byField[row.field_of_study] || 0) + 1;

  byCountry[row.countryCode] =
    (byCountry[row.countryCode] || 0) + 1;

  byLevel[row.degree_level] =
    (byLevel[row.degree_level] || 0) + 1;
}

console.log('\n========================================');
console.log(' V3 FINAL CLEAN');
console.log('========================================');

console.log(`Input: ${rows.length}`);
console.log(`Accepted: ${unique.length}`);
console.log(`Review: ${review.length}`);
console.log(`Universities: ${universities.size}`);

console.log('\n=== BY LEVEL ===');
for (const [k, v] of Object.entries(byLevel).sort()) {
  console.log(`${k}: ${v}`);
}

console.log('\n=== BY COUNTRY ===');
for (const [k, v] of Object.entries(byCountry).sort()) {
  console.log(`${k}: ${v}`);
}

console.log('\n=== BY FIELD ===');
for (const [k, v] of Object.entries(byField).sort((a, b) => b[1] - a[1])) {
  console.log(`${k}: ${v}`);
}

console.log('\n=== RANDOM SAMPLE ===');

for (const row of [...unique]
  .sort(() => Math.random() - 0.5)
  .slice(0, 50)) {
  console.log(
    `${row.countryCode} | ${row.degree_level} | ` +
    `${row.institution} | ${row.field_of_study} | ` +
    `${row.program_name}`
  );
}

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
