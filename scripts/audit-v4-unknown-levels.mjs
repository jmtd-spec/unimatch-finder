import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v4-expanded.json';

const OUTPUT =
  'scripts/data/catalogue-v4-unknown-levels.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const unknown = rows.filter(
  row => row.degree_level === 'unknown'
);

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function evidence(row) {
  return [
    clean(row.program_name),
    clean(row.page_title),
    clean(row.programCandidate),
    clean(row.source_url),
    clean(row.route),
  ]
    .filter(Boolean)
    .join(' | ');
}

const recoverable = [];
const unresolved = [];

for (const row of unknown) {
  const text = evidence(row).toLowerCase();

  let inferred = null;
  let reason = null;

  if (
    /\b(bachelor|bachelor's|bsc|beng|ba|undergraduate|first cycle|grado|licence)\b/i.test(text)
  ) {
    inferred = 'undergraduate';
    reason = 'undergraduate-signal';
  }

  if (
    /\b(master|master's|msc|meng|mba|llm|postgraduate|graduate programme|second cycle)\b/i.test(text)
  ) {
    if (!inferred) {
      inferred = 'postgraduate';
      reason = 'postgraduate-signal';
    }
  }

  if (inferred) {
    recoverable.push({
      ...row,
      inferred_degree_level: inferred,
      inference_reason: reason,
    });
  } else {
    unresolved.push(row);
  }
}

const output = {
  total_unknown: unknown.length,
  recoverable: recoverable.length,
  unresolved: unresolved.length,
  recoverable_rows: recoverable,
  unresolved_rows: unresolved,
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(output, null, 2) + '\n'
);

console.log('');
console.log('========================================');
console.log(' V4 UNKNOWN DEGREE LEVEL AUDIT');
console.log('========================================');
console.log(`Unknown total: ${unknown.length}`);
console.log(`Recoverable:   ${recoverable.length}`);
console.log(`Unresolved:    ${unresolved.length}`);

console.log('');
console.log('=== RECOVERABLE SAMPLE ===');

for (const row of recoverable.slice(0, 30)) {
  console.log(
    `• ${row.program_name} -> ${row.inferred_degree_level}`
  );
}

console.log('');
console.log('=== UNRESOLVED SAMPLE ===');

for (const row of unresolved.slice(0, 40)) {
  console.log(
    `• ${row.institution ?? row.university_name} | ${row.program_name}`
  );
}

console.log('');
console.log('✅ No catalogue modified');
console.log('✅ Supabase untouched');
console.log(`Created: ${OUTPUT}`);
