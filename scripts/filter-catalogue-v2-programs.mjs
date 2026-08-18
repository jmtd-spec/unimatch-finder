import fs from 'node:fs';

const input = 'scripts/data/catalogue-v2-discovered.json';
const output = 'scripts/data/catalogue-v2-programs.json';

const rows = JSON.parse(fs.readFileSync(input, 'utf8'));

const BAD =
  /\b(skip to|open day|webinar|admission|admissions|apply|application|tuition|scholarship|living expenses|health insurance|student life|student city|program finder|programme finder|programs a - z|programmes a - z|education fair|exchange|mobility|ranking|news|events?|doctoral school|phd|premedical|pre-medical|foundation|preparatory|read more|learn more)\b/i;

const PROGRAM =
  /\b(engineering|computer|informatics|artificial intelligence|data science|business|management|economics|finance|accounting|marketing|law|legal|architecture|construction|technology|mathematics|physics|chemistry|biology|biotechnology|environment|sustainability|international relations|political science|psychology|sociology|communication|logistics|supply chain|education|design|arts?|medicine|medical|pharmacy|health|agriculture|agricultural)\b/i;

function clean(value = '') {
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&#8217;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferField(name) {
  const n = name.toLowerCase();

  if (/\blaw\b|legal/.test(n))
    return 'Law';

  if (/civil|structural|construction|infrastructure/.test(n))
    return 'Civil Engineering / Construction';

  if (/computer|informatics|artificial intelligence|data science|cyber|software/.test(n))
    return 'Computer Science / IT';

  if (/business|management|marketing|finance|accounting|economics|commerce|supply chain|logistics/.test(n))
    return 'Business / Management';

  if (/chemical engineering|biochemical engineering/.test(n))
    return 'Chemical Engineering';

  if (/engineering/.test(n))
    return 'Engineering';

  if (/architecture|urban planning|built environment/.test(n))
    return 'Architecture / Built Environment';

  if (/biology|biotechnology|biomedical|life science/.test(n))
    return 'Life Sciences / Biotechnology';

  if (/chemistry/.test(n))
    return 'Chemistry';

  if (/mathematics|statistics/.test(n))
    return 'Mathematics / Statistics';

  if (/physics|quantum/.test(n))
    return 'Physics';

  if (/environment|sustainability|renewable|energy/.test(n))
    return 'Environment / Sustainability';

  if (/psychology/.test(n))
    return 'Psychology';

  if (/international relations|political science/.test(n))
    return 'Political Science / International Relations';

  if (/communication|media/.test(n))
    return 'Communication / Media';

  if (/design|arts?/.test(n))
    return 'Arts / Design';

  if (/medicine|medical|health/.test(n))
    return 'Health / Medicine';

  if (/pharmacy/.test(n))
    return 'Pharmacy';

  if (/agriculture|agricultural/.test(n))
    return 'Agriculture';

  return 'Other';
}

const accepted = [];
const rejected = [];

for (const row of rows) {
  const name = clean(row.programCandidate);

  let reason = null;

  if (!row.degree_level_hint)
    reason = 'missing_degree_level';

  else if (!name || name.length < 4)
    reason = 'bad_title';

  else if (BAD.test(name))
    reason = 'navigation_or_support';

  else if (!PROGRAM.test(name))
    reason = 'weak_program_signal';

  if (reason) {
    rejected.push({
      ...row,
      rejection_reason: reason
    });
    continue;
  }

  accepted.push({
    institution: row.institution,
    countryCode: row.countryCode,
    program: name,
    degree_level: row.degree_level_hint,
    field_of_study: inferField(name),
    source_url: row.source_url,
    officialDomain: row.officialDomain
  });
}

const unique = [
  ...new Map(
    accepted.map(row => [
      `${row.institution}|${row.program}|${row.degree_level}`.toLowerCase(),
      row
    ])
  ).values()
];

fs.writeFileSync(
  output,
  JSON.stringify(unique, null, 2) + '\n'
);

fs.writeFileSync(
  'scripts/data/catalogue-v2-rejected.json',
  JSON.stringify(rejected, null, 2) + '\n'
);

const institutions =
  new Set(unique.map(x => x.institution));

const countries = {};
const levels = {};
const fields = {};

for (const row of unique) {
  countries[row.countryCode] =
    (countries[row.countryCode] || 0) + 1;

  levels[row.degree_level] =
    (levels[row.degree_level] || 0) + 1;

  fields[row.field_of_study] =
    (fields[row.field_of_study] || 0) + 1;
}

console.log('\n========================================');
console.log(' CATALOGUE V2 CLEAN PROGRAMS');
console.log('========================================');

console.log(`Input candidates: ${rows.length}`);
console.log(`Accepted programs: ${unique.length}`);
console.log(`Institutions represented: ${institutions.size}`);
console.log(`Rejected/noise: ${rejected.length}`);

console.log('\n=== BY LEVEL ===');
for (const [k,v] of Object.entries(levels))
  console.log(`${k}: ${v}`);

console.log('\n=== BY COUNTRY ===');
for (const [k,v] of Object.entries(countries).sort())
  console.log(`${k}: ${v}`);

console.log('\n=== BY FIELD ===');
for (const [k,v] of Object.entries(fields).sort())
  console.log(`${k}: ${v}`);

console.log('\n=== SAMPLE ===');
for (const row of unique.slice(0,50)) {
  console.log(
    `${row.countryCode} | ${row.degree_level} | ` +
    `${row.institution} | ${row.program} | ` +
    `${row.field_of_study}`
  );
}

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
