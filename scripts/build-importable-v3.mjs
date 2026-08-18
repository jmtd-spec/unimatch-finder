import fs from 'node:fs';

const input = 'scripts/data/catalogue-v3-final-approved.json';
const output = 'scripts/data/catalogue-v3-importable.json';

const rows = JSON.parse(fs.readFileSync(input, 'utf8'));

const rejectPhrases = [
  'public defence',
  'how to change the world',
  'key skills for sustainability',
  'build a strong foundation',
  'master the fundamentals',
  'in the field of business and economics:',
  'law faculty day',
  'law series',
  'education open education',
  'health, medicine and life sciences',
  'search results for',
  'official awarding',
  'award of diplomas',
  'master class',
  'memorandum in support',
  'support office',
  'blogs maastricht'
];

function rejectTitle(value = '') {
  const title = String(value).replace(/\s+/g, ' ').trim();
  const lower = title.toLowerCase();

  if (rejectPhrases.some(x => lower.includes(x))) return true;

  if (/[?!]$/.test(title)) return true;

  if (/@[a-z0-9.-]+\.[a-z]{2,}/i.test(title)) return true;

  const words = title.split(/\s+/);

  if (
    words.length > 14 &&
    /\b(is|are|will|should|can|has|have|build|learn|apply|takes)\b/i.test(title)
  ) {
    return true;
  }

  return false;
}

const accepted = rows.filter(
  row => !rejectTitle(row.program_name)
);

const rejected = rows.filter(
  row => rejectTitle(row.program_name)
);

fs.writeFileSync(
  output,
  JSON.stringify(accepted, null, 2) + '\n'
);

console.log('\n========================================');
console.log(' V3 IMPORTABLE CATALOGUE');
console.log('========================================');
console.log(`Input: ${rows.length}`);
console.log(`Importable: ${accepted.length}`);
console.log(`Rejected final noise: ${rejected.length}`);
console.log(
  `Universities: ${new Set(accepted.map(x => x.institution)).size}`
);

console.log('\n=== REJECTED ===');
for (const row of rejected) {
  console.log(`${row.institution} | ${row.program_name}`);
}

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
