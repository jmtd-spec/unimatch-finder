/**
 * UniMatch V5.71
 * NORWAY — DBH EXACT DATASET DISCOVERY
 *
 * PURPOSE
 * -------
 * Discover machine-readable DBH/HK-dir endpoints related to:
 * - study programmes
 * - study offers
 * - institutions
 * - degrees
 *
 * SAFETY
 * ------
 * - bounded discovery only
 * - no programme collection
 * - no recursive crawl
 * - no automatic approval
 * - PL/IT/NL/PT remain frozen
 */

import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-discovery/v571-norway-dbh-dataset-discovery.json';

const ROOTS = [
  'https://dbh.hkdir.no/',
  'https://dbh.hkdir.no/datainnhold/tabell-dokumentasjon',
];

const UA =
  'UniMatch-V5.71-Norway-DBH-discovery/1.0';

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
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

function extractUrls(html, base) {
  const found =
    new Map();

  for (
    const match of html.matchAll(
      /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
    )
  ) {
    const url =
      absoluteUrl(
        match[1],
        base
      );

    if (!url) continue;

    found.set(
      url,
      {
        url,
        label:
          clean(match[2]),
      }
    );
  }

  /*
   * Also inspect URLs embedded in scripts/config.
   */
  for (
    const match of html.matchAll(
      /https?:\/\/[^\s"'<>\\]+/gi
    )
  ) {
    const url =
      match[0]
        .replace(/[),.;]+$/, '');

    if (!found.has(url)) {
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

function score(row) {
  const text =
    clean(
      `${row.label} ${row.url}`
    ).toLowerCase();

  let score = 0;
  const reasons = [];

  function add(points, reason) {
    score += points;
    reasons.push(
      `${points > 0 ? '+' : ''}${points} ${reason}`
    );
  }

  if (
    /studieprogram|studieprogrammer|study.?program|study.?programme/i
      .test(text)
  ) {
    add(
      220,
      'study programme'
    );
  }

  if (
    /studietilbud|study.?offer|utdanningstilbud/i
      .test(text)
  ) {
    add(
      200,
      'study offer'
    );
  }

  if (
    /utdanning|education|degree|grad\b/i
      .test(text)
  ) {
    add(
      100,
      'education/degree'
    );
  }

  if (
    /institusjon|institution/i
      .test(text)
  ) {
    add(
      80,
      'institution'
    );
  }

  if (
    /\bapi\b|swagger|openapi|graphql/i
      .test(text)
  ) {
    add(
      180,
      'API'
    );
  }

  if (
    /download|export|dataset|datafil|csv|json|xlsx|xml/i
      .test(text)
  ) {
    add(
      150,
      'machine-readable/export'
    );
  }

  if (
    /\.(csv|json|xlsx?|xml|zip)(?:$|[?#])/i
      .test(text)
  ) {
    add(
      220,
      'direct machine-readable file'
    );
  }

  if (
    /studenttall|statistics|statistikk|årsverk|økonomi|finance/i
      .test(text)
  ) {
    add(
      -120,
      'statistics/non-catalogue'
    );
  }

  return {
    ...row,
    score,
    reasons,
  };
}

async function fetchBounded(url) {
  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () => controller.abort(),
      20000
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
              UA,

            Accept:
              'application/json,text/html,text/plain,application/xml,*/*;q=0.5',
          },

          signal:
            controller.signal,
        }
      );

    const contentType =
      response.headers.get(
        'content-type'
      ) ?? '';

    const text =
      await response.text();

    return {
      ok:
        response.ok,

      status:
        response.status,

      final_url:
        response.url,

      content_type:
        contentType,

      body:
        text.slice(
          0,
          1_500_000
        ),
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

      error:
        error?.name === 'AbortError'
          ? 'TIMEOUT'
          : error?.message,
    };

  } finally {
    clearTimeout(timer);
  }
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.71 NORWAY DBH DATASET DISCOVERY'
);
console.log(
  '======================================'
);

const probes = [];

for (const root of ROOTS) {
  console.log('');
  console.log(
    `Probe: ${root}`
  );

  const response =
    await fetchBounded(root);

  console.log(
    `HTTP: ${response.status ?? 'ERROR'}`
  );

  console.log(
    `Type: ${response.content_type || '?'}`
  );

  let json =
    null;

  if (
    /json/i.test(
      response.content_type
    )
  ) {
    try {
      json =
        JSON.parse(
          response.body
        );
    } catch {}
  }

  const candidates =
    !json
      ? extractUrls(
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
            50
          )
      : [];

  console.log(
    `Candidates: ${candidates.length}`
  );

  for (
    const row
    of candidates.slice(
      0,
      15
    )
  ) {
    console.log('');
    console.log(
      `[${row.score}] ${row.label || '(no label)'}`
    );

    console.log(
      row.url
    );

    console.log(
      `  ${row.reasons.join(' | ')}`
    );
  }

  probes.push({
    url:
      root,

    http_status:
      response.status,

    final_url:
      response.final_url,

    content_type:
      response.content_type,

    error:
      response.error ??
      null,

    json:
      Boolean(json),

    candidates,
  });
}

const allCandidates =
  probes
    .flatMap(
      probe =>
        probe.candidates
    )
    .sort(
      (a, b) =>
        b.score - a.score
    );

const uniqueCandidates =
  [
    ...new Map(
      allCandidates.map(
        row => [
          row.url,
          row,
        ]
      )
    ).values(),
  ];

const strong =
  uniqueCandidates.filter(
    row =>
      row.score >= 250
  );

const report = {
  version:
    'V5.71',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'NO',

  country:
    'Norway',

  source:
    'DBH / HK-dir',

  probes,

  candidates:
    uniqueCandidates,

  strong_candidates:
    strong,

  status:
    strong.length
      ? 'NORWAY_DATASET_CANDIDATES_FOUND'
      : uniqueCandidates.length
        ? 'NORWAY_ENDPOINT_CANDIDATES_FOUND'
        : 'NORWAY_DEEPER_DISCOVERY_REQUIRED',

  programme_collection:
    false,

  automatic_approval:
    false,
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
  ' V5.71 RESULT'
);
console.log(
  '======================================'
);

console.log(
  `Candidates:        ${uniqueCandidates.length}`
);

console.log(
  `Strong candidates: ${strong.length}`
);

console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(
  '=== STRONG CANDIDATES ==='
);

if (!strong.length) {
  console.log(
    'NONE'
  );
}

for (
  const row
  of strong.slice(
    0,
    20
  )
) {
  console.log('');
  console.log(
    `[${row.score}] ${row.label || '(no label)'}`
  );

  console.log(
    row.url
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 DISCOVERY ONLY'
);
console.log(
  '🔒 NO PROGRAMME COLLECTION'
);
console.log(
  '🔒 NO AUTOMATIC APPROVAL'
);
console.log(
  '🔒 PL/IT/NL/PT FROZEN'
);
console.log(
  '🔒 FR/SI/CH DEFERRED'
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
