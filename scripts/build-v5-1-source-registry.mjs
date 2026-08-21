import fs from 'node:fs';

const COMPLIANCE =
  'scripts/data/catalogue-v5-compliance-registry.json';

const OUTPUT =
  'scripts/data/catalogue-v5-1-source-registry.json';

const compliance = JSON.parse(
  fs.readFileSync(COMPLIANCE, 'utf8')
);

/*
============================================================
V5.1 SOURCE REGISTRY
============================================================

Purpose:
Create the compliance-first registry that will eventually
contain official/open programme data sources.

IMPORTANT:
- This script performs NO network request.
- It does NOT scrape anything.
- Every new source starts REVIEW_REQUIRED.
- ALLOWED must be based on documented evidence.
*/

const registry = compliance.map(country => ({
  country_code: country.country_code,
  country: country.country,

  discovery_status: 'SOURCE_DISCOVERY_REQUIRED',

  sources: [],

  source_schema: {
    source_name: '',
    organization: '',
    source_type: '',

    homepage_url: '',
    data_url: '',
    api_url: '',

    terms_url: '',
    licence_url: '',
    robots_url: '',

    licence_name: '',
    licence_text_summary: '',

    commercial_reuse:
      'UNKNOWN',

    automated_access:
      'UNKNOWN',

    attribution_required:
      'UNKNOWN',

    rate_limit_known:
      'UNKNOWN',

    rate_limit_notes: '',

    programme_data_available:
      'UNKNOWN',

    university_data_available:
      'UNKNOWN',

    degree_level_available:
      'UNKNOWN',

    city_available:
      'UNKNOWN',

    tuition_available:
      'UNKNOWN',

    intake_available:
      'UNKNOWN',

    language_available:
      'UNKNOWN',

    requirements_available:
      'UNKNOWN',

    compliance_status:
      'REVIEW_REQUIRED',

    compliance_reason: '',

    evidence: [],

    reviewed_at: null,
    last_checked_at: null,
  },

  summary: {
    sources_discovered: 0,
    allowed: 0,
    review_required: 0,
    manual_only: 0,
    blocked: 0,
  },
}));

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(registry, null, 2) + '\n'
);

console.log('');
console.log('======================================================');
console.log(' V5.1 SCHENGEN SOURCE REGISTRY');
console.log('======================================================');

console.log(`Countries prepared: ${registry.length}`);

console.log('');
console.log('Every source starts as: REVIEW_REQUIRED');

console.log('');
console.log('=== REQUIRED COMPLIANCE EVIDENCE ===');
console.log('• Source identity');
console.log('• Official organization');
console.log('• Terms / licence when available');
console.log('• Commercial reuse status');
console.log('• Automated access status');
console.log('• Attribution requirements');
console.log('• API / dataset / download method');
console.log('• Relevant robots information when applicable');
console.log('• Evidence URL(s)');
console.log('• Review date');

console.log('');
console.log('=== COLLECTION DECISION ===');
console.log('ALLOWED');
console.log('  -> automated collection may be enabled');
console.log('');
console.log('REVIEW_REQUIRED');
console.log('  -> NO automated collection');
console.log('');
console.log('MANUAL_ONLY');
console.log('  -> NO automated collection');
console.log('');
console.log('BLOCKED');
console.log('  -> NO collection through that method');

console.log('');
console.log('🔒 No network requests');
console.log('🔒 No scraping');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching engine untouched');

console.log('');
console.log(`Created: ${OUTPUT}`);
