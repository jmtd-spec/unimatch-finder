import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v4-expanded.json';

const READY =
  'scripts/data/catalogue-v4-2-match-ready.json';

const PENDING =
  'scripts/data/catalogue-v4-2-needs-level.json';

const REJECTED =
  'scripts/data/catalogue-v4-2-rejected-noise.json';

const STATS =
  'scripts/data/catalogue-v4-2-stats.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------
// TRUE NON-PROGRAMME SIGNALS
// ------------------------------------------------------------

const noisePatterns = [
  /\bworking papers?\b/i,
  /\bresearch centre\b/i,
  /\bresearch center\b/i,
  /\bresearch in\b/i,
  /\bresearch project\b/i,
  /\brector'?s office\b/i,
  /\bcommunication directorate\b/i,
  /\bpress and media\b/i,
  /\bfaculty of\b/i,
  /\bdepartment of\b/i,
  /\bcentre of\b/i,
  /\bcenter of\b/i,
  /\blaw on non-nationals\b/i,
  /\bpdf\b/i,
  /\bcertificate points?\b/i,
  /\bopen day\b/i,
  /\bwebinar\b/i,
  /\bconference\b/i,
  /\bnews\b/i,
  /\bcontact\b/i,
  /\bservices and health care\b/i,
  /\beducation & research faculties\b/i,
  /\baward of diplomas\b/i,
  /\bofficial awarding\b/i,
  /\bhow to apply\b/i,
  /\badmission requirements?\b/i,
  /\btuition fees?\b/i,
  /\bsupport office\b/i,
  /\bblogs?\b/i,
  /\bcareer paths?\b/i,
  /\bwas presented\b/i,
  /\bwas held\b/i,
];

// Short standalone university courses/modules.
// These are useful academically but are NOT degree programmes
// for our admission-matching product.
const shortCoursePatterns = [
  /\(\s*\d+\s*ects\s*\)/i,
  /\b\d+\s*ects\b/i,
  /\bcourse\b/i,
  /\bseminar\b/i,
  /\bworkshop\b/i,
];

// Obvious prose/sentences rather than programme names.
function looksLikeProse(title) {
  const words = title.split(/\s+/);

  // Strong degree/programme signals protect legitimate long programme titles.
  const strongProgrammeSignal =
    /\b(bachelor(?:'s)?|master(?:'s)?|bsc|msc|beng|meng|mba|llm|degree programme|degree program|joint master)\b/i.test(title);

  if (strongProgrammeSignal) {
    return false;
  }

  if (words.length >= 15) return true;

  if (
    /\b(i|we|you|your|our|their|they|students?)\b/i.test(title) &&
    /\b(am|is|are|was|were|have|has|can|will|should|choosing|study|learn)\b/i.test(title)
  ) {
    return true;
  }

  return false;
}

function isNoise(title) {
  if (!title || title.length < 3) return true;

  if (/https?:\/\/|@[a-z0-9.-]+\.[a-z]{2,}/i.test(title)) {
    return true;
  }

  if (noisePatterns.some(rx => rx.test(title))) {
    return true;
  }

  if (shortCoursePatterns.some(rx => rx.test(title))) {
    return true;
  }

  if (looksLikeProse(title)) {
    return true;
  }

  return false;
}

// ------------------------------------------------------------
// DEGREE INFERENCE
//
// IMPORTANT:
// We infer from PROGRAMME TITLE ONLY.
// We do NOT use URL text to guess the student's degree level.
// ------------------------------------------------------------

function inferDegreeFromTitle(title, existing) {
  const current = clean(existing).toLowerCase();

  if (
    current === 'undergraduate' ||
    current === 'postgraduate'
  ) {
    return {
      level: current,
      source: 'existing',
    };
  }

  const t = title.toLowerCase();

  const ug =
    /\bbachelor(?:'s)?\b|\bbsc\b|\bbeng\b|\bba\b|\blicence\b|\bgrado\b/.test(t);

  const pg =
    /\bmaster(?:'s)?\b|\bmsc\b|\bmeng\b|\bmba\b|\bllm\b|\bma\b/.test(t);

  if (ug && !pg) {
    return {
      level: 'undergraduate',
      source: 'title',
    };
  }

  if (pg && !ug) {
    return {
      level: 'postgraduate',
      source: 'title',
    };
  }

  // Some combined European programmes genuinely contain both.
  // Do not guess which stage the candidate is entering.
  return {
    level: 'unknown',
    source: null,
  };
}

// ------------------------------------------------------------
// PROGRAMME SIGNAL
// ------------------------------------------------------------

const academicSignal =
  /\b(engineering|architecture|mathematics|physics|chemistry|biology|biotechnology|computer science|informatics|data science|artificial intelligence|cybersecurity|finance|accounting|economics|marketing|management|business|law|psychology|medicine|pharmacy|nursing|public health|international relations|political science|communication|media|statistics|sustainability|environment|agriculture|design)\b/i;

function looksLikeProgramme(title, row) {
  if (
    /\b(bachelor|master|bsc|msc|beng|meng|mba|llm|degree|programme|program)\b/i.test(title)
  ) {
    return true;
  }

  if (academicSignal.test(title)) {
    return true;
  }

  if (
    clean(row.field_of_study) &&
    clean(row.field_of_study) !== 'Other'
  ) {
    return true;
  }

  return false;
}

// ------------------------------------------------------------
// CLASSIFY
// ------------------------------------------------------------

const ready = [];
const pending = [];
const rejected = [];

for (const original of rows) {
  const title = clean(original.program_name);

  if (isNoise(title)) {
    rejected.push({
      ...original,
      v4_2_status: 'rejected-noise',
    });
    continue;
  }

  if (!looksLikeProgramme(title, original)) {
    rejected.push({
      ...original,
      v4_2_status: 'rejected-not-programme',
    });
    continue;
  }

  const degree = inferDegreeFromTitle(
    title,
    original.degree_level
  );

  const next = {
    ...original,
    program_name: title,
    degree_level: degree.level,
    degree_level_source: degree.source,
  };

  if (degree.level === 'unknown') {
    pending.push({
      ...next,
      v4_2_status: 'needs-level-enrichment',
    });
  } else {
    ready.push({
      ...next,
      v4_2_status: 'match-ready',
    });
  }
}

// ------------------------------------------------------------
// DEDUPE
// ------------------------------------------------------------

function dedupe(rows) {
  return [
    ...new Map(
      rows.map(row => [
        [
          clean(row.institution ?? row.university_name)
            .toLowerCase(),
          clean(row.program_name).toLowerCase(),
          clean(row.degree_level).toLowerCase(),
        ].join('|'),
        row,
      ])
    ).values(),
  ];
}

const readyUnique = dedupe(ready);
const pendingUnique = dedupe(pending);
const rejectedUnique = dedupe(rejected);

// ------------------------------------------------------------
// CIVIL AUDIT
// ------------------------------------------------------------

const civil =
  /civil|structural|construction|building engineering|geotechnical|infrastructure engineering|transportation engineering/i;

const readyCivil = readyUnique.filter(row =>
  civil.test(
    `${row.program_name} ${row.field_of_study}`
  )
);

const pendingCivil = pendingUnique.filter(row =>
  civil.test(
    `${row.program_name} ${row.field_of_study}`
  )
);

// ------------------------------------------------------------
// WRITE
// ------------------------------------------------------------

const stats = {
  input: rows.length,
  match_ready: readyUnique.length,
  needs_level_enrichment: pendingUnique.length,
  rejected_noise: rejectedUnique.length,
  civil_match_ready: readyCivil.length,
  civil_needs_level: pendingCivil.length,
};

fs.writeFileSync(
  READY,
  JSON.stringify(readyUnique, null, 2) + '\n'
);

fs.writeFileSync(
  PENDING,
  JSON.stringify(pendingUnique, null, 2) + '\n'
);

fs.writeFileSync(
  REJECTED,
  JSON.stringify(rejectedUnique, null, 2) + '\n'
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
console.log(' V4.2 QUALITY CATALOGUE');
console.log('========================================');

console.log(`Input:                  ${stats.input}`);
console.log(`MATCH READY:            ${stats.match_ready}`);
console.log(`Needs level enrichment: ${stats.needs_level_enrichment}`);
console.log(`Rejected noise:         ${stats.rejected_noise}`);

console.log('');
console.log(`Civil MATCH READY:      ${stats.civil_match_ready}`);
console.log(`Civil pending level:    ${stats.civil_needs_level}`);

console.log('');
console.log('=== CIVIL READY SAMPLE ===');

for (const row of readyCivil.slice(0, 30)) {
  console.log(
    `• ${row.institution ?? row.university_name} | ${row.program_name} | ${row.degree_level}`
  );
}

console.log('');
console.log('=== CIVIL NEEDS LEVEL SAMPLE ===');

for (const row of pendingCivil.slice(0, 25)) {
  console.log(
    `• ${row.institution ?? row.university_name} | ${row.program_name}`
  );
}

console.log('');
console.log('=== REJECTED SAMPLE ===');

for (const row of rejectedUnique.slice(0, 30)) {
  console.log(
    `• ${row.institution ?? row.university_name} | ${row.program_name}`
  );
}

console.log('');
console.log('✅ Supabase untouched');
console.log('✅ App untouched');
console.log('✅ V3 untouched');
