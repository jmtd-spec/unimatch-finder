import fs from 'node:fs';

import {
  assertSourceApproved,
  ComplianceError,
} from './collector-guard.mjs';

export const DEFAULT_REGISTRY =
  'scripts/data/catalogue-v5-1-source-registry.json';

/**
 * Read and validate the V5 source registry.
 *
 * NO NETWORK REQUESTS.
 */
export function loadSourceRegistry(
  filename = DEFAULT_REGISTRY
) {
  if (!fs.existsSync(filename)) {
    throw new Error(
      `Source registry not found: ${filename}`
    );
  }

  const raw = fs.readFileSync(
    filename,
    'utf8'
  );

  const registry = JSON.parse(raw);

  if (!Array.isArray(registry)) {
    throw new Error(
      'Source registry must be an array of countries.'
    );
  }

  for (const country of registry) {
    if (
      !country ||
      typeof country !== 'object'
    ) {
      throw new Error(
        'Invalid country record in source registry.'
      );
    }

    if (!country.country_code) {
      throw new Error(
        'Country record missing country_code.'
      );
    }

    if (!country.country) {
      throw new Error(
        `Country ${country.country_code} missing name.`
      );
    }

    if (!Array.isArray(country.sources)) {
      throw new Error(
        `Country ${country.country_code} sources must be an array.`
      );
    }
  }

  return registry;
}

/**
 * Flatten all country-level sources into one list
 * while preserving country provenance.
 */
export function flattenSources(registry) {
  const sources = [];

  for (const country of registry) {
    for (const source of country.sources) {
      sources.push({
        ...source,

        country_code:
          source.country_code ??
          country.country_code,

        country:
          source.country ??
          country.country,
      });
    }
  }

  return sources;
}

/**
 * Evaluate sources against Collector Guard.
 *
 * A rejected source stays visible in the audit;
 * it is simply NOT eligible for collection.
 */
export function classifySources(sources) {
  const eligible = [];
  const blocked = [];

  for (const source of sources) {
    try {
      assertSourceApproved(source);

      eligible.push({
        ...source,
        collector_status: 'ELIGIBLE',
      });
    } catch (error) {
      blocked.push({
        ...source,

        collector_status: 'BLOCKED',

        collector_reason:
          error instanceof ComplianceError
            ? error.message
            : String(error),
      });
    }
  }

  return {
    eligible,
    blocked,
  };
}

/**
 * Full registry audit.
 *
 * Still NO network access.
 */
export function auditSourceRegistry(
  filename = DEFAULT_REGISTRY
) {
  const registry =
    loadSourceRegistry(filename);

  const sources =
    flattenSources(registry);

  const {
    eligible,
    blocked,
  } = classifySources(sources);

  const byCountry = {};

  for (const country of registry) {
    byCountry[country.country_code] = {
      country: country.country,
      discovered: 0,
      eligible: 0,
      blocked: 0,
    };
  }

  for (const source of sources) {
    const code =
      source.country_code ?? 'UNKNOWN';

    if (!byCountry[code]) {
      byCountry[code] = {
        country:
          source.country ?? 'UNKNOWN',
        discovered: 0,
        eligible: 0,
        blocked: 0,
      };
    }

    byCountry[code].discovered += 1;
  }

  for (const source of eligible) {
    byCountry[source.country_code].eligible += 1;
  }

  for (const source of blocked) {
    byCountry[source.country_code].blocked += 1;
  }

  return {
    countries: registry.length,
    sources,
    eligible,
    blocked,
    byCountry,
  };
}
