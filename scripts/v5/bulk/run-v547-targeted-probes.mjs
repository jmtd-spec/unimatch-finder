/**
 * UniMatch V5.47
 * TARGETED PROBES FOR PLAUSIBLE / DEEPER DISCOVERY COUNTRIES
 *
 * Focus:
 *   AT, NO, SE
 * plus targeted deeper discovery for:
 *   CZ, FI, IS, SI, BE, HU, PT, ES, CH
 *
 * SAFETY
 * ------
 * - bounded requests only
 * - NO recursive crawl
 * - NO programme collection
 * - NO downloads
 * - NO approvals
 * - PL/IT/NL frozen
 * - FR deferred
 * - DE blocked
 */

import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-discovery/v547-targeted-probes.json';

const TARGETS = [
  {
    countryCode: 'AT',
    country: 'Austria',
    urls: [
      'https://www.data.gv.at/datasets/ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1',
    ],
  },

  {
    countryCode: 'NO',
    country: 'Norway',
    urls: [
      'https://dbh.hkdir.no/datainnhold/tabell-dokumentasjon',
      'https://dbh.hkdir.no/',
    ],
  },

  {
    countryCode: 'SE',
    country: 'Sweden',
    urls: [
      'https://www.antagning.se/',
    ],
  },

  {
    countryCode: 'CZ',
    country: 'Czechia',
    urls: [
      'https://regvssp.msmt.cz/registrvssp/',
    ],
  },

  {
    countryCode: 'FI',
    country: 'Finland',
    urls: [
      'https://opintopolku.fi/konfo/en/',
    ],
  },

  {
    countryCode: 'IS',
    country: 'Iceland',
    urls: [
      'https://study.iceland.is/',
    ],
  },

  {
    countryCode: 'SI',
    country: 'Slovenia',
    urls: [
      'https://www.gov.si/zbirke/javne-objave/razpis-za-vpis-v-dodiplomske-in-enovite-magistrske-studijske-programe-v-studijskem-letu-2025-2026/',
    ],
  },

  {
    countryCode: 'BE',
    country: 'Belgium',
    urls: [
      'https://ares-digitalwallonia.opendatasoft.com/pages/home/',
    ],
  },

  {
    countryCode: 'HU',
    country: 'Hungary',
    urls: [
      'https://opendata.gov.hu/api/3',
    ],
  },

  {
    countryCode: 'PT',
    country: 'Portugal',
    urls: [
      'https://www.dges.gov.pt/simges/public/www/cursos_instituicoes?plid=1515',
    ],
  },

  {
    countryCode: 'ES',
    country: 'Spain',
    urls: [
      'https://datos.gob.es/es/catalogo/conjuntos-datos?administration_level=U',
    ],
  },

  {
    countryCode: 'CH',
    country: 'Switzerland',
    urls: [
      'https://www.pxweb.bfs.admin.ch/',
    ],
  },
];

const USER_AGENT =
  'UniMatch-V5-targeted-discovery/1.0';

const TIMEOUT_MS =
  15000;

const MAX_BYTES =
  1024 * 1024;

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&#0?39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function absoluteUrl(value, base) {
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
      await fetch(url, {
        redirect: 'follow',

        headers: {
          'User-Agent': USER_AGENT,

          Accept:
            'text/html,application/json,text/csv,application/xml,text/plain;q=0.8,*/*;q=0.5',
        },

        signal:
          controller.signal,
      });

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
  const output =
    new Map();

  const regex =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while (
    (match = regex.exec(body))
  ) {
    const url =
      absoluteUrl(
        match[1],
        base
      );

    if (
      !url ||
      !/^https?:/i.test(url)
    ) {
      continue;
    }

    output.set(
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
      match[0]
        .replace(/[),.;]+$/, '');

    if (!output.has(url)) {
      output.set(
        url,
        {
          url,
          label: '',
        }
      );
    }
  }

  return [
    ...output.values(),
  ];
}

function score(link) {
  const text =
    clean(
      `${link.label} ${link.url}`
    ).toLowerCase();

  let score = 0;
  const reasons = [];

  function add(value, reason) {
    score += value;
    reasons.push(
      `${value > 0 ? '+' : ''}${value} ${reason}`
    );
  }

  if (
    /\bapi\b|openapi|swagger|graphql|ckan|pxweb/i
      .test(text)
  ) {
    add(
      140,
      'API/data platform'
    );
  }

  if (
    /dataset|open.?data|download|export|resource/i
      .test(text)
  ) {
    add(
      120,
      'dataset/download'
    );
  }

  if (
    /\.(json|csv|xml|xlsx?|ods|zip|parquet)(?:$|[?#])/i
      .test(text)
  ) {
    add(
      180,
      'machine-readable file'
    );
  }

  if (
    /programme|program|study|studies|course|degree|opleiding|studium|studij|koulutus|utbildning|formation|cursos/i
      .test(text)
  ) {
    add(
      120,
      'programme signal'
    );
  }

  if (
    /register|registry|catalog|catalogue|database/i
      .test(text)
  ) {
    add(
      90,
      'registry/catalogue'
    );
  }

  if (
    /higher.?education|university|universit|hochschul|högskol/i
      .test(text)
  ) {
    add(
      60,
      'higher-education signal'
    );
  }

  if (
    /recaptcha|matomo|facebook|twitter|linkedin|youtube|instagram|cookie|privacy|login/i
      .test(text)
  ) {
    add(
      -500,
      'noise'
    );
  }

  if (
    /betygsdatabasen|beda/i
      .test(text)
  ) {
    add(
      -500,
      'grades database'
    );
  }

  return {
    ...link,
    score,
    reasons,
  };
}

function classify(response) {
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
    /attachment/
      .test(disposition)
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

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.47 TARGETED ENDPOINT PROBES'
);
console.log(
  '======================================'
);

console.log(
  `Countries: ${TARGETS.length}`
);

const results = [];

for (const target of TARGETS) {
  console.log('');
  console.log(
    '--------------------------------------'
  );

  console.log(
    `${target.countryCode} | ${target.country}`
  );

  const probes = [];

  for (
    const url
    of target.urls
  ) {
    console.log('');
    console.log(
      `Probe: ${url}`
    );

    const response =
      await fetchBounded(url);

    const responseClass =
      classify(response);

    console.log(
      `  HTTP:  ${
        response.status ??
        'ERROR'
      }`
    );

    console.log(
      `  Type:  ${
        response.content_type ||
        '?'
      }`
    );

    console.log(
      `  Class: ${responseClass}`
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
          .map(score)
          .filter(
            row =>
              row.score > 0
          )
          .sort(
            (a, b) =>
              b.score - a.score
          )
          .slice(
            0,
            20
          );

      console.log(
        `  Candidates: ${candidates.length}`
      );

      for (
        const candidate
        of candidates.slice(
          0,
          5
        )
      ) {
        console.log(
          `    [${candidate.score}] ${candidate.url}`
        );
      }
    }

    probes.push({
      url,

      http: {
        ok:
          response.ok,

        status:
          response.status,

        final_url:
          response.final_url,

        content_type:
          response.content_type,

        bytes_inspected:
          response.bytes_inspected,

        error:
          response.error ??
          null,
      },

      response_class:
        responseClass,

      candidates,
    });
  }

  const direct =
    probes.find(
      probe =>
        probe.response_class ===
          'DIRECT_JSON' ||
        probe.response_class ===
          'DIRECT_CSV' ||
        probe.response_class ===
          'DIRECT_XML' ||
        probe.response_class ===
          'DIRECT_DOWNLOAD'
    );

  const allCandidates =
    probes
      .flatMap(
        probe =>
          probe.candidates ?? []
      )
      .sort(
        (a, b) =>
          b.score - a.score
      );

  let result =
    'DEEPER_DISCOVERY_REQUIRED';

  if (direct) {
    result =
      'DIRECT_MACHINE_READABLE_SOURCE';
  }

  else if (
    allCandidates.some(
      candidate =>
        candidate.score >= 300
    )
  ) {
    result =
      'HIGH_CONFIDENCE_ENDPOINT_CANDIDATE';
  }

  else if (
    allCandidates.length
  ) {
    result =
      'ENDPOINT_CANDIDATES_FOUND';
  }

  else if (
    probes.every(
      probe =>
        probe.http.ok !== true
    )
  ) {
    result =
      'SOURCE_UNAVAILABLE';
  }

  console.log('');
  console.log(
    `Result: ${result}`
  );

  results.push({
    countryCode:
      target.countryCode,

    country:
      target.country,

    result,

    probes,

    best_candidates:
      allCandidates.slice(
        0,
        10
      ),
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
    'V5.47',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    bounded_probes:
      true,

    recursive_crawl:
      false,

    downloads:
      false,

    programme_collection:
      false,

    approvals:
      false,
  },

  summary: {
    countries:
      TARGETS.length,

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
  ' V5.47 SUMMARY'
);
console.log(
  '======================================'
);

console.log(
  `Countries:               ${TARGETS.length}`
);

console.log(
  `Direct machine-readable: ${direct.length}`
);

console.log(
  `High confidence:         ${high.length}`
);

console.log(
  `Candidates found:        ${found.length}`
);

console.log(
  `Deeper discovery:        ${deeper.length}`
);

console.log(
  `Unavailable:             ${unavailable.length}`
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

  for (
    const candidate
    of row.best_candidates.slice(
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
  '=== DEEPER / UNAVAILABLE ==='
);

for (
  const row
  of [
    ...deeper,
    ...unavailable,
  ]
) {
  console.log(
    `${row.countryCode} | ${row.result}`
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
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
