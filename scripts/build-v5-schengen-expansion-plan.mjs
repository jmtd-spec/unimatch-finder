import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v4-2-match-ready.json';

const OUTPUT =
  'scripts/data/catalogue-v5-schengen-expansion-plan.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const SCHENGEN = [
  { code: 'AT', name: 'Austria' },
  { code: 'BE', name: 'Belgium' },
  { code: 'BG', name: 'Bulgaria' },
  { code: 'HR', name: 'Croatia' },
  { code: 'CZ', name: 'Czechia' },
  { code: 'DK', name: 'Denmark' },
  { code: 'EE', name: 'Estonia' },
  { code: 'FI', name: 'Finland' },
  { code: 'FR', name: 'France' },
  { code: 'DE', name: 'Germany' },
  { code: 'GR', name: 'Greece' },
  { code: 'HU', name: 'Hungary' },
  { code: 'IS', name: 'Iceland' },
  { code: 'IT', name: 'Italy' },
  { code: 'LV', name: 'Latvia' },
  { code: 'LI', name: 'Liechtenstein' },
  { code: 'LT', name: 'Lithuania' },
  { code: 'LU', name: 'Luxembourg' },
  { code: 'MT', name: 'Malta' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'NO', name: 'Norway' },
  { code: 'PL', name: 'Poland' },
  { code: 'PT', name: 'Portugal' },
  { code: 'RO', name: 'Romania' },
  { code: 'SK', name: 'Slovakia' },
  { code: 'SI', name: 'Slovenia' },
  { code: 'ES', name: 'Spain' },
  { code: 'SE', name: 'Sweden' },
  { code: 'CH', name: 'Switzerland' },
];

const PRIORITY_FIELDS = [
  'Civil Engineering / Construction',
  'Mechanical / Mechatronics Engineering',
  'Electrical / Electronic Engineering',
  'Chemical Engineering',
  'Industrial Engineering',
  'Architecture / Urban Planning',
  'Health / Medicine',
  'Agriculture / Food Science',
  'Computer Science / IT',
  'Business / Management',
  'Environment / Sustainability',
];

function clean(value = '') {
  return String(value ?? '').trim();
}

const countryStats = new Map();

for (const country of SCHENGEN) {
  countryStats.set(country.code, {
    code: country.code,
    name: country.name,
    total: 0,
    undergraduate: 0,
    postgraduate: 0,
    fields: {},
    universities: new Set(),
  });
}

for (const row of rows) {
  const code = clean(row.countryCode ?? row.country);

  if (!countryStats.has(code)) {
    continue;
  }

  const item = countryStats.get(code);

  item.total++;

  if (row.degree_level === 'undergraduate') {
    item.undergraduate++;
  }

  if (row.degree_level === 'postgraduate') {
    item.postgraduate++;
  }

  const field =
    clean(row.field_of_study) || 'Other';

  item.fields[field] =
    (item.fields[field] || 0) + 1;

  const university =
    clean(row.institution ?? row.university_name);

  if (university) {
    item.universities.add(university);
  }
}

const plan = [];

for (const item of countryStats.values()) {
  const fieldGaps = [];

  for (const field of PRIORITY_FIELDS) {
    const count = item.fields[field] || 0;

    if (count < 5) {
      fieldGaps.push({
        field,
        current: count,
        target_minimum: 5,
      });
    }
  }

  let priority = 'LOW';

  if (item.total === 0) {
    priority = 'CRITICAL';
  } else if (item.total < 10) {
    priority = 'HIGH';
  } else if (item.total < 25) {
    priority = 'MEDIUM';
  }

  plan.push({
    code: item.code,
    country: item.name,
    current_programmes: item.total,
    undergraduate: item.undergraduate,
    postgraduate: item.postgraduate,
    universities: item.universities.size,
    priority,
    field_gaps: fieldGaps,
  });
}

plan.sort((a, b) => {
  const order = {
    CRITICAL: 0,
    HIGH: 1,
    MEDIUM: 2,
    LOW: 3,
  };

  return (
    order[a.priority] - order[b.priority] ||
    a.current_programmes - b.current_programmes
  );
});

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(plan, null, 2) + '\n'
);

console.log('');
console.log('==============================================');
console.log(' V5 SCHENGEN EXPANSION PLAN');
console.log('==============================================');

console.log(
  'COUNTRY'.padEnd(22) +
  'CODE'.padEnd(7) +
  'TOTAL'.padStart(7) +
  ' UG'.padStart(7) +
  ' PG'.padStart(7) +
  ' UNIS'.padStart(7) +
  ' PRIORITY'.padStart(12)
);

console.log('-'.repeat(70));

for (const row of plan) {
  console.log(
    row.country.padEnd(22) +
    row.code.padEnd(7) +
    String(row.current_programmes).padStart(7) +
    String(row.undergraduate).padStart(7) +
    String(row.postgraduate).padStart(7) +
    String(row.universities).padStart(7) +
    row.priority.padStart(12)
  );
}

console.log('');
console.log('=== CRITICAL / HIGH PRIORITY COUNTRIES ===');

for (const row of plan.filter(
  x => x.priority === 'CRITICAL' || x.priority === 'HIGH'
)) {
  console.log(
    `• ${row.country} (${row.code}) — ${row.current_programmes} programmes`
  );

  for (const gap of row.field_gaps.slice(0, 8)) {
    console.log(
      `    - ${gap.field}: ${gap.current}/${gap.target_minimum}`
    );
  }
}

console.log('');
console.log('✅ Audit only');
console.log('✅ Supabase untouched');
console.log('✅ App untouched');
console.log(`Created: ${OUTPUT}`);
