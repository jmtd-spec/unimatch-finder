import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v5-2-source-registry.json';

const OUTPUT =
  'scripts/data/catalogue-v5-3-source-registry.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

let found = false;

for (const country of rows) {
  if (country.country_code !== 'PL') continue;

  for (const source of country.sources ?? []) {
    if (
      source.source_name !==
      'RAD-on POL-on Study Programmes API'
    ) {
      continue;
    }

    if (
      source.compliance_status !==
      'PROVISIONAL_ALLOWED'
    ) {
      throw new Error(
        `Poland source is ${source.compliance_status}, not PROVISIONAL_ALLOWED`
      );
    }

    if (source.collection_method !== 'OFFICIAL_API') {
      throw new Error(
        'Poland source is not configured as OFFICIAL_API'
      );
    }

    source.human_approved = true;
    source.reviewed_at = new Date().toISOString();
    source.approval_note =
      'Approved for UniMatch collection through the official public RAD-on POL-on API only. No HTML crawling.';

    found = true;
  }
}

if (!found) {
  throw new Error(
    'RAD-on POL-on source not found'
  );
}

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(rows, null, 2) + '\n'
);

console.log('======================================');
console.log(' V5.3C POLAND SOURCE APPROVAL');
console.log('======================================');
console.log('✅ Poland official API approved');
console.log('✅ OFFICIAL_API only');
console.log('🔒 HTML crawling not approved');
console.log('🔒 Other countries remain unchanged');
console.log(`Created: ${OUTPUT}`);
