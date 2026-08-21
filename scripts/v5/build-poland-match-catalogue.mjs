import fs from 'node:fs';
import path from 'node:path';

const INPUT =
  'scripts/data/v5-normalized/poland-radon-programmes.json';

const READY =
  'scripts/data/v5-match-ready/poland-programmes.json';

const ENRICH =
  'scripts/data/v5-enrichment/poland-programmes.json';

const data = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const rows = Array.isArray(data.programmes)
  ? data.programmes
  : [];

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function usableProgramme(row) {
  return (
    clean(row.program_name) &&
    clean(row.university_name) &&
    ['undergraduate', 'postgraduate'].includes(
      row.degree_level
    )
  );
}

/*
 * IMPORTANT:
 *
 * We do NOT reject programmes because tuition,
 * language, intake or admission requirements
 * are currently missing.
 *
 * Those fields are enrichment metadata.
 */
const active = rows.filter(
  row => row.programme_status === 'active'
);

const ready = [];
const enrichment = [];

for (const row of active) {
  if (!usableProgramme(row)) {
    enrichment.push({
      ...row,
      enrichment_reason:
        'CORE_PROGRAMME_METADATA_INCOMPLETE',
    });

    continue;
  }

  const missing = [];

  if (!row.language)
    missing.push('language');

  if (!row.tuition)
    missing.push('tuition');

  if (!row.intake)
    missing.push('intake');

  if (!row.admission_requirements)
    missing.push('admission_requirements');

  /*
   * Programme remains searchable even when
   * enrichment metadata is missing.
   */
  ready.push({
    ...row,

    // Academic discovery/matching is allowed because the
    // programme itself, institution and degree level are known.
    academic_match_enabled: true,

    // Eligibility must NOT be inferred from missing metadata.
    eligibility_match_enabled:
      missing.length === 0,

    eligibility_status:
      missing.length === 0
        ? 'ready'
        : 'pending_enrichment',

    enrichment_status:
      missing.length === 0
        ? 'complete'
        : 'partial',

    missing_metadata: missing,
  });
}

/*
 * Exact dedupe safety.
 */
const finalReady = [];
const seen = new Set();

for (const row of ready) {
  const key = [
    row.countryCode,
    row.course_uuid,
    row.university_name,
    row.program_name,
    row.degree_level,
  ]
    .join('|')
    .toLowerCase();

  if (seen.has(key))
    continue;

  seen.add(key);
  finalReady.push(row);
}

const universities = new Set(
  finalReady
    .map(row => row.university_name)
    .filter(Boolean)
);

const stats = {
  generated_at:
    new Date().toISOString(),

  normalized_input:
    rows.length,

  active_input:
    active.length,

  match_ready:
    finalReady.length,

  enrichment_only:
    enrichment.length,

  universities:
    universities.size,

  undergraduate:
    finalReady.filter(
      row =>
        row.degree_level ===
        'undergraduate'
    ).length,

  postgraduate:
    finalReady.filter(
      row =>
        row.degree_level ===
        'postgraduate'
    ).length,

  missing_language:
    finalReady.filter(
      row => !row.language
    ).length,

  missing_tuition:
    finalReady.filter(
      row => !row.tuition
    ).length,

  missing_intake:
    finalReady.filter(
      row => !row.intake
    ).length,
};

fs.mkdirSync(
  path.dirname(READY),
  { recursive: true }
);

fs.mkdirSync(
  path.dirname(ENRICH),
  { recursive: true }
);

fs.writeFileSync(
  READY,
  JSON.stringify(
    {
      metadata: {
        ...stats,
        source:
          'RAD-on POL-on official API',
      },

      programmes: finalReady,
    },
    null,
    2
  )
);

fs.writeFileSync(
  ENRICH,
  JSON.stringify(
    {
      metadata: {
        generated_at:
          stats.generated_at,

        records:
          enrichment.length,
      },

      programmes: enrichment,
    },
    null,
    2
  )
);

console.log('');
console.log('======================================');
console.log(' V5.5 POLAND MATCH CATALOGUE');
console.log('======================================');

console.log(
  `Normalized input:   ${stats.normalized_input}`
);

console.log(
  `Active programmes:  ${stats.active_input}`
);

console.log(
  `MATCH READY:        ${stats.match_ready}`
);

console.log(
  `Enrichment only:    ${stats.enrichment_only}`
);

console.log(
  `Universities:       ${stats.universities}`
);

console.log('');
console.log('=== LEVEL ===');

console.log(
  `Undergraduate:      ${stats.undergraduate}`
);

console.log(
  `Postgraduate:       ${stats.postgraduate}`
);

console.log('');
console.log('=== MISSING ENRICHMENT ===');

console.log(
  `Language:           ${stats.missing_language}`
);

console.log(
  `Tuition:            ${stats.missing_tuition}`
);

console.log(
  `Intake:             ${stats.missing_intake}`
);

console.log('');
console.log('=== MATCH READY SAMPLE ===');

for (const row of finalReady.slice(0, 30)) {
  console.log(
    `• ${row.university_name} | ${row.program_name} | ${row.degree_level} | ${row.field_of_study}`
  );
}

console.log('');
console.log(`Created: ${READY}`);
console.log(`Created: ${ENRICH}`);

console.log('');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
