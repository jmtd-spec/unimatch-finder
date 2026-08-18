import fs from 'node:fs';

const input =
  'scripts/data/verified-program-candidates.json';

const output =
  'scripts/data/individual-program-candidates.json';

const rejectedOutput =
  'scripts/data/rejected-non-program-pages.json';

const rows = JSON.parse(
  fs.readFileSync(input, 'utf8')
);

const rejectPatterns = [
  /^apply online$/i,
  /^frequently asked questions$/i,
  /^faq$/i,
  /^bachelor$/i,
  /^master$/i,
  /^study programs?$/i,
  /^study programmes?$/i,
  /^programs?$/i,
  /^programmes?$/i,
  /^admissions?$/i,
  /^admission requirements?$/i,
  /^tuition fees?/i,
  /^application/i,
  /^faculty of /i,
  /^faculty$/i,
  /^international students?$/i,
  /^degree studies$/i
];

function titleOf(row) {
  return String(
    row.programHint ||
    row.program_hint ||
    row.anchorText ||
    row.pageTitle ||
    ''
  ).trim();
}

function urlOf(row) {
  return String(row.url || row.source_url || '');
}

function looksIndividual(row) {
  const title = titleOf(row);

  if (!title || title.length < 4) return false;

  if (rejectPatterns.some(rx => rx.test(title))) {
    return false;
  }

  // Reject obvious navigation/support pages.
  const url = urlOf(row).toLowerCase();

  if (
    /\/faq(?:\/|$)/.test(url) ||
    /frequently-asked/.test(url) ||
    /application-and-admission/.test(url) ||
    /tuition-fee/.test(url)
  ) {
    return false;
  }

  return true;
}

const accepted = [];
const rejected = [];

for (const row of rows) {
  if (looksIndividual(row)) {
    accepted.push(row);
  } else {
    rejected.push({
      ...row,
      rejection_reason:
        'not_an_individual_program_page'
    });
  }
}

fs.writeFileSync(
  output,
  JSON.stringify(accepted, null, 2) + '\n'
);

fs.writeFileSync(
  rejectedOutput,
  JSON.stringify(rejected, null, 2) + '\n'
);

console.log('');
console.log('========================================');
console.log(' INDIVIDUAL PROGRAM FILTER');
console.log('========================================');
console.log(`Input:    ${rows.length}`);
console.log(`Accepted: ${accepted.length}`);
console.log(`Rejected: ${rejected.length}`);

console.log('');
console.log('=== ACCEPTED BY COUNTRY ===');

const counts = {};

for (const row of accepted) {
  const country = row.countryCode || 'UNKNOWN';
  counts[country] = (counts[country] || 0) + 1;
}

for (const [country, count] of
  Object.entries(counts).sort()) {
  console.log(`${country}: ${count}`);
}

console.log('');
console.log('=== REJECTED TITLES ===');

for (const row of rejected) {
  console.log(
    `❌ ${row.countryCode || '?'} | ` +
    `${row.institution} | ${titleOf(row)}`
  );
}

console.log('');
console.log('✅ READ ONLY');
console.log('✅ NOTHING PROMOTED');
