/**
 * UniMatch V5.30B
 * FRANCE — EXACT ONISEP DATASET VERIFICATION
 *
 * Exact official dataset:
 * Idéo-Actions de formation initiale
 * Univers enseignement supérieur
 *
 * Dataset identifier:
 * 605344579a7d7
 *
 * IMPORTANT:
 * - bounded discovery only
 * - NO bulk programme collection
 * - source already human-approved
 * - ODbL attribution preserved
 */

import fs from 'node:fs';

const APPROVAL_FILE =
  'scripts/data/v5-compliance/v529-approved-sources.json';

const V530_FILE =
  'scripts/data/v5-compliance/v530-fr-nl-endpoints.json';

const OUTPUT =
  'scripts/data/v5-compliance/v530b-fr-exact-dataset.json';

const DATASET_ID =
  '605344579a7d7';

const DATASET_PAGE =
  'https://opendata.onisep.fr/data/605344579a7d7/2-ideo-actions-de-formation-initiale-univers-enseignement-superieur.htm';

const API_ROOT =
  'https://api.opendata.onisep.fr/api/1.0/';

const USER_AGENT =
  'UniMatch-Onisep-approved-dataset-verifier/1.0';

const TIMEOUT_MS =
  20000;

const MAX_BYTES =
  2 * 1024 * 1024;

function readJSON(file) {
  return JSON.parse(
    fs.readFileSync(file, 'utf8')
  );
}

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchLimited(url) {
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
          'User-Agent':
            USER_AGENT,

          Accept:
            'application/json,text/html,text/plain;q=0.8,*/*;q=0.5',
        },

        signal:
          controller.signal,
      });

    const buffer =
      Buffer.from(
        await response.arrayBuffer()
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
        buffer
          .subarray(
            0,
            MAX_BYTES
          )
          .toString('utf8'),

      bytes_inspected:
        Math.min(
          buffer.length,
          MAX_BYTES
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

function safeJSON(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function extractUrls(text, base) {
  const found =
    new Set();

  const patterns = [
    /https?:\/\/[^\s"'<>]+/gi,
    /href\s*=\s*["']([^"']+)["']/gi,
  ];

  for (const pattern of patterns) {
    let match;

    while (
      (match =
        pattern.exec(text))
    ) {
      const raw =
        match[1] ??
        match[0];

      try {
        found.add(
          new URL(
            raw,
            base
          ).href
        );
      } catch {
        // ignore
      }
    }
  }

  return [
    ...found,
  ];
}

function score(url) {
  const value =
    url.toLowerCase();

  let points = 0;

  if (
    value.includes(
      DATASET_ID
    )
  ) {
    points += 200;
  }

  if (
    /api/.test(value)
  ) {
    points += 80;
  }

  if (
    /formation/.test(value)
  ) {
    points += 80;
  }

  if (
    /enseignement|superieur/.test(
      value
    )
  ) {
    points += 60;
  }

  if (
    /download|export|json|csv/.test(
      value
    )
  ) {
    points += 80;
  }

  return points;
}

/*
 * --------------------------------------------------
 * APPROVAL CHECK
 * --------------------------------------------------
 */

const approvals =
  readJSON(
    APPROVAL_FILE
  );

const france =
  (approvals.sources ?? [])
    .find(
      row =>
        row.countryCode ===
        'FR'
    );

if (
  !france ||
  france.human_approved !==
    true
) {
  throw new Error(
    'France is not human-approved.'
  );
}

if (
  france.collection_method !==
    'OFFICIAL_API'
) {
  throw new Error(
    'France approval method mismatch.'
  );
}

/*
 * --------------------------------------------------
 * DATASET PAGE
 * --------------------------------------------------
 */

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.30B FRANCE EXACT DATASET'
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
  await fetchLimited(
    DATASET_PAGE
  );

console.log(
  `Dataset page HTTP: ${
    page.status ?? 'ERROR'
  }`
);

/*
 * --------------------------------------------------
 * API ROOT
 * --------------------------------------------------
 */

const apiRoot =
  await fetchLimited(
    API_ROOT
  );

console.log(
  `API root HTTP:     ${
    apiRoot.status ??
    'ERROR'
  }`
);

/*
 * Gather candidate URLs from BOTH official surfaces.
 */

const candidateUrls =
  [
    ...extractUrls(
      page.body ?? '',
      page.final_url ??
      DATASET_PAGE
    ),

    ...extractUrls(
      apiRoot.body ?? '',
      apiRoot.final_url ??
      API_ROOT
    ),
  ];

const candidates =
  [
    ...new Set(
      candidateUrls
    ),
  ]
    .filter(url =>
      url.includes(
        'onisep.fr'
      )
    )
    .map(url => ({
      url,
      score:
        score(url),
    }))
    .filter(
      row =>
        row.score > 0
    )
    .sort(
      (a, b) =>
        b.score -
        a.score
    )
    .slice(
      0,
      20
    );

console.log('');
console.log(
  `Candidates found: ${candidates.length}`
);

for (const row of candidates) {
  console.log(
    `[${row.score}] ${row.url}`
  );
}

/*
 * --------------------------------------------------
 * BOUNDED PROBES
 * --------------------------------------------------
 */

const probes = [];

for (
  const candidate
  of candidates.slice(
    0,
    8
  )
) {
  let url;

  try {
    url =
      new URL(
        candidate.url
      );

    /*
     * Conservative limits.
     * Ignored harmlessly by endpoints
     * that don't support them.
     */
    if (
      !url.searchParams.has(
        'size'
      )
    ) {
      url.searchParams.set(
        'size',
        '5'
      );
    }

    if (
      !url.searchParams.has(
        'limit'
      )
    ) {
      url.searchParams.set(
        'limit',
        '5'
      );
    }

  } catch {
    continue;
  }

  const response =
    await fetchLimited(
      url.href
    );

  const json =
    safeJSON(
      response.body
    );

  const text =
    JSON.stringify(
      json ??
      response.body ??
      ''
    )
      .toLowerCase();

  const programmeSignals = [
    'formation',
    'libellé',
    'libelle',
    'établissement',
    'etablissement',
    'niveau de sortie',
    'identifiant onisep',
    'modalités',
    'modalites',
    'université',
    'universite',
  ];

  const signals =
    programmeSignals.filter(
      signal =>
        text.includes(signal)
    );

  const verified =
    response.ok &&
    signals.length >= 3;

  probes.push({
    url:
      url.href,

    status:
      response.status,

    content_type:
      response.content_type,

    bytes_inspected:
      response.bytes_inspected,

    signals,

    programme_data:
      verified,
  });

  console.log('');
  console.log(
    `Probe: ${url.href}`
  );

  console.log(
    `HTTP:  ${
      response.status ??
      'ERROR'
    }`
  );

  console.log(
    `Signals: ${
      signals.join(', ') ||
      'NONE'
    }`
  );

  if (verified) {
    console.log(
      '✅ PROGRAMME DATA VERIFIED'
    );

    break;
  }
}

const exact =
  probes.find(
    row =>
      row.programme_data ===
      true
  );

const verified =
  Boolean(exact);

/*
 * --------------------------------------------------
 * UPDATE FR/NL COLLECTION REGISTRY
 * --------------------------------------------------
 */

const previous =
  readJSON(
    V530_FILE
  );

const sources =
  (previous.sources ?? [])
    .map(row => {
      if (
        row.countryCode !==
        'FR'
      ) {
        return row;
      }

      return {
        ...row,

        dataset_id:
          DATASET_ID,

        dataset_name:
          'Idéo-Actions de formation initiale-Univers enseignement supérieur',

        dataset_page:
          DATASET_PAGE,

        exact_endpoint:
          exact?.url ??
          null,

        endpoint_verified:
          verified,

        exact_dataset_verified:
          verified,

        collection_enabled:
          verified &&
          row.human_approved ===
            true,

        status:
          verified
            ? 'ENDPOINT_VERIFIED'
            : 'ENDPOINT_DISCOVERY_REQUIRED',

        probes,
      };
    });

const enabled =
  sources.filter(
    row =>
      row.collection_enabled ===
      true
  );

const output = {
  version:
    'V5.30B',

  generated_at:
    new Date()
      .toISOString(),

  france_dataset: {
    dataset_id:
      DATASET_ID,

    dataset_name:
      'Idéo-Actions de formation initiale-Univers enseignement supérieur',

    official_page:
      DATASET_PAGE,

    official_api_root:
      API_ROOT,

    licence:
      'Open Data Commons Open Database License (ODbL)',

    verified,
  },

  summary: {
    sources:
      sources.length,

    endpoint_verified:
      sources.filter(
        row =>
          row.endpoint_verified ===
          true
      ).length,

    collection_enabled:
      enabled.length,

    programme_collections:
      0,
  },

  sources,
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    output,
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.30B RESULT'
);
console.log(
  '======================================'
);

console.log(
  `France verified:    ${verified}`
);

console.log(
  `Exact endpoint:     ${
    exact?.url ??
    'NOT FOUND'
  }`
);

console.log(
  `Sources enabled:    ${enabled.length}/2`
);

console.log(
  'Programme downloads:0'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 BOUNDED VERIFICATION ONLY'
);
console.log(
  '🔒 NO BULK PROGRAMME DOWNLOAD'
);
console.log(
  '🔒 NL EXISTING APPROVAL PRESERVED'
);
console.log(
  '🔒 PL/IT FROZEN'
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
