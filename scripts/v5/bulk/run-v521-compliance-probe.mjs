/**
 * UniMatch V5.21
 * BULK COMPLIANCE PROBE
 *
 * PURPOSE
 * -------
 * Inspect the 19 official-source candidates discovered in V5.20.
 *
 * THIS SCRIPT DOES:
 * - fetch candidate landing page
 * - record redirects / content type
 * - inspect SAME PAGE for licence / terms / API / download links
 * - fetch same-origin robots.txt
 * - classify technical readiness
 *
 * THIS SCRIPT DOES NOT:
 * - download programme catalogues
 * - recursively crawl websites
 * - follow arbitrary university pages
 * - bypass authentication
 * - approve commercial reuse
 * - mark human_approved=true
 * - mark collection_enabled=true
 * - write Supabase
 */

import fs from 'node:fs';
import path from 'node:path';

const INPUT =
  'scripts/data/v5-discovery/v520-bulk-source-candidates.json';

const OUTPUT =
  'scripts/data/v5-compliance/v521-compliance-probe.json';

const MAX_BYTES =
  2 * 1024 * 1024;

const DELAY_MS =
  350;

const USER_AGENT =
  'UniMatch-official-source-compliance-probe/1.0';

const data = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

function sleep(ms) {
  return new Promise(
    resolve => setTimeout(resolve, ms)
  );
}

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeUrl(value, base) {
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

async function fetchLimited(url, {
  accept =
    'text/html,application/json,text/plain;q=0.9,*/*;q=0.5',
} = {}) {
  const controller =
    new AbortController();

  const timeout =
    setTimeout(
      () => controller.abort(),
      15000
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

        statusText:
          response.statusText,

        finalUrl:
          response.url,

        contentType,

        body:
          '',

        skippedBody:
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

      statusText:
        response.statusText,

      finalUrl:
        response.url,

      contentType,

      bytesRead:
        limited.length,

      truncated:
        buffer.length >
        limited.length,

      body:
        limited.toString('utf8'),

      skippedBody:
        false,
    };

  } catch (error) {
    return {
      ok:
        false,

      status:
        null,

      statusText:
        '',

      finalUrl:
        url,

      contentType:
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
    clearTimeout(timeout);
  }
}

function extractLinks(
  html,
  base
) {
  const links =
    new Map();

  /*
   * Capture href + nearby visible anchor text.
   */
  const regex =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while (
    (match = regex.exec(html))
  ) {
    const href =
      normalizeUrl(
        match[1],
        base
      );

    if (!href) continue;

    const label =
      clean(
        match[2]
          .replace(
            /<[^>]+>/g,
            ' '
          )
      );

    if (!links.has(href)) {
      links.set(
        href,
        label
      );
    }
  }

  return [
    ...links.entries()
  ].map(
    ([url, label]) => ({
      url,
      label,
    })
  );
}

function classifyLinks(
  links,
  pageUrl
) {
  const buckets = {
    licence: [],
    terms: [],
    privacy: [],
    open_data: [],
    api: [],
    download: [],
    dataset: [],
    programme: [],
  };

  for (const link of links) {
    const text =
      clean(
        `${link.label} ${link.url}`
      ).toLowerCase();

    const item = {
      ...link,
      same_origin:
        sameOrigin(
          pageUrl,
          link.url
        ),
    };

    if (
      /licen[cs]e|licenza|licence|license|iodl|cc[\s-]?by|creative commons|open data licence/i.test(
        text
      )
    ) {
      buckets.licence.push(
        item
      );
    }

    if (
      /terms|conditions|condizioni|termini|legal notice|legal-notice|mentions legales|impressum/i.test(
        text
      )
    ) {
      buckets.terms.push(
        item
      );
    }

    if (
      /privacy|cookie/i.test(
        text
      )
    ) {
      buckets.privacy.push(
        item
      );
    }

    if (
      /open[\s_-]?data|opendata|dati aperti|avoindata|offene daten/i.test(
        text
      )
    ) {
      buckets.open_data.push(
        item
      );
    }

    if (
      /\bapi\b|swagger|openapi|graphql/i.test(
        text
      )
    ) {
      buckets.api.push(
        item
      );
    }

    if (
      /download|scarica|csv|json|xlsx|xls|zip|xml|parquet/i.test(
        text
      )
    ) {
      buckets.download.push(
        item
      );
    }

    if (
      /dataset|catalog|catalogue|catalogo|register|registry|database/i.test(
        text
      )
    ) {
      buckets.dataset.push(
        item
      );
    }

    if (
      /programme|program|study|studies|degree|course|corsi|corso|studien|opleiding|formation/i.test(
        text
      )
    ) {
      buckets.programme.push(
        item
      );
    }
  }

  /*
   * Avoid gigantic reports.
   */
  for (
    const key of
    Object.keys(buckets)
  ) {
    buckets[key] =
      buckets[key]
        .slice(0, 30);
  }

  return buckets;
}

async function inspectRobots(
  pageUrl
) {
  let robotsUrl;

  try {
    const url =
      new URL(pageUrl);

    robotsUrl =
      `${url.origin}/robots.txt`;

  } catch {
    return {
      checked: false,
      status:
        'INVALID_URL',
    };
  }

  const result =
    await fetchLimited(
      robotsUrl,
      {
        accept:
          'text/plain,*/*;q=0.5',
      }
    );

  if (!result.ok) {
    return {
      checked:
        true,

      url:
        robotsUrl,

      http_status:
        result.status,

      status:
        result.status === 404
          ? 'NOT_FOUND'
          : 'UNAVAILABLE',

      body_sample:
        '',
    };
  }

  const body =
    result.body ?? '';

  return {
    checked:
      true,

    url:
      robotsUrl,

    http_status:
      result.status,

    status:
      'AVAILABLE',

    /*
     * This is evidence only.
     * We DO NOT infer crawl permission automatically.
     */
    body_sample:
      body.slice(
        0,
        5000
      ),
  };
}

function technicalAssessment({
  page,
  links,
  candidate,
}) {
  if (!page.ok) {
    return {
      status:
        'SOURCE_UNAVAILABLE',

      reasons: [
        `Landing page unavailable (${page.status ?? page.reason ?? 'unknown'})`,
      ],
    };
  }

  const reasons = [];

  let score = 0;

  if (
    candidate.source_type_candidate
      ?.includes('OPEN_DATA')
  ) {
    score += 2;
    reasons.push(
      'Candidate already identified as official open-data source.'
    );
  }

  if (
    links.api.length
  ) {
    score += 3;
    reasons.push(
      'API-related link exposed on official source page.'
    );
  }

  if (
    links.download.length
  ) {
    score += 3;
    reasons.push(
      'Download/data-file link exposed on official source page.'
    );
  }

  if (
    links.dataset.length
  ) {
    score += 2;
    reasons.push(
      'Dataset/catalogue link exposed.'
    );
  }

  if (
    links.licence.length
  ) {
    score += 2;
    reasons.push(
      'Licence-related link exposed.'
    );
  }

  if (
    links.terms.length
  ) {
    score += 1;
    reasons.push(
      'Terms/legal information exposed.'
    );
  }

  let status;

  if (score >= 7) {
    status =
      'STRONG_TECHNICAL_CANDIDATE';
  } else if (score >= 3) {
    status =
      'TECHNICAL_REVIEW';
  } else {
    status =
      'ENDPOINT_DISCOVERY_REQUIRED';
  }

  return {
    status,
    score,
    reasons,
  };
}


/*
 * ---------------------------------------------------------
 * RUN
 * ---------------------------------------------------------
 */

const countries =
  data.countries ?? [];

const results = [];

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.21 BULK COMPLIANCE PROBE'
);
console.log(
  '======================================'
);

console.log(
  `Countries: ${countries.length}`
);

for (
  let index = 0;
  index < countries.length;
  index++
) {
  const country =
    countries[index];

  const candidate =
    country.candidates?.[0];

  console.log('');
  console.log(
    '--------------------------------------'
  );
  console.log(
    `${country.country_code} | ${country.country}`
  );

  if (!candidate) {
    results.push({
      country_code:
        country.country_code,

      country:
        country.country,

      status:
        'NO_CANDIDATE',

      human_approved:
        false,

      collection_enabled:
        false,
    });

    console.log(
      'No candidate.'
    );

    continue;
  }

  console.log(
    `Source: ${candidate.source_name}`
  );

  console.log(
    `URL:    ${candidate.candidate_url}`
  );

  const page =
    await fetchLimited(
      candidate.candidate_url
    );

  console.log(
    `HTTP:   ${
      page.status ?? 'ERROR'
    }`
  );

  console.log(
    `Final:  ${
      page.finalUrl ??
      candidate.candidate_url
    }`
  );

  const links =
    page.body
      ? classifyLinks(
          extractLinks(
            page.body,
            page.finalUrl ??
            candidate.candidate_url
          ),

          page.finalUrl ??
          candidate.candidate_url
        )
      : {
          licence: [],
          terms: [],
          privacy: [],
          open_data: [],
          api: [],
          download: [],
          dataset: [],
          programme: [],
        };

  /*
   * One robots request per official source origin.
   */
  await sleep(
    DELAY_MS
  );

  const robots =
    await inspectRobots(
      page.finalUrl ??
      candidate.candidate_url
    );

  const assessment =
    technicalAssessment({
      page,
      links,
      candidate,
    });

  console.log(
    `Technical status: ${assessment.status}`
  );

  console.log(
    `Licence links:    ${links.licence.length}`
  );

  console.log(
    `Terms links:      ${links.terms.length}`
  );

  console.log(
    `API links:        ${links.api.length}`
  );

  console.log(
    `Download links:   ${links.download.length}`
  );

  console.log(
    `Dataset links:    ${links.dataset.length}`
  );

  results.push({
    country_code:
      country.country_code,

    country:
      country.country,

    source_name:
      candidate.source_name,

    candidate_url:
      candidate.candidate_url,

    candidate_type:
      candidate.source_type_candidate,

    source_scope:
      candidate.source_scope,

    http: {
      ok:
        page.ok,

      status:
        page.status,

      final_url:
        page.finalUrl,

      content_type:
        page.contentType,

      bytes_inspected:
        page.bytesRead ?? 0,

      truncated:
        page.truncated ?? false,

      error:
        page.reason ?? null,
    },

    evidence_links:
      links,

    robots,

    technical_assessment:
      assessment,

    /*
     * CRITICAL:
     * A technical probe is NOT a legal/compliance approval.
     */
    licence_checked:
      false,

    terms_checked:
      false,

    commercial_reuse:
      'UNKNOWN',

    automated_access:
      'UNKNOWN',

    compliance_status:
      'REVIEW_REQUIRED',

    human_approved:
      false,

    collection_enabled:
      false,

    programme_collection_performed:
      false,

    probed_at:
      new Date().toISOString(),
  });

  /*
   * Polite sequential probing.
   */
  await sleep(
    DELAY_MS
  );
}


/*
 * ---------------------------------------------------------
 * SAVE
 * ---------------------------------------------------------
 */

const summary = {
  countries:
    results.length,

  reachable:
    results.filter(
      row =>
        row.http?.ok === true
    ).length,

  strong_candidates:
    results.filter(
      row =>
        row.technical_assessment
          ?.status ===
        'STRONG_TECHNICAL_CANDIDATE'
    ).length,

  technical_review:
    results.filter(
      row =>
        row.technical_assessment
          ?.status ===
        'TECHNICAL_REVIEW'
    ).length,

  endpoint_discovery_required:
    results.filter(
      row =>
        row.technical_assessment
          ?.status ===
        'ENDPOINT_DISCOVERY_REQUIRED'
    ).length,

  unavailable:
    results.filter(
      row =>
        row.technical_assessment
          ?.status ===
        'SOURCE_UNAVAILABLE'
    ).length,
};

const output = {
  version:
    'V5.21',

  generated_at:
    new Date().toISOString(),

  policy: {
    probe_only:
      true,

    recursive_crawl:
      false,

    programme_collection:
      false,

    automatic_compliance_approval:
      false,

    automatic_human_approval:
      false,
  },

  summary,

  countries:
    results,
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
  ' V5.21 SUMMARY'
);
console.log(
  '======================================'
);

console.log(
  `Countries:                    ${summary.countries}`
);

console.log(
  `Reachable:                    ${summary.reachable}`
);

console.log(
  `Strong technical candidates: ${summary.strong_candidates}`
);

console.log(
  `Technical review:             ${summary.technical_review}`
);

console.log(
  `Endpoint discovery required:  ${summary.endpoint_discovery_required}`
);

console.log(
  `Unavailable:                  ${summary.unavailable}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 Compliance remains REVIEW_REQUIRED'
);

console.log(
  '🔒 human_approved remains false'
);

console.log(
  '🔒 collection_enabled remains false'
);

console.log(
  '🔒 No programme catalogue downloaded'
);

console.log(
  '🔒 No recursive crawling'
);

console.log(
  '🔒 PL/IT untouched'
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
