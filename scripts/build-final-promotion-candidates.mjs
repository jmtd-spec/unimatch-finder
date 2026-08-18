import fs from 'node:fs';

const individual = JSON.parse(
  fs.readFileSync(
    'scripts/data/individual-program-candidates.json',
    'utf8'
  )
);

const qualityText = fs.readFileSync(
  '/tmp/mass-quality-gate.txt',
  'utf8'
);

// ------------------------------------------------------------
// Parse JSON objects from quality-gate output
// ------------------------------------------------------------

const qualityObjects = [];

let depth = 0;
let start = null;
let inString = false;
let escaped = false;

for (let i = 0; i < qualityText.length; i++) {
  const c = qualityText[i];

  if (inString) {
    if (escaped) {
      escaped = false;
    } else if (c === '\\') {
      escaped = true;
    } else if (c === '"') {
      inString = false;
    }

    continue;
  }

  if (c === '"') {
    inString = true;
    continue;
  }

  if (c === '{') {
    if (depth === 0) start = i;
    depth++;
  }

  if (c === '}') {
    depth--;

    if (depth === 0 && start !== null) {
      const raw = qualityText.slice(start, i + 1);

      try {
        const obj = JSON.parse(raw);

        if (
          obj.university_name &&
          obj.program_hint &&
          obj.overall_status
        ) {
          qualityObjects.push(obj);
        }
      } catch {}

      start = null;
    }
  }
}

// ------------------------------------------------------------
// Normalization helpers
// ------------------------------------------------------------

function norm(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function candidateTitle(row) {
  return (
    row.programHint ||
    row.program_hint ||
    row.anchorText ||
    row.pageTitle ||
    ''
  );
}

function candidateUrl(row) {
  return row.url || row.source_url || '';
}

// ------------------------------------------------------------
// Build accepted individual-program keys
// ------------------------------------------------------------

const individualByUrl = new Map();

for (const row of individual) {
  const url = candidateUrl(row);

  if (url) {
    individualByUrl.set(url, row);
  }
}

// ------------------------------------------------------------
// Final intersection
// ------------------------------------------------------------

const final = [];
const rejected = [];

for (const quality of qualityObjects) {
  if (
    quality.overall_status !==
    'candidate_ready_for_promotion_review'
  ) {
    continue;
  }

  const sourceUrls = String(
    quality.source_url || ''
  )
    .split('|')
    .map(x => x.trim())
    .filter(Boolean);

  const individualMatch = sourceUrls
    .map(url => individualByUrl.get(url))
    .find(Boolean);

  if (!individualMatch) {
    rejected.push({
      university_name: quality.university_name,
      program_hint: quality.program_hint,
      source_url: quality.source_url,
      reason:
        'ready_quality_gate_but_not_confirmed_individual_program'
    });

    continue;
  }

  // Extra safety against obviously generic titles.
  const title = candidateTitle(individualMatch);

  if (
    /^(faculty|school|department|study programmes?|programmes?|bachelor|master|apply|admission|faq)/i.test(
      title.trim()
    ) ||
    /\bhow to apply\b/i.test(title) ||
    /^letters, history, philosophy and theology$/i.test(title)
  ) {
    rejected.push({
      university_name: quality.university_name,
      program_hint: quality.program_hint,
      source_url: quality.source_url,
      reason: 'generic_title_safety_filter'
    });

    continue;
  }

  final.push({
    university_name: quality.university_name,
    program_name: quality.program_hint,

    countryCode:
      individualMatch.countryCode || null,

    source_url: quality.source_url,

    tuition: quality.tuition,
    language: quality.language,
    deadline: quality.deadline,
    intake: quality.intake,
    documents: quality.documents,
    admission: quality.admission,

    overall_status:
      quality.overall_status,

    promotion_status:
      'approved_candidate_not_yet_promoted'
  });
}

fs.writeFileSync(
  'scripts/data/final-promotion-candidates.json',
  JSON.stringify(final, null, 2) + '\n'
);

fs.writeFileSync(
  'scripts/data/final-promotion-rejected.json',
  JSON.stringify(rejected, null, 2) + '\n'
);

// ------------------------------------------------------------
// Summary
// ------------------------------------------------------------

const byCountry = {};

for (const row of final) {
  const country = row.countryCode || 'UNKNOWN';
  byCountry[country] =
    (byCountry[country] || 0) + 1;
}

console.log('');
console.log('========================================');
console.log(' FINAL PROMOTION CANDIDATES');
console.log('========================================');

console.log(`Ready after quality gate: ${
  qualityObjects.filter(
    x =>
      x.overall_status ===
      'candidate_ready_for_promotion_review'
  ).length
}`);

console.log(`Final accepted: ${final.length}`);
console.log(`Rejected by final safety: ${rejected.length}`);

console.log('');
console.log('=== FINAL BY COUNTRY ===');

for (const [country, count] of
  Object.entries(byCountry).sort()) {
  console.log(`${country}: ${count}`);
}

console.log('');
console.log('=== FINAL PROGRAMMES ===');

for (const row of final) {
  console.log(
    `✅ ${row.countryCode || '?'} | ` +
    `${row.university_name} | ` +
    `${row.program_name}`
  );

  console.log(
    `   tuition: ${
      row.tuition?.value ||
      'Check university website'
    }`
  );

  console.log(
    `   ${row.source_url}`
  );
}

console.log('');
console.log('✅ NOTHING PROMOTED YET');
