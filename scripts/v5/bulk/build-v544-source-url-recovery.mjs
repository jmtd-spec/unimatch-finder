/**
 * UniMatch V5.44
 * SOURCE URL RECOVERY
 *
 * PURPOSE
 * -------
 * V5.43 showed 13 SOURCE_URL_MISSING countries even though
 * V5.20 had already identified official source candidates.
 *
 * Cause:
 * V5.43 expected a flatter V5.20 JSON structure.
 *
 * V5.44 recursively searches the existing V5 discovery artefacts
 * and recovers source URLs WITHOUT network access.
 *
 * NO NETWORK
 * NO DOWNLOAD
 * NO APPROVAL
 * NO COLLECTION
 */

import fs from 'node:fs';

const V543 =
  'scripts/data/v5-discovery/v543-remaining-endpoints.json';

const OUTPUT =
  'scripts/data/v5-discovery/v544-source-url-recovery.json';

const DISCOVERY_FILES = [
  'scripts/data/v5-discovery/v520-bulk-source-candidates.json',
  'scripts/data/v5-discovery/v522-endpoint-shortlist.json',
  'scripts/data/v5-compliance/v521-compliance-probe.json',
  'scripts/data/v5-compliance/v523-endpoint-verification.json',
  'scripts/data/v5-compliance/v524-endpoint-quality.json',
  'scripts/data/v5-compliance/v525-compliance-decisions.json',
  'scripts/data/v5-compliance/v526-human-review-queue.json',
];

const TARGET_CODES =
  new Set([
    'AT',
    'BG',
    'CZ',
    'DK',
    'FI',
    'IS',
    'LV',
    'LI',
    'LT',
    'MT',
    'NO',
    'SI',
    'SE',
  ]);

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function validHttpUrl(value) {
  try {
    const url =
      new URL(
        clean(value)
      );

    return (
      url.protocol === 'http:' ||
      url.protocol === 'https:'
    );
  } catch {
    return false;
  }
}

function getCountryCode(obj) {
  if (
    !obj ||
    typeof obj !== 'object' ||
    Array.isArray(obj)
  ) {
    return null;
  }

  const direct = [
    obj.countryCode,
    obj.country_code,
    obj.code,
    obj.iso2,
    obj.iso_code,
  ]
    .map(clean)
    .find(value =>
      /^[A-Z]{2}$/i.test(value)
    );

  return direct
    ? direct.toUpperCase()
    : null;
}

function collectUrls(obj) {
  const preferredKeys = [
    'source_url',
    'homepage_url',
    'data_url',
    'api_url',
    'url',
    'endpoint',
    'official_url',
    'candidate_url',
  ];

  const urls = [];

  for (
    const key of preferredKeys
  ) {
    const value =
      obj?.[key];

    if (
      typeof value === 'string' &&
      validHttpUrl(value)
    ) {
      urls.push({
        key,
        url:
          clean(value),
      });
    }
  }

  /*
   * Handle nested source objects.
   */
  for (
    const key of [
      'source',
      'candidate',
      'official_source',
    ]
  ) {
    const nested =
      obj?.[key];

    if (
      nested &&
      typeof nested === 'object' &&
      !Array.isArray(nested)
    ) {
      for (
        const result of
        collectUrls(nested)
      ) {
        urls.push({
          key:
            `${key}.${result.key}`,

          url:
            result.url,
        });
      }
    }
  }

  return urls;
}

function sourceName(obj) {
  const values = [
    obj?.source_name,
    obj?.name,
    obj?.title,
    obj?.source?.source_name,
    obj?.source?.name,
    obj?.candidate?.source_name,
    obj?.candidate?.name,
  ];

  return (
    values
      .map(clean)
      .find(Boolean) ??
    null
  );
}

function countryName(obj) {
  const values = [
    obj?.country,
    obj?.country_name,
    obj?.name,
  ];

  return (
    values
      .map(clean)
      .find(Boolean) ??
    null
  );
}

function walk(
  node,
  context,
  output,
  path = '$'
) {
  if (
    node === null ||
    node === undefined
  ) {
    return;
  }

  if (Array.isArray(node)) {
    node.forEach(
      (item, index) =>
        walk(
          item,
          context,
          output,
          `${path}[${index}]`
        )
    );

    return;
  }

  if (
    typeof node !==
    'object'
  ) {
    return;
  }

  const ownCode =
    getCountryCode(node);

  const inheritedCode =
    ownCode ??
    context.countryCode;

  const nextContext = {
    countryCode:
      inheritedCode,

    country:
      countryName(node) ??
      context.country,

    source_name:
      sourceName(node) ??
      context.source_name,
  };

  if (
    inheritedCode &&
    TARGET_CODES.has(
      inheritedCode
    )
  ) {
    const urls =
      collectUrls(node);

    for (const item of urls) {
      output.push({
        countryCode:
          inheritedCode,

        country:
          nextContext.country,

        source_name:
          nextContext.source_name,

        url:
          item.url,

        url_field:
          item.key,

        source_file:
          context.source_file,

        json_path:
          path,
      });
    }
  }

  for (
    const [key, value]
    of Object.entries(node)
  ) {
    if (
      value &&
      typeof value ===
        'object'
    ) {
      walk(
        value,
        nextContext,
        output,
        `${path}.${key}`
      );
    }
  }
}

function scoreCandidate(row) {
  const url =
    row.url.toLowerCase();

  const field =
    row.url_field.toLowerCase();

  let score = 0;

  const reasons = [];

  function add(
    value,
    reason
  ) {
    score += value;

    reasons.push(
      `${value > 0 ? '+' : ''}${value} ${reason}`
    );
  }

  if (
    field.includes(
      'api_url'
    )
  ) {
    add(
      100,
      'explicit api_url'
    );
  }

  if (
    field.includes(
      'data_url'
    )
  ) {
    add(
      90,
      'explicit data_url'
    );
  }

  if (
    field.includes(
      'source_url'
    )
  ) {
    add(
      80,
      'explicit source_url'
    );
  }

  if (
    field.includes(
      'homepage_url'
    )
  ) {
    add(
      60,
      'homepage_url'
    );
  }

  if (
    /api|dataset|data|register|registry|catalog|programme|program|study|studij|opleiding|hochschul/i
      .test(url)
  ) {
    add(
      60,
      'endpoint signal'
    );
  }

  if (
    /\.(json|csv|xml|xlsx?|ods|zip|parquet)(?:$|[?#])/i
      .test(url)
  ) {
    add(
      100,
      'machine-readable resource'
    );
  }

  if (
    /facebook|twitter|linkedin|youtube|instagram/i
      .test(url)
  ) {
    add(
      -500,
      'noise'
    );
  }

  return {
    ...row,
    score,
    reasons,
  };
}

const found = [];

for (
  const file
  of DISCOVERY_FILES
) {
  if (
    !fs.existsSync(file)
  ) {
    continue;
  }

  const data =
    JSON.parse(
      fs.readFileSync(
        file,
        'utf8'
      )
    );

  walk(
    data,
    {
      countryCode:
        null,

      country:
        null,

      source_name:
        null,

      source_file:
        file,
    },
    found
  );
}

/*
 * Deduplicate identical country + URL.
 */
const unique =
  new Map();

for (
  const row
  of found
) {
  const key =
    `${row.countryCode}|${row.url}`;

  const scored =
    scoreCandidate(row);

  const existing =
    unique.get(key);

  if (
    !existing ||
    scored.score >
      existing.score
  ) {
    unique.set(
      key,
      scored
    );
  }
}

const all =
  [...unique.values()];

const recovered = [];

for (
  const code
  of TARGET_CODES
) {
  const candidates =
    all
      .filter(
        row =>
          row.countryCode ===
          code
      )
      .sort(
        (a, b) =>
          b.score -
          a.score
      );

  recovered.push({
    countryCode:
      code,

    status:
      candidates.length
        ? 'SOURCE_URL_RECOVERED'
        : 'SOURCE_URL_STILL_MISSING',

    preferred:
      candidates[0] ??
      null,

    candidates:
      candidates.slice(
        0,
        15
      ),
  });
}

/*
 * Cross-check against V5.43.
 */
const v543 =
  JSON.parse(
    fs.readFileSync(
      V543,
      'utf8'
    )
  );

const previousMissing =
  (v543.discovery_results ?? [])
    .filter(
      row =>
        row.result ===
        'SOURCE_URL_MISSING'
    )
    .map(
      row =>
        row.countryCode
    );

const successfullyRecovered =
  recovered.filter(
    row =>
      row.status ===
      'SOURCE_URL_RECOVERED'
  );

const stillMissing =
  recovered.filter(
    row =>
      row.status ===
      'SOURCE_URL_STILL_MISSING'
  );

const report = {
  version:
    'V5.44',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    offline_only:
      true,

    network:
      false,

    collection:
      false,

    automatic_approval:
      false,
  },

  previous_missing:
    previousMissing,

  summary: {
    target_countries:
      TARGET_CODES.size,

    recovered:
      successfullyRecovered.length,

    still_missing:
      stillMissing.length,
  },

  countries:
    recovered,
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
console.log(
  '======================================'
);
console.log(
  ' V5.44 SOURCE URL RECOVERY'
);
console.log(
  '======================================'
);

console.log(
  `Targets:       ${TARGET_CODES.size}`
);

console.log(
  `Recovered:     ${successfullyRecovered.length}`
);

console.log(
  `Still missing: ${stillMissing.length}`
);

console.log('');
console.log(
  '=== RECOVERED ==='
);

for (
  const row
  of successfullyRecovered
) {
  const best =
    row.preferred;

  console.log('');
  console.log(
    `${row.countryCode}`
  );

  console.log(
    `  Source: ${
      best?.source_name ??
      '?'
    }`
  );

  console.log(
    `  URL:    ${
      best?.url ??
      '?'
    }`
  );

  console.log(
    `  Score:  ${
      best?.score ??
      0
    }`
  );

  console.log(
    `  From:   ${
      best?.source_file ??
      '?'
    }`
  );
}

console.log('');
console.log(
  '=== STILL MISSING ==='
);

if (
  !stillMissing.length
) {
  console.log(
    'NONE'
  );
}

for (
  const row
  of stillMissing
) {
  console.log(
    row.countryCode
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 OFFLINE ONLY'
);

console.log(
  '🔒 NO NETWORK'
);

console.log(
  '🔒 NO PROGRAMME DOWNLOAD'
);

console.log(
  '🔒 NO APPROVAL'
);

console.log(
  '🔒 PL/IT/NL FROZEN'
);

console.log(
  '🔒 FR DEFERRED'
);

console.log(
  '🔒 Supabase untouched'
);

console.log(
  '🔒 App.tsx untouched'
);

console.log(
  '🔒 Matching untouched'
);
