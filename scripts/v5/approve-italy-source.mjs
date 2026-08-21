import fs from 'node:fs';

const REGISTRY =
  'scripts/data/catalogue-v5-3-source-registry.json';

const OUTPUT =
  'scripts/data/catalogue-v5-3-source-registry-italy-reviewed.json';

const registry = JSON.parse(
  fs.readFileSync(REGISTRY, 'utf8')
);

const italy = registry.find(
  row => row.country_code === 'IT'
);

if (!italy) {
  throw new Error(
    'Italy missing from source registry'
  );
}

const source = italy.sources.find(
  row =>
    row.source_name ===
    'MUR USTAT Open Data'
);

if (!source) {
  throw new Error(
    'MUR USTAT source missing'
  );
}

/*
 * Compliance review:
 *
 * Official USTAT documentation states that
 * published data are released under IODL 2.0
 * and can be reused with source attribution.
 *
 * HOWEVER:
 * data_url currently points to the general
 * Open Data portal rather than a specific
 * programme dataset/download.
 *
 * Therefore automation remains disabled until
 * the exact official dataset is identified.
 */

source.licence_name =
  'Italian Open Data License 2.0 (IODL 2.0)';

source.commercial_reuse =
  'OPEN_WITH_ATTRIBUTION';

source.attribution_required =
  'YES';

source.terms_checked = true;

source.compliance_status =
  'PROVISIONAL_ALLOWED';

/*
 * CRITICAL:
 * Do not approve automation yet.
 */
source.human_approved = false;

source.dataset_endpoint_verified = false;

source.reviewed_at =
  new Date().toISOString();

source.compliance_reason =
  'Official MUR USTAT documentation states that published data are released under IODL 2.0 and may be reused with attribution. Automation remains disabled because the current data_url identifies the Open Data portal, not a verified programme dataset endpoint.';

source.evidence = [
  'Official MUR USTAT Open Data portal',
  'USTAT states published data use IODL 2.0',
  'Reuse requires source attribution',
  'Exact programme dataset endpoint still requires verification',
];

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(registry, null, 2)
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.8 ITALY COMPLIANCE REVIEW'
);
console.log(
  '======================================'
);

console.log(
  `Source:       ${source.source_name}`
);

console.log(
  `Licence:      ${source.licence_name}`
);

console.log(
  `Reuse:        ${source.commercial_reuse}`
);

console.log(
  `Attribution:  ${source.attribution_required}`
);

console.log(
  `Compliance:   ${source.compliance_status}`
);

console.log(
  `Human:        ${source.human_approved}`
);

console.log(
  `Endpoint:     ${source.dataset_endpoint_verified}`
);

console.log('');
console.log(
  '✅ Open-data licence recorded'
);
console.log(
  '✅ Commercial reuse with attribution recorded'
);
console.log(
  '🔒 Automated collection remains BLOCKED'
);
console.log(
  '🔒 Exact programme dataset must be verified first'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);
