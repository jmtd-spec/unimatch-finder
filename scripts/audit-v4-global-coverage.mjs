import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v4-2-match-ready.json';

const OUTPUT =
  'scripts/data/catalogue-v4-global-coverage.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

function clean(value = '') {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

const coverage = {};

for (const row of rows) {
  const field = clean(row.field_of_study) || 'Other';
  const level = clean(row.degree_level) || 'unknown';
  const country = clean(row.countryCode ?? row.country) || 'UNKNOWN';
  const university = clean(
    row.institution ?? row.university_name
  );

  if (!coverage[field]) {
    coverage[field] = {
      total: 0,
      undergraduate: 0,
      postgraduate: 0,
      countries: new Set(),
      universities: new Set(),
      programmes: [],
    };
  }

  const item = coverage[field];

  item.total++;

  if (level === 'undergraduate') {
    item.undergraduate++;
  }

  if (level === 'postgraduate') {
    item.postgraduate++;
  }

  item.countries.add(country);

  if (university) {
    item.universities.add(university);
  }

  item.programmes.push({
    university,
    programme: clean(row.program_name),
    level,
    country,
  });
}

const report = Object.entries(coverage)
  .map(([field, data]) => ({
    field,
    total: data.total,
    undergraduate: data.undergraduate,
    postgraduate: data.postgraduate,
    countries: data.countries.size,
    universities: data.universities.size,

    undergraduate_status:
      data.undergraduate >= 20
        ? 'STRONG'
        : data.undergraduate >= 10
          ? 'MEDIUM'
          : 'WEAK',

    postgraduate_status:
      data.postgraduate >= 20
        ? 'STRONG'
        : data.postgraduate >= 10
          ? 'MEDIUM'
          : 'WEAK',

    programmes: data.programmes,
  }))
  .sort((a, b) => b.total - a.total);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('==============================================');
console.log(' V4.4 GLOBAL PROGRAMME COVERAGE AUDIT');
console.log('==============================================');

console.log(`MATCH READY programmes: ${rows.length}`);
console.log(`Academic families:      ${report.length}`);

console.log('');
console.log(
  'FIELD'.padEnd(45) +
  'TOTAL'.padStart(7) +
  ' UG'.padStart(7) +
  ' PG'.padStart(7) +
  ' COUNTRIES'.padStart(11) +
  ' UNIS'.padStart(7)
);

console.log('-'.repeat(84));

for (const row of report) {
  console.log(
    row.field.slice(0, 44).padEnd(45) +
    String(row.total).padStart(7) +
    String(row.undergraduate).padStart(7) +
    String(row.postgraduate).padStart(7) +
    String(row.countries).padStart(11) +
    String(row.universities).padStart(7)
  );
}

console.log('');
console.log('=== UNDERGRADUATE COVERAGE ===');

for (const row of report) {
  const icon =
    row.undergraduate_status === 'STRONG'
      ? '✅'
      : row.undergraduate_status === 'MEDIUM'
        ? '⚠️'
        : '❌';

  console.log(
    `${icon} ${row.field}: ${row.undergraduate} (${row.undergraduate_status})`
  );
}

console.log('');
console.log('=== POSTGRADUATE COVERAGE ===');

for (const row of report) {
  const icon =
    row.postgraduate_status === 'STRONG'
      ? '✅'
      : row.postgraduate_status === 'MEDIUM'
        ? '⚠️'
        : '❌';

  console.log(
    `${icon} ${row.field}: ${row.postgraduate} (${row.postgraduate_status})`
  );
}

console.log('');
console.log('=== FIELDS BELOW 20 AT BOTH LEVELS ===');

const weakBoth = report.filter(
  row =>
    row.undergraduate < 20 &&
    row.postgraduate < 20
);

for (const row of weakBoth) {
  console.log(
    `• ${row.field} | UG ${row.undergraduate} | PG ${row.postgraduate} | ${row.countries} countries`
  );
}

console.log('');
console.log('=== COUNTRY COVERAGE ===');

const countryCounts = {};

for (const row of rows) {
  const country =
    clean(row.countryCode ?? row.country) || 'UNKNOWN';

  countryCounts[country] =
    (countryCounts[country] || 0) + 1;
}

for (
  const [country, count] of
  Object.entries(countryCounts)
    .sort((a, b) => b[1] - a[1])
) {
  console.log(`${country}: ${count}`);
}

console.log('');
console.log('✅ Audit only');
console.log('✅ Supabase untouched');
console.log('✅ Matching untouched');
console.log('✅ Production website untouched');
console.log(`Created: ${OUTPUT}`);
