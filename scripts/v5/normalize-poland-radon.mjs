import fs from 'node:fs';
import path from 'node:path';

const INPUT =
  'scripts/data/v5-raw/poland-radon-programmes.json';

const OUTPUT =
  'scripts/data/v5-normalized/poland-radon-programmes.json';

const REVIEW =
  'scripts/data/v5-normalized/poland-radon-review.json';

const raw = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const rows = Array.isArray(raw.programmes)
  ? raw.programmes
  : [];

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeLevel(row) {
  const text = clean(row.levelName).toLowerCase();

  // Polish degree terminology from the official source.
  if (
    text.includes('pierwszego stopnia') ||
    text.includes('jednolite magisterskie')
  ) {
    return 'undergraduate';
  }

  if (
    text.includes('drugiego stopnia') ||
    text.includes('podyplom')
  ) {
    return 'postgraduate';
  }

  return 'unknown';
}

function normalizeStatus(row) {
  const value = clean(row.currentStatusName).toLowerCase();

  if (
    value.includes('prowadzone') ||
    value.includes('prowadzony') ||
    value.includes('active')
  ) {
    return 'active';
  }

  if (
    value.includes('zlikwid') ||
    value.includes('wygasz') ||
    value.includes('closed') ||
    value.includes('inactive')
  ) {
    return 'inactive';
  }

  return 'unknown';
}

function getDiscipline(row) {
  const disciplines = Array.isArray(row.disciplines)
    ? row.disciplines
    : [];

  const leading =
    disciplines.find(
      item =>
        clean(item.disciplineLeading).toLowerCase() === 'tak'
    ) ??
    disciplines
      .slice()
      .sort(
        (a, b) =>
          Number(b.disciplinePercentageShare ?? 0) -
          Number(a.disciplinePercentageShare ?? 0)
      )[0];

  return clean(leading?.disciplineName);
}

function isObviousNoise(row) {
  const name = clean(row.courseName);

  if (!name) {
    return {
      noise: true,
      reason: 'EMPTY_PROGRAMME_NAME',
    };
  }

  // Extremely conservative:
  // reject only obvious placeholders.
  if (
    /^(xx|xxx|test|testowy|brak|n\/a|none|null|-+)$/i.test(name)
  ) {
    return {
      noise: true,
      reason: 'OBVIOUS_PLACEHOLDER',
    };
  }

  return {
    noise: false,
    reason: null,
  };
}

const accepted = [];
const review = [];

for (const row of rows) {
  const noise = isObviousNoise(row);

  const normalized = {
    source_country: 'PL',
    country: 'Poland',
    countryCode: 'PL',

    institution:
      clean(row.leadingInstitutionName) ||
      clean(row.mainInstitutionName),

    university_name:
      clean(row.leadingInstitutionName) ||
      clean(row.mainInstitutionName),

    program_name:
      clean(row.courseName),

    degree_level:
      normalizeLevel(row),

    field_of_study:
      getDiscipline(row) ||
      clean(row.iscedName) ||
      'Unknown',

    discipline:
      getDiscipline(row),

    isced_code:
      clean(row.iscedCode),

    isced_name:
      clean(row.iscedName),

    programme_profile:
      clean(row.profileName),

    programme_status:
      normalizeStatus(row),

    city:
      clean(row.leadingInstitutionCity),

    region:
      clean(row.leadingInstitutionVoivodeship),

    institution_kind:
      clean(row.mainInstitutionKind),

    course_uuid:
      clean(row.courseUuid),

    course_code:
      clean(row.courseCode),

    source_dataset: 'RAD-on POL-on',

    source_type: 'OFFICIAL_API',

    source_url:
      'https://radon.nauka.gov.pl/opendata/polon/courses',

    last_refresh:
      clean(row.lastRefresh),

    tuition: null,
    language: null,
    intake: null,
    admission_requirements: null,

    metadata_complete: false,

    raw_level_name:
      clean(row.levelName),

    raw_status:
      clean(row.currentStatusName),
  };

  if (noise.noise) {
    review.push({
      ...normalized,
      review_reason: noise.reason,
    });

    continue;
  }

  accepted.push(normalized);
}

/*
 * Exact dedupe only.
 * We intentionally avoid fuzzy dedupe because two universities
 * may legitimately offer programmes with identical names.
 */
const deduped = [];
const seen = new Set();

for (const row of accepted) {
  const key = [
    row.course_uuid,
    row.university_name,
    row.program_name,
    row.degree_level,
  ].join('|').toLowerCase();

  if (seen.has(key)) continue;

  seen.add(key);
  deduped.push(row);
}

const stats = {
  generated_at: new Date().toISOString(),

  source_records: rows.length,

  accepted_before_dedupe:
    accepted.length,

  normalized_records:
    deduped.length,

  review_records:
    review.length,

  active:
    deduped.filter(
      row => row.programme_status === 'active'
    ).length,

  inactive:
    deduped.filter(
      row => row.programme_status === 'inactive'
    ).length,

  unknown_status:
    deduped.filter(
      row => row.programme_status === 'unknown'
    ).length,

  undergraduate:
    deduped.filter(
      row => row.degree_level === 'undergraduate'
    ).length,

  postgraduate:
    deduped.filter(
      row => row.degree_level === 'postgraduate'
    ).length,

  unknown_level:
    deduped.filter(
      row => row.degree_level === 'unknown'
    ).length,

  universities:
    new Set(
      deduped
        .map(row => row.university_name)
        .filter(Boolean)
    ).size,
};

fs.mkdirSync(
  path.dirname(OUTPUT),
  { recursive: true }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      metadata: {
        ...stats,
        provenance: raw.metadata?.provenance ?? null,
      },
      programmes: deduped,
    },
    null,
    2
  )
);

fs.writeFileSync(
  REVIEW,
  JSON.stringify(
    {
      metadata: {
        generated_at: stats.generated_at,
        records: review.length,
      },
      programmes: review,
    },
    null,
    2
  )
);

console.log('');
console.log('======================================');
console.log(' V5.4 POLAND NORMALIZATION');
console.log('======================================');

console.log(`Source records:       ${stats.source_records}`);
console.log(`Normalized records:   ${stats.normalized_records}`);
console.log(`Review only:          ${stats.review_records}`);
console.log(`Universities:         ${stats.universities}`);

console.log('');
console.log('=== STATUS ===');
console.log(`Active:               ${stats.active}`);
console.log(`Inactive:             ${stats.inactive}`);
console.log(`Unknown:              ${stats.unknown_status}`);

console.log('');
console.log('=== DEGREE LEVEL ===');
console.log(`Undergraduate:        ${stats.undergraduate}`);
console.log(`Postgraduate:         ${stats.postgraduate}`);
console.log(`Unknown:              ${stats.unknown_level}`);

console.log('');
console.log('=== SAMPLE ===');

for (const row of deduped.slice(0, 20)) {
  console.log(
    `• ${row.university_name} | ${row.program_name} | ${row.degree_level} | ${row.field_of_study} | ${row.programme_status}`
  );
}

console.log('');
console.log('=== REVIEW ===');

for (const row of review.slice(0, 20)) {
  console.log(
    `• ${row.university_name} | ${row.program_name} | ${row.review_reason}`
  );
}

console.log('');
console.log(`Created: ${OUTPUT}`);
console.log(`Created: ${REVIEW}`);

console.log('');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
