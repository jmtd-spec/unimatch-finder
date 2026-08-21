import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v3-final-programs.json';

const OUTPUT =
  'scripts/data/catalogue-v4-expanded.json';

const REVIEW =
  'scripts/data/catalogue-v4-review.json';

const STATS =
  'scripts/data/catalogue-v4-stats.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

// ------------------------------------------------------------
// NORMALIZATION
// ------------------------------------------------------------

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;|&#039;|&apos;|&#8217;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------
// HARD NOISE ONLY
//
// V4 philosophy:
// Missing metadata is NOT a rejection reason.
// We reject only records that clearly do not look like programmes.
// ------------------------------------------------------------

const hardNoisePhrases = [
  'education fair',
  'education fairs',
  'open day',
  'webinar',
  'conference',
  'news',
  'student life',
  'staff',
  'vacancies',
  'how to apply',
  'application deadline',
  'admission criteria',
  'required documents',
  'programme finder',
  'program finder',
  'search results for',
  'scholarship opportunities',
  'tuition fees',
  'contact us',
  'research institute',
  'research laboratory',
  'technology transfer',
  'public defence',
  'award of diplomas',
  'official awarding',
  'master class',
  'law faculty day',
  'law series',
  'meeting with students',
  'was presented',
  'was held',
  'support office',
  'blogs maastricht',
];

const hardNoiseRegex = new RegExp(
  hardNoisePhrases
    .map((value) =>
      value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    )
    .join('|'),
  'i'
);

function isHardNoise(title) {
  if (!title || title.length < 3) {
    return true;
  }

  if (title.length > 180) {
    return true;
  }

  if (
    /https?:\/\/|@[a-z0-9.-]+\.[a-z]{2,}/i.test(title)
  ) {
    return true;
  }

  if (hardNoiseRegex.test(title)) {
    return true;
  }

  // Obvious question / article headline rather than programme.
  if (
    /[?!]$/.test(title) &&
    /\b(how|why|what|when|where|can|should|will)\b/i.test(title)
  ) {
    return true;
  }

  return false;
}

// ------------------------------------------------------------
// DEGREE LEVEL INFERENCE
// ------------------------------------------------------------

function inferLevel(title, existing) {
  const current = clean(existing).toLowerCase();

  if (
    current === 'undergraduate' ||
    current === 'postgraduate'
  ) {
    return current;
  }

  const t = title.toLowerCase();

  const undergraduate =
    /\bbachelor(?:'s)?\b|\bbsc\b|\bbeng\b|\bba\b|\blicence\b|\bgrado\b/.test(t);

  const postgraduate =
    /\bmaster(?:'s)?\b|\bmsc\b|\bmeng\b|\bmba\b|\bllm\b|\bma\b|\bmastere?\b/.test(t);

  if (undergraduate && !postgraduate) {
    return 'undergraduate';
  }

  if (postgraduate && !undergraduate) {
    return 'postgraduate';
  }

  return current || 'unknown';
}

// ------------------------------------------------------------
// FIELD INFERENCE
// Broad enough for matching, but does not invent a programme.
// ------------------------------------------------------------

function inferField(title, existing) {
  const t = title.toLowerCase();

  if (
    /civil engineering|structural engineering|construction engineering|construction management|building engineering|infrastructure engineering|geotechnical|transportation engineering/.test(t)
  ) {
    return 'Civil Engineering / Construction';
  }

  if (
    /computer science|computer engineering|software engineering|informatics|data science|artificial intelligence|machine learning|cyber ?security|information technology/.test(t)
  ) {
    return 'Computer Science / IT';
  }

  if (
    /mechanical engineering|mechatronic|robotic|automotive engineering/.test(t)
  ) {
    return 'Mechanical / Mechatronics Engineering';
  }

  if (
    /electrical engineering|electronic engineering|telecommunication|embedded systems|power engineering|control engineering/.test(t)
  ) {
    return 'Electrical / Electronic Engineering';
  }

  if (
    /chemical engineering|biochemical engineering|process engineering/.test(t)
  ) {
    return 'Chemical Engineering';
  }

  if (
    /industrial engineering|manufacturing engineering|production engineering/.test(t)
  ) {
    return 'Industrial Engineering';
  }

  if (
    /architecture|urban planning|urbanism/.test(t)
  ) {
    return 'Architecture / Urban Planning';
  }

  if (
    /business|management|marketing|finance|accounting|economics|logistics|supply chain|entrepreneurship/.test(t)
  ) {
    return 'Business / Management';
  }

  if (
    /environment|sustainability|renewable energy|climate/.test(t)
  ) {
    return 'Environment / Sustainability';
  }

  if (
    /biology|biotechnology|molecular|biomedical|microbiology|genetics|bioinformatics/.test(t)
  ) {
    return 'Life Sciences / Biotechnology';
  }

  if (
    /medicine|medical|pharmacy|public health|dentistry|nursing|health science/.test(t)
  ) {
    return 'Health / Medicine';
  }

  if (/\bchemistry\b/.test(t)) {
    return 'Chemistry';
  }

  if (/physics|quantum/.test(t)) {
    return 'Physics';
  }

  if (/mathematics|statistics|actuarial/.test(t)) {
    return 'Mathematics / Statistics';
  }

  if (/psychology/.test(t)) {
    return 'Psychology';
  }

  if (
    /international relations|political science|public policy/.test(t)
  ) {
    return 'Political Science / International Relations';
  }

  if (
    /communication|media|journalism/.test(t)
  ) {
    return 'Communication / Media';
  }

  if (
    /agriculture|agricultural|food science/.test(t)
  ) {
    return 'Agriculture / Food Science';
  }

  if (/\blaw\b|legal|llm/.test(t)) {
    return 'Law';
  }

  if (/\bengineering\b/.test(t)) {
    return 'Engineering';
  }

  return (
    clean(existing) ||
    'Other'
  );
}

// ------------------------------------------------------------
// BUILD EXPANDED CATALOGUE
// ------------------------------------------------------------

const accepted = [];
const review = [];

for (const original of rows) {
  const title = clean(
    original.program_name ??
    original.programCandidate ??
    original.title
  );

  if (isHardNoise(title)) {
    review.push({
      ...original,
      v4_status: 'review',
      v4_reason: 'hard-noise',
    });

    continue;
  }

  const institution = clean(
    original.institution ??
    original.university_name
  );

  const country =
    clean(original.countryCode) ||
    clean(original.country);

  const sourceUrl =
    clean(original.source_url);

  // These are identity problems, not merely missing metadata.
  // Keep them in REVIEW rather than silently importing them.
  if (!institution || !country || !sourceUrl) {
    review.push({
      ...original,
      program_name: title,
      v4_status: 'review',
      v4_reason: !institution
        ? 'missing-institution'
        : !country
          ? 'missing-country'
          : 'missing-source-url',
    });

    continue;
  }

  const degreeLevel = inferLevel(
    title,
    original.degree_level
  );

  const fieldOfStudy = inferField(
    title,
    original.field_of_study ??
    original.field_area
  );

  accepted.push({
    ...original,

    program_name: title,

    degree_level: degreeLevel,

    field_of_study: fieldOfStudy,

    // Missing enrichment data stays missing.
    // It must never cause programme rejection.
    tuition_amount:
      original.tuition_amount ?? null,

    tuition_currency:
      original.tuition_currency ?? null,

    next_intake_date:
      original.next_intake_date ?? null,

    application_deadline:
      original.application_deadline ?? null,

    language:
      original.language ?? null,

    minimum_grade:
      original.minimum_grade ?? null,

    v4_status: 'accepted',
  });
}

// ------------------------------------------------------------
// DEDUPLICATION
// ------------------------------------------------------------

const unique = [
  ...new Map(
    accepted.map((row) => [
      [
        clean(
          row.institution ??
          row.university_name
        ).toLowerCase(),

        clean(row.program_name).toLowerCase(),

        clean(row.degree_level).toLowerCase(),
      ].join('|'),

      row,
    ])
  ).values(),
];

// ------------------------------------------------------------
// STATISTICS
// ------------------------------------------------------------

const byCountry = {};
const byField = {};
const byLevel = {};

for (const row of unique) {
  const country =
    row.countryCode ||
    row.country ||
    'UNKNOWN';

  const field =
    row.field_of_study ||
    'Other';

  const level =
    row.degree_level ||
    'unknown';

  byCountry[country] =
    (byCountry[country] || 0) + 1;

  byField[field] =
    (byField[field] || 0) + 1;

  byLevel[level] =
    (byLevel[level] || 0) + 1;
}

const civilRegex =
  /civil|structural|construction|building engineering|infrastructure|geotechnical|transportation engineering/i;

const civilPrograms = unique.filter((row) =>
  civilRegex.test(
    `${row.program_name} ${row.field_of_study}`
  )
);

const missing = {
  degree_level: unique.filter(
    (x) => x.degree_level === 'unknown'
  ).length,

  field_of_study: unique.filter(
    (x) => !x.field_of_study || x.field_of_study === 'Other'
  ).length,

  language: unique.filter(
    (x) => !x.language
  ).length,

  tuition: unique.filter(
    (x) =>
      x.tuition_amount == null &&
      !x.tuition_display
  ).length,

  intake: unique.filter(
    (x) => !x.next_intake_date
  ).length,
};

const stats = {
  source_records: rows.length,
  accepted_before_dedupe: accepted.length,
  expanded_catalogue: unique.length,
  review: review.length,
  universities: new Set(
    unique.map((x) =>
      clean(
        x.institution ??
        x.university_name
      )
    )
  ).size,
  civil_family_programs: civilPrograms.length,
  missing,
  byLevel,
  byCountry,
  byField,
};

// ------------------------------------------------------------
// WRITE FILES
// ------------------------------------------------------------

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(unique, null, 2) + '\n'
);

fs.writeFileSync(
  REVIEW,
  JSON.stringify(review, null, 2) + '\n'
);

fs.writeFileSync(
  STATS,
  JSON.stringify(stats, null, 2) + '\n'
);

// ------------------------------------------------------------
// REPORT
// ------------------------------------------------------------

console.log('');
console.log('========================================');
console.log(' V4 EXPANDED CATALOGUE — AUDIT ONLY');
console.log('========================================');

console.log(`Source records:        ${rows.length}`);
console.log(`Accepted pre-dedupe:   ${accepted.length}`);
console.log(`Expanded catalogue:    ${unique.length}`);
console.log(`Review only:           ${review.length}`);
console.log(`Universities:          ${stats.universities}`);
console.log(`Civil-family programs: ${civilPrograms.length}`);

console.log('');
console.log('=== MISSING METADATA (NOT REJECTED) ===');

for (const [key, value] of Object.entries(missing)) {
  console.log(`${key}: ${value}`);
}

console.log('');
console.log('=== BY LEVEL ===');

for (
  const [key, value] of
  Object.entries(byLevel).sort((a, b) => b[1] - a[1])
) {
  console.log(`${key}: ${value}`);
}

console.log('');
console.log('=== TOP FIELDS ===');

for (
  const [key, value] of
  Object.entries(byField)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
) {
  console.log(`${key}: ${value}`);
}

console.log('');
console.log('=== CIVIL SAMPLE ===');

for (const row of civilPrograms.slice(0, 30)) {
  console.log(
    `• ${row.institution ?? row.university_name} | ${row.program_name} | ${row.degree_level} | ${row.countryCode ?? row.country}`
  );
}

console.log('');
console.log('✅ V3 untouched');
console.log('✅ Supabase untouched');
console.log('✅ App.tsx untouched');
console.log('✅ Production website untouched');
console.log('');
console.log(`Created: ${OUTPUT}`);
console.log(`Created: ${REVIEW}`);
console.log(`Created: ${STATS}`);
