import fs from 'node:fs';

const DATASET_ID =
  'ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1';

const OUTPUT =
  'scripts/data/v5-discovery/v5173d-austria-ckan-metadata-probe.json';

const ENDPOINTS = [
  `https://www.data.gv.at/katalog/api/3/action/package_show?id=${DATASET_ID}`,
  `https://www.data.gv.at/api/3/action/package_show?id=${DATASET_ID}`
];

console.log('');
console.log('======================================');
console.log(' V5.173D AUSTRIA CKAN METADATA PROBE');
console.log('======================================');

let chosen = null;
let responseJson = null;
let responseMeta = null;
let requests = 0;

for (const url of ENDPOINTS) {
  console.log('');
  console.log('=== PROBE ===');
  console.log(url);

  try {
    requests++;

    const r = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'UniMatch-V5.173D/1.0',
        Accept: 'application/json'
      }
    });

    const text = await r.text();

    console.log(`HTTP:  ${r.status}`);
    console.log(`Final: ${r.url}`);
    console.log(
      `Type:  ${r.headers.get('content-type') ?? ''}`
    );
    console.log(
      `Bytes: ${Buffer.byteLength(text)}`
    );

    let json = null;

    try {
      json = JSON.parse(text);
    } catch {}

    console.log(`JSON:  ${json !== null}`);

    if (
      r.ok &&
      json &&
      json.success === true &&
      json.result
    ) {
      chosen = url;
      responseJson = json;
      responseMeta = {
        http: r.status,
        finalUrl: r.url,
        contentType:
          r.headers.get('content-type') ?? '',
        bytes:
          Buffer.byteLength(text)
      };

      break;
    }
  } catch (error) {
    console.log(
      `ERROR: ${error.message}`
    );
  }
}

console.log('');
console.log('=== RESULT STRUCTURE ===');

if (!responseJson) {
  console.log('No valid CKAN package response.');

  const report = {
    version: 'V5.173D',
    generatedAt: new Date().toISOString(),
    countryCode: 'AT',
    country: 'Austria',
    datasetId: DATASET_ID,
    requests,
    status:
      'AUSTRIA_CKAN_METADATA_NOT_AVAILABLE'
  };

  fs.mkdirSync(
    'scripts/data/v5-discovery',
    { recursive: true }
  );

  fs.writeFileSync(
    OUTPUT,
    JSON.stringify(report, null, 2) + '\n'
  );

  console.log('');
  console.log('======================================');
  console.log(' V5.173D RESULT');
  console.log('======================================');
  console.log(`Requests: ${requests}`);
  console.log(
    'Status:   AUSTRIA_CKAN_METADATA_NOT_AVAILABLE'
  );

  process.exit(0);
}

const pkg = responseJson.result;

const resources =
  Array.isArray(pkg.resources)
    ? pkg.resources
    : [];

console.log(
  `Title:     ${pkg.title ?? ''}`
);

console.log(
  `Name:      ${pkg.name ?? ''}`
);

console.log(
  `Resources: ${resources.length}`
);

const structured = [];

for (const r of resources) {
  const format =
    String(
      r.format ??
      r.mimetype ??
      ''
    )
      .trim()
      .toLowerCase();

  const url =
    String(
      r.url ??
      r.download_url ??
      ''
    ).trim();

  const structuredFormat =
    /csv|json|xlsx|xls|xml|zip/.test(format) ||
    /\.(csv|json|xlsx?|xml|zip)(?:[?#]|$)/i.test(url);

  const item = {
    id:
      r.id ?? null,

    name:
      r.name ??
      r.title ??
      '',

    format:
      r.format ?? '',

    mimetype:
      r.mimetype ?? '',

    url,

    structured:
      structuredFormat
  };

  if (structuredFormat) {
    structured.push(item);
  }
}

console.log('');
console.log('=== RESOURCES ===');

for (const r of resources) {
  console.log(
    JSON.stringify({
      id:
        r.id ?? null,

      name:
        r.name ??
        r.title ??
        '',

      format:
        r.format ?? '',

      mimetype:
        r.mimetype ?? '',

      url:
        r.url ??
        r.download_url ??
        ''
    })
  );
}

console.log('');
console.log('=== STRUCTURED RESOURCES ===');

console.log(
  `Count: ${structured.length}`
);

for (const item of structured) {
  console.log(
    JSON.stringify(item)
  );
}

let status;

if (structured.length > 0) {
  status =
    'AUSTRIA_CKAN_STRUCTURED_RESOURCE_FOUND';
} else if (resources.length > 0) {
  status =
    'AUSTRIA_CKAN_RESOURCES_FOUND_NOT_STRUCTURED';
} else {
  status =
    'AUSTRIA_CKAN_NO_RESOURCES';
}

const report = {
  version:
    'V5.173D',

  generatedAt:
    new Date().toISOString(),

  countryCode:
    'AT',

  country:
    'Austria',

  datasetId:
    DATASET_ID,

  chosenEndpoint:
    chosen,

  response:
    responseMeta,

  dataset: {
    id:
      pkg.id ?? null,

    name:
      pkg.name ?? null,

    title:
      pkg.title ?? null,

    notes:
      pkg.notes ?? '',

    organization:
      pkg.organization ?? null
  },

  resourceCount:
    resources.length,

  resources:
    resources.map(r => ({
      id:
        r.id ?? null,

      name:
        r.name ??
        r.title ??
        '',

      format:
        r.format ?? '',

      mimetype:
        r.mimetype ?? '',

      url:
        r.url ??
        r.download_url ??
        ''
    })),

  structuredResources:
    structured,

  requests,

  downloads:
    0,

  collection:
    false,

  normalization:
    false,

  approval:
    false,

  status
};

fs.mkdirSync(
  'scripts/data/v5-discovery',
  { recursive: true }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.173D RESULT');
console.log('======================================');

console.log(
  `Requests:             ${requests}`
);

console.log(
  `Resources:            ${resources.length}`
);

console.log(
  `Structured resources: ${structured.length}`
);

console.log(
  `Status:               ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 CKAN METADATA ONLY');
console.log('🔒 MAX TWO METADATA GETS');
console.log('🔒 ZERO RESOURCE DOWNLOADS');
console.log('🔒 ZERO COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 FROZEN COUNTRIES NOT TOUCHED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
