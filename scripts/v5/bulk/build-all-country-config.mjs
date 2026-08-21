import fs from 'node:fs';

const REGISTRY =
  'scripts/data/catalogue-v5-3-source-registry.json';

const OUTPUT =
  'scripts/v5/bulk/country-config.mjs';

const registry = JSON.parse(
  fs.readFileSync(REGISTRY, 'utf8')
);

/*
 * Countries already completed outside the bulk engine.
 */
const FROZEN = {
  PL: {
    matchReady:
      'scripts/data/v5-match-ready/poland-programmes-v57.json',

    note:
      'Poland validated through dedicated V5.7 pipeline.',
  },

  IT: {
    matchReady:
      'scripts/data/v5-match-ready/italy-programmes.json',

    note:
      'Italy validated through MUR V5.16E quality gate.',
  },
};

/*
 * Known country-specific pipelines already existing locally.
 *
 * Remaining countries will receive collectors / normalizers
 * later without changing the bulk orchestrator itself.
 */
const EXISTING_PIPELINES = {
  PL: {
    collector:
      'scripts/v5/collectors/poland-radon.mjs',

    normalizer:
      'scripts/v5/normalize-poland-radon.mjs',
  },

  IT: {
    collector:
      'scripts/v5/collectors/italy-mur.mjs',

    normalizer:
      'scripts/v5/normalize-italy-mur.mjs',
  },
};

function sourceState(country) {
  const sources =
    country.sources ?? [];

  if (!sources.length) {
    return {
      source: null,
      approved: false,
      state:
        'SOURCE_DISCOVERY_REQUIRED',
    };
  }

  const approved =
    sources.find(
      source =>
        source.human_approved === true &&
        source.compliance_status ===
          'PROVISIONAL_ALLOWED'
    );

  if (approved) {
    return {
      source: approved,
      approved: true,
      state:
        'APPROVED',
    };
  }

  const provisional =
    sources.find(
      source =>
        source.compliance_status ===
        'PROVISIONAL_ALLOWED'
    );

  if (provisional) {
    return {
      source: provisional,
      approved: false,
      state:
        'APPROVAL_REQUIRED',
    };
  }

  const review =
    sources.find(
      source =>
        source.compliance_status ===
        'REVIEW_REQUIRED'
    );

  if (review) {
    return {
      source: review,
      approved: false,
      state:
        'COMPLIANCE_REVIEW_REQUIRED',
    };
  }

  const blocked =
    sources.find(
      source =>
        source.compliance_status ===
        'PROVISIONAL_BLOCKED'
    );

  if (blocked) {
    return {
      source: blocked,
      approved: false,
      state:
        'BLOCKED',
    };
  }

  return {
    source: sources[0],
    approved: false,
    state:
      'COMPLIANCE_REVIEW_REQUIRED',
  };
}

const countries =
  registry.map(country => {
    const code =
      country.country_code;

    const frozen =
      FROZEN[code];

    if (frozen) {
      return {
        countryCode:
          code,

        country:
          country.country,

        status:
          'FROZEN',

        frozen:
          true,

        enabled:
          false,

        approved:
          true,

        collector:
          EXISTING_PIPELINES[code]
            ?.collector ?? null,

        normalizer:
          EXISTING_PIPELINES[code]
            ?.normalizer ?? null,

        matchReady:
          frozen.matchReady,

        source:
          null,

        note:
          frozen.note,
      };
    }

    const state =
      sourceState(country);

    return {
      countryCode:
        code,

      country:
        country.country,

      status:
        state.state,

      frozen:
        false,

      /*
       * Enabled means:
       * "let orchestrator inspect it."
       *
       * It DOES NOT mean collection is authorized.
       */
      enabled:
        true,

      approved:
        state.approved,

      human_approved:
        state.source?.human_approved === true,

      compliance_status:
        state.source?.compliance_status ?? null,

      collection_method:
        state.source?.collection_method ?? null,

      source_name:
        state.source?.source_name ?? null,

      source_url:
        state.source?.api_url ||
        state.source?.data_url ||
        state.source?.homepage_url ||
        null,

      collector:
        null,

      normalizer:
        null,

      matchReady:
        null,

      note:
        state.source
          ? 'Source exists but country pipeline is not yet fully configured.'
          : 'Official source discovery still required.',
    };
  });

const js =
`/**
 * AUTO-GENERATED — UniMatch V5.18
 *
 * Generated from:
 * ${REGISTRY}
 *
 * PL + IT are frozen.
 * All other countries remain controlled by compliance state.
 */

export const COUNTRIES = Object.freeze(
${JSON.stringify(countries, null, 2)}
);

export const COUNTRY_PIPELINE = COUNTRIES;

export function getCountries() {
  return [...COUNTRIES];
}

export function getEnabledCountries() {
  return COUNTRIES.filter(
    country =>
      country.enabled === true &&
      country.frozen !== true
  );
}

export function getFrozenCountries() {
  return COUNTRIES.filter(
    country =>
      country.frozen === true
  );
}

export function getCountryConfig(countryCode) {
  return COUNTRIES.find(
    country =>
      country.countryCode === countryCode
  );
}

export default COUNTRIES;
`;

fs.writeFileSync(
  OUTPUT,
  js
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.18 ALL-COUNTRY CONFIG GENERATED'
);
console.log(
  '======================================'
);

console.log(
  `Countries: ${countries.length}`
);

console.log(
  `Frozen: ${
    countries.filter(x => x.frozen).length
  }`
);

console.log(
  `Approved active: ${
    countries.filter(
      x =>
        !x.frozen &&
        x.approved === true
    ).length
  }`
);

console.log(
  `Approval required: ${
    countries.filter(
      x =>
        x.status ===
        'APPROVAL_REQUIRED'
    ).length
  }`
);

console.log(
  `Compliance review: ${
    countries.filter(
      x =>
        x.status ===
        'COMPLIANCE_REVIEW_REQUIRED'
    ).length
  }`
);

console.log(
  `Source discovery required: ${
    countries.filter(
      x =>
        x.status ===
        'SOURCE_DISCOVERY_REQUIRED'
    ).length
  }`
);

console.log(
  `Blocked: ${
    countries.filter(
      x =>
        x.status === 'BLOCKED'
    ).length
  }`
);

console.log('');
console.log(`Created: ${OUTPUT}`);
