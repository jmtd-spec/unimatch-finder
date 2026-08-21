import fs from 'node:fs';

import {
  getEnabledCountries,
} from './country-config.mjs';

import {
  auditCatalogue,
} from './quality-gate.mjs';

const OUTPUT =
  'scripts/data/v5-bulk/quality-report.json';

const countries =
  getEnabledCountries();

const results = [];

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.17 BULK COUNTRY QUALITY GATE'
);
console.log(
  '======================================'
);

for (const config of countries) {
  console.log('');
  console.log(
    `=== ${config.countryCode} | ${config.country} ===`
  );

  const result =
    auditCatalogue(
      config.matchReady,
      {
        countryCode:
          config.countryCode,

        country:
          config.country,
      }
    );

  results.push(result);

  console.log(
    `Status:               ${result.status}`
  );

  console.log(
    `Programmes:           ${result.programmes}`
  );

  console.log(
    `Universities:         ${result.universities ?? 0}`
  );

  if (result.status === 'PASS') {
    console.log(
      '✅ QUALITY GATE PASSED'
    );
  } else {
    console.log(
      `❌ ${result.failures?.join(', ') ?? result.reason}`
    );
  }
}

const passed =
  results.filter(
    row => row.status === 'PASS'
  );

const failed =
  results.filter(
    row => row.status !== 'PASS'
  );

const report = {
  generated_at:
    new Date().toISOString(),

  countries_checked:
    results.length,

  countries_passed:
    passed.length,

  countries_failed:
    failed.length,

  total_programmes:
    results.reduce(
      (sum, row) =>
        sum + (row.programmes ?? 0),
      0
    ),

  total_universities:
    results.reduce(
      (sum, row) =>
        sum + (row.universities ?? 0),
      0
    ),

  results,
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2)
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' BULK SUMMARY'
);
console.log(
  '======================================'
);

console.log(
  `Countries checked: ${report.countries_checked}`
);

console.log(
  `Passed:            ${report.countries_passed}`
);

console.log(
  `Failed:            ${report.countries_failed}`
);

console.log(
  `Programmes:        ${report.total_programmes}`
);

console.log(
  `Universities*:     ${report.total_universities}`
);

console.log('');
console.log(
  '* University total is country-level summed coverage.'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

if (failed.length) {
  process.exitCode = 2;
}
