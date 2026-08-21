/**
 * UniMatch V5.26
 * BULK HUMAN COMPLIANCE REVIEW QUEUE
 *
 * PURPOSE
 * -------
 * Produce ONE review queue for sources that are sufficiently
 * discovered to undergo actual compliance verification.
 *
 * NO source is approved here.
 * NO programme collection.
 * NO recursive crawl.
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v525-compliance-decisions.json';

const OUTPUT =
  'scripts/data/v5-compliance/v526-human-review-queue.json';

const data = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const rows =
  data.countries ?? [];

/*
 * Known V5.24 false positive.
 *
 * The selected UHR endpoint concerns competence development /
 * public-administration training and is not the national
 * higher-education programme catalogue we need.
 */
const FORCE_ENDPOINT_PENDING =
  new Set([
    'SE',
  ]);

const reviewQueue = [];
const endpointPending = [];
const blocked = [];
const frozen = [];

for (const row of rows) {
  const code =
    row.countryCode;

  if (
    row.status === 'FROZEN'
  ) {
    frozen.push({
      countryCode:
        code,

      country:
        row.country,

      status:
        'FROZEN',
    });

    continue;
  }

  if (
    row.status === 'SOURCE_BLOCKED'
  ) {
    blocked.push({
      countryCode:
        code,

      country:
        row.country,

      status:
        'SOURCE_BLOCKED',

      reason:
        row.reason,
    });

    continue;
  }

  if (
    FORCE_ENDPOINT_PENDING.has(code)
  ) {
    endpointPending.push({
      countryCode:
        code,

      country:
        row.country,

      status:
        'ENDPOINT_REDISCOVERY_REQUIRED',

      reason:
        'Previous endpoint was a false-positive non-catalogue page.',
    });

    continue;
  }

  /*
   * Existing registry sources that are already
   * PROVISIONAL_ALLOWED but not human-approved.
   */
  if (
    row.status === 'APPROVAL_REQUIRED'
  ) {
    reviewQueue.push({
      countryCode:
        code,

      country:
        row.country,

      review_type:
        'FINAL_APPROVAL_REVIEW',

      source:
        row.source,

      endpoints:
        row.endpoints ?? [],

      checks: {
        official_source_verified:
          false,

        exact_dataset_verified:
          false,

        licence_verified:
          false,

        commercial_reuse_verified:
          false,

        attribution_requirements_verified:
          false,

        terms_verified:
          false,

        automated_access_verified:
          false,

        robots_required:
          false,

        robots_verified:
          false,

        collection_method_verified:
          false,
      },

      decision:
        'PENDING_HUMAN_REVIEW',

      compliance_status:
        'REVIEW_REQUIRED',

      human_approved:
        false,

      collection_enabled:
        false,
    });

    continue;
  }

  /*
   * Newly discovered programme/catalogue sources.
   */
  if (
    row.status ===
    'READY_FOR_HUMAN_COMPLIANCE_REVIEW'
  ) {
    const endpoints =
      row.endpoints ?? [];

    const hasDataset =
      endpoints.some(
        endpoint =>
          endpoint.classification ===
          'DATASET_LANDING_PAGE'
      );

    const hasMachineReadable =
      endpoints.some(
        endpoint =>
          [
            'MACHINE_READABLE_PROGRAMME_ENDPOINT',
            'MACHINE_READABLE_ENDPOINT_REVIEW',
            'API_ENDPOINT_CANDIDATE',
          ].includes(
            endpoint.classification
          )
      );

    const onlyHtml =
      endpoints.length > 0 &&
      endpoints.every(
        endpoint =>
          endpoint.classification ===
            'PROGRAMME_CATALOGUE_PAGE' ||
          endpoint.classification ===
            'PROGRAMME_PAGE_REVIEW'
      );

    let candidateMethod =
      'UNKNOWN';

    if (hasMachineReadable) {
      candidateMethod =
        'OFFICIAL_API_OR_DOWNLOAD_REVIEW';
    } else if (hasDataset) {
      candidateMethod =
        'OFFICIAL_DOWNLOAD_REVIEW';
    } else if (onlyHtml) {
      candidateMethod =
        'PERMITTED_CRAWL_REVIEW';
    }

    reviewQueue.push({
      countryCode:
        code,

      country:
        row.country,

      review_type:
        'FULL_COMPLIANCE_REVIEW',

      candidate_collection_method:
        candidateMethod,

      source:
        row.source,

      endpoints,

      checks: {
        official_source_verified:
          false,

        exact_dataset_verified:
          false,

        licence_verified:
          false,

        commercial_reuse_verified:
          false,

        attribution_requirements_verified:
          false,

        terms_verified:
          false,

        automated_access_verified:
          false,

        /*
         * robots.txt matters only if HTML crawling
         * becomes the selected collection method.
         */
        robots_required:
          onlyHtml,

        robots_verified:
          false,

        collection_method_verified:
          false,
      },

      decision:
        'PENDING_HUMAN_REVIEW',

      compliance_status:
        'REVIEW_REQUIRED',

      human_approved:
        false,

      collection_enabled:
        false,
    });

    continue;
  }

  endpointPending.push({
    countryCode:
      code,

    country:
      row.country,

    status:
      row.status,

    reason:
      row.reason,
  });
}

const report = {
  version:
    'V5.26',

  generated_at:
    new Date().toISOString(),

  policy: {
    automatic_approval:
      false,

    automatic_collection:
      false,

    legal_conclusion_by_heuristic:
      false,

    crawl_requires_terms_review:
      true,

    crawl_requires_robots_review:
      true,

    api_or_download_preferred:
      true,
  },

  summary: {
    countries:
      rows.length,

    frozen:
      frozen.length,

    review_queue:
      reviewQueue.length,

    endpoint_pending:
      endpointPending.length,

    blocked:
      blocked.length,
  },

  review_queue:
    reviewQueue,

  endpoint_pending:
    endpointPending,

  blocked,

  frozen,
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
  ' V5.26 HUMAN COMPLIANCE REVIEW QUEUE'
);
console.log(
  '======================================'
);

console.log(
  `Countries:         ${report.summary.countries}`
);

console.log(
  `Frozen:            ${report.summary.frozen}`
);

console.log(
  `Review queue:      ${report.summary.review_queue}`
);

console.log(
  `Endpoint pending:  ${report.summary.endpoint_pending}`
);

console.log(
  `Blocked:           ${report.summary.blocked}`
);

console.log('');
console.log(
  '=== REVIEW QUEUE ==='
);

for (const row of reviewQueue) {
  console.log('');
  console.log(
    `${row.countryCode} | ${row.country}`
  );

  console.log(
    `  Review: ${row.review_type}`
  );

  console.log(
    `  Method: ${
      row.candidate_collection_method ??
      row.source?.collection_method ??
      'UNKNOWN'
    }`
  );

  console.log(
    `  Source: ${
      row.source?.source_name ??
      '?'
    }`
  );

  console.log(
    `  URL: ${
      row.source?.source_url ??
      '?'
    }`
  );

  for (
    const endpoint
    of row.endpoints ?? []
  ) {
    console.log(
      `  ${endpoint.classification}`
    );

    console.log(
      `    ${endpoint.url}`
    );
  }
}

console.log('');
console.log(
  '=== ENDPOINT PENDING ==='
);

for (const row of endpointPending) {
  console.log(
    `${row.countryCode} | ${row.country} | ${row.status}`
  );
}

console.log('');
console.log(
  '=== BLOCKED ==='
);

for (const row of blocked) {
  console.log(
    `${row.countryCode} | ${row.country}`
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 NO SOURCE APPROVED'
);
console.log(
  '🔒 NO COLLECTION ENABLED'
);
console.log(
  '🔒 NO PROGRAMME DOWNLOAD'
);
console.log(
  '🔒 SWEDEN FALSE POSITIVE REMOVED'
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
