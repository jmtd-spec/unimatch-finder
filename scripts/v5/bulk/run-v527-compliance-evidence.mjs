/**
 * UniMatch V5.27
 * BULK COMPLIANCE EVIDENCE COLLECTION
 *
 * INPUT
 * -----
 * V5.26 human-review queue:
 *   HR, EE, FR, GR, LU, NL, RO, SK
 *
 * PURPOSE
 * -------
 * Collect factual compliance evidence before ANY approval:
 *
 * - source reachability
 * - final URL / redirects
 * - HTTP content type
 * - robots.txt for crawl candidates
 * - legal / terms / licence / open-data links exposed by source
 * - API/download signals
 * - direct downloadable-resource links for OFFICIAL_DOWNLOAD candidates
 *
 * IMPORTANT
 * ---------
 * This script does NOT:
 *
 * - decide legality automatically
 * - mark PROVISIONAL_ALLOWED
 * - mark human_approved=true
 * - enable collection
 * - recursively crawl programme pages
 * - download programme catalogues
 * - touch PL / IT
 * - touch Supabase / App.tsx / Matching
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v526-human-review-queue.json';

const SOURCE_REGISTRY =
  'scripts/data/catalogue-v5-3-source-registry.json';

const OUTPUT =
  'scripts/data/v5-compliance/v527-compliance-evidence.json';

const USER_AGENT =
  'UniMatch-compliance-evidence-review/1.0';

const TIMEOUT_MS =
  15000;

const MAX_BYTES =
  1024 * 1024;

const DELAY_MS =
  400;

const queueData =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const registry =
  JSON.parse(
    fs.readFileSync(
      SOURCE_REGISTRY,
      'utf8'
    )
  );

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&#0?39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function sleep(ms) {
  return new Promise(
    resolve => setTimeout(resolve, ms)
  );
}

function safeUrl(value, base = undefined) {
  try {
    return new URL(
      clean(value),
      base
    ).href;
  } catch {
    return null;
  }
}

function sameOrigin(a, b) {
  try {
    return (
      new URL(a).origin ===
      new URL(b).origin
    );
  } catch {
    return false;
  }
}

function registrySource(code) {
  const country =
    registry.find(
      row =>
        row.country_code === code
    );

  return (
    country?.sources?.[0] ??
    null
  );
}

async function fetchLimited(
  url,
  {
    accept =
      'text/html,application/json,text/plain,text/csv,application/xml;q=0.9,*/*;q=0.5',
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

    const contentLength =
      Number(
        response.headers.get(
          'content-length'
        ) || 0
      );

    if (
      contentLength >
      MAX_BYTES
    ) {
      return {
        ok:
          response.ok,

        status:
          response.status,

        final_url:
          response.url,

        content_type:
          contentType,

        content_length:
          contentLength,

        body:
          '',

        body_skipped:
          true,

        reason:
          'BODY_TOO_LARGE',
      };
    }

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
        contentType,

      content_length:
        buffer.length,

      bytes_inspected:
        limited.length,

      truncated:
        buffer.length >
        limited.length,

      body:
        limited.toString('utf8'),

      body_skipped:
        false,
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

      reason:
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
  html,
  baseUrl
) {
  const links =
    new Map();

  const regex =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while (
    (match = regex.exec(html))
  ) {
    const url =
      safeUrl(
        match[1],
        baseUrl
      );

    if (!url) continue;

    const label =
      clean(
        match[2]
          .replace(
            /<[^>]+>/g,
            ' '
          )
      );

    if (!links.has(url)) {
      links.set(
        url,
        {
          url,
          label,

          same_origin:
            sameOrigin(
              baseUrl,
              url
            ),
        }
      );
    }
  }

  return [
    ...links.values(),
  ];
}

function classifyLinks(links) {
  const output = {
    licence: [],
    terms: [],
    legal: [],
    privacy: [],
    open_data: [],
    api: [],
    download: [],
    dataset: [],
  };

  for (const link of links) {
    const text =
      clean(
        `${link.label} ${link.url}`
      ).toLowerCase();

    if (
      /licen[cs]e|licenza|licence|license|iodl|creative commons|cc[\s-]?by|open data licence/i
        .test(text)
    ) {
      output.licence.push(link);
    }

    if (
      /terms|conditions|termini|condizioni|conditions d'utilisation|terms of use|terms-and-conditions/i
        .test(text)
    ) {
      output.terms.push(link);
    }

    if (
      /legal|impressum|mentions legales|legal notice|copyright/i
        .test(text)
    ) {
      output.legal.push(link);
    }

    if (
      /privacy|cookie/i
        .test(text)
    ) {
      output.privacy.push(link);
    }

    if (
      /open.?data|opendata|dati aperti|avoindata|offene daten|open gegevens/i
        .test(text)
    ) {
      output.open_data.push(link);
    }

    if (
      /\bapi\b|openapi|swagger|graphql/i
        .test(text)
    ) {
      output.api.push(link);
    }

    if (
      /download|scarica|telecharger|télécharger|csv|json|xlsx|xls|xml|zip|parquet/i
        .test(text)
    ) {
      output.download.push(link);
    }

    if (
      /dataset|catalogue|catalog|register|registry|database|données|data set/i
        .test(text)
    ) {
      output.dataset.push(link);
    }
  }

  /*
   * Keep report compact.
   */
  for (
    const key of
    Object.keys(output)
  ) {
    output[key] =
      output[key].slice(0, 30);
  }

  return output;
}

function robotsEvaluation(body = '') {
  /*
   * IMPORTANT:
   * This is NOT a legal determination.
   *
   * It only records whether robots.txt contains
   * directives that visibly reference the generic "*"
   * agent.
   */

  const lines =
    String(body)
      .split(/\r?\n/)
      .map(
        line =>
          line.replace(
            /#.*$/,
            ''
          ).trim()
      )
      .filter(Boolean);

  let currentAgent =
    null;

  const starRules = [];

  for (const line of lines) {
    const match =
      line.match(
        /^([^:]+):(.*)$/
      );

    if (!match) continue;

    const key =
      match[1]
        .trim()
        .toLowerCase();

    const value =
      match[2]
        .trim();

    if (
      key === 'user-agent'
    ) {
      currentAgent =
        value;

      continue;
    }

    if (
      currentAgent === '*' &&
      (
        key === 'allow' ||
        key === 'disallow'
      )
    ) {
      starRules.push({
        directive:
          key.toUpperCase(),

        path:
          value,
      });
    }
  }

  return {
    generic_agent_rules:
      starRules,

    /*
     * Do NOT infer "crawl allowed" from absence/presence.
     */
    automatic_permission_conclusion:
      'NOT_MADE',
  };
}

async function inspectRobots(
  url,
  required
) {
  if (!required) {
    return {
      required:
        false,

      checked:
        false,

      status:
        'NOT_REQUIRED_FOR_CURRENT_METHOD',
    };
  }

  let robotsUrl;

  try {
    const parsed =
      new URL(url);

    robotsUrl =
      `${parsed.origin}/robots.txt`;
  } catch {
    return {
      required:
        true,

      checked:
        false,

      status:
        'INVALID_SOURCE_URL',
    };
  }

  const response =
    await fetchLimited(
      robotsUrl,
      {
        accept:
          'text/plain,*/*;q=0.5',
      }
    );

  if (!response.ok) {
    return {
      required:
        true,

      checked:
        true,

      url:
        robotsUrl,

      http_status:
        response.status,

      status:
        response.status === 404
          ? 'NOT_FOUND'
          : 'UNAVAILABLE',

      rules:
        null,
    };
  }

  return {
    required:
      true,

    checked:
      true,

    url:
      robotsUrl,

    http_status:
      response.status,

    status:
      'AVAILABLE',

    rules:
      robotsEvaluation(
        response.body
      ),

    body_sample:
      response.body
        .slice(
          0,
          5000
        ),
  };
}

function legalCandidates(
  classified
) {
  const candidates = [
    ...classified.licence,
    ...classified.terms,
    ...classified.legal,
    ...classified.open_data,
  ];

  const seen =
    new Set();

  return candidates
    .filter(link => {
      if (
        seen.has(link.url)
      ) {
        return false;
      }

      seen.add(
        link.url
      );

      return true;
    })
    .slice(
      0,
      6
    );
}

async function inspectLegalPages(
  classified
) {
  const candidates =
    legalCandidates(
      classified
    );

  const results = [];

  for (const link of candidates) {
    /*
     * Only inspect discovered legal/licence pages.
     * No recursive crawl.
     */

    const response =
      await fetchLimited(
        link.url
      );

    results.push({
      url:
        link.url,

      label:
        link.label,

      same_origin:
        link.same_origin,

      http: {
        ok:
          response.ok,

        status:
          response.status,

        final_url:
          response.final_url,

        content_type:
          response.content_type,
      },

      /*
       * Small evidence excerpt for later human review.
       * We do NOT infer legal meaning automatically.
       */
      text_sample:
        response.body
          .replace(
            /<script[\s\S]*?<\/script>/gi,
            ' '
          )
          .replace(
            /<style[\s\S]*?<\/style>/gi,
            ' '
          )
          .replace(
            /<[^>]+>/g,
            ' '
          )
          .replace(
            /\s+/g,
            ' '
          )
          .trim()
          .slice(
            0,
            4000
          ),
    });

    await sleep(
      DELAY_MS
    );
  }

  return results;
}

const queue =
  queueData.review_queue ?? [];

const results = [];

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.27 BULK COMPLIANCE EVIDENCE'
);
console.log(
  '======================================'
);

console.log(
  `Sources in review queue: ${queue.length}`
);

for (const row of queue) {
  const code =
    row.countryCode;

  const registryEvidence =
    registrySource(code);

  const sourceUrl =
    row.source?.source_url;

  const method =
    row.candidate_collection_method ??
    row.source?.collection_method ??
    'UNKNOWN';

  console.log('');
  console.log(
    '--------------------------------------'
  );
  console.log(
    `${code} | ${row.country}`
  );
  console.log(
    `Method: ${method}`
  );
  console.log(
    `Source: ${
      row.source?.source_name ??
      '?'
    }`
  );
  console.log(
    `URL:    ${
      sourceUrl ??
      '?'
    }`
  );

  if (!sourceUrl) {
    results.push({
      countryCode:
        code,

      country:
        row.country,

      source_name:
        row.source?.source_name ??
        null,

      method,

      status:
        'SOURCE_URL_MISSING',

      compliance_status:
        'REVIEW_REQUIRED',

      human_approved:
        false,

      collection_enabled:
        false,
    });

    continue;
  }

  const page =
    await fetchLimited(
      sourceUrl
    );

  console.log(
    `HTTP:   ${
      page.status ?? 'ERROR'
    }`
  );

  const links =
    page.body
      ? extractLinks(
          page.body,
          page.final_url ??
          sourceUrl
        )
      : [];

  const classified =
    classifyLinks(
      links
    );

  const crawlCandidate =
    method ===
      'PERMITTED_CRAWL_REVIEW';

  await sleep(
    DELAY_MS
  );

  const robots =
    await inspectRobots(
      page.final_url ??
      sourceUrl,
      crawlCandidate
    );

  const legalPages =
    await inspectLegalPages(
      classified
    );

  const endpointEvidence =
    [];

  for (
    const endpoint
    of row.endpoints ?? []
  ) {
    endpointEvidence.push({
      url:
        endpoint.url,

      classification:
        endpoint.classification,

      confidence:
        endpoint.confidence ??
        null,
    });
  }

  const evidence = {
    countryCode:
      code,

    country:
      row.country,

    review_type:
      row.review_type,

    candidate_collection_method:
      method,

    source_name:
      row.source?.source_name ??
      null,

    organization:
      row.source?.organization ??
      registryEvidence?.organization ??
      null,

    source_url:
      sourceUrl,

    http: {
      ok:
        page.ok,

      status:
        page.status,

      final_url:
        page.final_url,

      content_type:
        page.content_type,

      bytes_inspected:
        page.bytes_inspected ??
        0,

      error:
        page.reason ??
        null,
    },

    existing_registry_evidence: {
      compliance_status:
        registryEvidence
          ?.compliance_status ??
        null,

      collection_method:
        registryEvidence
          ?.collection_method ??
        null,

      licence_name:
        registryEvidence
          ?.licence_name ??
        null,

      licence_url:
        registryEvidence
          ?.licence_url ??
        null,

      terms_url:
        registryEvidence
          ?.terms_url ??
        null,

      commercial_reuse:
        registryEvidence
          ?.commercial_reuse ??
        'UNKNOWN',

      automated_access:
        registryEvidence
          ?.automated_access ??
        'UNKNOWN',

      attribution_required:
        registryEvidence
          ?.attribution_required ??
        'UNKNOWN',

      terms_checked:
        registryEvidence
          ?.terms_checked === true,

      human_approved:
        registryEvidence
          ?.human_approved === true,
    },

    discovered_links: {
      licence:
        classified.licence,

      terms:
        classified.terms,

      legal:
        classified.legal,

      open_data:
        classified.open_data,

      api:
        classified.api,

      download:
        classified.download,

      dataset:
        classified.dataset,
    },

    endpoint_evidence:
      endpointEvidence,

    robots,

    legal_page_evidence:
      legalPages,

    /*
     * -------------------------------------------------
     * V5.27 DOES NOT DECIDE COMPLIANCE.
     * -------------------------------------------------
     */

    decision:
      'PENDING_HUMAN_REVIEW',

    official_source_verified:
      false,

    exact_dataset_verified:
      false,

    licence_verified:
      false,

    commercial_reuse_verified:
      false,

    terms_verified:
      false,

    automated_access_verified:
      false,

    collection_method_verified:
      false,

    compliance_status:
      'REVIEW_REQUIRED',

    human_approved:
      false,

    collection_enabled:
      false,

    programme_collection_performed:
      false,

    inspected_at:
      new Date()
        .toISOString(),
  };

  results.push(
    evidence
  );

  console.log(
    `Licence links:  ${classified.licence.length}`
  );

  console.log(
    `Terms links:    ${classified.terms.length}`
  );

  console.log(
    `Legal links:    ${classified.legal.length}`
  );

  console.log(
    `Open-data:      ${classified.open_data.length}`
  );

  console.log(
    `API links:      ${classified.api.length}`
  );

  console.log(
    `Download links: ${classified.download.length}`
  );

  console.log(
    `Robots checked: ${robots.checked}`
  );

  console.log(
    `Legal pages:    ${legalPages.length}`
  );

  await sleep(
    DELAY_MS
  );
}

const reachable =
  results.filter(
    row =>
      row.http?.ok === true
  ).length;

const withLicenceEvidence =
  results.filter(
    row =>
      (
        row.discovered_links
          ?.licence?.length ??
        0
      ) > 0 ||
      Boolean(
        row.existing_registry_evidence
          ?.licence_name
      )
  ).length;

const withTermsEvidence =
  results.filter(
    row =>
      (
        row.discovered_links
          ?.terms?.length ??
        0
      ) > 0 ||
      Boolean(
        row.existing_registry_evidence
          ?.terms_url
      )
  ).length;

const withApiEvidence =
  results.filter(
    row =>
      (
        row.discovered_links
          ?.api?.length ??
        0
      ) > 0 ||
      row.candidate_collection_method ===
        'OFFICIAL_API'
  ).length;

const withDownloadEvidence =
  results.filter(
    row =>
      (
        row.discovered_links
          ?.download?.length ??
        0
      ) > 0 ||
      row.candidate_collection_method ===
        'OFFICIAL_DOWNLOAD_REVIEW'
  ).length;

const report = {
  version:
    'V5.27',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    evidence_only:
      true,

    legal_decision_automatic:
      false,

    recursive_crawl:
      false,

    programme_collection:
      false,

    automatic_approval:
      false,
  },

  summary: {
    sources:
      results.length,

    reachable,

    with_licence_evidence:
      withLicenceEvidence,

    with_terms_evidence:
      withTermsEvidence,

    with_api_evidence:
      withApiEvidence,

    with_download_evidence:
      withDownloadEvidence,

    human_approved:
      0,

    collection_enabled:
      0,

    programme_collections:
      0,
  },

  sources:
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
  ' V5.27 SUMMARY'
);
console.log(
  '======================================'
);

console.log(
  `Sources:                ${results.length}`
);

console.log(
  `Reachable:              ${reachable}`
);

console.log(
  `Licence evidence:       ${withLicenceEvidence}`
);

console.log(
  `Terms evidence:         ${withTermsEvidence}`
);

console.log(
  `API evidence:           ${withApiEvidence}`
);

console.log(
  `Download evidence:      ${withDownloadEvidence}`
);

console.log(
  'Human approved:         0'
);

console.log(
  'Collection enabled:     0'
);

console.log(
  'Programme collections:  0'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 EVIDENCE ONLY'
);
console.log(
  '🔒 NO LEGAL DECISION AUTOMATED'
);
console.log(
  '🔒 NO PROGRAMME COLLECTION'
);
console.log(
  '🔒 NO RECURSIVE CRAWL'
);
console.log(
  '🔒 NO HUMAN APPROVAL'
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
