import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v3-program-candidates.json';

const OUTPUT =
  'scripts/data/catalogue-v3-clean-programs.json';

const REJECTED_OUTPUT =
  'scripts/data/catalogue-v3-rejected.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

// ============================================================
// NORMALISATION
// ============================================================

function clean(value = '') {
  return String(value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&#8217;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function key(value = '') {
  return clean(value)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================
// NOISE FILTER
// ============================================================

const BAD_EXACT =
  /^(home|menu|search|contact|about|news|events?|apply|apply now|admission|admissions|how to apply|read more|learn more|more information|details|overview|international|students?|international students?|study|studies|education|academics?|programmes?|programs?|courses?|degrees?|bachelors?|masters?|undergraduate|postgraduate|login|log in|next|previous|back)$/i;

const BAD_CONTEXT =
  /\b(open day|webinar|information session|student life|student stories|living expenses|living costs?|accommodation|housing|health insurance|campus life|campus map|library|libraries|alumni|news|events?|press release|vacancies|job vacancies|staff directory|research news|scholarships?|tuition fees?|application procedure|how to apply|admission procedure|admission requirements|frequently asked questions|faq|privacy policy|cookie policy|terms of use|accessibility statement|contact us|social media)\b/i;

const NON_PROGRAM_ACTION =
  /\b(find out more|discover more|read full|view all|see all|learn about|click here|more details|visit website|download|register now|sign up|subscribe)\b/i;

// Very generic labels that should not survive alone.
const GENERIC =
  /^(engineering|management|business|science|technology|law|medicine|health|arts?|design|economics|finance|education|architecture|computer science|data science)$/i;

// ============================================================
// ACADEMIC SIGNALS
// ============================================================

const DEGREE_SIGNAL =
  /\b(bachelor(?:'s)?|master(?:'s)?|bsc|msc|mba|llm|meng|beng|bba|undergraduate|postgraduate)\b/i;

const FIELD_SIGNAL =
  /\b(engineering|computer|computing|informatics|software|information technology|artificial intelligence|machine learning|data science|cybersecurity|business|management|economics|finance|accounting|marketing|entrepreneurship|law|legal|architecture|construction|infrastructure|technology|mathematics|statistics|physics|chemistry|biology|biotechnology|environment|sustainability|energy|international relations|political science|psychology|sociology|communication|media|logistics|supply chain|education|design|medicine|medical|pharmacy|health|agriculture|agricultural|food science|urban planning|transportation|mechanical|electrical|electronic|civil|chemical|industrial|mechatronics|robotics)\b/i;

function inferLevel(text, hint) {
  if (
    hint === 'undergraduate' ||
    hint === 'postgraduate'
  ) {
    return hint;
  }

  const t = text.toLowerCase();

  const ug =
    /\bbachelor(?:'s)?\b|\bbsc\b|\bbeng\b|\bbba\b|\bundergraduate\b/.test(t);

  const pg =
    /\bmaster(?:'s)?\b|\bmsc\b|\bmeng\b|\bmba\b|\bllm\b|\bpostgraduate\b/.test(t);

  const ba =
    /(^|[\s,(])ba([\s,).]|$)/i.test(text);

  const ma =
    /(^|[\s,(])ma([\s,).]|$)/i.test(text);

  if ((ug || ba) && !(pg || ma))
    return 'undergraduate';

  if ((pg || ma) && !(ug || ba))
    return 'postgraduate';

  return 'unknown';
}

// ============================================================
// FIELD CLASSIFICATION
// ============================================================

function inferField(value) {
  const t = value.toLowerCase();

  if (
    /\blaw\b|legal|llm/.test(t)
  )
    return 'Law';

  if (
    /civil|structural|construction|infrastructure|geotechnical|building engineering/.test(t)
  )
    return 'Civil Engineering / Construction';

  if (
    /architecture|urban planning|urban design/.test(t)
  )
    return 'Architecture / Urban Planning';

  if (
    /computer|computing|informatics|software|artificial intelligence|machine learning|data science|cyber|information technology/.test(t)
  )
    return 'Computer Science / IT';

  if (
    /business|management|marketing|finance|accounting|economics|commerce|entrepreneurship|supply chain|logistics|project management/.test(t)
  )
    return 'Business / Management';

  if (
    /mechanical|mechatronic|robotics|automotive/.test(t)
  )
    return 'Mechanical / Mechatronics Engineering';

  if (
    /electrical|electronic|telecommunication|embedded systems/.test(t)
  )
    return 'Electrical / Electronic Engineering';

  if (
    /chemical engineering|biochemical engineering|process engineering/.test(t)
  )
    return 'Chemical Engineering';

  if (
    /industrial engineering|manufacturing|production engineering/.test(t)
  )
    return 'Industrial Engineering';

  if (
    /\bengineering\b/.test(t)
  )
    return 'Engineering';

  if (
    /environment|sustainability|renewable|energy|climate/.test(t)
  )
    return 'Environment / Sustainability';

  if (
    /medicine|medical|pharmacy|public health|health science|nursing|dentistry/.test(t)
  )
    return 'Health / Medicine';

  if (
    /biology|biotechnology|molecular|biomedical|life science|genetics|microbiology/.test(t)
  )
    return 'Life Sciences / Biotechnology';

  if (
    /chemistry/.test(t)
  )
    return 'Chemistry';

  if (
    /physics|quantum/.test(t)
  )
    return 'Physics';

  if (
    /mathematics|statistics|mathematical/.test(t)
  )
    return 'Mathematics / Statistics';

  if (
    /psychology/.test(t)
  )
    return 'Psychology';

  if (
    /political science|international relations|public policy|European studies/.test(t)
  )
    return 'Political Science / International Relations';

  if (
    /communication|media|journalism/.test(t)
  )
    return 'Communication / Media';

  if (
    /education|teaching|pedagogy/.test(t)
  )
    return 'Education';

  if (
    /design|fine art|visual art|music|creative art/.test(t)
  )
    return 'Arts / Design';

  if (
    /agriculture|agricultural|food science|horticulture|forestry/.test(t)
  )
    return 'Agriculture / Food Science';

  return 'Other';
}

// ============================================================
// QUALITY SCORE
// ============================================================

function qualityScore(name, row) {
  let score = 0;

  if (DEGREE_SIGNAL.test(name))
    score += 4;

  if (FIELD_SIGNAL.test(name))
    score += 4;

  if (row.degree_level_hint)
    score += 2;

  if (name.length >= 10 && name.length <= 100)
    score += 2;

  if (
    /programme|program|degree|study|course/i.test(
      row.source_url || ''
    )
  )
    score += 1;

  return score;
}

// ============================================================
// CLEAN
// ============================================================

const accepted = [];
const rejected = [];

for (const row of rows) {
  const name =
    clean(row.programCandidate);

  let reason = null;

  if (!name || name.length < 4)
    reason = 'too_short';

  else if (name.length > 160)
    reason = 'too_long';

  else if (BAD_EXACT.test(name))
    reason = 'generic_navigation';

  else if (BAD_CONTEXT.test(name))
    reason = 'non_program_context';

  else if (NON_PROGRAM_ACTION.test(name))
    reason = 'action_text';

  else if (GENERIC.test(name))
    reason = 'generic_field_only';

  else if (
    !FIELD_SIGNAL.test(name) &&
    !DEGREE_SIGNAL.test(name)
  )
    reason = 'no_academic_signal';

  if (reason) {
    rejected.push({
      ...row,
      programCandidate: name,
      rejection_reason: reason,
    });

    continue;
  }

  const degreeLevel =
    inferLevel(name, row.degree_level_hint);

  const field =
    inferField(name);

  accepted.push({
    institution: row.institution,
    countryCode: row.countryCode,
    officialDomain: row.officialDomain,
    program_name: name,
    degree_level: degreeLevel,
    field_of_study: field,
    source_url: row.source_url,
    page_title: row.page_title,
    quality_score: qualityScore(name, row),
  });
}

// ============================================================
// DEDUPLICATE
//
// IMPORTANT:
// Deduplicate by institution + programme + degree level.
// The same programme appearing on 10 pages should not become
// 10 recommendations.
// ============================================================

const uniqueMap = new Map();

for (const row of accepted) {
  const dedupeKey =
    [
      row.countryCode,
      key(row.institution),
      key(row.program_name),
      row.degree_level,
    ].join('|');

  const previous =
    uniqueMap.get(dedupeKey);

  if (
    !previous ||
    row.quality_score > previous.quality_score
  ) {
    uniqueMap.set(dedupeKey, row);
  }
}

const cleanPrograms =
  [...uniqueMap.values()]
    .sort((a, b) =>
      a.institution.localeCompare(b.institution) ||
      a.program_name.localeCompare(b.program_name)
    );

// ============================================================
// OUTPUT
// ============================================================

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(cleanPrograms, null, 2) + '\n'
);

fs.writeFileSync(
  REJECTED_OUTPUT,
  JSON.stringify(rejected, null, 2) + '\n'
);

// ============================================================
// STATS
// ============================================================

const institutions =
  new Set(cleanPrograms.map(x => x.institution));

const byCountry = {};
const byLevel = {};
const byField = {};
const byUniversity = {};

for (const row of cleanPrograms) {
  byCountry[row.countryCode] =
    (byCountry[row.countryCode] || 0) + 1;

  byLevel[row.degree_level] =
    (byLevel[row.degree_level] || 0) + 1;

  byField[row.field_of_study] =
    (byField[row.field_of_study] || 0) + 1;

  byUniversity[row.institution] =
    (byUniversity[row.institution] || 0) + 1;
}

console.log('\n========================================');
console.log(' V3 CLEAN PROGRAMME CATALOGUE');
console.log('========================================');

console.log(`Raw candidates: ${rows.length}`);
console.log(`Clean programmes: ${cleanPrograms.length}`);
console.log(`Rejected/noise: ${rejected.length}`);
console.log(
  `Universities represented: ${institutions.size}`
);

console.log('\n=== BY LEVEL ===');

for (const [level, count] of
  Object.entries(byLevel)
    .sort((a, b) => b[1] - a[1])) {
  console.log(`${level}: ${count}`);
}

console.log('\n=== BY COUNTRY ===');

for (const [country, count] of
  Object.entries(byCountry).sort()) {
  console.log(`${country}: ${count}`);
}

console.log('\n=== BY FIELD ===');

for (const [field, count] of
  Object.entries(byField)
    .sort((a, b) => b[1] - a[1])) {
  console.log(`${field}: ${count}`);
}

console.log('\n=== UNIVERSITY COVERAGE ===');

for (const [institution, count] of
  Object.entries(byUniversity)
    .sort((a, b) => b[1] - a[1])) {
  console.log(`${institution}: ${count}`);
}

console.log('\nOutputs:');
console.log(`- ${OUTPUT}`);
console.log(`- ${REJECTED_OUTPUT}`);

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
