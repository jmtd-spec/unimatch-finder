import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v530c-safe-collection-state.json';

const OUTPUT =
  'scripts/data/v5-compliance/v536-fr-collection-state.json';

const API =
  'https://api.opendata.onisep.fr/api/1.0/dataset/605344579a7d7/search';

const DATASET_ID =
  '605344579a7d7';

const state = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const france =
  (state.sources ?? [])
    .find(
      row =>
        row.countryCode === 'FR'
    );

if (!france) {
  throw new Error(
    'France missing from collection state'
  );
}

if (
  france.human_approved !== true
) {
  throw new Error(
    'France is not human-approved'
  );
}

const probe =
  new URL(API);

probe.searchParams.set(
  'size',
  '5'
);

probe.searchParams.set(
  'from',
  '0'
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.36 FR EXACT API VERIFICATION'
);
console.log(
  '======================================'
);

console.log(
  `Endpoint: ${probe.href}`
);

const response =
  await fetch(
    probe.href,
    {
      redirect: 'follow',

      headers: {
        'User-Agent':
          'UniMatch-Onisep-approved-verifier/1.0',

        Accept:
          'application/json',
      },
    }
  );

console.log(
  `HTTP: ${response.status}`
);

console.log(
  `Content-Type: ${
    response.headers.get(
      'content-type'
    ) ?? '?'
  }`
);

if (!response.ok) {
  throw new Error(
    `Onisep HTTP ${response.status}`
  );
}

const json =
  await response.json();

const results =
  json?.results;

if (
  !Array.isArray(results)
) {
  throw new Error(
    'Onisep API results array missing'
  );
}

if (!results.length) {
  throw new Error(
    'Onisep verification returned zero records'
  );
}

const first =
  results[0];

const requiredSignals = [
  'action_de_formation_af_identifiant_onisep',
  'formation_for_libelle',
  'lieu_denseignement_ens_libelle',
];

const missingSignals =
  requiredSignals.filter(
    key =>
      !Object.prototype.hasOwnProperty.call(
        first,
        key
      )
  );

if (missingSignals.length) {
  throw new Error(
    `Missing programme schema fields: ${missingSignals.join(', ')}`
  );
}

const total =
  Number(
    json.total ?? 0
  );

if (!total) {
  throw new Error(
    'Onisep API total missing'
  );
}

console.log('');
console.log(
  `Total:   ${total}`
);

console.log(
  `Size:    ${json.size}`
);

console.log(
  `From:    ${json.from}`
);

console.log(
  `Results: ${results.length}`
);

console.log('');
console.log(
  '=== FIRST RECORD KEYS ==='
);

console.log(
  Object.keys(first)
    .join(', ')
);

const sources =
  (state.sources ?? [])
    .map(row => {
      if (
        row.countryCode !== 'FR'
      ) {
        return row;
      }

      return {
        ...row,

        status:
          'ENDPOINT_VERIFIED',

        dataset_id:
          DATASET_ID,

        exact_endpoint:
          API,

        endpoint_verified:
          true,

        exact_dataset_verified:
          true,

        collection_enabled:
          true,

        verified_total:
          total,

        verification_sample_size:
          results.length,

        verification_schema_fields:
          Object.keys(first),

        verified_at:
          new Date()
            .toISOString(),
      };
    });

const updatedFrance =
  sources.find(
    row =>
      row.countryCode === 'FR'
  );

if (
  updatedFrance.human_approved !== true ||
  updatedFrance.endpoint_verified !== true ||
  updatedFrance.exact_dataset_verified !== true
) {
  throw new Error(
    'Unsafe France collection state'
  );
}

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      version:
        'V5.36',

      generated_at:
        new Date().toISOString(),

      sources,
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
  ' V5.36 RESULT'
);
console.log(
  '======================================'
);

console.log(
  'France human approved:    true'
);

console.log(
  'France endpoint verified: true'
);

console.log(
  'France dataset verified:  true'
);

console.log(
  'France collection enabled:true'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '✅ FR EXACT API VERIFIED'
);
console.log(
  '✅ FR COLLECTION READY'
);
console.log(
  '🔒 No bulk collection performed yet'
);
console.log(
  '🔒 PL/IT/NL frozen'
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
