import fs from 'node:fs';

const INPUT = 'scripts/data/catalogue-v3-clean-programs.json';
const OUTPUT = 'scripts/data/catalogue-v3-final-programs.json';
const REVIEW = 'scripts/data/catalogue-v3-needs-review.json';

const rows = JSON.parse(fs.readFileSync(INPUT, 'utf8'));

const HARD_NOISE =
  /\b(phd|doctoral|doctorate|conference|press conference|research cent(?:er|re)|research group|laboratory|national laboratory|faculty of|school of|department of|institute of|legal clinic|law review|colloquium|open day|webinar|admission criteria|admission procedure|required documents|application procedure|how to apply|deadline|dates and deadlines|student life|news|event|calendar|thesis|technology transfer|staff|people|vacanc|accreditation|quality management\/accreditation|read more|learn more|why this programme|add to comparison|main page)\b/i;

const SENTENCE_NOISE =
  /\b(is familiar with|is committed to|is able to|has knowledge of|with their|makes independent|performs management|can perform|credits in the field|positions at|companies with|responsible for|knowledge of the methods|scan of the|contains your|more than \d+ programmes)\b/i;

const NAVIGATION =
  /\b(open next menu|expand \/ hide|skip to|next menu level|view all|all master programs|all master programmes|bachelor's courses of study|master's programs|undergraduate studies|programme list|program list)\b/i;

const DEGREE =
  /\b(bachelor(?:'s)?|master(?:'s)?|bsc|msc|ba|ma|beng|meng|bba|mba|llm)\b/i;

const STRONG_FIELD =
  /\b(civil engineering|structural engineering|construction engineering|computer science|software engineering|data science|artificial intelligence|cybersecurity|business administration|business management|engineering management|project management|construction management|supply chain management|international business|economics|finance|accounting|marketing|law|architecture|mechanical engineering|electrical engineering|electronic engineering|chemical engineering|industrial engineering|environmental engineering|biotechnology|biology|chemistry|physics|mathematics|psychology|medicine|pharmacy|public health|international relations|political science|communication|logistics|agricultural engineering|agriculture|sustainability|renewable energy|informatics)\b/i;

const PROGRAM_WORD =
  /\b(programme|program|degree|track|speciali[sz]ation)\b/i;

function normalize(value = '') {
  return String(value)
    .replace(/\s+/g, ' ')
    .replace(/\s+\|.*$/g, '')
    .trim();
}

function classify(row) {
  const name = normalize(row.program_name);

  if (!name || name.length < 4 || name.length > 130)
    return ['reject', 'bad_length'];

  if (HARD_NOISE.test(name))
    return ['reject', 'hard_noise'];

  if (SENTENCE_NOISE.test(name))
    return ['reject', 'descriptive_sentence'];

  if (NAVIGATION.test(name))
    return ['reject', 'navigation'];

  // Sentences ending in ordinary prose punctuation are suspicious.
  if (
    /[.;:]$/.test(name) &&
    !DEGREE.test(name)
  )
    return ['reject', 'prose'];

  const hasDegree = DEGREE.test(name);
  const hasStrongField = STRONG_FIELD.test(name);
  const hasProgramWord = PROGRAM_WORD.test(name);

  // Highest confidence: explicit degree + academic field.
  if (hasDegree && hasStrongField)
    return ['accept', 'degree_and_field'];

  // "Civil Engineering", "Informatics", "Management and Leadership", etc.
  if (
    hasStrongField &&
    name.split(/\s+/).length <= 12
  )
    return ['accept', 'concise_field_title'];

  // Programme wording plus identifiable academic field.
  if (hasProgramWord && hasStrongField)
    return ['accept', 'programme_and_field'];

  return ['review', 'ambiguous'];
}

const accepted = [];
const review = [];
const rejected = [];

for (const row of rows) {
  const [status, reason] = classify(row);

  const next = {
    ...row,
    program_name: normalize(row.program_name),
    validation_reason: reason,
  };

  if (status === 'accept') accepted.push(next);
  else if (status === 'review') review.push(next);
  else rejected.push(next);
}

// Deduplicate again after normalization.
const unique = [
  ...new Map(
    accepted.map(row => [
      [
        row.countryCode,
        row.institution.toLowerCase(),
        row.program_name.toLowerCase(),
        row.degree_level,
      ].join('|'),
      row,
    ])
  ).values(),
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
const countries = {};
const fields = {};
const levels = {};

for (const row of unique) {
  countries[row.countryCode] =
    (countries[row.countryCode] || 0) + 1;

  fields[row.field_of_study] =
    (fields[row.field_of_study] || 0) + 1;

  levels[row.degree_level] =
    (levels[row.degree_level] || 0) + 1;
}

console.log('\n========================================');
console.log(' V3 FINAL QUALITY GATE');
console.log('========================================');

console.log(`Input clean candidates: ${rows.length}`);
console.log(`High-confidence programmes: ${unique.length}`);
console.log(`Needs review: ${review.length}`);
console.log(`Rejected final noise: ${rejected.length}`);
console.log(`Universities represented: ${universities.size}`);

console.log('\n=== BY LEVEL ===');
for (const [k,v] of Object.entries(levels).sort((a,b)=>b[1]-a[1]))
  console.log(`${k}: ${v}`);

console.log('\n=== BY COUNTRY ===');
for (const [k,v] of Object.entries(countries).sort())
  console.log(`${k}: ${v}`);

console.log('\n=== BY FIELD ===');
for (const [k,v] of Object.entries(fields).sort((a,b)=>b[1]-a[1]))
  console.log(`${k}: ${v}`);

console.log('\n=== RANDOM QUALITY SAMPLE ===');

for (const row of [...unique]
  .sort(() => Math.random() - 0.5)
  .slice(0, 60)) {
  console.log(
    `${row.countryCode} | ${row.degree_level} | ` +
    `${row.institution} | ${row.program_name}`
  );
}

console.log('\nOutputs:');
console.log(`- ${OUTPUT}`);
console.log(`- ${REVIEW}`);

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
