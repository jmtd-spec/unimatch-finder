import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const OUTPUT =
  'scripts/data/v5-discovery/v5135b-lithuania-cookie-callback-probe.json';

const CALLBACK_ID =
  'ctl00$ctl38$g_c64983b8_b3e4_4b8d_bceb_5f7c411b40e5$ctl04$ResultsCPB$SearchResult';

function decode(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x2f;/gi, '/')
    .replace(/&#47;/gi, '/');
}

function attr(tag, name) {
  return (
    tag.match(
      new RegExp(
        `\\b${name}\\s*=\\s*(["'])([\\s\\S]*?)\\1`,
        'i'
      )
    )?.[2] ?? null
  );
}

console.log('');
console.log('======================================');
console.log(' V5.135B LITHUANIA COOKIE CALLBACK');
console.log('======================================');

/*
 * STEP 1 — exactly one listing GET.
 */
const pageResponse =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.135B/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const html =
  await pageResponse.text();

console.log('');
console.log('=== STEP 1: LISTING ===');
console.log(`HTTP:  ${pageResponse.status}`);
console.log(`Final: ${pageResponse.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!pageResponse.ok) {
  throw new Error(
    `Listing HTTP ${pageResponse.status}`
  );
}

/*
 * Capture cookies from GET.
 *
 * Node 20+/24 Headers normally exposes getSetCookie().
 */
let setCookies = [];

if (
  typeof pageResponse.headers.getSetCookie === 'function'
) {
  setCookies =
    pageResponse.headers.getSetCookie();
} else {
  const fallback =
    pageResponse.headers.get('set-cookie');

  if (fallback) {
    setCookies = [fallback];
  }
}

const cookieHeader =
  setCookies
    .map(
      value =>
        value.split(';', 1)[0]
    )
    .filter(Boolean)
    .join('; ');

console.log('');
console.log('=== SESSION ===');
console.log(
  `Set-Cookie headers: ${setCookies.length}`
);
console.log(
  `Cookie replay:      ${cookieHeader ? 'YES' : 'NONE'}`
);

/*
 * Preserve ALL hidden fields rather than hand-picking
 * only WebForms/DevExpress fields.
 */
const hiddenFields = [];

for (
  const match
  of html.matchAll(
    /<input\b[^>]*type=["']hidden["'][^>]*>/gi
  )
) {
  const tag =
    match[0];

  const name =
    attr(tag, 'name');

  if (!name) {
    continue;
  }

  hiddenFields.push({
    name:
      decode(name),

    value:
      decode(
        attr(tag, 'value') ?? ''
      )
  });
}

console.log('');
console.log('=== HIDDEN FORM STATE ===');
console.log(
  `Hidden fields: ${hiddenFields.length}`
);

const callbackStateField =
  hiddenFields.find(
    item =>
      item.name ===
      `${CALLBACK_ID}$CallbackState`
  );

console.log(
  `CallbackState: ${
    callbackStateField?.value.length ?? 0
  }`
);

if (!callbackStateField) {
  throw new Error(
    'CallbackState missing'
  );
}

/*
 * Construct browser-like WebForm_DoCallback POST.
 */
const body =
  new URLSearchParams();

for (
  const field
  of hiddenFields
) {
  body.set(
    field.name,
    field.value
  );
}

/*
 * Callback parameters override/add callback-specific state.
 */
body.set(
  '__CALLBACKID',
  CALLBACK_ID
);

body.set(
  '__CALLBACKPARAM',
  'ChangePageSize|-1'
);

console.log('');
console.log('=== STEP 2: ONE CALLBACK ===');
console.log(
  'Argument: ChangePageSize|-1'
);

const headers = {
  'User-Agent':
    'UniMatch-V5.135B/1.0',

  Accept:
    '*/*',

  'Content-Type':
    'application/x-www-form-urlencoded; charset=UTF-8',

  Origin:
    'https://www.aikos.smm.lt',

  Referer:
    PAGE,

  'X-Requested-With':
    'XMLHttpRequest'
};

if (cookieHeader) {
  headers.Cookie =
    cookieHeader;
}

const callbackResponse =
  await fetch(
    PAGE,
    {
      method:
        'POST',

      redirect:
        'follow',

      headers,

      body
    }
  );

const text =
  await callbackResponse.text();

console.log(
  `HTTP:  ${callbackResponse.status}`
);

console.log(
  `Final: ${callbackResponse.url}`
);

console.log(
  `Type:  ${
    callbackResponse.headers.get(
      'content-type'
    ) ?? ''
  }`
);

console.log(
  `Bytes: ${Buffer.byteLength(text)}`
);

/*
 * Response audit only.
 * Do NOT save the body.
 */
const rowIds =
  [
    ...text.matchAll(
      /SearchResult_DXDataRow\d+/g
    )
  ]
    .map(
      m => m[0]
    );

const codes =
  [
    ...text.matchAll(
      /\b\d{4}[A-Z]{2}\d{3}\b/g
    )
  ]
    .map(
      m => m[0]
    );

const keys =
  [
    ...text.matchAll(
      /ObjectFormResult\.aspx\?[^"'<>]*?\bkey=(\d+)/gi
    )
  ]
    .map(
      m => m[1]
    );

const uniqueRows =
  new Set(rowIds);

const uniqueCodes =
  new Set(codes);

const uniqueKeys =
  new Set(keys);

const totalSignals =
  [
    ...text.matchAll(
      /Total:\s*(\d+)/gi
    )
  ]
    .map(
      m => Number(m[1])
    );

const pageSizeSignals =
  [
    ...text.matchAll(
      /pageRowSize\s*=\s*(-?\d+)/gi
    )
  ]
    .map(
      m => Number(m[1])
    );

const pageCountSignals =
  [
    ...text.matchAll(
      /pageCount\s*=\s*(\d+)/gi
    )
  ]
    .map(
      m => Number(m[1])
    );

const callbackError =
  /callbackerror|server error|exception|stack trace/i
    .test(text);

const looksLikeAll =
  uniqueRows.size >= 1400 ||
  keys.length >= 1400 ||
  codes.length >= 1400;

console.log('');
console.log('=== CALLBACK STRUCTURE ===');

console.log(
  `Data rows:        ${uniqueRows.size}`
);

console.log(
  `Code occurrences: ${codes.length}`
);

console.log(
  `Unique codes:     ${uniqueCodes.size}`
);

console.log(
  `Key occurrences:  ${keys.length}`
);

console.log(
  `Unique keys:      ${uniqueKeys.size}`
);

console.log('');
console.log('=== GRID SIGNALS ===');

console.log(
  `Total:        ${JSON.stringify(totalSignals)}`
);

console.log(
  `pageRowSize:  ${JSON.stringify(pageSizeSignals)}`
);

console.log(
  `pageCount:    ${JSON.stringify(pageCountSignals)}`
);

console.log(
  `Callback err: ${callbackError}`
);

console.log(
  `Looks All:    ${looksLikeAll}`
);

/*
 * Tiny preview only on failure, useful for 403 diagnosis.
 */
console.log('');
console.log('=== RESPONSE PREVIEW ===');

console.log(
  text
    .slice(0, 500)
    .replace(/\s+/g, ' ')
);

const status =
  callbackResponse.ok &&
  !callbackError &&
  looksLikeAll
    ? 'ALL_CALLBACK_VERIFIED'
    : callbackResponse.ok &&
      !callbackError
      ? 'CALLBACK_ACCEPTED_NEEDS_REVIEW'
      : callbackResponse.status === 403
        ? 'CALLBACK_SESSION_STILL_REJECTED'
        : 'CALLBACK_FAILED';

const report = {
  version:
    'V5.135B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  requests: {
    listingGet:
      1,

    callbackPost:
      1,

    total:
      2
  },

  session: {
    setCookieHeaders:
      setCookies.length,

    cookieReplayed:
      Boolean(cookieHeader)
  },

  formState: {
    hiddenFields:
      hiddenFields.length,

    callbackStateLength:
      callbackStateField.value.length
  },

  callback: {
    id:
      CALLBACK_ID,

    parameter:
      'ChangePageSize|-1',

    httpStatus:
      callbackResponse.status,

    bytes:
      Buffer.byteLength(text),

    callbackError,

    dataRows:
      uniqueRows.size,

    codeOccurrences:
      codes.length,

    uniqueCodes:
      uniqueCodes.size,

    keyOccurrences:
      keys.length,

    uniqueKeys:
      uniqueKeys.size,

    totalSignals,

    pageSizeSignals,

    pageCountSignals,

    looksLikeAll
  },

  responseBodySaved:
    false,

  pagination:
    false,

  programmeCollection:
    false,

  detailRequests:
    0,

  automaticApproval:
    false,

  status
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
console.log(' V5.135B RESULT');
console.log('======================================');

console.log(
  `Cookies replayed: ${Boolean(cookieHeader)}`
);

console.log(
  `HTTP:             ${callbackResponse.status}`
);

console.log(
  `Data rows:        ${uniqueRows.size}`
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
  `Status:           ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE LISTING GET');
console.log('🔒 ONE CALLBACK POST');
console.log('🔒 SESSION COOKIES REPLAYED');
console.log('🔒 ALL HIDDEN FORM STATE PRESERVED');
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
