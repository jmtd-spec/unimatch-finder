import fs from 'node:fs';

const SCHENGEN = [
  ['AT', 'Austria'],
  ['BE', 'Belgium'],
  ['BG', 'Bulgaria'],
  ['HR', 'Croatia'],
  ['CZ', 'Czechia'],
  ['DK', 'Denmark'],
  ['EE', 'Estonia'],
  ['FI', 'Finland'],
  ['FR', 'France'],
  ['DE', 'Germany'],
  ['GR', 'Greece'],
  ['HU', 'Hungary'],
  ['IS', 'Iceland'],
  ['IT', 'Italy'],
  ['LV', 'Latvia'],
  ['LI', 'Liechtenstein'],
  ['LT', 'Lithuania'],
  ['LU', 'Luxembourg'],
  ['MT', 'Malta'],
  ['NL', 'Netherlands'],
  ['NO', 'Norway'],
  ['PL', 'Poland'],
  ['PT', 'Portugal'],
  ['RO', 'Romania'],
  ['SK', 'Slovakia'],
  ['SI', 'Slovenia'],
  ['ES', 'Spain'],
  ['SE', 'Sweden'],
  ['CH', 'Switzerland'],
];

const QUALITY =
  'scripts/data/v5-bulk/quality-report.json';

const OUTPUT =
  'scripts/data/v5-bulk/country-status.json';

const quality =
  fs.existsSync(QUALITY)
    ? JSON.parse(
        fs.readFileSync(
          QUALITY,
          'utf8'
        )
      )
    : { results: [] };

const qualityMap =
  new Map(
    quality.results.map(
      row => [
        row.countryCode,
        row,
      ]
    )
  );

const status =
  SCHENGEN.map(
    ([countryCode, country]) => {
      const result =
        qualityMap.get(countryCode);

      if (
        result?.status === 'PASS'
      ) {
        return {
          countryCode,
          country,
          pipeline_status:
            'QUALITY_VALIDATED',
          programmes:
            result.programmes,
          universities:
            result.universities,
        };
      }

      if (
        result?.status === 'FAIL'
      ) {
        return {
          countryCode,
          country,
          pipeline_status:
            'QUALITY_FAILED',
          programmes:
            result.programmes,
          universities:
            result.universities,
          failures:
            result.failures ??
            [result.reason],
        };
      }

      return {
        countryCode,
        country,
        pipeline_status:
          'PENDING_PIPELINE',
        programmes: 0,
        universities: 0,
      };
    }
  );

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    status,
    null,
    2
  )
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.17 SCHENGEN PIPELINE STATUS'
);
console.log(
  '======================================'
);

for (const row of status) {
  console.log(
    `${row.countryCode} | ${row.country.padEnd(15)} | ${row.pipeline_status.padEnd(18)} | programmes=${row.programmes}`
  );
}

const validated =
  status.filter(
    row =>
      row.pipeline_status ===
      'QUALITY_VALIDATED'
  ).length;

const pending =
  status.length - validated;

console.log('');
console.log(
  `Validated: ${validated}/29`
);

console.log(
  `Remaining: ${pending}/29`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);
