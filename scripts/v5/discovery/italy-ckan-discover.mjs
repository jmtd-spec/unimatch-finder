/**
 * UniMatch V5.11
 * Italy MUR USTAT — CKAN dataset discovery
 *
 * Discovery only:
 * - official MUR/USTAT CKAN API
 * - no university crawling
 * - no bulk programme collection
 * - no Supabase writes
 */

import fs from 'node:fs';
import path from 'node:path';

const BASE =
  'https://dati-ustat.mur.gov.it';

const SEARCH =
  `${BASE}/api/3/action/package_search`;

const OUTPUT =
  'scripts/data/v5-discovery/italy-ckan-programme-candidates.json';

const QUERIES = [
  'corsi di studio',
  'corso di studio',
  'offerta formativa',
  'lauree',
  'studenti corsi',
  'classi di laurea',
  'atenei corsi',
];

async function search(query) {
  const url =
    `${SEARCH}?rows=100&q=${encodeURIComponent(query)}`;

  console.log('');
  console.log(`Query: ${query}`);

  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'UniMatch official-open-data-discovery/1.0',
      Accept: 'application/json',
    },
  });

  console.log(`HTTP: ${response.status}`);

  if (!response.ok) {
    throw new Error(
      `CKAN returned HTTP ${response.status}`
    );
  }

  const body = await response.json();

  if (body.success !== true) {
    throw new Error(
      `CKAN search failed for "${query}"`
    );
  }

  console.log(
    `Results: ${body.result?.count ?? 0}`
  );

  return body.result?.results ?? [];
}

const datasets = new Map();

for (const query of QUERIES) {
  const results = await search(query);

  for (const dataset of results) {
    if (!dataset?.id) continue;

    if (!datasets.has(dataset.id)) {
      datasets.set(dataset.id, {
        id: dataset.id,
        name: dataset.name ?? '',
        title: dataset.title ?? '',
        notes: dataset.notes ?? '',
        organization:
          dataset.organization?.title ??
          dataset.organization?.name ??
          '',
        tags:
          (dataset.tags ?? [])
            .map(tag => tag.display_name ?? tag.name)
            .filter(Boolean),

        resources:
          (dataset.resources ?? []).map(
            resource => ({
              id: resource.id ?? '',
              name: resource.name ?? '',
              description:
                resource.description ?? '',
              format: resource.format ?? '',
              url: resource.url ?? '',
              mimetype:
                resource.mimetype ?? '',
              created:
                resource.created ?? null,
              last_modified:
                resource.last_modified ?? null,
            })
          ),

        matched_queries: [query],
      });
    } else {
      const existing =
        datasets.get(dataset.id);

      if (
        !existing.matched_queries.includes(query)
      ) {
        existing.matched_queries.push(query);
      }
    }
  }
}

const rows =
  [...datasets.values()];

function score(dataset) {
  const text = [
    dataset.title,
    dataset.name,
    dataset.notes,
    ...(dataset.tags ?? []),
    ...(dataset.resources ?? [])
      .flatMap(resource => [
        resource.name,
        resource.description,
        resource.url,
      ]),
  ]
    .join(' ')
    .toLowerCase();

  let value = 0;

  if (/corsi? di studio/.test(text))
    value += 100;

  if (/offerta formativa/.test(text))
    value += 90;

  if (/classi? di laurea/.test(text))
    value += 60;

  if (/\blaurea\b|\blauree\b/.test(text))
    value += 40;

  if (/atene[oi]/.test(text))
    value += 20;

  if (/student/.test(text))
    value += 10;

  if (
    dataset.resources.some(resource =>
      /csv|json|xlsx|xls|zip/i.test(
        resource.format
      )
    )
  ) {
    value += 25;
  }

  return value;
}

rows.sort(
  (a, b) => score(b) - score(a)
);

const output = {
  metadata: {
    country: 'Italy',
    country_code: 'IT',
    organization:
      "Ministero dell'Università e della Ricerca",
    catalogue:
      BASE,
    api:
      SEARCH,
    retrieved_at:
      new Date().toISOString(),
    discovery_only: true,
  },

  datasets: rows.map(dataset => ({
    score: score(dataset),
    ...dataset,
  })),
};

fs.mkdirSync(
  path.dirname(OUTPUT),
  { recursive: true }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(output, null, 2)
);

console.log('');
console.log('======================================');
console.log(' V5.11 CKAN DISCOVERY RESULT');
console.log('======================================');

console.log(
  `Unique datasets: ${rows.length}`
);

console.log('');
console.log('=== TOP DATASET CANDIDATES ===');

for (const dataset of rows.slice(0, 30)) {
  console.log('');
  console.log(
    `[score=${score(dataset)}] ${dataset.title}`
  );

  console.log(
    `Dataset: ${BASE}/dataset/${dataset.name}`
  );

  console.log(
    `Queries: ${dataset.matched_queries.join(', ')}`
  );

  console.log(
    `Resources: ${dataset.resources.length}`
  );

  for (
    const resource of dataset.resources.slice(0, 10)
  ) {
    console.log(
      `  • ${resource.format || '?'} | ${resource.name || '(unnamed)'}`
    );

    console.log(
      `    ${resource.url}`
    );
  }
}

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 Dataset discovery only');
console.log('🔒 Resource files NOT downloaded');
console.log('🔒 No university websites accessed');
console.log('🔒 Registry NOT modified');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
