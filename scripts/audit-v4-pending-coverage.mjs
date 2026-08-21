import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v4-2-needs-level.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

function clean(value = '') {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

const byField = {};
const byCountry = {};

for (const row of rows) {
  const field =
    clean(row.field_of_study) || 'Other';

  const country =
    clean(row.countryCode ?? row.country) || 'UNKNOWN';

  byField[field] =
    (byField[field] || 0) + 1;

  byCountry[country] =
    (byCountry[country] || 0) + 1;
}

console.log('');
console.log('==============================================');
console.log(' V4.5 PENDING PROGRAMME COVERAGE');
console.log('==============================================');

console.log(`Pending programmes: ${rows.length}`);

console.log('');
console.log('=== BY FIELD ===');

for (
  const [field, count] of
  Object.entries(byField)
    .sort((a, b) => b[1] - a[1])
) {
  console.log(
    `${field.padEnd(45)} ${String(count).padStart(4)}`
  );
}

console.log('');
console.log('=== BY COUNTRY ===');

for (
  const [country, count] of
  Object.entries(byCountry)
    .sort((a, b) => b[1] - a[1])
) {
  console.log(
    `${country.padEnd(8)} ${String(count).padStart(4)}`
  );
}

console.log('');
console.log('=== ENGINEERING PENDING SAMPLE ===');

const engineering = rows.filter(row =>
  /engineering|construction|architecture/i.test(
    `${row.program_name} ${row.field_of_study}`
  )
);

for (const row of engineering.slice(0, 80)) {
  console.log(
    `• ${row.institution ?? row.university_name} | ${row.program_name} | ${row.countryCode ?? row.country}`
  );
}

console.log('');
console.log('✅ Audit only');
console.log('✅ Supabase untouched');
console.log('✅ App untouched');
