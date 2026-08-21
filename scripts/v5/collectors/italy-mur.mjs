import fs from 'node:fs';
import path from 'node:path';

import {
  assertSourceApproved,
  buildProvenance,
} from '../collector-guard.mjs';

const REGISTRY =
  'scripts/data/catalogue-v5-3-source-registry-italy-reviewed.json';

const OUTPUT_DIR =
  'scripts/data/v5-raw/italy';

const RESOURCES = [
  {
    key: 'programmes',
    name: 'Offerta formativa 2010-2024',
    url:
      'https://dati-ustat.mur.gov.it/dataset/bed0c71e-9f86-4a0f-a266-963b6f7bbbd2/resource/c0e63906-7190-4568-892b-0cf399f56071/download/corsidilaurea_2010-2024.csv',
    file: 'corsidilaurea_2010-2024.csv',
  },
  {
    key: 'universities',
    name: 'Atenei',
    url:
      'https://dati-ustat.mur.gov.it/dataset/bed0c71e-9f86-4a0f-a266-963b6f7bbbd2/resource/820aefe6-0662-4656-84ec-d8859a2a3b7e/download/atenei.csv',
    file: 'atenei.csv',
  },
  {
    key: 'degree_classes',
    name: 'Classi di Laurea',
    url:
      'https://dati-ustat.mur.gov.it/dataset/bed0c71e-9f86-4a0f-a266-963b6f7bbbd2/resource/6755c8e6-dfa0-4605-a401-674a7b431edb/download/classidilaurea.csv',
    file: 'classidilaurea.csv',
  },
];

const registry = JSON.parse(
  fs.readFileSync(REGISTRY, 'utf8')
);

const italy = registry.find(
  row => row.country_code === 'IT'
);

if (!italy) {
  throw new Error('Italy missing from registry');
}

const source = italy.sources?.find(
  row => row.source_name === 'MUR USTAT Open Data'
);

if (!source) {
  throw new Error('MUR USTAT source missing');
}

/*
 * HARD SAFETY GATE.
 *
 * No network request can happen before this passes.
 */
assertSourceApproved(source);

fs.mkdirSync(
  OUTPUT_DIR,
  { recursive: true }
);

console.log('');
console.log('======================================');
console.log(' V5.14 ITALY MUR COLLECTOR');
console.log('======================================');
console.log(`Source: ${source.source_name}`);
console.log(`Method: ${source.collection_method}`);
console.log(`Human:  ${source.human_approved}`);
console.log('');
console.log('Guard: ALLOWED');
console.log('');

const collected = [];

for (const resource of RESOURCES) {
  console.log(`Fetching: ${resource.name}`);

  const response = await fetch(resource.url, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-official-open-data-collector/1.0',
      Accept:
        'text/csv,text/plain,application/octet-stream;q=0.9,*/*;q=0.1',
    },
  });

  if (!response.ok) {
    throw new Error(
      `${resource.name}: HTTP ${response.status} ${response.statusText}`
    );
  }

  const contentType =
    response.headers.get('content-type') ?? '';

  const buffer =
    Buffer.from(await response.arrayBuffer());

  if (!buffer.length) {
    throw new Error(
      `${resource.name}: empty response`
    );
  }

  /*
   * Protect against accidentally saving an HTML error/login page.
   */
  const prefix =
    buffer
      .subarray(0, 300)
      .toString('utf8')
      .trim()
      .toLowerCase();

  if (
    contentType.includes('text/html') ||
    prefix.startsWith('<!doctype html') ||
    prefix.startsWith('<html')
  ) {
    throw new Error(
      `${resource.name}: received HTML instead of dataset`
    );
  }

  const output =
    path.join(
      OUTPUT_DIR,
      resource.file
    );

  fs.writeFileSync(
    output,
    buffer
  );

  collected.push({
    key: resource.key,
    name: resource.name,
    url: resource.url,
    file: output,
    bytes: buffer.length,
    content_type: contentType,
  });

  console.log(
    `  saved=${output}`
  );

  console.log(
    `  bytes=${buffer.length}`
  );
}

const manifest = {
  country_code: 'IT',
  country: 'Italy',

  collected_at:
    new Date().toISOString(),

  source:
    buildProvenance(source),

  licence:
    source.licence_name,

  attribution_required:
    source.attribution_required,

  resources:
    collected,
};

const manifestFile =
  path.join(
    OUTPUT_DIR,
    'manifest.json'
  );

fs.writeFileSync(
  manifestFile,
  JSON.stringify(
    manifest,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' COLLECTION COMPLETE');
console.log('======================================');

for (const row of collected) {
  console.log(
    `${row.key.padEnd(15)} ${row.bytes} bytes`
  );
}

console.log('');
console.log(`Manifest: ${manifestFile}`);

console.log('');
console.log('🔒 Official MUR resources only');
console.log('🔒 No university crawling');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
