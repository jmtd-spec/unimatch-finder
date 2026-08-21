/**
 * UniMatch V5.24
 * ENDPOINT QUALITY / FALSE-POSITIVE CLEANUP
 *
 * PURPOSE
 * -------
 * V5.23 proved that the previous heuristic was too permissive:
 *
 * - ordinary HTML pages were sometimes labelled API_CANDIDATE
 * - Swedish unrelated pages were false positives
 * - Greece / Estonia / Romania may be programme catalogues,
 *   but are NOT proven APIs merely because their HTML mentions "api"
 *
 * V5.24 is OFFLINE ONLY.
 *
 * It reads the already-collected V5.23 metadata and produces a
 * conservative endpoint classification.
 *
 * NO NETWORK.
 * NO DOWNLOAD.
 * NO APPROVAL.
 * NO COLLECTION ENABLEMENT.
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v523-endpoint-verification.json';

const OUTPUT =
  'scripts/data/v5-compliance/v524-endpoint-quality.json';

const input = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function lower(value = '') {
  return clean(value)
    .toLowerCase();
}

function isMachineReadableContentType(contentType = '') {
  const type =
    lower(contentType);

  return (
    type.includes('application/json') ||
    type.includes('application/ld+json') ||
    type.includes('text/csv') ||
    type.includes('application/csv') ||
    type.includes('application/xml') ||
    type.includes('text/xml') ||
    type.includes('application/vnd.api+json') ||
    type.includes('application/vnd.ms-excel') ||
    type.includes(
      'application/vnd.openxmlformats-officedocument'
    ) ||
    type.includes('application/zip')
  );
}

function isHtml(contentType = '') {
  return lower(contentType)
    .includes('text/html');
}

function knownNoise(url = '', label = '') {
  const text =
    lower(`${url} ${label}`);

  return (
    /twitter\.com|facebook\.com|linkedin\.com|instagram\.com|youtube\.com/.test(
      text
    ) ||
    /\/news\/|\/actualites\/|conference|konferens|karriarmassa/.test(
      text
    ) ||
    /beda|betygsdatabasen/.test(
      text
    ) ||
    /privacy|cookie|accessibility/.test(
      text
    )
  );
}

function programmeUrlSignal(url = '', label = '') {
  const text =
    lower(`${url} ${label}`);

  return (
    /programmes|programs|programme|program|study-program|study\/programmes/.test(
      text
    ) ||
    /choose-program|recherche-formations/.test(
      text
    ) ||
    /studijn|studij\.hr/.test(
      text
    ) ||
    /studyinestonia/.test(
      text
    ) ||
    /studies\.minedu\.gov\.gr/.test(
      text
    ) ||
    /studyinromania\.gov\.ro/.test(
      text
    )
  );
}

function datasetUrlSignal(url = '', label = '') {
  const text =
    lower(`${url} ${label}`);

  return (
    /dataset/.test(text) ||
    /\.(csv|json|xlsx?|xml|zip)(?:$|\?)/i.test(
      text
    )
  );
}

function explicitApiUrlSignal(url = '', label = '') {
  const text =
    lower(`${url} ${label}`);

  return (
    /\/api(?:\/|$|\?)/.test(text) ||
    /api\./.test(text) ||
    /swagger/.test(text) ||
    /openapi/.test(text) ||
    /graphql/.test(text)
  );
}

function classify(endpoint) {
  const url =
    endpoint.url ?? '';

  const label =
    endpoint.label ?? '';

  const http =
    endpoint.http ?? {};

  const contentType =
    http.content_type ?? '';

  const analysis =
    endpoint.content_analysis ?? {};

  const signals =
    analysis.signals ?? {};

  const reasons = [];

  if (http.ok !== true) {
    return {
      status:
        'UNAVAILABLE',

      confidence:
        'HIGH',

      reasons: [
        `HTTP unavailable (${http.status ?? http.error ?? 'unknown'})`,
      ],
    };
  }

  if (
    knownNoise(
      url,
      label
    )
  ) {
    return {
      status:
        'REJECT_NOISE',

      confidence:
        'HIGH',

      reasons: [
        'Known unrelated/navigation endpoint.',
      ],
    };
  }

  /*
   * ----------------------------------------------------
   * MACHINE READABLE
   * ----------------------------------------------------
   *
   * An endpoint is NOT an API simply because its HTML
   * contains the word "api".
   *
   * Require either:
   *   - machine-readable Content-Type
   *   - explicit API URL structure
   */

  if (
    isMachineReadableContentType(
      contentType
    )
  ) {
    reasons.push(
      `Machine-readable Content-Type: ${contentType}`
    );

    if (
      programmeUrlSignal(
        url,
        label
      ) ||
      Number(
        signals.programme_terms ?? 0
      ) > 0
    ) {
      return {
        status:
          'MACHINE_READABLE_PROGRAMME_ENDPOINT',

        confidence:
          'HIGH',

        reasons,
      };
    }

    return {
      status:
        'MACHINE_READABLE_ENDPOINT_REVIEW',

      confidence:
        'MEDIUM',

      reasons,
    };
  }

  if (
    explicitApiUrlSignal(
      url,
      label
    )
  ) {
    reasons.push(
      'Explicit API/OpenAPI/Swagger/GraphQL URL signal.'
    );

    return {
      status:
        'API_ENDPOINT_CANDIDATE',

      confidence:
        'MEDIUM',

      reasons,
    };
  }

  /*
   * ----------------------------------------------------
   * DATASET LANDING PAGE
   * ----------------------------------------------------
   */

  if (
    datasetUrlSignal(
      url,
      label
    )
  ) {
    reasons.push(
      'Dataset/download signal in URL or label.'
    );

    return {
      status:
        'DATASET_LANDING_PAGE',

      confidence:
        'MEDIUM',

      reasons,
    };
  }

  /*
   * ----------------------------------------------------
   * PROGRAMME CATALOGUE
   * ----------------------------------------------------
   */

  if (
    isHtml(contentType) &&
    programmeUrlSignal(
      url,
      label
    )
  ) {
    reasons.push(
      'HTML endpoint with strong programme/catalogue URL signal.'
    );

    return {
      status:
        'PROGRAMME_CATALOGUE_PAGE',

      confidence:
        'HIGH',

      reasons,
    };
  }

  if (
    isHtml(contentType) &&
    Number(
      signals.programme_terms ?? 0
    ) >= 10
  ) {
    reasons.push(
      'HTML page contains repeated programme-related terminology.'
    );

    return {
      status:
        'PROGRAMME_PAGE_REVIEW',

      confidence:
        'MEDIUM',

      reasons,
    };
  }

  return {
    status:
      'NOT_CONFIRMED',

    confidence:
      'LOW',

    reasons: [
      'No sufficiently strong machine-readable, dataset, or programme-catalogue signal.',
    ],
  };
}

const countries = [];

for (
  const country
  of input.countries ?? []
) {
  const endpoints =
    (country.endpoints ?? [])
      .map(endpoint => {
        const quality =
          classify(endpoint);

        return {
          url:
            endpoint.url,

          label:
            endpoint.label ?? '',

          http:
            endpoint.http,

          previous_classification:
            endpoint
              .content_analysis
              ?.classification ??
            'UNKNOWN',

          classification:
            quality.status,

          confidence:
            quality.confidence,

          reasons:
            quality.reasons,

          /*
           * HARD LOCKS
           */
          endpoint_verified:
            false,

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
        };
      });

  countries.push({
    country_code:
      country.country_code,

    country:
      country.country,

    source_name:
      country.source_name,

    endpoints,
  });
}

const allEndpoints =
  countries.flatMap(
    row =>
      row.endpoints
  );

function count(status) {
  return allEndpoints.filter(
    row =>
      row.classification ===
      status
  ).length;
}

const summary = {
  countries:
    countries.length,

  endpoints:
    allEndpoints.length,

  machine_readable_programme:
    count(
      'MACHINE_READABLE_PROGRAMME_ENDPOINT'
    ),

  machine_readable_review:
    count(
      'MACHINE_READABLE_ENDPOINT_REVIEW'
    ),

  api_candidates:
    count(
      'API_ENDPOINT_CANDIDATE'
    ),

  dataset_landing_pages:
    count(
      'DATASET_LANDING_PAGE'
    ),

  programme_catalogues:
    count(
      'PROGRAMME_CATALOGUE_PAGE'
    ),

  programme_page_review:
    count(
      'PROGRAMME_PAGE_REVIEW'
    ),

  noise:
    count(
      'REJECT_NOISE'
    ),

  unavailable:
    count(
      'UNAVAILABLE'
    ),

  not_confirmed:
    count(
      'NOT_CONFIRMED'
    ),
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      version:
        'V5.24',

      generated_at:
        new Date()
          .toISOString(),

      policy: {
        offline_only:
          true,

        conservative_classification:
          true,

        html_api_inference_forbidden:
          true,

        programme_collection:
          false,

        automatic_approval:
          false,
      },

      summary,

      countries,
    },
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.24 ENDPOINT QUALITY'
);
console.log(
  '======================================'
);

console.log(
  `Countries:                     ${summary.countries}`
);

console.log(
  `Endpoints:                     ${summary.endpoints}`
);

console.log(
  `Machine-readable programmes:   ${summary.machine_readable_programme}`
);

console.log(
  `Machine-readable review:       ${summary.machine_readable_review}`
);

console.log(
  `API candidates:                ${summary.api_candidates}`
);

console.log(
  `Dataset landing pages:         ${summary.dataset_landing_pages}`
);

console.log(
  `Programme catalogues:          ${summary.programme_catalogues}`
);

console.log(
  `Programme-page review:         ${summary.programme_page_review}`
);

console.log(
  `Noise rejected:                ${summary.noise}`
);

console.log(
  `Unavailable:                   ${summary.unavailable}`
);

console.log(
  `Not confirmed:                 ${summary.not_confirmed}`
);

console.log('');
console.log(
  '=== COUNTRY RESULTS ==='
);

for (const country of countries) {
  console.log('');
  console.log(
    `${country.country_code} | ${country.country}`
  );

  for (const endpoint of country.endpoints) {
    console.log(
      `  ${endpoint.classification.padEnd(38)} | ${endpoint.url}`
    );

    console.log(
      `    previous=${endpoint.previous_classification}`
    );

    console.log(
      `    content-type=${endpoint.http?.content_type ?? '?'}`
    );
  }
}

console.log('');
console.log(
  '=== FALSE API POSITIVES REMOVED ==='
);

for (const country of countries) {
  for (const endpoint of country.endpoints) {
    if (
      endpoint.previous_classification ===
        'API_CANDIDATE' &&
      endpoint.classification !==
        'API_ENDPOINT_CANDIDATE' &&
      endpoint.classification !==
        'MACHINE_READABLE_PROGRAMME_ENDPOINT'
    ) {
      console.log(
        `• ${country.country_code} | ${endpoint.classification} | ${endpoint.url}`
      );
    }
  }
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 OFFLINE ONLY'
);
console.log(
  '🔒 NO NETWORK'
);
console.log(
  '🔒 NO DOWNLOAD'
);
console.log(
  '🔒 NO AUTO APPROVAL'
);
console.log(
  '🔒 PL/IT UNTOUCHED'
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
