import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const TARGET_CODE =
  '6213PX003';

const EXPECTED_KEY =
  '42480';

const OUTPUT =
  'scripts/data/v5-discovery/v5141b-lithuania-national-code-search-exact.json';

const RESULTSCBP_ID =
  'ctl00$ctl38$g_c64983b8_b3e4_4b8d_bceb_5f7c411b40e5$ctl04$ResultsCPB';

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
console.log(' V5.141B LITHUANIA EXACT CODE SEARCH');
console.log('======================================');

console.log('');
console.log('=== TARGET ===');
console.log(`National code: ${TARGET_CODE}`);
console.log(`Expected key:  ${EXPECTED_KEY}`);
console.log(`Callback ID:   ${RESULTSCBP_ID}`);

/*
 * STEP 1 — listing state.
 */
const pageResponse =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.141B/1.0',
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
 * Session cookies.
 */
let setCookies = [];

if (
  typeof pageResponse.headers.getSetCookie === 'function'
) {
  setCookies =
    pageResponse.headers.getSetCookie();
} else {
  const value =
    pageResponse.headers.get('set-cookie');

  if (value) {
    setCookies = [value];
  }
}

const cookieHeader =
  setCookies
    .map(
      x => x.split(';', 1)[0]
    )
    .filter(Boolean)
    .join('; ');

console.log('');
console.log('=== SESSION ===');

console.log(
  `Cookies:       ${setCookies.length}`
);

console.log(
  `Cookie replay: ${Boolean(cookieHeader)}`
);

/*
 * Preserve all hidden form state.
 */
const hiddenFields = [];

for (
  const m of html.matchAll(
    /<input\b[^>]*type=["']hidden["'][^>]*>/gi
  )
) {
  const tag =
    m[0];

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
console.log('=== FORM STATE ===');

console.log(
  `Hidden fields: ${hiddenFields.length}`
);

/*
 * Exact national-code input.
 */
const codeInputTag =
  [
    ...html.matchAll(
      /<input\b[^>]*>/gi
    )
  ]
    .map(x => x[0])
    .find(
      tag =>
        attr(tag, 'id') ===
          'ProgramosValstybiniuKoduIstorija_F'
    );

if (!codeInputTag) {
  throw new Error(
    'National-code input not found'
  );
}

const nationalCodeName =
  decode(
    attr(
      codeInputTag,
      'name'
    ) ?? ''
  );

console.log('');
console.log('=== NATIONAL CODE FIELD ===');

console.log(
  `Name: ${nationalCodeName}`
);

if (!nationalCodeName) {
  throw new Error(
    'National-code NAME missing'
  );
}

/*
 * Verify exact ResultsCBP exists in page callback wiring.
 */
const callbackIdEscaped =
  RESULTSCBP_ID
    .replace(
      /[.*+?^${}()|[\]\\]/g,
      '\\$&'
    );

const callbackPresent =
  new RegExp(
    callbackIdEscaped
  ).test(html);

console.log('');
console.log('=== CALLBACK VERIFICATION ===');

console.log(
  `ResultsCPB ID present: ${callbackPresent}`
);

if (!callbackPresent) {
  throw new Error(
    'Exact ResultsCPB server ID not present in current page'
  );
}

/*
 * Prepare form body.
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
 * Exact filter input.
 */
body.set(
  nationalCodeName,
  TARGET_CODE
);

/*
 * Search callback from official button:
 * ResultsCBP.PerformCallback('search')
 */
body.set(
  '__CALLBACKID',
  RESULTSCBP_ID
);

body.set(
  '__CALLBACKPARAM',
  'search'
);

console.log('');
console.log('=== STEP 2: ONE SEARCH CALLBACK ===');

console.log(
  `Callback ID:    ${RESULTSCBP_ID}`
);

console.log(
  `Callback param: search`
);

console.log(
  `Filter value:   ${TARGET_CODE}`
);

const headers = {
  'User-Agent':
    'UniMatch-V5.141B/1.0',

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

const searchResponse =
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

const responseText =
  await searchResponse.text();

console.log('');
console.log('=== SEARCH RESPONSE ===');

console.log(
  `HTTP:  ${searchResponse.status}`
);

console.log(
  `Final: ${searchResponse.url}`
);

console.log(
  `Type:  ${
    searchResponse.headers.get(
      'content-type'
    ) ?? ''
  }`
);

console.log(
  `Bytes: ${Buffer.byteLength(responseText)}`
);

/*
 * Audit only.
 */
const codes =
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

const uniqueCodes =
  [...new Set(codes)];

const uniqueKeys =
  [...new Set(keys)];

const targetCodePresent =
  uniqueCodes.includes(
    TARGET_CODE
  );

const expectedKeyPresent =
  uniqueKeys.includes(
    EXPECTED_KEY
  );

const exactPair =
  targetCodePresent &&
  expectedKeyPresent;

const callbackError =
  /callbackerror|server error|exception|stack trace/i
    .test(responseText);

console.log('');
console.log('=== RESULT STRUCTURE ===');

console.log(
  `Code occurrences: ${codes.length}`
);

console.log(
  `Unique codes:     ${uniqueCodes.length}`
);

console.log(
  `Key occurrences:  ${keys.length}`
);

console.log(
  `Unique keys:      ${uniqueKeys.length}`
);

console.log('');
console.log('=== TARGET VERIFICATION ===');

console.log(
  `6213PX003 present: ${targetCodePresent}`
);

console.log(
  `key=42480 present: ${expectedKeyPresent}`
);

console.log(
  `Exact pair:        ${exactPair}`
);

console.log('');
console.log('=== SAMPLE ===');

console.log(
  `Codes: ${JSON.stringify(
    uniqueCodes.slice(0, 20)
  )}`
);

console.log(
  `Keys:  ${JSON.stringify(
    uniqueKeys.slice(0, 20)
  )}`
);

console.log('');
console.log('=== RESPONSE PREVIEW ===');

console.log(
  responseText
    .slice(0, 1000)
    .replace(/\s+/g, ' ')
);

let status;

if (
  searchResponse.status === 403
) {
  status =
    'RESULTSCBP_SEARCH_FORBIDDEN';
} else if (
  searchResponse.ok &&
  !callbackError &&
  exactPair
) {
  status =
    'EXACT_NATIONAL_CODE_SEARCH_VERIFIED';
} else if (
  searchResponse.ok &&
  !callbackError &&
  targetCodePresent
) {
  status =
    'NATIONAL_CODE_SEARCH_WORKS_KEY_NEEDS_REVIEW';
} else if (
  searchResponse.ok &&
  !callbackError
) {
  status =
    'RESULTSCBP_SEARCH_ACCEPTED_NEEDS_REVIEW';
} else {
  status =
    'RESULTSCBP_SEARCH_FAILED';
}

const report = {
  version:
    'V5.141B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  targetCode:
    TARGET_CODE,

  expectedKey:
    EXPECTED_KEY,

  callbackId:
    RESULTSCBP_ID,

  nationalCodeField:
    nationalCodeName,

  requests: {
    listing:
      1,

    searchCallback:
      1,

    total:
      2
  },

  response: {
    http:
      searchResponse.status,

    bytes:
      Buffer.byteLength(
        responseText
      ),

    callbackError,

    codeOccurrences:
      codes.length,

    uniqueCodes:
      uniqueCodes.length,

    keyOccurrences:
      keys.length,

    uniqueKeys:
      uniqueKeys.length,

    targetCodePresent,

    expectedKeyPresent,

    exactPair,

    sampleCodes:
      uniqueCodes.slice(0, 20),

    sampleKeys:
      uniqueKeys.slice(0, 20)
  },

  responseBodySaved:
    false,

  pagination:
    false,

  detailRequests:
    0,

  providerRequests:
    0,

  programmeCollection:
    false,

  normalization:
    false,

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
console.log(' V5.141B RESULT');
console.log('======================================');

console.log(
  `HTTP:          ${searchResponse.status}`
);

console.log(
  `Target code:   ${targetCodePresent}`
);

console.log(
  `Expected key:  ${expectedKeyPresent}`
);

console.log(
  `Unique codes:  ${uniqueCodes.length}`
);

console.log(
  `Unique keys:   ${uniqueKeys.length}`
);

console.log(
  `Status:        ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE LISTING GET');
console.log('🔒 ONE RESULTSCBP SEARCH CALLBACK');
console.log('🔒 TARGET 6213PX003 ONLY');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO SECOND SEARCH');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 NO PROVIDER REQUESTS');
console.log('🔒 RESPONSE BODY NOT SAVED');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
