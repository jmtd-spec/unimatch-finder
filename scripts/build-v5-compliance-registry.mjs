import fs from 'node:fs';

const MASTER =
  'scripts/data/catalogue-v5-schengen-master-registry.json';

const OUTPUT =
  'scripts/data/catalogue-v5-compliance-registry.json';

const master = JSON.parse(
  fs.readFileSync(MASTER, 'utf8')
);

const registry = master.map(country => ({
  country_code: country.country_code,
  country: country.country,

  sources: [],

  compliance_summary: {
    allowed: 0,
    manual_only: 0,
    blocked: 0,
    review_required: 0,
  },

  policy: {
    automated_collection_default: false,

    allowed_only_when: [
      'Official API explicitly permits intended use',
      'Official open-data dataset has compatible licence',
      'Official downloadable catalogue explicitly permits reuse',
      'Website terms allow intended automated collection',
    ],

    never_allowed: [
      'Bypass CAPTCHA',
      'Bypass authentication',
      'Circumvent anti-bot protections',
      'Evade rate limits',
      'Ignore explicit no-automation terms',
      'Copy substantial copyrighted page content unnecessarily',
    ],
  },
}));

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(registry, null, 2) + '\n'
);

console.log('');
console.log('===================================================');
console.log(' V5 COMPLIANCE REGISTRY');
console.log('===================================================');
console.log(`Countries prepared: ${registry.length}`);
console.log('');
console.log('Default automated collection: DENIED');
console.log('A source must be explicitly reviewed before automation.');
console.log('');
console.log('Statuses:');
console.log('  ALLOWED');
console.log('  MANUAL_ONLY');
console.log('  BLOCKED');
console.log('  REVIEW_REQUIRED');
console.log('');
console.log('✅ No web scraping performed');
console.log('✅ No Supabase changes');
console.log('✅ No App changes');
console.log('✅ No matching changes');
console.log(`Created: ${OUTPUT}`);
