import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v5124-lithuania-aikos-technical-map.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5126-lithuania-aikos-export-mode-audit.json';

console.log('');
console.log('======================================');
console.log(' V5.126 LITHUANIA EXPORT MODE AUDIT');
console.log('======================================');

const data =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const text =
  JSON.stringify(
    data,
    null,
    2
  );

const contexts = [];

for (
  const pattern
  of [
    /Asw\.ExportResults\s*\([\s\S]{0,500}?\)/gi,
    /ExportResults[\s\S]{0,500}/gi,
    /Xlsx[\s\S]{0,500}/gi
  ]
) {
  for (
    const match
    of text.matchAll(pattern)
  ) {
    contexts.push(
      match[0]
    );
  }
}

const modes =
  new Set();

for (
  const context
  of contexts
) {
  for (
    const match
    of context.matchAll(
      /Asw\.ExportResults\s*\(\s*(['"]?)([^)'"]+)\1\s*\)/gi
    )
  ) {
    modes.add(
      match[2].trim()
    );
  }
}

console.log('');
console.log('=== EXPORT CONTEXTS ===');

if (!contexts.length) {
  console.log('NONE');
}

for (
  const context
  of contexts.slice(0, 20)
) {
  console.log('');
  console.log(context);
}

console.log('');
console.log('=== MODE CANDIDATES ===');

if (!modes.size) {
  console.log('NONE');
}

for (
  const mode
  of modes
) {
  console.log(
    JSON.stringify(mode)
  );
}

const exactMode =
  modes.size === 1
    ? [...modes][0]
    : null;

const report = {
  version:
    'V5.126',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  source:
    'AIKOS V5.124 offline discovery artifact',

  exportMechanism:
    'GET_NAVIGATION_QUERY_PARAMETER',

  parameter:
    'export',

  modeCandidates:
    [...modes],

  exactMode,

  networkRequests:
    0,

  xlsxDownloaded:
    false,

  programmeCollection:
    false,

  status:
    exactMode
      ? 'EXACT_EXPORT_MODE_FOUND'
      : 'EXPORT_MODE_NEEDS_REVIEW'
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.126 RESULT');
console.log('======================================');

console.log(
  `Contexts:      ${contexts.length}`
);

console.log(
  `Mode candidates: ${modes.size}`
);

console.log(
  `Exact mode:    ${exactMode ?? 'NONE'}`
);

console.log(
  `Status:        ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 NO XLSX DOWNLOAD');
console.log('🔒 NO EXPORT CALL');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
