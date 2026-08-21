/**
 * UniMatch V5.43
 * REMAINING COUNTRIES — BULK ENDPOINT DISCOVERY
 *
 * CURRENT STATE
 * -------------
 * Frozen / excluded:
 *   PL, IT, NL
 *
 * Deferred:
 *   FR
 *
 * Already ready for compliance review:
 *   HR, EE, GR, LU, RO, SK
 *
 * Rediscovery required:
 *   SE
 *
 * Blocked:
 *   DE
 *
 * Discovery targets:
 *   17 SOURCE_DISCOVERED_ENDPOINT_PENDING + SE = 18
 *
 * SAFETY
 * ------
 * - ONE source-page request per discovery country
 * - NO recursive crawl
 * - NO programme collection
 * - NO downloads
 * - NO approvals
 * - NO Supabase / App / Matching
 */

import fs from 'node:fs';

const REMAINING =
  'scripts/data/v5-bulk/v542-remaining-countries.json';

const DISCOVERY =
  'scripts/data/v5-discovery/v520-bulk-source-candidates.json';

const REGISTRY =
  'scripts/data/catalogue-v5-3-source-registry.json';

const OUTPUT =
  'scripts/data/v5-discovery/v543-remaining-endpoints.json';

const EXCLUDED =
  new Set([
    'PL',
    'IT',
    'NL',
    'FR',
  ]);

const REVIEW_READY =
  new Set([
    'HR',
    'EE',
    'GR',
    'LU',
    'RO',
    'SK',
  ]);

/*
 * Sweden was previously identified as a false positive.
 */
const FORCE_REDISCOVERY =
  new Set([
    'SE',
  ]);

const USER_AGENT =
  'UniMatch-V5-official-source-discovery/1.0';

const TIMEOUT_MS =
  15000;

const MAX_BYTES =
  1024 * 1024;

function readJson(file) {
  return JSON.parse(
    fs.readFileSync(
      file,
      'utf8'
    )
  );
}

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&#0?39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeUrl(
  value,
  base
) {
  try {
    return new URL(
      String(value ?? '')
        .replace(/&amp;/gi, '&'),
      base
    ).href;
  } catch {
    return null;
  }
}

function sourceFromRegistry(
  registry,
  code
) {
  const country =
    registry.find(
      row =>
        row.country_code === code
    );

  const source =
    country?.sources?.[0];

  if (!source) {
    return null;
  }

  return {
    source_name:
      source.source_name,

    organization:
      source.organization,

    source_url:
      source.data_url ||
      source.api_url ||
      source.homepage_url,

    homepage_url:
      source.homepage_url,

    api_url:
      source.api_url,

    data_url:
      source.data_url,

    collection_method:
      source.collection_method,

    origin:
      'MAIN_REGISTRY',
  };
}

function sourceFromDiscovery(
  discovery,
  code
) {
  /*
   * Support several V5.20 output shapes.
   */
  const collections = [
    discovery.countries,
    discovery.sources,
    discovery.candidates,
    discovery.results,
    discovery,
  ];

  let rows = [];

  for (const value of collections) {
    if (Array.isArray(value)) {
      rows = value;
      break;
    }
  }

  const row =
    rows.find(item =>
      item.countryCode === code ||
      item.country_code === code
    );

  if (!row) {
    return null;
  }

  return {
    source_name:
      row.source_name ??
      row.source ??
      row.name ??
      null,

    organization:
      row.organization ??
      null,

    source_url:
      row.source_url ??
      row.url ??
      row.homepage_url ??
      null,

    homepage_url:
      row.homepage_url ??
      row.url ??
      null,

    api_url:
      row.api_url ??
      null,

    data_url:
      row.data_url ??
      null,

    collection_method:
      row.collection_method ??
      null,

    origin:
      'V5_20_DISCOVERY',
  };
}

async function fetchBounded(url) {
  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () =>
        controller.abort(),
      TIMEOUT_MS
    );

  try {
    const response =
      await fetch(
        url,
        {
          redirect:
            'follow',

          headers: {
            'User-Agent':
              USER_AGENT,

            Accept:
              'text/html,application/json,text/plain;q=0.8,*/*;q=0.5',
          },

          signal:
            controller.signal,
        }
      );

    const buffer =
      Buffer.from(
        await response.arrayBuffer()
      );

    const limited =
      buffer.subarray(
        0,
        MAX_BYTES
      );

    return {
      ok:
        response.ok,

      status:
        response.status,

      final_url:
        response.url,

      content_type:
        response.headers.get(
          'content-type'
        ) ?? '',

      body:
        limited.toString(
          'utf8'
        ),

      bytes_inspected:
        limited.length,
    };

  } catch (error) {
    return {
      ok:
        false,

      status:
        null,

      final_url:
        url,

      content_type:
        '',

      body:
        '',

      bytes_inspected:
        0,

      error:
        error?.name ===
        'AbortError'
          ? 'TIMEOUT'
          : error?.message ??
            String(error),
    };

  } finally {
    clearTimeout(timer);
  }
}

function extractLinks(
  body,
  base
) {
  const output =
    new Map();

  const regex =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while (
    (match = regex.exec(body))
  ) {
    const url =
      safeUrl(
        match[1],
        base
      );

    if (!url) {
      continue;
    }

    if (
      !/^https?:/i.test(url)
    ) {
      continue;
    }

    const label =
      clean(
        match[2]
      );

    if (!output.has(url)) {
      output.set(
        url,
        {
          url,
          label,
        }
      );
    }
  }

  /*
   * Catch raw machine-readable URLs too.
   */
  const rawRegex =
    /https?:\/\/[^\s"'<>]+/gi;

  while (
    (match =
      rawRegex.exec(body))
  ) {
    const url =
      String(match[0])
        .replace(/[),.;]+$/, '');

    if (
      !output.has(url)
    ) {
      output.set(
        url,
        {
          url,
          label:
            '',
        }
      );
    }
  }

  return [
    ...output.values(),
  ];
}

function scoreLink(link) {
  const text =
    clean(
      `${link.label} ${link.url}`
    ).toLowerCase();

  let score = 0;

  const reasons = [];

  function add(
    points,
    reason
  ) {
    score += points;

    reasons.push(
      `${points > 0 ? '+' : ''}${points} ${reason}`
    );
  }

  if (
    /\bapi\b|openapi|swagger|graphql/i
      .test(text)
  ) {
    add(
      120,
      'API signal'
    );
  }

  if (
    /dataset|data set|open.?data|download|export/i
      .test(text)
  ) {
    add(
      100,
      'dataset/download'
    );
  }

  if (
    /\.(csv|json|xml|xlsx?|ods|zip|parquet)(?:$|[?#])/i
      .test(text)
  ) {
    add(
      160,
      'machine-readable file'
    );
  }

  if (
    /programme|program|study programme|study program|studie|studium|opleiding|formation|course|degree/i
      .test(text)
  ) {
    add(
      90,
      'programme signal'
    );
  }

  if (
    /register|registry|catalog|catalogue|database/i
      .test(text)
  ) {
    add(
      70,
      'registry/catalogue'
    );
  }

  if (
    /higher.?education|university|universit|hochschul|vysok|studij/i
      .test(text)
  ) {
    add(
      50,
      'higher-education signal'
    );
  }

  if (
    /admission|apply|application|student support|scholarship|news|press|event/i
      .test(text)
  ) {
    add(
      -40,
      'secondary/noise content'
    );
  }

  if (
    /facebook|twitter|linkedin|youtube|instagram|cookie|privacy|login|signin/i
      .test(text)
  ) {
    add(
      -300,
      'noise'
    );
  }

  return {
    ...link,

    score,

    reasons,
  };
}

const remaining =
  readJson(
    REMAINING
  );

const discovery =
  readJson(
    DISCOVERY
  );

const registry =
  readJson(
    REGISTRY
  );

const countries =
  remaining.countries ?? [];

const discoveryTargets = [];

const reviewQueue = [];

const blocked = [];

for (const row of countries) {
  const code =
    row.countryCode;

  if (
    !code ||
    EXCLUDED.has(code)
  ) {
    continue;
  }

  if (
    code === 'DE' ||
    row.status === 'SOURCE_BLOCKED'
  ) {
    blocked.push({
      countryCode:
        code,

      country:
        row.country,

      status:
        'SOURCE_BLOCKED',
    });

    continue;
  }

  if (
    REVIEW_READY.has(code)
  ) {
    reviewQueue.push({
      countryCode:
        code,

      country:
        row.country,

      status:
        'READY_FOR_HUMAN_COMPLIANCE_REVIEW',
    });

    continue;
  }

  const registrySource =
    sourceFromRegistry(
      registry,
      code
    );

  const discoveredSource =
    sourceFromDiscovery(
      discovery,
      code
    );

  const source =
    registrySource ??
    discoveredSource;

  discoveryTargets.push({
    countryCode:
      code,

    country:
      row.country,

    status:
      FORCE_REDISCOVERY.has(code)
        ? 'ENDPOINT_REDISCOVERY_REQUIRED'
        : 'ENDPOINT_DISCOVERY_REQUIRED',

    source,
  });
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.43 REMAINING ENDPOINT DISCOVERY'
);
console.log(
  '======================================'
);

console.log(
  `Discovery targets: ${discoveryTargets.length}`
);

console.log(
  `Review queue:      ${reviewQueue.length}`
);

console.log(
  `Blocked:           ${blocked.length}`
);

const results = [];

for (
  const target
  of discoveryTargets
) {
  console.log('');
  console.log(
    '--------------------------------------'
  );

  console.log(
    `${target.countryCode} | ${target.country}`
  );

  const source =
    target.source;

  if (
    !source ||
    !source.source_url
  ) {
    console.log(
      '❌ SOURCE URL MISSING'
    );

    results.push({
      ...target,

      result:
        'SOURCE_URL_MISSING',

      endpoint_candidates:
        [],
    });

    continue;
  }

  console.log(
    `Source: ${
      source.source_name ??
      '?'
    }`
  );

  console.log(
    `URL:    ${source.source_url}`
  );

  const response =
    await fetchBounded(
      source.source_url
    );

  console.log(
    `HTTP:   ${
      response.status ??
      'ERROR'
    }`
  );

  if (
    !response.ok
  ) {
    console.log(
      `❌ ${
        response.error ??
        `HTTP ${response.status}`
      }`
    );

    results.push({
      ...target,

      source,

      http: {
        ok:
          response.ok,

        status:
          response.status,

        final_url:
          response.final_url,

        content_type:
          response.content_type,

        error:
          response.error ??
          null,
      },

      result:
        'SOURCE_UNAVAILABLE',

      endpoint_candidates:
        [],
    });

    continue;
  }

  const contentType =
    response.content_type
      .toLowerCase();

  /*
   * A source itself may already be machine-readable.
   */
  const directMachineReadable =
    /application\/json|text\/csv|application\/csv|application\/xml|text\/xml/i
      .test(
        contentType
      );

  let candidates = [];

  if (
    directMachineReadable
  ) {
    candidates = [
      {
        url:
          response.final_url,

        label:
          'Direct machine-readable source',

        score:
          500,

        reasons:
          [
            '+500 direct machine-readable response',
          ],
      },
    ];
  } else {
    candidates =
      extractLinks(
        response.body,
        response.final_url
      )
        .map(
          scoreLink
        )
        .filter(
          link =>
            link.score > 0
        )
        .sort(
          (a, b) =>
            b.score -
            a.score
        )
        .slice(
          0,
          12
        );
  }

  console.log(
    `Candidates: ${candidates.length}`
  );

  for (
    const candidate
    of candidates.slice(
      0,
      5
    )
  ) {
    console.log(
      `  [${candidate.score}] ${candidate.url}`
    );
  }

  let result =
    'DEEPER_DISCOVERY_REQUIRED';

  if (
    candidates.some(
      candidate =>
        candidate.score >= 250
    )
  ) {
    result =
      'HIGH_CONFIDENCE_ENDPOINT_CANDIDATE';
  }

  else if (
    candidates.length
  ) {
    result =
      'ENDPOINT_CANDIDATES_FOUND';
  }

  results.push({
    ...target,

    source,

    http: {
      ok:
        true,

      status:
        response.status,

      final_url:
        response.final_url,

      content_type:
        response.content_type,

      bytes_inspected:
        response.bytes_inspected,
    },

    result,

    endpoint_candidates:
      candidates,
  });
}

const high =
  results.filter(
    row =>
      row.result ===
      'HIGH_CONFIDENCE_ENDPOINT_CANDIDATE'
  );

const candidatesFound =
  results.filter(
    row =>
      row.result ===
      'ENDPOINT_CANDIDATES_FOUND'
  );

const deeper =
  results.filter(
    row =>
      row.result ===
      'DEEPER_DISCOVERY_REQUIRED'
  );

const unavailable =
  results.filter(
    row =>
      row.result ===
        'SOURCE_UNAVAILABLE' ||
      row.result ===
        'SOURCE_URL_MISSING'
  );

const report = {
  version:
    'V5.43',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    requests_per_country:
      1,

    recursive_crawl:
      false,

    programme_collection:
      false,

    automatic_approval:
      false,

    excluded:
      [
        'PL',
        'IT',
        'NL',
        'FR',
      ],
  },

  summary: {
    remaining_countries:
      countries.length,

    discovery_targets:
      discoveryTargets.length,

    review_ready:
      reviewQueue.length,

    blocked:
      blocked.length,

    high_confidence:
      high.length,

    candidates_found:
      candidatesFound.length,

    deeper_discovery:
      deeper.length,

    unavailable:
      unavailable.length,
  },

  review_queue:
    reviewQueue,

  blocked,

  discovery_results:
    results,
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
  ' V5.43 SUMMARY'
);
console.log(
  '======================================'
);

console.log(
  `Discovery targets: ${report.summary.discovery_targets}`
);

console.log(
  `High confidence:   ${report.summary.high_confidence}`
);

console.log(
  `Candidates found:  ${report.summary.candidates_found}`
);

console.log(
  `Deeper discovery:  ${report.summary.deeper_discovery}`
);

console.log(
  `Unavailable:       ${report.summary.unavailable}`
);

console.log(
  `Human review:      ${report.summary.review_ready}`
);

console.log(
  `Blocked:           ${report.summary.blocked}`
);

console.log('');
console.log(
  '=== HIGH CONFIDENCE ==='
);

for (const row of high) {
  console.log('');
  console.log(
    `${row.countryCode} | ${row.country}`
  );

  for (
    const candidate
    of row.endpoint_candidates.slice(
      0,
      3
    )
  ) {
    console.log(
      `  [${candidate.score}] ${candidate.url}`
    );
  }
}

console.log('');
console.log(
  '=== HUMAN REVIEW QUEUE ==='
);

for (
  const row
  of reviewQueue
) {
  console.log(
    `${row.countryCode} | ${row.country}`
  );
}

console.log('');
console.log(
  '=== DEEPER DISCOVERY / UNAVAILABLE ==='
);

for (
  const row
  of [
    ...deeper,
    ...unavailable,
  ]
) {
  console.log(
    `${row.countryCode} | ${row.country} | ${row.result}`
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 ONE SOURCE REQUEST PER DISCOVERY COUNTRY'
);

console.log(
  '🔒 NO RECURSIVE CRAWL'
);

console.log(
  '🔒 NO PROGRAMME DOWNLOAD'
);

console.log(
  '🔒 NO AUTOMATIC APPROVAL'
);

console.log(
  '🔒 PL/IT/NL FROZEN'
);

console.log(
  '🔒 FR DEFERRED / LOCKED'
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
