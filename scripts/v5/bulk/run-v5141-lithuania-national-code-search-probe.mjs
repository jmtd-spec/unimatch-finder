import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const TARGET_CODE =
  '6213PX003';

const EXPECTED_KEY =
  '42480';

const OUTPUT =
  'scripts/data/v5-discovery/v5141-lithuania-national-code-search-probe.json';

const NATIONAL_CODE_SUFFIX =
  '$ProgramosValstybiniuKoduIstorija_F';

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
console.log(' V5.141 LITHUANIA NATIONAL CODE SEARCH');
console.log('======================================');

console.log('');
console.log('=== TARGET ===');
console.log(`National code: ${TARGET_CODE}`);
console.log(`Expected key:  ${EXPECTED_KEY}`);

/*
 * STEP 1 — one official listing GET.
 */
console.log('');
console.log('=== STEP 1: LISTING STATE ===');

const pageResponse =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.141/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const html =
  await pageResponse.text();

console.log(`HTTP:  ${pageResponse.status}`);
console.log(`Final: ${pageResponse.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!pageResponse.ok) {
  throw new Error(
    `AIKOS listing HTTP ${pageResponse.status}`
  );
}

/*
 * Cookie preservation.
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
 * Preserve every hidden field.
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
 * Find exact national-code input NAME.
 */
const nationalCodeTag =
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

const nationalCodeName =
  nationalCodeTag
    ? decode(
        attr(
          nationalCodeTag,
          'name'
        ) ?? ''
      )
    : null;

console.log('');
console.log('=== NATIONAL CODE FIELD ===');

console.log(
  `Name: ${nationalCodeName ?? 'NONE'}`
);

if (
  !nationalCodeName ||
  !nationalCodeName.endsWith(
    NATIONAL_CODE_SUFFIX
  )
) {
  throw new Error(
    'Exact national-code field not found'
  );
}

/*
 * ResultsCBP client callback wiring.
 *
 * Search for WebForm_DoCallback server target associated
 * specifically with ResultsCBP.
 */
const callbackCandidates =
  new Set();

const callbackContexts = [];

for (
  const m of html.matchAll(
    /ResultsCBP[\s\S]{0,3000}?WebForm_DoCallback\s*\(\s*["']([^"']+)["']/gi
  )
) {
  callbackCandidates.add(
    decode(m[1])
  );

  callbackContexts.push(
    m[0]
  );
}

/*
 * Alternate order:
 * WebForm_DoCallback(...) may appear before variable assignment.
 */
for (
  const m of html.matchAll(
    /WebForm_DoCallback\s*\(\s*["']([^"']+)["'][\s\S]{0,2500}?ResultsCBP/gi
  )
) {
  callbackCandidates.add(
    decode(m[1])
  );

  callbackContexts.push(
    m[0]
  );
}

/*
 * Narrow fallback: callback target containing ResultsCPB.
 */
for (
  const m of html.matchAll(
    /WebForm_DoCallback\s*\(\s*["']([^"']*ResultsCPB[^"']*)["']/gi
  )
) {
  callbackCandidates.add(
    decode(m[1])
  );

  callbackContexts.push(
    m[0]
  );
}

console.log('');
console.log('=== RESULTSCBP SERVER CALLBACK ID ===');

console.log(
  `Candidates: ${callbackCandidates.size}`
);

for (
  const candidate
  of callbackCandidates
) {
  console.log(candidate);
}

/*
 * Critical safety gate.
 */
if (
  callbackCandidates.size !== 1
) {
  const report = {
    version:
      'V5.141',

    countryCode:
      'LT',

    country:
      'Lithuania',

    targetCode:
      TARGET_CODE,

    expectedKey:
      EXPECTED_KEY,

    nationalCodeField:
      nationalCodeName,

    callbackCandidates:
      [...callbackCandidates],

    callbackContexts:
      callbackContexts.slice(0, 10),

    requests: {
      listing:
        1,

      searchCallback:
        0
    },

    searchExecuted:
      false,

    status:
      'RESULTSCBP_CALLBACK_ID_NEEDS_REVIEW'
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
  console.log(' V5.141 STOPPED SAFELY');
  console.log('======================================');

  console.log(
    'Search callback: NOT SENT'
  );

  console.log(
    `Status: ${report.status}`
  );

  console.log('');
  console.log(
    `Created: ${OUTPUT}`
  );

  process.exit(0);
}

const callbackId =
  [...callbackCandidates][0];

console.log(
  `Exact ID: ${callbackId}`
);

/*
 * Build ASP.NET form body.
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
 * Exact user filter.
 */
body.set(
  nationalCodeName,
  TARGET_CODE
);

/*
 * FilterState belongs to FilterCBP.
 * Preserve existing value if available.
 */
const filterStateField =
  [
    ...html.matchAll(
      /<input\b[^>]*>/gi
    )
  ]
    .map(x => x[0])
    .find(
      tag =>
        attr(tag, 'id') ===
          'FilterState'
    );

if (filterStateField) {
  const name =
    decode(
      attr(
        filterStateField,
        'name'
      ) ?? ''
    );

  const value =
    decode(
      attr(
        filterStateField,
        'value'
      ) ?? '0'
    );

  if (name) {
    body.set(
      name,
      value
    );
  }
}

/*
 * ASP.NET callback call.
 *
 * Search button explicitly invokes:
 * ResultsCBP.PerformCallback('search')
 */
body.set(
  '__CALLBACKID',
  callbackId
);

body.set(
  '__CALLBACKPARAM',
  'search'
);

console.log('');
console.log('=== STEP 2: ONE EXACT SEARCH CALLBACK ===');

console.log(
  `Callback ID:    ${callbackId}`
);

console.log(
  `Callback param: search`
);

console.log(
  `${nationalCodeName}=${TARGET_CODE}`
);

const headers = {
  'User-Agent':
    'UniMatch-V5.141/1.0',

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
 * Audit result only.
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

const exactPairSignal =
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
  `Exact pair:        ${exactPairSignal}`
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
    'SEARCH_CALLBACK_FORBIDDEN';
} else if (
  searchResponse.ok &&
  !callbackError &&
  exactPairSignal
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
    'SEARCH_CALLBACK_ACCEPTED_NEEDS_REVIEW';
} else {
  status =
    'SEARCH_CALLBACK_FAILED';
}

const report = {
  version:
    'V5.141',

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

  nationalCodeField:
    nationalCodeName,

  callbackId,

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

    exactPairSignal,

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
console.log(' V5.141 RESULT');
console.log('======================================');

console.log(
  `HTTP:             ${searchResponse.status}`
);

console.log(
  `Target code:      ${targetCodePresent}`
);

console.log(
  `Expected key:     ${expectedKeyPresent}`
);

console.log(
  `Unique codes:     ${uniqueCodes.length}`
);

console.log(
  `Unique keys:      ${uniqueKeys.length}`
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
console.log('🔒 ONE NATIONAL-CODE SEARCH CALLBACK');
console.log('🔒 TARGET 6213PX003 ONLY');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO OTHER SEARCH');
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
