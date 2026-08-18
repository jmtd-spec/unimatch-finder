import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v3-production-ready.json';

const OUTPUT =
  'scripts/data/catalogue-v3-refined.json';

const REJECTED =
  'scripts/data/catalogue-v3-refined-rejected.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

function clean(value = '') {
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&#8217;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanPageTitle(value = '') {
  let title = clean(value);

  // Remove common university suffix after |
  title = title
    .split('|')[0]
    .trim();

  return title;
}

const BAD_SENTENCE = new RegExp([
  'what will you learn',
  'is there an',
  'how to apply',
  'how can i',
  'why study',
  'haven.t once regretted',
  'official awarding',
  'award(?:ing)? of diplomas',
  'conference',
  'competition',
  'open day',
  'webinar',
  'news',
  'entrance exam',
  'admission procedure',
  'application procedure',
  'research project',
  'sustainability report',
  'students from',
  'meeting with students',
  'was presented',
  'was held',
  'discover more',
  'read more',
  'learn more'
].join('|'), 'i');

const PROGRAM_SIGNAL = new RegExp([
  'bachelor',
  'master',
  '\\bbsc\\b',
  '\\bmsc\\b',
  '\\bba\\b',
  '\\bma\\b',
  '\\bmba\\b',
  '\\bllm\\b',
  'engineering',
  'computer science',
  'informatics',
  'data science',
  'artificial intelligence',
  'business',
  'management',
  'economics',
  'finance',
  'accounting',
  'marketing',
  'law',
  'architecture',
  'mathematics',
  'physics',
  'chemistry',
  'biology',
  'biotechnology',
  'medicine',
  'pharmacy',
  'psychology',
  'international relations',
  'political science',
  'communication',
  'sustainability',
  'environment'
].join('|'), 'i');

function looksLikeSentence(title) {
  const t = clean(title);

  if (BAD_SENTENCE.test(t))
    return true;

  if (/[?!]$/.test(t))
    return true;

  if (
    t.split(/\s+/).length > 18 &&
    !/\b(bachelor|master|programme|program)\b/i.test(t)
  ) {
    return true;
  }

  return false;
}

function pageTitleLooksBetter(row) {
  const current = clean(row.program_name);
  const page = cleanPageTitle(row.page_title);

  if (!page || page.length < 4 || page.length > 150)
    return false;

  if (BAD_SENTENCE.test(page))
    return false;

  if (!PROGRAM_SIGNAL.test(page))
    return false;

  // Recover obvious bad anchor text from a good programme page.
  if (looksLikeSentence(current))
    return true;

  // Unknown level + page title contains explicit degree.
  if (
    row.degree_level === 'unknown' &&
    /\b(bachelor|master|bsc|msc|ba|ma|mba|llm)\b/i.test(page)
  ) {
    return true;
  }

  return false;
}

function inferLevel(title, existing) {
  const t = clean(title).toLowerCase();

  const ug =
    /\bbachelor(?:'s)?\b|\bbsc\b|\bba\b/.test(t);

  const pg =
    /\bmaster(?:'s)?\b|\bmsc\b|\bma\b|\bmba\b|\bllm\b/.test(t);

  if (ug && !pg)
    return 'undergraduate';

  if (pg && !ug)
    return 'postgraduate';

  return existing || 'unknown';
}

const accepted = [];
const rejected = [];

for (const original of rows) {
  const row = { ...original };

  const oldTitle = clean(row.program_name);
  const pageTitle = cleanPageTitle(row.page_title);

  let recovered = false;

  if (pageTitleLooksBetter(row)) {
    row.program_name = pageTitle;
    recovered = true;
  } else {
    row.program_name = oldTitle;
  }

  row.degree_level = inferLevel(
    row.program_name,
    row.degree_level
  );

  // Correct field property.
  row.field_of_study =
    row.field_of_study || 'Other';

  // Reject remaining obvious prose/noise.
  if (looksLikeSentence(row.program_name)) {
    rejected.push({
      ...row,
      refinement_reason: 'remaining-sentence-noise'
    });
    continue;
  }

  if (!PROGRAM_SIGNAL.test(row.program_name)) {
    rejected.push({
      ...row,
      refinement_reason: 'weak-program-signal'
    });
    continue;
  }

  accepted.push({
    ...row,
    title_recovered_from_page: recovered
  });
}

// Deduplicate after title recovery.
const deduped = [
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
  JSON.stringify(deduped, null, 2) + '\n'
);

fs.writeFileSync(
  REJECTED,
  JSON.stringify(rejected, null, 2) + '\n'
);

const universities =
  new Set(deduped.map(x => x.institution));

const recovered =
  deduped.filter(x => x.title_recovered_from_page);

const byField = {};
const byCountry = {};
const byLevel = {};

for (const row of deduped) {
  const field = row.field_of_study || 'Other';
  const country = row.countryCode || '??';
  const level = row.degree_level || 'unknown';

  byField[field] = (byField[field] || 0) + 1;
  byCountry[country] = (byCountry[country] || 0) + 1;
  byLevel[level] = (byLevel[level] || 0) + 1;
}

console.log('\n========================================');
console.log(' V3 REFINED PRODUCTION CATALOGUE');
console.log('========================================');

console.log(`Input: ${rows.length}`);
console.log(`Final programmes: ${deduped.length}`);
console.log(`Rejected: ${rejected.length}`);
console.log(`Recovered titles: ${recovered.length}`);
console.log(`Universities: ${universities.size}`);

console.log('\n=== BY LEVEL ===');
for (const [k,v] of Object.entries(byLevel).sort())
  console.log(`${k}: ${v}`);

console.log('\n=== BY COUNTRY ===');
for (const [k,v] of Object.entries(byCountry).sort())
  console.log(`${k}: ${v}`);

console.log('\n=== BY FIELD ===');
for (const [k,v] of Object.entries(byField).sort((a,b) => b[1]-a[1]))
  console.log(`${k}: ${v}`);

console.log('\n=== RECOVERED TITLE SAMPLE ===');

for (const row of recovered.slice(0, 40)) {
  console.log(
    `${row.countryCode} | ${row.institution} | ` +
    `${row.degree_level} | ${row.program_name}`
  );
}

console.log('\n=== FINAL RANDOM SAMPLE ===');

for (const row of [...deduped]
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

console.log('\nOutputs:');
console.log(`- ${OUTPUT}`);
console.log(`- ${REJECTED}`);

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
