import fs from 'node:fs';

const SOURCE =
  'scripts/v5/bulk/country-config.mjs';

const BACKUP =
  'scripts/v5/bulk/country-config.mjs.pre-v533-nl-freeze';

if (!fs.existsSync(SOURCE)) {
  throw new Error(
    `Missing ${SOURCE}`
  );
}

if (!fs.existsSync(BACKUP)) {
  fs.copyFileSync(
    SOURCE,
    BACKUP
  );
}

let text =
  fs.readFileSync(
    SOURCE,
    'utf8'
  );

/*
 * Country config has been generated in multiple formats
 * throughout V5. We avoid trying to regex-edit arbitrary JS.
 *
 * Instead create a supplemental frozen-country registry
 * that the next bulk orchestrator can merge safely.
 */

const FREEZE =
  'scripts/data/v5-bulk/frozen-countries.json';

let frozen = [];

if (fs.existsSync(FREEZE)) {
  frozen =
    JSON.parse(
      fs.readFileSync(
        FREEZE,
        'utf8'
      )
    );
}

const existing =
  new Map(
    frozen.map(
      row => [
        row.countryCode,
        row,
      ]
    )
  );

existing.set(
  'PL',
  {
    countryCode:
      'PL',

    country:
      'Poland',

    status:
      'FROZEN',

    matchReady:
      'scripts/data/v5-match-ready/poland-programmes-v57.json',
  }
);

existing.set(
  'IT',
  {
    countryCode:
      'IT',

    country:
      'Italy',

    status:
      'FROZEN',

    matchReady:
      'scripts/data/v5-match-ready/italy-programmes.json',
  }
);

existing.set(
  'NL',
  {
    countryCode:
      'NL',

    country:
      'Netherlands',

    status:
      'FROZEN',

    matchReady:
      'scripts/data/v5-match-ready/netherlands-programmes.json',
  }
);

fs.writeFileSync(
  FREEZE,
  JSON.stringify(
    [...existing.values()],
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.33 FROZEN COUNTRY REGISTRY'
);
console.log(
  '======================================'
);

for (
  const row
  of existing.values()
) {
  console.log(
    `${row.countryCode} | ${row.country} | FROZEN`
  );
}

console.log('');
console.log(
  `Frozen countries: ${existing.size}`
);
