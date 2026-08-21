/**
 * UniMatch V5.34
 * FRANCE — ONISEP MACHINE-READABLE ENDPOINT DISCOVERY
 *
 * PURPOSE
 * -------
 * Identify the exact machine-readable resource behind the already
 * human-approved Onisep dataset:
 *
 *   Idéo — Actions de formation initiale
 *   Univers enseignement supérieur
 *   Dataset ID: 605344579a7d7
 *
 * IMPORTANT
 * ---------
 * - bounded discovery only
 * - NO bulk programme collection
 * - NO recursive crawl
 * - NO automatic legal decision
 * - FR approval preserved
 * - PL / IT / NL frozen
 * - no Supabase / App.tsx / Matching changes
 */

import fs from 'node:fs';

const DATASET_ID =
  '605344579a7d7';

const DATASET_PAGE =
  `https://opendata.onisep.fr/data/${DATASET_ID}/2-ideo-actions-de-formation-initiale-univers-enseignement-superieur.htm`;

const OUTPUT =
  'scripts/data/v5-compliance/v534-fr-machine-endpoint-discovery.json';

const USER_AGENT =
  'UniMatch-V5-Compliance-Verification/1.0';

const MAX_BODY =
  2_000_000;

function decodeHtml(value = '') {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&#38;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function absoluteUrl(value, base) {
  try {
    return new URL(
      decodeHtml(value),
      base
    ).href;
  } catch {
    return null;
  }
}

async function fetchBounded(url) {
  try {
    const response =
      await fetch(url, {
        redirect: 'follow',
        headers: {
          'user-agent': USER_AGENT,
          accept:
            'application/json,text/csv,application/xml,text/xml,text/plain,text/html;q=0.8,*/*;q=0.5',
        },
      });

    const contentType =
      response.headers.get(
        'content-type'
      ) ?? '';

    const text =
      (await response.text())
        .slice(0, MAX_BODY);

    return {
      ok: response.ok,
      status: response.status,
      final_url: response.url,
      content_type: contentType,
      text,
    };
  } catch (error) {
    return {
      ok: false,
      status: null,
      final_url: url,
      content_type: '',
      text: '',
      error:
        error instanceof Error
          ? error.message
          : String(error),
    };
  }
}

function classifyResponse(result) {
  const ct =
    String(
      result.content_type ?? ''
    ).toLowerCase();

  const body =
    String(
      result.text ?? ''
    ).trim();

  if (
    ct.includes('application/json') ||
    ct.includes('application/ld+json')
  ) {
    return 'MACHINE_READABLE_JSON';
  }

  if (
    ct.includes('text/csv') ||
    ct.includes('application/csv')
  ) {
    return 'MACHINE_READABLE_CSV';
  }

  if (
    ct.includes('application/xml') ||
    ct.includes('text/xml')
  ) {
    return 'MACHINE_READABLE_XML';
  }

  if (
    /^[\[{]/.test(body)
  ) {
    try {
      JSON.parse(body);

      return 'MACHINE_READABLE_JSON';
    } catch {
      // continue
    }
  }

  if (
    /(^|\n)[^,\n]+,[^,\n]+,[^,\n]+/m
      .test(body) &&
    !/<html|<!doctype/i.test(body)
  ) {
    return 'POSSIBLE_CSV';
  }

  if (
    /<html|<!doctype/i.test(body)
  ) {
    return 'HTML';
  }

  return 'UNKNOWN';
}

function extractLinks(html, base) {
  const links = [];
  const seen = new Set();

  const regex =
    /(?:href|src)\s*=\s*["']([^"']+)["']/gi;

  let match;

  while (
    (match = regex.exec(html))
  ) {
    const url =
      absoluteUrl(
        match[1],
        base
      );

    if (
      !url ||
      seen.has(url)
    ) {
      continue;
    }

    seen.add(url);
    links.push(url);
  }

  return links;
}

function endpointScore(url) {
  const value =
    decodeURIComponent(
      String(url)
    ).toLowerCase();

  let score = 0;
  const reasons = [];

  const add = (
    points,
    reason
  ) => {
    score += points;
    reasons.push(reason);
  };

  if (
    value.includes(DATASET_ID)
  ) {
    add(
      120,
      'dataset identifier'
    );
  }

  if (
    /pluginCode=api/i.test(url)
  ) {
    add(
      180,
      'Onisep API plugin'
    );
  }

  if (
    /pluginCode=download/i.test(url)
  ) {
    add(
      170,
      'Onisep download plugin'
    );
  }

  if (
    /\/api\/|api\.|[?&](?:api|format)=/i
      .test(value)
  ) {
    add(
      100,
      'API signal'
    );
  }

  if (
    /\.(csv|json|xml|xlsx?|zip)(?:$|[?#])/i
      .test(value)
  ) {
    add(
      150,
      'machine-readable extension'
    );
  }

  if (
    /csv|json|xml|export|download|telecharg|télécharg|dataset|ressource|resource/i
      .test(value)
  ) {
    add(
      70,
      'data/export signal'
    );
  }

  if (
    /facebook|twitter|linkedin|youtube|instagram/i
      .test(value)
  ) {
    score -= 500;
    reasons.push(
      'social/noise'
    );
  }

  return {
    url,
    score,
    reasons,
  };
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.34 FR MACHINE ENDPOINT DISCOVERY'
);
console.log(
  '======================================'
);

console.log(
  `Dataset: ${DATASET_ID}`
);
console.log(
  `Page:    ${DATASET_PAGE}`
);

const page =
  await fetchBounded(
    DATASET_PAGE
  );

console.log('');
console.log(
  `Dataset page HTTP: ${page.status}`
);
console.log(
  `Content-Type:      ${page.content_type || '?'}`
);

if (!page.ok) {
  throw new Error(
    `Dataset page unavailable: HTTP ${page.status}`
  );
}

/*
 * We already observed these two Onisep AJAX resources in V5.30B.
 * Probe them directly because they are bounded UI metadata calls,
 * not programme catalogue collection.
 */

const knownCandidates = [
  `https://opendata.onisep.fr/include/ajax/ajax.paragraphe.render.php?TPL_CODE=TPL_LOD_DATA&PAR_TPL_IDENTIFIANT=${DATASET_ID}&pluginCode=download&tab=download&idtf=2&cms_mode=ON_`,

  `https://opendata.onisep.fr/include/ajax/ajax.paragraphe.render.php?TPL_CODE=TPL_LOD_DATA&PAR_TPL_IDENTIFIANT=${DATASET_ID}&pluginCode=api&tab=api&idtf=2&cms_mode=ON_`,

  'https://opendata.onisep.fr/3-api.htm',

  'https://api.opendata.onisep.fr/api/1.0/',
];

const discoveredLinks =
  extractLinks(
    page.text,
    page.final_url
  );

const candidateMap =
  new Map();

for (
  const url of [
    ...knownCandidates,
    ...discoveredLinks,
  ]
) {
  const scored =
    endpointScore(url);

  if (scored.score <= 0) {
    continue;
  }

  const existing =
    candidateMap.get(url);

  if (
    !existing ||
    scored.score >
      existing.score
  ) {
    candidateMap.set(
      url,
      scored
    );
  }
}

const candidates =
  [...candidateMap.values()]
    .sort(
      (a, b) =>
        b.score - a.score
    )
    .slice(0, 20);

console.log('');
console.log(
  `Endpoint candidates: ${candidates.length}`
);

const probes = [];

for (
  const candidate of
  candidates.slice(0, 10)
) {
  console.log('');
  console.log(
    `Probe [${candidate.score}] ${candidate.url}`
  );

  const result =
    await fetchBounded(
      candidate.url
    );

  const classification =
    classifyResponse(result);

  const links =
    classification === 'HTML'
      ? extractLinks(
          result.text,
          result.final_url
        )
          .map(endpointScore)
          .filter(
            row =>
              row.score >= 70
          )
          .sort(
            (a, b) =>
              b.score - a.score
          )
          .slice(0, 20)
      : [];

  console.log(
    `  HTTP:         ${result.status}`
  );
  console.log(
    `  Content-Type: ${result.content_type || '?'}`
  );
  console.log(
    `  Class:        ${classification}`
  );

  if (links.length) {
    console.log(
      `  Nested candidates: ${links.length}`
    );

    for (
      const link of
      links.slice(0, 5)
    ) {
      console.log(
        `    [${link.score}] ${link.url}`
      );
    }
  }

  probes.push({
    candidate,
    http_status:
      result.status,
    final_url:
      result.final_url,
    content_type:
      result.content_type,
    classification,
    nested_candidates:
      links,
  });
}

/*
 * Collect nested URLs, but do NOT recursively crawl.
 * We perform one additional bounded probe layer only.
 */

const nestedMap =
  new Map();

for (const probe of probes) {
  for (
    const candidate of
    probe.nested_candidates ?? []
  ) {
    if (
      !nestedMap.has(
        candidate.url
      )
    ) {
      nestedMap.set(
        candidate.url,
        candidate
      );
    }
  }
}

const nestedCandidates =
  [...nestedMap.values()]
    .sort(
      (a, b) =>
        b.score - a.score
    )
    .slice(0, 10);

const nestedProbes = [];

if (
  nestedCandidates.length
) {
  console.log('');
  console.log(
    '=== ONE-LEVEL NESTED PROBES ==='
  );
}

for (
  const candidate of
  nestedCandidates
) {
  const result =
    await fetchBounded(
      candidate.url
    );

  const classification =
    classifyResponse(result);

  console.log('');
  console.log(
    `Probe [${candidate.score}] ${candidate.url}`
  );
  console.log(
    `  HTTP:         ${result.status}`
  );
  console.log(
    `  Content-Type: ${result.content_type || '?'}`
  );
  console.log(
    `  Class:        ${classification}`
  );

  nestedProbes.push({
    candidate,
    http_status:
      result.status,
    final_url:
      result.final_url,
    content_type:
      result.content_type,
    classification,
  });
}

const allProbes = [
  ...probes,
  ...nestedProbes,
];

const machineReadable =
  allProbes.filter(
    row =>
      /^MACHINE_READABLE_/
        .test(
          row.classification
        ) ||
      row.classification ===
        'POSSIBLE_CSV'
  );

const verified =
  machineReadable.length > 0;

const report = {
  version: 'V5.34',

  generated_at:
    new Date().toISOString(),

  country_code: 'FR',
  country: 'France',

  source:
    'Onisep Open Data',

  dataset_id:
    DATASET_ID,

  dataset_page:
    DATASET_PAGE,

  human_approved:
    true,

  licence:
    'Open Data Commons Open Database License (ODbL)',

  dataset_page_http:
    page.status,

  candidates,

  probes,

  nested_probes:
    nestedProbes,

  machine_readable_candidates:
    machineReadable,

  endpoint_verified:
    verified,

  collection_enabled:
    false,

  status:
    verified
      ? 'MACHINE_READABLE_ENDPOINT_CANDIDATE_VERIFIED'
      : 'MACHINE_READABLE_ENDPOINT_STILL_REQUIRED',

  note:
    verified
      ? 'Machine-readable candidate found. Collection remains locked pending exact schema/sample verification.'
      : 'No machine-readable endpoint confirmed. France remains approved but collection locked.',
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  )
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.34 RESULT'
);
console.log(
  '======================================'
);

console.log(
  `Machine-readable candidates: ${machineReadable.length}`
);

for (
  const row of
  machineReadable
) {
  console.log(
    `✅ ${row.classification}`
  );
  console.log(
    `   ${row.final_url}`
  );
}

console.log('');
console.log(
  `Endpoint candidate verified: ${verified}`
);
console.log(
  'Collection enabled:          false'
);
console.log(
  'Programme collection:        NOT RUN'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 FR COLLECTION REMAINS LOCKED'
);
console.log(
  '🔒 NO BULK PROGRAMME DOWNLOAD'
);
console.log(
  '🔒 NO RECURSIVE CRAWL'
);
console.log(
  '🔒 PL/IT/NL FROZEN'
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
