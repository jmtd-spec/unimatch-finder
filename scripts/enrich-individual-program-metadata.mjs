import fs from 'node:fs';

const input = 'scripts/data/individual-program-candidates.json';
const output = 'scripts/data/enriched-individual-programs.json';

const rows = JSON.parse(fs.readFileSync(input, 'utf8'));

function textOf(row) {
  return [
    row.anchorText,
    row.pageTitle,
    row.programHint,
    row.program_hint,
    row.url,
    ...(Array.isArray(row.signals) ? row.signals : []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function degreeLevel(row) {
  const text = textOf(row);

  const master =
    /\bmaster(?:'s)?\b|\bmsc\b|\bm\.sc\b|\bma\b|\bmba\b/.test(text) ||
    row.signals?.includes('master');

  const bachelor =
    /\bbachelor(?:'s)?\b|\bbsc\b|\bb\.sc\b|\bba\b|\bundergraduate\b/.test(text) ||
    row.signals?.includes('bachelor');

  // If page explicitly contains both (integrated degree etc.),
  // do not guess automatically.
  if (master && bachelor) return null;

  if (master) return 'postgraduate';
  if (bachelor) return 'undergraduate';

  return null;
}

function programmeName(row) {
  const raw =
    row.anchorText ||
    row.programHint ||
    row.program_hint ||
    row.pageTitle ||
    null;

  if (!raw) return null;

  return String(raw)
    .replace(/\s+/g, ' ')
    .trim();
}

function sourceIsUniversity(row) {
  if (
    row.institution === 'Poland StudyFinder' ||
    row.officialDomain === 'study.gov.pl'
  ) {
    return false;
  }

  return true;
}

const enriched = rows.map(row => ({
  ...row,
  normalized_program_name: programmeName(row),
  normalized_degree_level: degreeLevel(row),
  eligible_for_production_pipeline:
    sourceIsUniversity(row) &&
    Boolean(programmeName(row)) &&
    Boolean(degreeLevel(row)),
}));

fs.writeFileSync(
  output,
  JSON.stringify(enriched, null, 2) + '\n'
);

const eligible = enriched.filter(
  x => x.eligible_for_production_pipeline
);

const blocked = enriched.filter(
  x => !x.eligible_for_production_pipeline
);

const byCountry = {};

for (const row of eligible) {
  const c = row.countryCode || 'UNKNOWN';
  byCountry[c] = (byCountry[c] || 0) + 1;
}

const byLevel = {};

for (const row of eligible) {
  const l = row.normalized_degree_level;
  byLevel[l] = (byLevel[l] || 0) + 1;
}

console.log('');
console.log('========================================');
console.log(' ENRICHED PROGRAMME CATALOGUE');
console.log('========================================');

console.log(`Input: ${rows.length}`);
console.log(`Eligible: ${eligible.length}`);
console.log(`Blocked/ambiguous: ${blocked.length}`);

console.log('');
console.log('=== ELIGIBLE BY LEVEL ===');

for (const [level, count] of Object.entries(byLevel)) {
  console.log(`${level}: ${count}`);
}

console.log('');
console.log('=== ELIGIBLE BY COUNTRY ===');

for (const [country, count] of Object.entries(byCountry).sort()) {
  console.log(`${country}: ${count}`);
}

console.log('');
console.log('=== SAMPLE ELIGIBLE ===');

for (const row of eligible.slice(0, 30)) {
  console.log(
    `${row.countryCode} | ${row.normalized_degree_level} | ` +
    `${row.institution} | ${row.normalized_program_name}`
  );
}

console.log('');
console.log('✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
