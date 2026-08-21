import fs from 'node:fs';

const FILE =
  'scripts/data/v5-normalized/italy-programmes.json';

const rows = JSON.parse(
  fs.readFileSync(FILE, 'utf8')
);

function clean(value = '') {
  return String(value ?? '').trim();
}

const missingClass =
  rows.filter(row => !row.degree_class_name);

const encodingProblems =
  rows.filter(row => {
    const text = [
      row.institution,
      row.program_name,
      row.degree_class_name,
      row.field_of_study,
      row.city,
    ].join(' ');

    return (
      text.includes('\uFFFD') ||
      /Ã.|Â.|â€™|â€œ|â€|�/.test(text)
    );
  });

const missingClassCodes = {};

for (const row of missingClass) {
  const code =
    clean(row.degree_class_code) || 'EMPTY';

  missingClassCodes[code] =
    (missingClassCodes[code] || 0) + 1;
}

const topMissingCodes =
  Object.entries(missingClassCodes)
    .sort((a, b) => b[1] - a[1]);

const duplicateKeys = new Map();

for (const row of rows) {
  const key = [
    clean(row.institution).toLowerCase(),
    clean(row.program_name).toLowerCase(),
    clean(row.degree_level),
    clean(row.city).toLowerCase(),
  ].join('|');

  duplicateKeys.set(
    key,
    (duplicateKeys.get(key) || 0) + 1
  );
}

const duplicates =
  [...duplicateKeys.entries()]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1]);

console.log('');
console.log('======================================');
console.log(' V5.16 ITALY QUALITY AUDIT');
console.log('======================================');

console.log(`Programmes:              ${rows.length}`);
console.log(`Missing class metadata:  ${missingClass.length}`);
console.log(`Encoding problems:       ${encodingProblems.length}`);
console.log(`Duplicate identities:    ${duplicates.length}`);

console.log('');
console.log('=== MISSING CLASS CODES ===');

for (const [code, count] of topMissingCodes.slice(0, 50)) {
  console.log(
    `${String(count).padStart(5)} | ${code}`
  );
}

console.log('');
console.log('=== MISSING CLASS SAMPLE ===');

for (const row of missingClass.slice(0, 30)) {
  console.log(
    `• ${row.degree_class_code ?? '?'} | ${row.degree_type_original ?? '?'} | ${row.institution} | ${row.program_name}`
  );
}

console.log('');
console.log('=== ENCODING PROBLEM SAMPLE ===');

if (!encodingProblems.length) {
  console.log('None');
} else {
  for (const row of encodingProblems.slice(0, 40)) {
    console.log(
      `• ${row.institution} | ${row.program_name}`
    );
  }
}

console.log('');
console.log('=== DUPLICATE SAMPLE ===');

if (!duplicates.length) {
  console.log('None');
} else {
  for (const [key, count] of duplicates.slice(0, 30)) {
    console.log(`${count}x | ${key}`);
  }
}

console.log('');
console.log('🔒 Audit only');
console.log('🔒 Network NOT USED');
console.log('🔒 Catalogue NOT MODIFIED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
