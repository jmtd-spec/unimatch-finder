import fs from 'node:fs';

const input = 'scripts/data/individual-program-candidates.json';
const output = 'scripts/data/minimal-program-catalogue.json';

const rows = JSON.parse(fs.readFileSync(input, 'utf8'));

const decode = (s = '') =>
  String(s)
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/&#8217;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();

// JS doesn't support x flag: use normal regex.
const garbageTitle =
  /\b(apply|admission|admissions|applicant|applicants|tuition|scholarship|scholarships|faq|frequently asked|application enclosures|accepted and rejected|programme set-up|program set-up)\b/i;

function extractName(row) {
  const anchor = decode(row.anchorText);
  const title = decode(row.pageTitle)
    .replace(/\s*\|\s*[^|]+$/g, '')
    .trim();

  // Aalto-style official admission titles:
  // "Admission to the Bachelor's Programme in Economics,
  //  Bachelor and Master of Science..."
  let m = title.match(
    /(?:admission to (?:the )?|admission to aalto )bachelor'?s programme in ([^,|]+)/i
  );

  if (m) return m[1].trim();

  // "Admission to ... Programme in X"
  m = title.match(
    /admission to .*?programme in ([^,|]+)/i
  );

  if (m) return m[1].trim();

  // Anchor such as "Economics: How to apply"
  m = anchor.match(/^(.+?):\s*how to apply$/i);

  if (m) return m[1].trim();

  // Use clean anchor when it does not look like navigation/support.
  if (
    anchor.length >= 4 &&
    anchor.length <= 120 &&
    !garbageTitle.test(anchor) &&
    !/^skip to main content$/i.test(anchor)
  ) {
    return anchor;
  }

  return null;
}

function inferLevel(row) {
  const title = decode(row.pageTitle);
  const anchor = decode(row.anchorText);
  const url = String(row.url || '');

  const text = `${title} ${anchor} ${url}`.toLowerCase();

  const bachelor =
    /\bbachelor'?s?\b|\bundergraduate\b/.test(text);

  const master =
    /\bmaster'?s?\b|\bpostgraduate\b|\bmsc\b|\bm\.sc\b/.test(text);

  // Combined 3+2 pages can legitimately feed both catalogue levels.
  if (bachelor && master) return ['undergraduate', 'postgraduate'];
  if (bachelor) return ['undergraduate'];
  if (master) return ['postgraduate'];

  return [];
}

function obviouslyNotProgram(row, name) {
  if (!name) return true;

  const title = decode(row.pageTitle);

  if (/record number of applications/i.test(title)) return true;
  if (/required application enclosures/i.test(title)) return true;
  if (/guide for accepted/i.test(title)) return true;
  if (/programme set-up/i.test(title)) return true;

  if (
    row.institution === 'Poland StudyFinder' ||
    row.officialDomain === 'study.gov.pl'
  ) return true;

  return false;
}

const catalogue = [];

for (const row of rows) {
  if (!row.verifiedDomain || !row.url || !row.institution) continue;

  const name = extractName(row);

  if (obviouslyNotProgram(row, name)) continue;

  const levels = inferLevel(row);

  for (const degree_level of levels) {
    catalogue.push({
      institution: row.institution,
      countryCode: row.countryCode,
      program: name,
      degree_level,
      officialDomain: row.officialDomain,
      source_url: row.url,
      source_verified_domain: true,
    });
  }
}

// Remove exact duplicates.
const unique = [
  ...new Map(
    catalogue.map(row => [
      `${row.institution}|${row.program}|${row.degree_level}`.toLowerCase(),
      row,
    ])
  ).values()
];

fs.writeFileSync(
  output,
  JSON.stringify(unique, null, 2) + '\n'
);

const universities =
  new Set(unique.map(x => x.institution));

const countries = {};

for (const row of unique) {
  countries[row.countryCode] =
    (countries[row.countryCode] || 0) + 1;
}

console.log('\n========================================');
console.log(' MINIMAL PROGRAM CATALOGUE');
console.log('========================================');
console.log(`Programs: ${unique.length}`);
console.log(`Universities: ${universities.size}`);

console.log('\n=== BY COUNTRY ===');
for (const [country, count] of Object.entries(countries).sort()) {
  console.log(`${country}: ${count}`);
}

console.log('\n=== CATALOGUE ===');
for (const row of unique) {
  console.log(
    `${row.countryCode} | ${row.degree_level} | ` +
    `${row.institution} | ${row.program}`
  );
}

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
