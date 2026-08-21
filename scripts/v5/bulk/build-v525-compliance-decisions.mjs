import fs from 'node:fs';

const SOURCE_REGISTRY =
  'scripts/data/catalogue-v5-3-source-registry.json';

const DISCOVERY =
  'scripts/data/v5-discovery/v520-bulk-source-candidates.json';

const ENDPOINTS =
  'scripts/data/v5-compliance/v524-endpoint-quality.json';

const OUTPUT =
  'scripts/data/v5-compliance/v525-compliance-decisions.json';

function readJSON(file) {
  if (!fs.existsSync(file)) {
    throw new Error(
      `Missing required input: ${file}`
    );
  }

  return JSON.parse(
    fs.readFileSync(file, 'utf8')
  );
}

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function upper(value = '') {
  return clean(value).toUpperCase();
}

const registry =
  readJSON(SOURCE_REGISTRY);

const discovery =
  readJSON(DISCOVERY);

const endpointQuality =
  readJSON(ENDPOINTS);

/*
 * ---------------------------------------------------------
 * INDEX MAIN SOURCE REGISTRY
 * ---------------------------------------------------------
 */

const registryMap =
  new Map();

for (const row of registry) {
  const code =
    upper(
      row.country_code ??
      row.countryCode
    );

  if (!code) continue;

  registryMap.set(
    code,
    row
  );
}

/*
 * ---------------------------------------------------------
 * INDEX V5.20 DISCOVERY
 * ---------------------------------------------------------
 */

const discoveryMap =
  new Map();

for (
  const row
  of discovery.countries ?? []
) {
  const code =
    upper(
      row.country_code ??
      row.countryCode
    );

  if (!code) continue;

  discoveryMap.set(
    code,
    row
  );
}

/*
 * ---------------------------------------------------------
 * INDEX V5.24 ENDPOINTS
 *
 * IMPORTANT:
 * preserve the PARENT country_code.
 * Do NOT flatten endpoints independently.
 * ---------------------------------------------------------
 */

const endpointMap =
  new Map();

for (
  const country
  of endpointQuality.countries ?? []
) {
  const code =
    upper(
      country.country_code ??
      country.countryCode
    );

  if (!code) continue;

  endpointMap.set(
    code,
    country.endpoints ?? []
  );
}

const SCHENGEN = [
  ['AT', 'Austria'],
  ['BE', 'Belgium'],
  ['BG', 'Bulgaria'],
  ['HR', 'Croatia'],
  ['CZ', 'Czechia'],
  ['DK', 'Denmark'],
  ['EE', 'Estonia'],
  ['FI', 'Finland'],
  ['FR', 'France'],
  ['DE', 'Germany'],
  ['GR', 'Greece'],
  ['HU', 'Hungary'],
  ['IS', 'Iceland'],
  ['IT', 'Italy'],
  ['LV', 'Latvia'],
  ['LI', 'Liechtenstein'],
  ['LT', 'Lithuania'],
  ['LU', 'Luxembourg'],
  ['MT', 'Malta'],
  ['NL', 'Netherlands'],
  ['NO', 'Norway'],
  ['PL', 'Poland'],
  ['PT', 'Portugal'],
  ['RO', 'Romania'],
  ['SK', 'Slovakia'],
  ['SI', 'Slovenia'],
  ['ES', 'Spain'],
  ['SE', 'Sweden'],
  ['CH', 'Switzerland'],
];

const FROZEN =
  new Set([
    'PL',
    'IT',
  ]);

const USEFUL_ENDPOINT_CLASSES =
  new Set([
    'MACHINE_READABLE_PROGRAMME_ENDPOINT',
    'MACHINE_READABLE_ENDPOINT_REVIEW',
    'API_ENDPOINT_CANDIDATE',
    'DATASET_LANDING_PAGE',
    'PROGRAMME_CATALOGUE_PAGE',
    'PROGRAMME_PAGE_REVIEW',
  ]);

function selectSource(
  registryCountry,
  discoveryCountry
) {
  /*
   * Prefer existing reviewed V5 source registry.
   */
  const sources =
    registryCountry?.sources ?? [];

  if (sources.length) {
    const source =
      sources[0];

    return {
      source_name:
        clean(source.source_name) || null,

      organization:
        clean(source.organization) || null,

      source_url:
        clean(
          source.api_url ||
          source.data_url ||
          source.homepage_url
        ) || null,

      compliance_status:
        clean(
          source.compliance_status
        ) || 'REVIEW_REQUIRED',

      collection_method:
        clean(
          source.collection_method
        ) || null,

      human_approved:
        source.human_approved === true,

      licence_name:
        clean(
          source.licence_name
        ) || null,

      commercial_reuse:
        clean(
          source.commercial_reuse
        ) || 'UNKNOWN',

      terms_checked:
        source.terms_checked === true,

      origin:
        'V5_SOURCE_REGISTRY',
    };
  }

  /*
   * Otherwise use V5.20 discovered candidate.
   */
  const candidate =
    discoveryCountry
      ?.candidates
      ?.[0];

  if (!candidate) {
    return null;
  }

  return {
    source_name:
      clean(
        candidate.source_name
      ) || null,

    organization:
      clean(
        candidate.organization
      ) || null,

    source_url:
      clean(
        candidate.candidate_url
      ) || null,

    compliance_status:
      clean(
        candidate.compliance_status
      ) || 'REVIEW_REQUIRED',

    collection_method:
      null,

    human_approved:
      false,

    licence_name:
      null,

    commercial_reuse:
      'UNKNOWN',

    terms_checked:
      false,

    origin:
      'V5_20_DISCOVERY',
  };
}

const decisions = [];

for (
  const [code, country]
  of SCHENGEN
) {
  if (FROZEN.has(code)) {
    decisions.push({
      countryCode:
        code,

      country,

      status:
        'FROZEN',

      human_approved:
        true,

      collection_enabled:
        false,

      source:
        null,

      endpoints:
        [],

      reason:
        'Country already validated and frozen.',
    });

    continue;
  }

  const registryCountry =
    registryMap.get(code);

  const discoveryCountry =
    discoveryMap.get(code);

  const source =
    selectSource(
      registryCountry,
      discoveryCountry
    );

  const allEndpoints =
    endpointMap.get(code) ?? [];

  const usefulEndpoints =
    allEndpoints
      .filter(endpoint =>
        USEFUL_ENDPOINT_CLASSES.has(
          upper(
            endpoint.classification
          )
        )
      )
      .map(endpoint => ({
        url:
          clean(endpoint.url),

        classification:
          upper(
            endpoint.classification
          ),

        confidence:
          upper(
            endpoint.confidence
          ) || 'UNKNOWN',

        content_type:
          clean(
            endpoint.http
              ?.content_type
          ) || null,

        endpoint_verified:
          false,

        compliance_status:
          'REVIEW_REQUIRED',

        human_approved:
          false,

        collection_enabled:
          false,
      }));

  let status;
  let reason;

  /*
   * Existing compliance states take precedence.
   */

  if (
    source?.compliance_status ===
    'PROVISIONAL_BLOCKED'
  ) {
    status =
      'SOURCE_BLOCKED';

    reason =
      'Existing source registry marks the source PROVISIONAL_BLOCKED.';
  }

  else if (
    source?.human_approved === true &&
    source?.compliance_status ===
      'PROVISIONAL_ALLOWED'
  ) {
    status =
      'APPROVED_SOURCE_AVAILABLE';

    reason =
      'Existing source registry already contains a human-approved source.';
  }

  else if (
    source?.compliance_status ===
      'PROVISIONAL_ALLOWED' &&
    source?.human_approved !== true
  ) {
    status =
      'APPROVAL_REQUIRED';

    reason =
      'Source is provisionally allowed but still requires explicit human approval.';
  }

  else if (
    usefulEndpoints.length > 0
  ) {
    status =
      'READY_FOR_HUMAN_COMPLIANCE_REVIEW';

    reason =
      'Official source plus plausible programme/dataset endpoint identified. Licence, terms and collection method must now be reviewed.';
  }

  else if (source) {
    status =
      'SOURCE_DISCOVERED_ENDPOINT_PENDING';

    reason =
      'Official source exists, but no sufficiently qualified programme endpoint is currently available.';
  }

  else {
    status =
      'DISCOVERY_REQUIRED';

    reason =
      'No official source candidate is currently recorded.';
  }

  decisions.push({
    countryCode:
      code,

    country,

    status,

    human_approved:
      false,

    collection_enabled:
      false,

    source,

    endpoints:
      usefulEndpoints,

    reason,
  });
}

/*
 * ---------------------------------------------------------
 * SUMMARY
 * ---------------------------------------------------------
 */

function count(status) {
  return decisions.filter(
    row =>
      row.status === status
  ).length;
}

const summary = {
  countries:
    decisions.length,

  frozen:
    count('FROZEN'),

  ready_for_human_review:
    count(
      'READY_FOR_HUMAN_COMPLIANCE_REVIEW'
    ),

  approval_required:
    count(
      'APPROVAL_REQUIRED'
    ),

  approved_source_available:
    count(
      'APPROVED_SOURCE_AVAILABLE'
    ),

  endpoint_pending:
    count(
      'SOURCE_DISCOVERED_ENDPOINT_PENDING'
    ),

  discovery_required:
    count(
      'DISCOVERY_REQUIRED'
    ),

  source_blocked:
    count(
      'SOURCE_BLOCKED'
    ),
};

const output = {
  version:
    'V5.25B',

  generated_at:
    new Date().toISOString(),

  safety: {
    network_used:
      false,

    programme_downloads:
      0,

    automatic_approvals:
      0,

    collection_enabled:
      0,

    supabase_touched:
      false,

    app_touched:
      false,

    matching_touched:
      false,
  },

  summary,

  countries:
    decisions,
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
  ' V5.25B BULK COMPLIANCE DECISIONS'
);
console.log(
  '======================================'
);

console.log(
  `Countries:                 ${summary.countries}`
);

console.log(
  `Frozen:                    ${summary.frozen}`
);

console.log(
  `Ready for human review:    ${summary.ready_for_human_review}`
);

console.log(
  `Approval required:         ${summary.approval_required}`
);

console.log(
  `Approved source available: ${summary.approved_source_available}`
);

console.log(
  `Endpoint pending:          ${summary.endpoint_pending}`
);

console.log(
  `Discovery required:        ${summary.discovery_required}`
);

console.log(
  `Source blocked:            ${summary.source_blocked}`
);

console.log('');
console.log(
  '=== READY FOR HUMAN REVIEW ==='
);

for (
  const row
  of decisions.filter(
    x =>
      x.status ===
      'READY_FOR_HUMAN_COMPLIANCE_REVIEW'
  )
) {
  console.log('');
  console.log(
    `${row.countryCode} | ${row.country}`
  );

  console.log(
    `  Source: ${
      row.source?.source_name ?? '?'
    }`
  );

  console.log(
    `  Origin: ${
      row.source?.origin ?? '?'
    }`
  );

  for (
    const endpoint
    of row.endpoints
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
  '=== APPROVAL REQUIRED ==='
);

for (
  const row
  of decisions.filter(
    x =>
      x.status ===
      'APPROVAL_REQUIRED'
  )
) {
  console.log(
    `${row.countryCode} | ${row.country} | ${row.source?.source_name ?? '?'}`
  );
}

console.log('');
console.log(
  '=== ENDPOINT PENDING ==='
);

for (
  const row
  of decisions.filter(
    x =>
      x.status ===
      'SOURCE_DISCOVERED_ENDPOINT_PENDING'
  )
) {
  console.log(
    `${row.countryCode} | ${row.country}`
  );
}

console.log('');
console.log(
  '=== DISCOVERY REQUIRED ==='
);

for (
  const row
  of decisions.filter(
    x =>
      x.status ===
      'DISCOVERY_REQUIRED'
  )
) {
  console.log(
    `${row.countryCode} | ${row.country}`
  );
}

console.log('');
console.log(
  '=== BLOCKED ==='
);

for (
  const row
  of decisions.filter(
    x =>
      x.status ===
      'SOURCE_BLOCKED'
  )
) {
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
  '🔒 NO NETWORK'
);
console.log(
  '🔒 NO PROGRAMME DOWNLOAD'
);
console.log(
  '🔒 NO AUTOMATIC APPROVAL'
);
console.log(
  '🔒 NO COLLECTION ENABLEMENT'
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
