import fs from 'node:fs';

const INPUTS = [
  'scripts/data/v5-discovery/v5140-lithuania-search-mechanism-map.json',
  'scripts/data/v5-discovery/v5140b-lithuania-search-js-map.json'
];

const OUTPUT =
  'scripts/data/v5-discovery/v5140c-lithuania-search-wiring-audit.json';

console.log('');
console.log('======================================');
console.log(' V5.140C LITHUANIA SEARCH WIRING AUDIT');
console.log('======================================');

const blobs = [];

function walk(v, path = '$') {
  if (typeof v === 'string') {
    blobs.push({
      path,
      text: v
    });
    return;
  }

  if (Array.isArray(v)) {
    v.forEach(
      (x, i) =>
        walk(x, `${path}[${i}]`)
    );
    return;
  }

  if (
    v &&
    typeof v === 'object'
  ) {
    for (
      const [k, x]
      of Object.entries(v)
    ) {
      walk(
        x,
        `${path}.${k}`
      );
    }
  }
}

for (const file of INPUTS) {
  const data =
    JSON.parse(
      fs.readFileSync(
        file,
        'utf8'
      )
    );

  walk(
    data,
    file
  );
}

console.log(
  `String blobs: ${blobs.length}`
);

const TERMS = [
  'ResultsCBP',
  'FilterCBP',
  'FilterFieldsRegister',
  'FilterParameters',
  'FilterExecuted',
  'ProgramosValstybiniuKoduIstorija_F',
  'PerformCallback(\'search\')',
  'PerformCallback("search")',
  'BeginCallback',
  'EndCallback',
  'search'
];

const results = [];

for (const term of TERMS) {
  for (const blob of blobs) {
    const lower =
      blob.text.toLowerCase();

    const needle =
      term.toLowerCase();

    let pos = 0;

    while (true) {
      const idx =
        lower.indexOf(
          needle,
          pos
        );

      if (idx < 0) {
        break;
      }

      results.push({
        term,
        path:
          blob.path,

        context:
          blob.text.slice(
            Math.max(
              0,
              idx - 3500
            ),
            Math.min(
              blob.text.length,
              idx + needle.length + 6500
            )
          )
      });

      pos =
        idx + needle.length;

      if (
        results.filter(
          x =>
            x.term === term &&
            x.path === blob.path
        ).length >= 25
      ) {
        break;
      }
    }
  }
}

console.log('');
console.log('=== WIRING CONTEXTS ===');

for (
  const item
  of results
) {
  console.log('');
  console.log(
    `--- ${item.term} | ${item.path} ---`
  );

  console.log(
    item.context
      .replace(/\s+/g, ' ')
      .slice(0, 14000)
  );
}

/*
 * Extract likely client-side event assignments.
 */
const joined =
  blobs
    .map(x => x.text)
    .join('\n\n');

const eventSignals = [];

for (
  const re
  of [
    /ResultsCBP\.[A-Za-z0-9_$]+\s*=\s*function\s*\([^)]*\)\s*\{[\s\S]{0,12000}?\}/gi,
    /ResultsCBP\.[A-Za-z0-9_$]+\.AddHandler\s*\([^)]{0,8000}\)/gi,
    /ResultsCBP[^;]{0,5000}/gi,
    /FilterCBP[^;]{0,5000}/gi,
    /FilterParameters[^;]{0,5000}/gi,
    /FilterExecuted[^;]{0,5000}/gi
  ]
) {
  for (
    const m
    of joined.matchAll(re)
  ) {
    eventSignals.push(
      m[0]
    );
  }
}

const uniqueEventSignals =
  [...new Set(eventSignals)];

console.log('');
console.log('=== EVENT / CALLBACK SIGNALS ===');

if (
  !uniqueEventSignals.length
) {
  console.log('NONE');
}

for (
  const value
  of uniqueEventSignals.slice(0, 100)
) {
  console.log('');
  console.log(
    value
      .replace(/\s+/g, ' ')
      .slice(0, 14000)
  );
}

/*
 * Search for JSON/object assembly from filter fields.
 */
const assemblySignals = [];

for (
  const re
  of [
    /JSON\.stringify\s*\([^)]{0,5000}\)/gi,
    /FilterFieldsRegister\.[A-Za-z0-9_$]+\s*\([^)]{0,5000}\)/gi,
    /ProgramosValstybiniuKoduIstorija_F[^;]{0,5000}/gi,
    /getElementById\s*\(\s*["']ProgramosValstybiniuKoduIstorija_F["']\s*\)[^;]{0,3000}/gi,
    /\$\s*\(\s*["']#ProgramosValstybiniuKoduIstorija_F["']\s*\)[^;]{0,3000}/gi
  ]
) {
  for (
    const m
    of joined.matchAll(re)
  ) {
    assemblySignals.push(
      m[0]
    );
  }
}

const uniqueAssembly =
  [...new Set(
    assemblySignals
  )];

console.log('');
console.log('=== FILTER ASSEMBLY SIGNALS ===');

if (
  !uniqueAssembly.length
) {
  console.log('NONE');
}

for (
  const value
  of uniqueAssembly.slice(0, 100)
) {
  console.log('');
  console.log(
    value
      .replace(/\s+/g, ' ')
      .slice(0, 14000)
  );
}

const hasResultsCBP =
  /ResultsCBP/i
    .test(joined);

const hasNationalCodeField =
  /ProgramosValstybiniuKoduIstorija_F/i
    .test(joined);

const hasSearchCallback =
  /PerformCallback\s*\(\s*['"]search['"]\s*\)/i
    .test(joined);

const hasFilterAssembly =
  uniqueAssembly.length > 0 ||
  uniqueEventSignals.some(
    x =>
      /FilterParameters|FilterFieldsRegister/i
        .test(x)
  );

let status =
  'SEARCH_WIRING_NEEDS_REVIEW';

if (
  hasResultsCBP &&
  hasNationalCodeField &&
  hasSearchCallback &&
  hasFilterAssembly
) {
  status =
    'SEARCH_WIRING_FOUND';
} else if (
  hasResultsCBP &&
  hasNationalCodeField &&
  hasSearchCallback
) {
  status =
    'SEARCH_TRIGGER_FOUND_PAYLOAD_MISSING';
}

const report = {
  version:
    'V5.140C',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  networkRequests:
    0,

  hasResultsCBP,

  hasNationalCodeField,

  hasSearchCallback,

  hasFilterAssembly,

  eventSignals:
    uniqueEventSignals,

  filterAssemblySignals:
    uniqueAssembly,

  status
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
console.log(' V5.140C RESULT');
console.log('======================================');

console.log(
  `ResultsCBP:          ${hasResultsCBP}`
);

console.log(
  `National-code field: ${hasNationalCodeField}`
);

console.log(
  `Search callback:     ${hasSearchCallback}`
);

console.log(
  `Filter assembly:     ${hasFilterAssembly}`
);

console.log(
  `Status:              ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 SEARCH NOT EXECUTED');
console.log('🔒 ZERO CALLBACK REQUESTS');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 ZERO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
