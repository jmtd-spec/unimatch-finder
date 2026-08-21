/**
 * UniMatch V5.30
 * FR + NL EXACT PROGRAMME ENDPOINT VERIFICATION
 *
 * PURPOSE
 * -------
 * Verify that the two human-approved sources actually expose
 * programme-level data before collection is enabled.
 *
 * APPROVED:
 *   FR — Onisep Open Data API
 *   NL — DUO HO Opleidingsoverzicht API
 *
 * IMPORTANT
 * ---------
 * - bounded verification requests only
 * - NO bulk catalogue download
 * - NO Supabase
 * - NO App.tsx
 * - NO matching changes
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v529-approved-sources.json';

const OUTPUT =
  'scripts/data/v5-compliance/v530-fr-nl-endpoints.json';

const USER_AGENT =
  'UniMatch-approved-source-endpoint-verifier/1.0';

const MAX_BYTES =
  2 * 1024 * 1024;

const TIMEOUT_MS =
  20000;

const approvals = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const approved =
  (approvals.sources ?? [])
    .filter(
      row =>
        row.human_approved === true
    );

if (approved.length !== 2) {
  throw new Error(
    `Expected exactly 2 approved sources; got ${approved.length}`
  );
}

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchLimited(
  url,
  {
    accept =
      'application/json,text/csv,text/html;q=0.8,*/*;q=0.5',
  } = {}
) {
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
            accept,
        },

        signal:
          controller.signal,
      });

    const contentType =
      response.headers.get(
        'content-type'
      ) ?? '';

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

      status_text:
        response.statusText,

      final_url:
        response.url,

      content_type:
        contentType,

      bytes_inspected:
        limited.length,

      truncated:
        buffer.length >
        MAX_BYTES,

      body:
        limited.toString('utf8'),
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

      bytes_inspected:
        0,

      body:
        '',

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

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/*
 * ---------------------------------------------------------
 * NETHERLANDS
 * ---------------------------------------------------------
 *
 * Exact API already present in approved registry.
 *
 * We request only a very small result set.
 */

async function verifyNL(source) {
  const approvedUrl =
    source.source_url;

  if (!approvedUrl) {
    return {
      countryCode: 'NL',
      status:
        'ENDPOINT_VERIFICATION_FAILED',
      reason:
        'Approved DUO endpoint missing.',
    };
  }

  const url =
    new URL(approvedUrl);

  /*
   * CKAN DataStore supports limit.
   * Force a tiny verification request.
   */
  url.searchParams.set(
    'limit',
    '5'
  );

  const response =
    await fetchLimited(
      url.href,
      {
        accept:
          'application/json',
      }
    );

  const json =
    safeJson(
      response.body
    );

  const records =
    json?.result?.records;

  const fields =
    json?.result?.fields;

  const programmeSignals =
    [
      ...(Array.isArray(fields)
        ? fields.map(
            field =>
              field.id ??
              field.name ??
              ''
          )
        : []),

      ...(Array.isArray(records)
        ? Object.keys(
            records[0] ?? {}
          )
        : []),
    ]
      .map(clean)
      .filter(Boolean);

  const signalText =
    programmeSignals
      .join(' ')
      .toLowerCase();

  const hasProgrammeSignal =
    /opleiding|studie|naam|croho|graad|degree|programme|program/.test(
      signalText
    );

  const verified =
    response.ok &&
    json?.success === true &&
    Array.isArray(records) &&
    records.length > 0 &&
    hasProgrammeSignal;

  return {
    countryCode:
      'NL',

    country:
      'Netherlands',

    source_name:
      source.source_name,

    approved_scope:
      source.exact_scope,

    licence_name:
      source.licence_name,

    attribution_required:
      source.attribution_required,

    collection_method:
      'OFFICIAL_API',

    verification_url:
      url.href,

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
    },

    schema_sample: {
      fields:
        Array.isArray(fields)
          ? fields.slice(0, 30)
          : [],

      record_keys:
        Array.isArray(records)
          ? Object.keys(
              records[0] ?? {}
            )
          : [],

      record_count_sample:
        Array.isArray(records)
          ? records.length
          : 0,
    },

    endpoint_verified:
      verified,

    exact_dataset_verified:
      verified,

    compliance_status:
      source.compliance_status,

    human_approved:
      true,

    collection_enabled:
      false,

    status:
      verified
        ? 'ENDPOINT_VERIFIED'
        : 'ENDPOINT_VERIFICATION_FAILED',
  };
}

/*
 * ---------------------------------------------------------
 * FRANCE
 * ---------------------------------------------------------
 *
 * The approved source currently points to the Onisep API root,
 * not yet to one exact collection endpoint.
 *
 * We inspect the API root only and extract candidate links.
 * Then we make bounded requests against programme-like API URLs.
 */

function extractUrls(
  body,
  base
) {
  const found =
    new Set();

  const hrefRegex =
    /href\s*=\s*["']([^"']+)["']/gi;

  let match;

  while (
    (match =
      hrefRegex.exec(body))
  ) {
    try {
      found.add(
        new URL(
          match[1],
          base
        ).href
      );
    } catch {
      // ignore malformed URLs
    }
  }

  /*
   * Also catch raw API URLs in JSON/text.
   */
  const urlRegex =
    /https?:\/\/[^\s"'<>]+/gi;

  for (
    const raw
    of body.match(urlRegex) ?? []
  ) {
    try {
      found.add(
        new URL(raw).href
      );
    } catch {
      // ignore
    }
  }

  return [
    ...found,
  ];
}

function frenchProgrammeCandidateScore(
  url
) {
  const text =
    url.toLowerCase();

  let score = 0;

  if (
    /formation/.test(text)
  ) {
    score += 100;
  }

  if (
    /enseignement.?superieur|superieur/.test(
      text
    )
  ) {
    score += 80;
  }

  if (
    /action/.test(text)
  ) {
    score += 40;
  }

  if (
    /dataset|resource|api/.test(
      text
    )
  ) {
    score += 30;
  }

  if (
    /etablissement|metier|orientation/.test(
      text
    )
  ) {
    score -= 40;
  }

  return score;
}

function containsFrenchProgrammeData(
  json,
  body
) {
  const text =
    JSON.stringify(
      json ?? body
    )
      .toLowerCase();

  const signals = [
    'formation',
    'diplome',
    'diplôme',
    'licence',
    'master',
    'bts',
    'université',
    'universite',
    'établissement',
    'etablissement',
  ];

  let count = 0;

  for (const signal of signals) {
    if (
      text.includes(signal)
    ) {
      count++;
    }
  }

  return count >= 2;
}

async function verifyFR(source) {
  const apiRoot =
    source.source_url;

  if (!apiRoot) {
    return {
      countryCode:
        'FR',

      status:
        'ENDPOINT_VERIFICATION_FAILED',

      reason:
        'Approved Onisep API root missing.',
    };
  }

  const root =
    await fetchLimited(
      apiRoot
    );

  if (!root.ok) {
    return {
      countryCode:
        'FR',

      country:
        'France',

      source_name:
        source.source_name,

      endpoint_verified:
        false,

      exact_dataset_verified:
        false,

      human_approved:
        true,

      collection_enabled:
        false,

      status:
        'API_ROOT_UNAVAILABLE',

      http:
        root,
    };
  }

  const rootJson =
    safeJson(
      root.body
    );

  /*
   * Candidate URLs can be exposed via HTML, JSON,
   * documentation, or links from root.
   */
  const candidates =
    extractUrls(
      root.body,
      root.final_url ??
      apiRoot
    )
      .filter(url =>
        url.startsWith(
          new URL(apiRoot)
            .origin
        )
      )
      .map(url => ({
        url,

        score:
          frenchProgrammeCandidateScore(
            url
          ),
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
      .slice(0, 8);

  const probes = [];

  for (
    const candidate
    of candidates
  ) {
    let candidateUrl;

    try {
      candidateUrl =
        new URL(
          candidate.url
        );

      /*
       * Add conservative query limit when API accepts one.
       * Harmless when ignored.
       */
      if (
        !candidateUrl
          .searchParams
          .has('size')
      ) {
        candidateUrl
          .searchParams
          .set(
            'size',
            '5'
          );
      }

    } catch {
      continue;
    }

    const response =
      await fetchLimited(
        candidateUrl.href,
        {
          accept:
            'application/json,text/html;q=0.8,*/*;q=0.5',
        }
      );

    const json =
      safeJson(
        response.body
      );

    const programmeData =
      response.ok &&
      containsFrenchProgrammeData(
        json,
        response.body
      );

    probes.push({
      url:
        candidateUrl.href,

      candidate_score:
        candidate.score,

      http_status:
        response.status,

      content_type:
        response.content_type,

      programme_data_signal:
        programmeData,

      bytes_inspected:
        response.bytes_inspected,
    });

    /*
     * Stop once an exact programme endpoint is found.
     */
    if (programmeData) {
      break;
    }
  }

  const exact =
    probes.find(
      probe =>
        probe.programme_data_signal ===
        true
    );

  const verified =
    Boolean(exact);

  return {
    countryCode:
      'FR',

    country:
      'France',

    source_name:
      source.source_name,

    approved_scope:
      source.exact_scope,

    licence_name:
      source.licence_name,

    attribution_required:
      source.attribution_required,

    collection_method:
      'OFFICIAL_API',

    api_root:
      apiRoot,

    root_http: {
      ok:
        root.ok,

      status:
        root.status,

      final_url:
        root.final_url,

      content_type:
        root.content_type,

      bytes_inspected:
        root.bytes_inspected,
    },

    root_json:
      Boolean(rootJson),

    candidate_endpoints:
      candidates,

    probes,

    exact_endpoint:
      exact?.url ??
      null,

    endpoint_verified:
      verified,

    exact_dataset_verified:
      verified,

    compliance_status:
      source.compliance_status,

    human_approved:
      true,

    collection_enabled:
      false,

    status:
      verified
        ? 'ENDPOINT_VERIFIED'
        : 'ENDPOINT_DISCOVERY_REQUIRED',
  };
}

/*
 * ---------------------------------------------------------
 * RUN
 * ---------------------------------------------------------
 */

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.30 FR + NL ENDPOINT VERIFICATION'
);
console.log(
  '======================================'
);

const sourceFR =
  approved.find(
    row =>
      row.countryCode === 'FR'
  );

const sourceNL =
  approved.find(
    row =>
      row.countryCode === 'NL'
  );

if (!sourceFR || !sourceNL) {
  throw new Error(
    'Approved FR/NL sources missing.'
  );
}

console.log('');
console.log(
  '=== NETHERLANDS ==='
);

const nl =
  await verifyNL(sourceNL);

console.log(
  `Status:   ${nl.status}`
);

console.log(
  `HTTP:     ${nl.http?.status ?? 'ERROR'}`
);

console.log(
  `Verified: ${nl.endpoint_verified}`
);

console.log('');
console.log(
  '=== FRANCE ==='
);

const fr =
  await verifyFR(sourceFR);

console.log(
  `Status:   ${fr.status}`
);

console.log(
  `HTTP:     ${fr.root_http?.status ?? fr.http?.status ?? 'ERROR'}`
);

console.log(
  `Candidates: ${
    fr.candidate_endpoints?.length ??
    0
  }`
);

console.log(
  `Probes:     ${
    fr.probes?.length ??
    0
  }`
);

console.log(
  `Verified:   ${fr.endpoint_verified}`
);

if (fr.exact_endpoint) {
  console.log(
    `Endpoint:   ${fr.exact_endpoint}`
  );
}

const results = [
  fr,
  nl,
];

/*
 * ---------------------------------------------------------
 * COLLECTION ENABLEMENT
 * ---------------------------------------------------------
 *
 * Only exact verified endpoints can be enabled.
 */

const collectionRegistry =
  results.map(row => ({
    ...row,

    collection_enabled:
      row.endpoint_verified === true &&
      row.exact_dataset_verified === true &&
      row.human_approved === true,
  }));

const enabled =
  collectionRegistry.filter(
    row =>
      row.collection_enabled ===
      true
  );

const report = {
  version:
    'V5.30',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    approved_sources_only:
      true,

    bounded_verification:
      true,

    bulk_programme_collection:
      false,

    exact_endpoint_required:
      true,

    automatic_source_approval:
      false,
  },

  summary: {
    sources:
      collectionRegistry.length,

    endpoint_verified:
      collectionRegistry.filter(
        row =>
          row.endpoint_verified ===
          true
      ).length,

    collection_enabled:
      enabled.length,

    programme_collections:
      0,
  },

  sources:
    collectionRegistry,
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
  ' V5.30 RESULT'
);
console.log(
  '======================================'
);

for (const row of collectionRegistry) {
  console.log('');
  console.log(
    `${row.countryCode} | ${row.country}`
  );

  console.log(
    `  Human approved:    ${row.human_approved}`
  );

  console.log(
    `  Endpoint verified: ${row.endpoint_verified}`
  );

  console.log(
    `  Dataset verified:  ${row.exact_dataset_verified}`
  );

  console.log(
    `  Collection enabled:${row.collection_enabled}`
  );
}

console.log('');
console.log(
  `Verified endpoints:  ${report.summary.endpoint_verified}/2`
);

console.log(
  `Collection enabled:  ${report.summary.collection_enabled}/2`
);

console.log(
  'Programme downloads: 0'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 NO BULK PROGRAMME COLLECTION'
);

console.log(
  '🔒 ONLY HUMAN-APPROVED SOURCES PROBED'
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
