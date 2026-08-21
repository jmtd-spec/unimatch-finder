/**
 * UniMatch V5.39
 * FRANCE — EXACT OFFICIAL DOWNLOAD VERIFICATION
 *
 * PURPOSE
 * -------
 * Verify ONE exact Onisep official download resource discovered
 * by V5.38.
 *
 * IMPORTANT
 * ---------
 * - ONE bounded request only
 * - NO catalogue file written
 * - NO automatic approval
 * - NO collection enablement
 * - API bulk requests remain paused
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v538-fr-official-download-discovery.json';

const OUTPUT =
  'scripts/data/v5-compliance/v539-fr-download-verification.json';

const data =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const DATASET_ID =
  '605344579a7d7';

/*
 * Prefer the actual download handler over the panel renderer.
 */
const candidates =
  data.direct_format_candidates ?? [];

const candidate =
  candidates.find(row =>
    row.format === 'JSON' &&
    row.url.includes('ajax.tpl_lodDataDownload.php')
  ) ??
  candidates.find(row =>
    row.format === 'CSV' &&
    row.url.includes('ajax.tpl_lodDataDownload.php')
  ) ??
  null;

if (!candidate) {
  throw new Error(
    'No exact Onisep download-handler candidate found in V5.38'
  );
}

console.log('');
console.log('======================================');
console.log(' V5.39 FR DOWNLOAD VERIFICATION');
console.log('======================================');

console.log(`Dataset: ${DATASET_ID}`);
console.log(`Format:  ${candidate.format}`);
console.log(`URL:     ${candidate.url}`);

const controller =
  new AbortController();

const timeout =
  setTimeout(
    () => controller.abort(),
    30000
  );

let response;

try {
  response =
    await fetch(
      candidate.url,
      {
        redirect: 'follow',

        signal:
          controller.signal,

        headers: {
          'User-Agent':
            'UniMatch-Onisep-download-verification/1.0',

          Accept:
            candidate.format === 'JSON'
              ? 'application/json,text/plain,*/*;q=0.5'
              : '*/*',
        },
      }
    );
} finally {
  clearTimeout(timeout);
}

const contentType =
  response.headers.get('content-type') ?? '';

const contentLength =
  response.headers.get('content-length');

const disposition =
  response.headers.get('content-disposition') ?? '';

/*
 * Bound what we retain in memory for verification.
 *
 * We intentionally inspect only the first chunk(s), then cancel
 * the reader. This is NOT the collection step.
 */
const reader =
  response.body?.getReader();

let inspected =
  Buffer.alloc(0);

const MAX_INSPECT =
  256 * 1024;

if (reader) {
  while (
    inspected.length < MAX_INSPECT
  ) {
    const {
      done,
      value,
    } =
      await reader.read();

    if (done) {
      break;
    }

    if (value) {
      const remaining =
        MAX_INSPECT -
        inspected.length;

      inspected =
        Buffer.concat([
          inspected,
          Buffer.from(value).subarray(
            0,
            remaining
          ),
        ]);
    }

    if (
      inspected.length >=
      MAX_INSPECT
    ) {
      break;
    }
  }

  try {
    await reader.cancel();
  } catch {
    // Verification already complete.
  }
}

const text =
  inspected.toString('utf8');

const lower =
  text.toLowerCase();

const signals = [];

for (
  const signal of [
    'action_de_formation_af_identifiant_onisep',
    'formation_for_libelle',
    'lieu_denseignement_ens_libelle',
    'for_niveau_de_sortie',
    'identifiant_onisep',
    'formation',
  ]
) {
  if (
    lower.includes(
      signal.toLowerCase()
    )
  ) {
    signals.push(signal);
  }
}

let jsonParsed =
  false;

let jsonShape =
  null;

if (
  candidate.format === 'JSON'
) {
  try {
    const parsed =
      JSON.parse(text);

    jsonParsed =
      true;

    jsonShape = {
      array:
        Array.isArray(parsed),

      keys:
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed)
          ? Object.keys(parsed).slice(0, 30)
          : [],

      length:
        Array.isArray(parsed)
          ? parsed.length
          : null,
    };
  } catch {
    /*
     * Expected if our bounded inspection stopped before
     * the complete JSON document arrived.
     *
     * Content signals can still verify the resource.
     */
  }
}

const machineReadable =
  /application\/json|text\/csv|application\/csv|application\/xml|text\/xml|spreadsheet|octet-stream/i
    .test(contentType) ||
  /attachment/i
    .test(disposition);

const exactDatasetSignal =
  signals.length > 0;

const verified =
  response.ok &&
  machineReadable &&
  exactDatasetSignal;

console.log('');
console.log('=== HTTP ===');

console.log(
  `Status:              ${response.status}`
);

console.log(
  `Final URL:           ${response.url}`
);

console.log(
  `Content-Type:        ${contentType || '?'}`
);

console.log(
  `Content-Length:      ${contentLength ?? '?'}`
);

console.log(
  `Content-Disposition: ${disposition || '?'}`
);

console.log(
  `Bytes inspected:     ${inspected.length}`
);

console.log('');
console.log('=== PAYLOAD ===');

console.log(
  `Machine-readable: ${machineReadable}`
);

console.log(
  `JSON parsed:      ${jsonParsed}`
);

console.log(
  `Onisep signals:   ${signals.length}`
);

for (
  const signal of signals
) {
  console.log(
    `  • ${signal}`
  );
}

console.log('');
console.log('=== SAFE PREVIEW ===');

console.log(
  text
    .slice(0, 1500)
    .replace(/\s+/g, ' ')
);

const report = {
  version:
    'V5.39',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'FR',

  country:
    'France',

  dataset_id:
    DATASET_ID,

  candidate,

  http: {
    ok:
      response.ok,

    status:
      response.status,

    final_url:
      response.url,

    content_type:
      contentType,

    content_length:
      contentLength,

    content_disposition:
      disposition,
  },

  bytes_inspected:
    inspected.length,

  machine_readable:
    machineReadable,

  json_parsed:
    jsonParsed,

  json_shape:
    jsonShape,

  programme_signals:
    signals,

  exact_dataset_signal:
    exactDatasetSignal,

  download_endpoint_verified:
    verified,

  /*
   * HARD LOCK.
   *
   * Verification does NOT constitute approval.
   */
  download_human_approved:
    false,

  download_collection_enabled:
    false,

  programme_collection_performed:
    false,

  next_status:
    verified
      ? 'READY_FOR_EXPLICIT_DOWNLOAD_APPROVAL'
      : 'DOWNLOAD_ENDPOINT_REVIEW_REQUIRED',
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
console.log('======================================');
console.log(' V5.39 RESULT');
console.log('======================================');

console.log(
  `Endpoint verified: ${verified}`
);

console.log(
  `Next status:       ${report.next_status}`
);

console.log(
  'Human approved:    false'
);

console.log(
  'Collection enabled:false'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 ONE BOUNDED REQUEST ONLY'
);

console.log(
  '🔒 NO CATALOGUE FILE CREATED'
);

console.log(
  '🔒 NO AUTOMATIC APPROVAL'
);

console.log(
  '🔒 NO COLLECTION ENABLEMENT'
);

console.log(
  '🔒 FR API BULK REQUESTS REMAIN PAUSED'
);

console.log(
  '🔒 PL/IT/NL FROZEN'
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
