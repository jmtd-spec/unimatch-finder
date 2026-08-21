import fs from 'node:fs';

const REGISTRY =
  'scripts/data/v5-bulk/frozen-countries.json';

const registry =
  JSON.parse(
    fs.readFileSync(REGISTRY, 'utf8')
  );

function extractProgrammes(data) {
  /*
   * Support all V5 catalogue shapes.
   */

  if (Array.isArray(data)) {
    return data;
  }

  const candidates = [
    data?.programmes,
    data?.programs,
    data?.records,
    data?.match_ready,
    data?.matchReady,
    data?.catalogue,
    data?.data,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate;
    }
  }

  return null;
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.33B FROZEN CATALOGUE AUDIT'
);
console.log(
  '======================================'
);

let totalProgrammes = 0;
let totalInstitutions = 0;

const results = [];

for (const country of registry) {
  const file =
    country.matchReady;

  if (!fs.existsSync(file)) {
    results.push({
      countryCode:
        country.countryCode,

      country:
        country.country,

      status:
        'FILE_MISSING',

      programmes:
        0,

      institutions:
        0,
    });

    console.log('');
    console.log(
      `❌ ${country.countryCode} | ${country.country}`
    );

    console.log(
      `   Missing: ${file}`
    );

    continue;
  }

  const raw =
    JSON.parse(
      fs.readFileSync(
        file,
        'utf8'
      )
    );

  const programmes =
    extractProgrammes(raw);

  if (!programmes) {
    results.push({
      countryCode:
        country.countryCode,

      country:
        country.country,

      status:
        'UNKNOWN_JSON_SHAPE',

      programmes:
        0,

      institutions:
        0,

      topLevelType:
        Array.isArray(raw)
          ? 'array'
          : typeof raw,

      topLevelKeys:
        raw &&
        typeof raw === 'object' &&
        !Array.isArray(raw)
          ? Object.keys(raw)
          : [],
    });

    console.log('');
    console.log(
      `❌ ${country.countryCode} | ${country.country}`
    );

    console.log(
      '   Unknown catalogue JSON shape'
    );

    if (
      raw &&
      typeof raw === 'object' &&
      !Array.isArray(raw)
    ) {
      console.log(
        `   Keys: ${Object.keys(raw).join(', ')}`
      );
    }

    continue;
  }

  const institutionNames =
    programmes
      .map(row =>
        row?.institution ??
        row?.university_name ??
        row?.leadingInstitutionName ??
        row?.mainInstitutionName ??
        null
      )
      .filter(Boolean);

  const institutions =
    new Set(
      institutionNames
    );

  const unsafeEligibility =
    programmes.filter(
      row =>
        row?.eligibility_ready === true
    ).length;

  const missingNames =
    programmes.filter(
      row =>
        !(
          row?.program_name ??
          row?.courseName ??
          row?.name
        )
    ).length;

  const result = {
    countryCode:
      country.countryCode,

    country:
      country.country,

    status:
      'FROZEN',

    programmes:
      programmes.length,

    institutions:
      institutions.size,

    unsafeEligibility,

    missingNames,

    file,
  };

  results.push(result);

  totalProgrammes +=
    programmes.length;

  totalInstitutions +=
    institutions.size;

  console.log('');
  console.log(
    `✅ ${country.countryCode} | ${country.country}`
  );

  console.log(
    `   Programmes:   ${programmes.length}`
  );

  console.log(
    `   Institutions: ${institutions.size}`
  );

  console.log(
    `   Unsafe eligibility: ${unsafeEligibility}`
  );
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' GLOBAL FROZEN TOTAL'
);
console.log(
  '======================================'
);

console.log(
  `Frozen countries:   ${registry.length}`
);

console.log(
  `Frozen programmes:  ${totalProgrammes}`
);

console.log(
  `Institution sum*:   ${totalInstitutions}`
);

console.log('');
console.log(
  '* Institution count is summed by country, not globally deduplicated.'
);

const invalid =
  results.filter(
    row =>
      row.status !== 'FROZEN'
  );

if (invalid.length) {
  console.log('');
  console.log(
    `⚠️ Invalid frozen catalogues: ${invalid.length}`
  );
} else {
  console.log('');
  console.log(
    '✅ ALL FROZEN CATALOGUES READ SUCCESSFULLY'
  );
}

const OUTPUT =
  'scripts/data/v5-bulk/frozen-catalogue-audit.json';

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      version:
        'V5.33B',

      generated_at:
        new Date().toISOString(),

      frozen_countries:
        registry.length,

      total_programmes:
        totalProgrammes,

      summed_institutions:
        totalInstitutions,

      results,
    },
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 Catalogues READ ONLY'
);
console.log(
  '🔒 No catalogue modified'
);
console.log(
  '🔒 Supabase NOT TOUCHED'
);
console.log(
  '🔒 App.tsx NOT TOUCHED'
);
console.log(
  '🔒 Matching NOT TOUCHED'
);
