import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const OUTPUT =
  'scripts/data/v5-discovery/v5135-lithuania-all-callback-probe.json';

const CALLBACK_ID =
  'ctl00$ctl38$g_c64983b8_b3e4_4b8d_bceb_5f7c411b40e5$ctl04$ResultsCPB$SearchResult';

console.log('');
console.log('======================================');
console.log(' V5.135 LITHUANIA ALL CALLBACK PROBE');
console.log('======================================');

/*
 * STEP 1
 * One official listing GET to recover the current ASP.NET /
 * DevExpress callback state.
 */
const pageResponse = await fetch(PAGE, {
  redirect: 'follow',
  headers: {
    'User-Agent': 'UniMatch-V5.135/1.0',
    Accept: 'text/html,application/xhtml+xml'
  }
});

const html = await pageResponse.text();

console.log('');
console.log('=== STEP 1: LISTING STATE ===');
console.log(`HTTP:  ${pageResponse.status}`);
console.log(`Final: ${pageResponse.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!pageResponse.ok) {
  throw new Error(
    `AIKOS listing HTTP ${pageResponse.status}`
  );
}

function decodeEntities(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x2F;/gi, '/')
    .replace(/&#47;/gi, '/');
}

function hiddenValue(id) {
  const escaped =
    id.replace(
      /[.*+?^${}()|[\]\\]/g,
      '\\$&'
    );

  const re = new RegExp(
    `<input\\b[^>]*\\bid=["']${escaped}["'][^>]*>`,
    'i'
  );

  const tag =
    html.match(re)?.[0];

  if (!tag) {
    return null;
  }

  const value =
    tag.match(
      /\bvalue=["']([^"']*)["']/i
    )?.[1] ?? '';

  return decodeEntities(value);
}

const viewState =
  hiddenValue('__VIEWSTATE');

const viewStateGenerator =
  hiddenValue('__VIEWSTATEGENERATOR');

const eventValidation =
  hiddenValue('__EVENTVALIDATION');

const callbackState =
  hiddenValue('SearchResult_CallbackState');

const dxSelInput =
  hiddenValue('SearchResult_DXSelInput') ?? '';

const dxKvInput =
  hiddenValue('SearchResult_DXKVInput') ?? '[]';

console.log('');
console.log('=== RECOVERED STATE ===');

console.log(
  `VIEWSTATE:       ${viewState?.length ?? 0}`
);

console.log(
  `VIEWSTATEGEN:    ${viewStateGenerator?.length ?? 0}`
);

console.log(
  `EVENTVALIDATION: ${eventValidation?.length ?? 0}`
);

console.log(
  `CallbackState:   ${callbackState?.length ?? 0}`
);

console.log(
  `DXSelInput:      ${dxSelInput.length}`
);

console.log(
  `DXKVInput:       ${dxKvInput.length}`
);

if (!callbackState) {
  throw new Error(
    'SearchResult_CallbackState not found'
  );
}

/*
 * ASP.NET WebForm_DoCallback sends:
 *
 * __CALLBACKID
 * __CALLBACKPARAM
 *
 * plus the current form state.
 *
 * DevExpress callback argument:
 * ChangePageSize|-1
 */
const body =
  new URLSearchParams();

body.set(
  '__CALLBACKID',
  CALLBACK_ID
);

body.set(
  '__CALLBACKPARAM',
  'ChangePageSize|-1'
);

if (viewState !== null) {
  body.set(
    '__VIEWSTATE',
    viewState
  );
}

if (viewStateGenerator !== null) {
  body.set(
    '__VIEWSTATEGENERATOR',
    viewStateGenerator
  );
}

if (eventValidation !== null) {
  body.set(
    '__EVENTVALIDATION',
    eventValidation
  );
}

body.set(
  `${CALLBACK_ID}$DXSelInput`,
  dxSelInput
);

body.set(
  `${CALLBACK_ID}$DXKVInput`,
  dxKvInput
);

body.set(
  `${CALLBACK_ID}$CallbackState`,
  callbackState
);

/*
 * Preserve the result-panel state visible in V5.134.
 */
body.set(
  'ctl00$ctl38$g_c64983b8_b3e4_4b8d_bceb_5f7c411b40e5$ctl04$ResultsCPB$FilterParameters',
  '{}'
);

body.set(
  'ctl00$ctl38$g_c64983b8_b3e4_4b8d_bceb_5f7c411b40e5$ctl04$ResultsCPB$FilterExecuted',
  'false'
);

body.set(
  'asw_sev',
  '1'
);

console.log('');
console.log('=== STEP 2: ONE CALLBACK ===');

console.log(
  'Argument: ChangePageSize|-1'
);

const callbackResponse =
  await fetch(PAGE, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.135/1.0',

      Accept:
        '*/*',

      'Content-Type':
        'application/x-www-form-urlencoded; charset=UTF-8',

      Referer:
        PAGE,

      'X-Requested-With':
        'XMLHttpRequest'
    },
    body
  });

const responseText =
  await callbackResponse.text();

console.log(
  `HTTP:  ${callbackResponse.status}`
);

console.log(
  `Final: ${callbackResponse.url}`
);

console.log(
  `Type:  ${callbackResponse.headers.get('content-type') ?? ''}`
);

console.log(
  `Bytes: ${Buffer.byteLength(responseText)}`
);

/*
 * Do NOT persist response body.
 * Inspect structure only.
 */

const nationalCodes =
  [
    ...responseText.matchAll(
      /\b\d{4}[A-Z]{2}\d{3}\b/g
    )
  ].map(
    m => m[0]
  );

const keys =
  [
    ...responseText.matchAll(
      /ObjectFormResult\.aspx\?[^"'<>]*?\bkey=(\d+)/gi
    )
  ].map(
    m => m[1]
  );

const detailLinks =
  [
    ...responseText.matchAll(
      /(?:https?:\/\/www\.aikos\.smm\.lt)?\/en\/StudyProgramm\/Study-Programmes\/_layouts\/15\/Asw\.Aikos\.RegisterSearch\/ObjectFormResult\.aspx\?[^"'<>]+/gi
    )
  ].map(
    m => decodeEntities(m[0])
  );

const dataRows =
  [
    ...responseText.matchAll(
      /SearchResult_DXDataRow\d+/g
    )
  ].map(
    m => m[0]
  );

const uniqueCodes =
  new Set(nationalCodes);

const uniqueKeys =
  new Set(keys);

const uniqueDetailLinks =
  new Set(detailLinks);

const uniqueDataRows =
  new Set(dataRows);

const pageSizeSignals = [
  ...responseText.matchAll(
    /pageRowSize\s*=\s*(-?\d+)/gi
  )
].map(
  m => Number(m[1])
);

const pageCountSignals = [
  ...responseText.matchAll(
    /pageCount\s*=\s*(\d+)/gi
  )
].map(
  m => Number(m[1])
);

const pageRowCountSignals = [
  ...responseText.matchAll(
    /pageRowCount\s*=\s*(\d+)/gi
  )
].map(
  m => Number(m[1])
);

const totalSignals = [
  ...responseText.matchAll(
    /Total:\s*(\d+)/gi
  )
].map(
  m => Number(m[1])
);

const callbackError =
  /callbackerror|server error|exception|stack trace/i
    .test(responseText);

const looksLikeAll =
  uniqueDataRows.size >= 1400 ||
  keys.length >= 1400 ||
  nationalCodes.length >= 1400;

console.log('');
console.log('=== CALLBACK STRUCTURE ===');

console.log(
  `Data row IDs:       ${uniqueDataRows.size}`
);

console.log(
  `Code occurrences:   ${nationalCodes.length}`
);

console.log(
  `Unique codes:       ${uniqueCodes.size}`
);

console.log(
  `Key occurrences:    ${keys.length}`
);

console.log(
  `Unique keys:        ${uniqueKeys.size}`
);

console.log(
  `Detail links:       ${detailLinks.length}`
);

console.log(
  `Unique detail links:${uniqueDetailLinks.size}`
);

console.log('');
console.log('=== GRID SIGNALS ===');

console.log(
  `pageRowSize:     ${JSON.stringify(pageSizeSignals)}`
);

console.log(
  `pageRowCount:    ${JSON.stringify(pageRowCountSignals)}`
);

console.log(
  `pageCount:       ${JSON.stringify(pageCountSignals)}`
);

console.log(
  `Total:           ${JSON.stringify(totalSignals)}`
);

console.log(
  `Callback error:  ${callbackError}`
);

console.log(
  `Looks like All:  ${looksLikeAll}`
);

/*
 * Only tiny samples go into audit JSON.
 * No bulk programme data is persisted.
 */
const report = {
  version:
    'V5.135',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS Study Programmes',

  page:
    PAGE,

  requests: {
    listingGet: 1,
    callbackPost: 1,
    total: 2
  },

  callback: {
    id:
      CALLBACK_ID,

    argument:
      'ChangePageSize|-1'
  },

  listing: {
    httpStatus:
      pageResponse.status,

    bytes:
      Buffer.byteLength(html),

    callbackStatePresent:
      Boolean(callbackState)
  },

  response: {
    httpStatus:
      callbackResponse.status,

    contentType:
      callbackResponse.headers.get(
        'content-type'
      ),

    bytes:
      Buffer.byteLength(responseText),

    callbackError,

    dataRowIds:
      uniqueDataRows.size,

    codeOccurrences:
      nationalCodes.length,

    uniqueCodes:
      uniqueCodes.size,

    keyOccurrences:
      keys.length,

    uniqueKeys:
      uniqueKeys.size,

    detailLinks:
      detailLinks.length,

    uniqueDetailLinks:
      uniqueDetailLinks.size,

    pageSizeSignals,
    pageRowCountSignals,
    pageCountSignals,
    totalSignals,

    looksLikeAll,

    sampleCodes:
      [...uniqueCodes].slice(0, 10),

    sampleKeys:
      [...uniqueKeys].slice(0, 10)
  },

  responseBodySaved:
    false,

  programmeCollection:
    false,

  paginationFollowed:
    false,

  status:
    callbackResponse.ok &&
    !callbackError &&
    looksLikeAll
      ? 'ALL_CALLBACK_VERIFIED'
      : callbackResponse.ok &&
        !callbackError
        ? 'CALLBACK_WORKS_NEEDS_REVIEW'
        : 'CALLBACK_FAILED'
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.135 RESULT');
console.log('======================================');

console.log(
  `HTTP:             ${callbackResponse.status}`
);

console.log(
  `Data rows:        ${uniqueDataRows.size}`
);

console.log(
  `Unique codes:     ${uniqueCodes.size}`
);

console.log(
  `Unique keys:      ${uniqueKeys.size}`
);

console.log(
  `Looks like All:   ${looksLikeAll}`
);

console.log(
  `Status:           ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE LISTING GET');
console.log('🔒 ONE CALLBACK POST');
console.log('🔒 ChangePageSize|-1 ONLY');
console.log('🔒 RESPONSE BODY NOT SAVED');
console.log('🔒 NO LISTING PAGINATION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 NO PROVIDER REQUESTS');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
