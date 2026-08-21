import fs from 'node:fs';
import path from 'node:path';

import * as collectorGuard from '../collector-guard.mjs';

const REGISTRY =
  'scripts/data/catalogue-v5-3-source-registry.json';

const OUTPUT =
  'scripts/data/v5-raw/poland-radon-programmes.json';

const API =
  'https://radon.nauka.gov.pl/opendata/polon/courses';

const registry = JSON.parse(
  fs.readFileSync(REGISTRY, 'utf8')
);

const country = registry.find(
  row => row.country_code === 'PL'
);

if (!country) {
  throw new Error('Poland missing from registry');
}

const source = country.sources.find(
  row =>
    row.source_name ===
    'RAD-on POL-on Study Programmes API'
);

if (!source) {
  throw new Error(
    'RAD-on POL-on source missing'
  );
}

/*
 * CRITICAL:
 * Collector Guard must approve the source before
 * the first network request.
 */
const guardFn =
  collectorGuard.assertSourceApproved ??
  collectorGuard.assertCollectionAllowed ??
  collectorGuard.assertSourceAllowed ??
  collectorGuard.guardSource ??
  collectorGuard.validateCollectionSource;

if (typeof guardFn !== 'function') {
  throw new Error(
    'No compatible collector guard function found. Exports: ' +
    Object.keys(collectorGuard).join(', ')
  );
}

const permission = guardFn(source);

console.log('');
console.log('======================================');
console.log(' V5.3C POLAND RAD-on COLLECTOR');
console.log('======================================');
console.log('Guard:              ALLOWED');
console.log(`Method:             ${permission.method}`);
console.log(`Target:             ${permission.target}`);
console.log('Network source:     official RAD-on API');
console.log('HTML crawl:         DISABLED');
console.log('');

const all = [];

let token = null;
let page = 0;

/*
 * Conservative batch size.
 * We do not hammer the public API.
 */
const RESULT_NUMBERS = 100;

while (true) {
  page += 1;

  const url = new URL(API);

  url.searchParams.set(
    'resultNumbers',
    String(RESULT_NUMBERS)
  );

  if (token) {
    url.searchParams.set('token', token);
  }

  console.log(
    `Fetching page ${page}...`
  );

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent':
        'UniMatch-Finder/5.3 (+official-public-data-collector)',
    },
  });

  if (!response.ok) {
    throw new Error(
      `RAD-on HTTP ${response.status} ${response.statusText}`
    );
  }

  const payload = await response.json();

  const results = Array.isArray(payload.results)
    ? payload.results
    : [];

  all.push(...results);

  console.log(
    `  received=${results.length} total=${all.length}`
  );

  /*
   * RAD-on pagination uses a token returned by
   * the previous response.
   *
   * Different API versions may expose it under
   * slightly different wrapper properties, so
   * inspect the known safe possibilities.
   */
  const nextToken =
    payload.token ??
    payload.pagination?.token ??
    payload.nextToken ??
    null;

  if (!nextToken) {
    console.log(
      'No continuation token — collection complete.'
    );
    break;
  }

  if (nextToken === token) {
    throw new Error(
      'RAD-on returned the same pagination token twice'
    );
  }

  token = nextToken;

  /*
   * Safety ceiling against an unexpected API loop.
   */
  if (page >= 500) {
    throw new Error(
      'Safety stop: 500 pages reached'
    );
  }

  /*
   * Polite pause between requests.
   */
  await new Promise(resolve =>
    setTimeout(resolve, 250)
  );
}

const provenanceFn =
  collectorGuard.buildProvenance ??
  collectorGuard.createProvenance ??
  collectorGuard.generateProvenance;

const provenance =
  typeof provenanceFn === 'function'
    ? provenanceFn(source)
    : {
        source_country: 'PL',
        source_name: source.source_name,
        source_url:
          source.api_url ??
          source.data_url ??
          source.homepage_url,
        source_type: source.source_type,
        source_license: source.licence_name ?? 'UNKNOWN',
        retrieved_at: new Date().toISOString(),
      };

const output = {
  metadata: {
    collector: 'UniMatch V5.3C',
    country_code: 'PL',
    country: 'Poland',
    source_name:
      'RAD-on POL-on Study Programmes API',
    collection_method: 'OFFICIAL_API',
    collected_at: new Date().toISOString(),
    records: all.length,
    provenance,
  },

  programmes: all,
};

fs.mkdirSync(
  path.dirname(OUTPUT),
  { recursive: true }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(output, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' COLLECTION COMPLETE');
console.log('======================================');
console.log(`Records: ${all.length}`);
console.log(`Pages:   ${page}`);
console.log(`Output:  ${OUTPUT}`);
console.log('');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
console.log('🔒 No HTML crawling');
