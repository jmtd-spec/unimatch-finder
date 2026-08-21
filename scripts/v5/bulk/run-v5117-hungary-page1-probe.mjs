import fs from 'node:fs';

const PAGE =
  'https://www.felvi.hu/felveteli/szakkereso_a';

const OUTPUT =
  'scripts/data/v5-discovery/v5117-hungary-page1-probe.json';

/*
 * V5.117 SAFETY CONTRACT
 *
 * Exactly ONE search request is allowed.
 * pageNumber is fixed to 1.
 * No pagination.
 * No programme collection.
 * No Supabase writes.
 *
 * We first retrieve the public search page only to recover the
 * currently deployed keresesUrl instead of hard-coding/guessing it.
 */

console.log('');
console.log('======================================');
console.log(' V5.117 HUNGARY PAGE-1 PROBE');
console.log('======================================');

console.log('');
console.log('=== STEP 1: LOAD PUBLIC SEARCH PAGE ===');

const pageResponse = await fetch(PAGE, {
  redirect: 'follow',
  headers: {
    'User-Agent': 'UniMatch-V5.117/1.0',
    Accept: 'text/html,application/xhtml+xml'
  }
});

const html = await pageResponse.text();

console.log(`HTTP:  ${pageResponse.status}`);
console.log(`Final: ${pageResponse.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!pageResponse.ok) {
  throw new Error(
    `Felvi search page HTTP ${pageResponse.status}`
  );
}

/*
 * Extract keresesUrl from the page configuration.
 *
 * We deliberately accept a few syntactic forms because the HTML may
 * serialize JS configuration with quoted or unquoted property names.
 */
const patterns = [
  /["']keresesUrl["']\s*:\s*["']([^"']+)["']/i,
  /\bkeresesUrl\s*:\s*["']([^"']+)["']/i,
  /["']keresesUrl["']\s*=\s*["']([^"']+)["']/i,
  /\bkeresesUrl\s*=\s*["']([^"']+)["']/i
];

let rawKeresesUrl = null;

for (const pattern of patterns) {
  const match = html.match(pattern);

  if (match?.[1]) {
    rawKeresesUrl = match[1];
    break;
  }
}

if (!rawKeresesUrl) {
  console.log('');
  console.log('❌ keresesUrl not found.');
  console.log('No search API request was made.');

  const report = {
    version: 'V5.117',
    generated_at: new Date().toISOString(),
    countryCode: 'HU',
    country: 'Hungary',
    page_url: PAGE,
    page_http_status: pageResponse.status,
    kereses_url_found: false,
    api_request_count: 0,
    api_called: false,
    programme_collection: false,
    pagination: false,
    status: 'KERES_URL_NOT_FOUND'
  };

  fs.writeFileSync(
    OUTPUT,
    JSON.stringify(report, null, 2) + '\n'
  );

  console.log(`Created: ${OUTPUT}`);

  process.exit(0);
}

const searchUrl =
  new URL(rawKeresesUrl, pageResponse.url).href;

console.log('');
console.log('=== SEARCH ENDPOINT ===');
console.log(`Raw:      ${rawKeresesUrl}`);
console.log(`Resolved: ${searchUrl}`);

/*
 * Exact model recovered from the Szakkereso bundle.
 *
 * pageNumber MUST remain 1 in this probe.
 */
const searchModel = {
  kepzesiSzintek: [],
  szakNev: null,
  intezmenyId: null,
  karId: null,
  munkarendek: [],
  finanszirozasok: [],
  telephelyek: [],
  nyelvek: [],
  kepzesiTeruletek: [],
  erettsegiKovetelmenyek: [],
  pageNumber: 1
};

if (searchModel.pageNumber !== 1) {
  throw new Error(
    'Safety invariant violated: pageNumber must equal 1'
  );
}

console.log('');
console.log('=== REQUEST MODEL ===');
console.log(
  JSON.stringify(searchModel, null, 2)
);

console.log('');
console.log('=== ONE OFFICIAL POST ===');

/*
 * This is the ONLY search API request in V5.117.
 *
 * Protocol established in V5.116B:
 *
 *   POST
 *   Content-Type: application/json
 *   body: JSON.stringify(model)
 */
const apiResponse = await fetch(searchUrl, {
  method: 'POST',
  redirect: 'follow',
  headers: {
    'User-Agent': 'UniMatch-V5.117/1.0',
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Referer: pageResponse.url
  },
  body: JSON.stringify(searchModel)
});

const bodyText = await apiResponse.text();

console.log(`HTTP:  ${apiResponse.status}`);
console.log(`Final: ${apiResponse.url}`);
console.log(
  `Type:  ${apiResponse.headers.get('content-type') ?? '?'}`
);
console.log(`Bytes: ${Buffer.byteLength(bodyText)}`);

/*
 * Parse only for structural inspection.
 * Do NOT iterate pages.
 * Do NOT transform this into programme records.
 */
let parsed = null;
let parseError = null;

try {
  parsed = JSON.parse(bodyText);
} catch (error) {
  parseError =
    error instanceof Error
      ? error.message
      : String(error);
}

function typeOf(value) {
  if (Array.isArray(value)) return 'array';
  if (value === null) return 'null';
  return typeof value;
}

function keysOf(value) {
  return value &&
    typeof value === 'object' &&
    !Array.isArray(value)
    ? Object.keys(value)
    : [];
}

function summarize(value, depth = 0) {
  if (depth > 3) {
    return {
      type: typeOf(value)
    };
  }

  if (Array.isArray(value)) {
    return {
      type: 'array',
      length: value.length,
      first_item:
        value.length
          ? summarize(value[0], depth + 1)
          : null
    };
  }

  if (
    value !== null &&
    typeof value === 'object'
  ) {
    const keys = Object.keys(value);

    const children = {};

    for (const key of keys.slice(0, 30)) {
      children[key] =
        summarize(value[key], depth + 1);
    }

    return {
      type: 'object',
      keys,
      children
    };
  }

  return {
    type: typeOf(value),
    sample:
      typeof value === 'string'
        ? value.slice(0, 300)
        : value
  };
}

console.log('');
console.log('=== RESPONSE INSPECTION ===');

if (parseError) {
  console.log(`JSON parse: FAILED`);
  console.log(`Reason: ${parseError}`);

  console.log('');
  console.log('=== BODY PREFIX ===');
  console.log(bodyText.slice(0, 3000));
} else {
  console.log('JSON parse: OK');
  console.log(`Root type: ${typeOf(parsed)}`);
  console.log(
    `Root keys: ${keysOf(parsed).join(', ') || 'NONE'}`
  );

  if (
    parsed &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed)
  ) {
    console.log(
      `Envelope code: ${
        Object.prototype.hasOwnProperty.call(parsed, 'code')
          ? JSON.stringify(parsed.code)
          : 'ABSENT'
      }`
    );

    console.log(
      `Data type: ${
        Object.prototype.hasOwnProperty.call(parsed, 'data')
          ? typeOf(parsed.data)
          : 'ABSENT'
      }`
    );

    if (
      Object.prototype.hasOwnProperty.call(parsed, 'data')
    ) {
      console.log(
        `Data keys: ${
          keysOf(parsed.data).join(', ') || 'NONE'
        }`
      );
    }
  }

  console.log('');
  console.log('=== STRUCTURE SUMMARY ===');

  console.log(
    JSON.stringify(
      summarize(parsed),
      null,
      2
    ).slice(0, 20000)
  );
}

/*
 * Store enough evidence to design V5.118, but this is still
 * explicitly NOT a programme collection artifact.
 */
const report = {
  version: 'V5.117',
  generated_at: new Date().toISOString(),

  countryCode: 'HU',
  country: 'Hungary',

  source:
    'Felvi Szakkereso official search endpoint',

  page_url: PAGE,
  page_http_status: pageResponse.status,

  kereses_url_found: true,
  kereses_url_raw: rawKeresesUrl,
  kereses_url_resolved: searchUrl,

  request: {
    method: 'POST',
    content_type: 'application/json',
    page_number: 1,
    model: searchModel
  },

  response: {
    http_status: apiResponse.status,
    final_url: apiResponse.url,
    content_type:
      apiResponse.headers.get('content-type'),
    bytes: Buffer.byteLength(bodyText),

    json_parse_ok: !parseError,
    json_parse_error: parseError,

    root_type:
      parsed === null && parseError
        ? null
        : typeOf(parsed),

    root_keys:
      parsed === null && parseError
        ? []
        : keysOf(parsed),

    structure:
      parsed === null && parseError
        ? null
        : summarize(parsed),

    /*
     * Keep only a bounded raw sample for diagnostics.
     * We are not using this probe as the programme dataset.
     */
    raw_prefix:
      bodyText.slice(0, 12000)
  },

  api_request_count: 1,
  api_called: true,

  page_number: 1,
  pagination: false,
  programme_collection: false,

  status:
    apiResponse.ok && !parseError
      ? 'PAGE1_RESPONSE_INSPECTED'
      : apiResponse.ok
        ? 'PAGE1_NON_JSON_RESPONSE'
        : 'PAGE1_HTTP_ERROR'
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.117 RESULT');
console.log('======================================');
console.log(`API requests:        1`);
console.log(`Page number:         1`);
console.log(`HTTP:                ${apiResponse.status}`);
console.log(`JSON parse:          ${parseError ? 'FAILED' : 'OK'}`);
console.log(`Pagination:          false`);
console.log(`Programme collection:false`);
console.log(`Status:              ${report.status}`);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 EXACTLY ONE SEARCH API REQUEST');
console.log('🔒 PAGE 1 ONLY');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
