/**
 * UniMatch V5.45
 * RECOVERED SOURCE ENDPOINT PROBE
 *
 * PURPOSE
 * -------
 * Probe the 13 source URLs recovered by V5.44.
 *
 * SAFETY
 * ------
 * - ONE request per country
 * - NO recursive crawl
 * - NO downloads
 * - NO programme collection
 * - NO approval
 * - PL/IT/NL frozen
 * - FR deferred
 * - DE blocked
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v544-source-url-recovery.json';

const OUTPUT =
  'scripts/data/v5-discovery/v545-recovered-endpoint-probe.json';

const USER_AGENT =
  'UniMatch-V5-recovered-source-probe/1.0';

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

function safeUrl(value, base) {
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

async function fetchBounded(url) {
  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () => controller.abort(),
      TIMEOUT_MS
    );

  try {
    const response =
      await fetch(
        url,
        {
          redirect: 'follow',

          headers: {
            'User-Agent':
              USER_AGENT,

            Accept:
              'text/html,application/json,text/csv,application/xml,text/plain;q=0.8,*/*;q=0.5',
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

      content_disposition:
        response.headers.get(
          'content-disposition'
        ) ?? '',

      body:
        limited.toString('utf8'),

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

      content_disposition:
        '',

      body:
        '',

      bytes_inspected:
        0,

      error:
        error?.name === 'AbortError'
          ? 'TIMEOUT'
          : error?.message ??
            String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}

function extractLinks(body, base) {
  const found =
    new Map();

  const anchorRegex =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while (
    (match =
      anchorRegex.exec(body))
  ) {
    const url =
      safeUrl(
        match[1],
        base
      );

    if (
      !url ||
      !/^https?:/i.test(url)
    ) {
      continue;
    }

    found.set(
      url,
      {
        url,
        label:
          clean(match[2]),
      }
    );
  }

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
      !found.has(url)
    ) {
      found.set(
        url,
        {
          url,
          label: '',
        }
      );
    }
  }

  return [
    ...found.values(),
  ];
}

function scoreCandidate(link) {
  const text =
    clean(
      `${link.label} ${link.url}`
    ).toLowerCase();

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
    /\bapi\b|openapi|swagger|graphql|ckan/i
      .test(text)
  ) {
    add(
      130,
      'API signal'
    );
  }

  if (
    /dataset|open.?data|download|export|resource/i
      .test(text)
  ) {
    add(
      110,
      'dataset/download'
    );
  }

  if (
    /\.(json|csv|xml|xlsx?|ods|zip|parquet)(?:$|[?#])/i
      .test(text)
  ) {
    add(
      170,
      'machine-readable file'
    );
  }

  if (
    /programme|program|study|studies|course|degree|opleiding|studium|studij|koulutus|utbildning/i
      .test(text)
  ) {
    add(
      100,
      'programme signal'
    );
  }

  if (
    /register|registry|catalog|catalogue|database/i
      .test(text)
  ) {
    add(
      80,
      'registry/catalogue'
    );
  }

  if (
    /university|universit|higher.?education|hochschul|college/i
      .test(text)
  ) {
    add(
      50,
      'higher education'
    );
  }

  if (
    /news|press|cookie|privacy|login|facebook|twitter|linkedin|youtube|instagram/i
      .test(text)
  ) {
    add(
      -250,
      'noise'
    );
  }

  return {
    ...link,
    score,
    reasons,
  };
}

function classifyResponse(response) {
  const type =
    response.content_type
      .toLowerCase();

  const disposition =
    response.content_disposition
      .toLowerCase();

  if (
    /application\/json|application\/ld\+json/
      .test(type)
  ) {
    return 'DIRECT_JSON';
  }

  if (
    /text\/csv|application\/csv/
      .test(type)
  ) {
    return 'DIRECT_CSV';
  }

  if (
    /application\/xml|text\/xml/
      .test(type)
  ) {
    return 'DIRECT_XML';
  }

  if (
    /spreadsheet|excel|octet-stream/
      .test(type) ||
    /attachment/.test(disposition)
  ) {
    return 'DIRECT_DOWNLOAD';
  }

  if (
    /text\/html/
      .test(type)
  ) {
    return 'HTML_PAGE';
  }

  return 'OTHER';
}

const data =
  readJson(INPUT);

const targets =
  (data.countries ?? [])
    .filter(
      row =>
        row.status ===
        'SOURCE_URL_RECOVERED' &&
        row.preferred?.url
    );

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.45 RECOVERED ENDPOINT PROBE'
);
console.log(
  '======================================'
);

console.log(
  `Countries: ${targets.length}`
);

const results = [];

for (
  const row
  of targets
) {
  console.log('');
  console.log(
    '--------------------------------------'
  );

  console.log(
    `${row.countryCode}`
  );

  console.log(
    `Source: ${
      row.preferred.source_name ??
      '?'
    }`
  );

  console.log(
    `URL:    ${row.preferred.url}`
  );

  const response =
    await fetchBounded(
      row.preferred.url
    );

  const responseClass =
    classifyResponse(
      response
    );

  console.log(
    `HTTP:   ${
      response.status ??
      'ERROR'
    }`
  );

  console.log(
    `Type:   ${
      response.content_type ||
      '?'
    }`
  );

  console.log(
    `Class:  ${responseClass}`
  );

  let candidates = [];

  if (
    response.ok &&
    responseClass ===
      'HTML_PAGE'
  ) {
    candidates =
      extractLinks(
        response.body,
        response.final_url
      )
        .map(
          scoreCandidate
        )
        .filter(
          item =>
            item.score > 0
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
  }

  let result =
    'DEEPER_DISCOVERY_REQUIRED';

  if (
    response.ok &&
    responseClass !==
      'HTML_PAGE' &&
    responseClass !==
      'OTHER'
  ) {
    result =
      'DIRECT_MACHINE_READABLE_SOURCE';
  }

  else if (
    candidates.some(
      item =>
        item.score >= 260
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

  else if (
    !response.ok
  ) {
    result =
      'SOURCE_UNAVAILABLE';
  }

  results.push({
    countryCode:
      row.countryCode,

    source_name:
      row.preferred.source_name,

    source_url:
      row.preferred.url,

    http: {
      ok:
        response.ok,

      status:
        response.status,

      final_url:
        response.final_url,

      content_type:
        response.content_type,

      content_disposition:
        response.content_disposition,

      bytes_inspected:
        response.bytes_inspected,

      error:
        response.error ??
        null,
    },

    response_class:
      responseClass,

    result,

    endpoint_candidates:
      candidates,
  });
}

const direct =
  results.filter(
    row =>
      row.result ===
      'DIRECT_MACHINE_READABLE_SOURCE'
  );

const high =
  results.filter(
    row =>
      row.result ===
      'HIGH_CONFIDENCE_ENDPOINT_CANDIDATE'
  );

const found =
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
      'SOURCE_UNAVAILABLE'
  );

const report = {
  version:
    'V5.45',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    one_request_per_country:
      true,

    recursive_crawl:
      false,

    downloads:
      false,

    programme_collection:
      false,

    automatic_approval:
      false,
  },

  summary: {
    countries:
      targets.length,

    direct_machine_readable:
      direct.length,

    high_confidence:
      high.length,

    candidates_found:
      found.length,

    deeper_discovery:
      deeper.length,

    unavailable:
      unavailable.length,
  },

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
  ' V5.45 SUMMARY'
);
console.log(
  '======================================'
);

console.log(
  `Countries:              ${targets.length}`
);

console.log(
  `Direct machine-readable:${direct.length}`
);

console.log(
  `High confidence:        ${high.length}`
);

console.log(
  `Candidates found:       ${found.length}`
);

console.log(
  `Deeper discovery:       ${deeper.length}`
);

console.log(
  `Unavailable:            ${unavailable.length}`
);

console.log('');
console.log(
  '=== BEST RESULTS ==='
);

for (
  const row
  of [
    ...direct,
    ...high,
    ...found,
  ]
) {
  console.log('');
  console.log(
    `${row.countryCode} | ${row.result}`
  );

  if (
    row.result ===
    'DIRECT_MACHINE_READABLE_SOURCE'
  ) {
    console.log(
      `  ${row.http.final_url}`
    );

    continue;
  }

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
  '=== NEED DEEPER DISCOVERY ==='
);

for (
  const row
  of deeper
) {
  console.log(
    `${row.countryCode}`
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 ONE REQUEST PER COUNTRY'
);

console.log(
  '🔒 NO RECURSIVE CRAWL'
);

console.log(
  '🔒 NO DOWNLOADS'
);

console.log(
  '🔒 NO PROGRAMME COLLECTION'
);

console.log(
  '🔒 NO APPROVALS'
);

console.log(
  '🔒 PL/IT/NL FROZEN'
);

console.log(
  '🔒 FR DEFERRED'
);

console.log(
  '🔒 DE BLOCKED'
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
