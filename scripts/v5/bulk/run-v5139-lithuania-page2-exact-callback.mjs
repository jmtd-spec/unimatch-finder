import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const DXR =
  'https://www.aikos.smm.lt/DXR.axd?r=1_145,1_81,1_137,1_80,1_91,1_114,1_99,1_106-fjIP8';

const OUTPUT =
  'scripts/data/v5-discovery/v5139-lithuania-page2-exact-callback.json';

const CALLBACK_ID =
  'ctl00$ctl38$g_c64983b8_b3e4_4b8d_bceb_5f7c411b40e5$ctl04$ResultsCPB$SearchResult';

const PAGE_INDEX = 1; // DevExpress zero-based => visible page 2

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

function serializeCallbackArgs(array) {
  const out = [];

  for (const raw of array) {
    const item =
      String(raw);

    out.push(
      String(item.length)
    );

    out.push('|');
    out.push(item);
  }

  return out.join('');
}

function formatCallbackArg(prefix, arg) {
  if (
    arg === null ||
    arg === undefined
  ) {
    return '';
  }

  arg =
    String(arg);

  if (!arg.length) {
    return '';
  }

  return (
    `${prefix}|${arg.length};${arg};`
  );
}

console.log('');
console.log('======================================');
console.log(' V5.139 LITHUANIA PAGE-2 CALLBACK');
console.log('======================================');

/*
 * STEP 1
 * Load current page state.
 */
console.log('');
console.log('=== STEP 1: LISTING ===');

const pageResponse =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.139/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const html =
  await pageResponse.text();

console.log(
  `HTTP:  ${pageResponse.status}`
);
console.log(
  `Final: ${pageResponse.url}`
);
console.log(
  `Bytes: ${Buffer.byteLength(html)}`
);

if (!pageResponse.ok) {
  throw new Error(
    `Listing HTTP ${pageResponse.status}`
  );
}

/*
 * Capture session cookies.
 */
let setCookies = [];

if (
  typeof pageResponse.headers.getSetCookie ===
  'function'
) {
  setCookies =
    pageResponse.headers.getSetCookie();
} else {
  const value =
    pageResponse.headers.get(
      'set-cookie'
    );

  if (value) {
    setCookies = [value];
  }
}

const cookieHeader =
  setCookies
    .map(
      x =>
        x.split(';', 1)[0]
    )
    .filter(Boolean)
    .join('; ');

console.log('');
console.log('=== SESSION ===');

console.log(
  `Set-Cookie:    ${setCookies.length}`
);

console.log(
  `Cookie replay: ${Boolean(cookieHeader)}`
);

/*
 * Preserve ALL hidden form state.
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

const hiddenMap =
  new Map(
    hiddenFields.map(
      x => [
        x.name,
        x.value
      ]
    )
  );

const kvInput =
  hiddenMap.get(
    `${CALLBACK_ID}$DXKVInput`
  ) ?? '[]';

const selectionInput =
  hiddenMap.get(
    `${CALLBACK_ID}$DXSelInput`
  ) ?? '';

const focusedInput =
  hiddenMap.get(
    `${CALLBACK_ID}$DXFREditor`
  ) ?? '';

const resizedInput =
  hiddenMap.get(
    `${CALLBACK_ID}$DXColResizedInput`
  ) ?? '';

console.log('');
console.log('=== GRID STATE ===');

console.log(
  `Hidden fields: ${hiddenFields.length}`
);

console.log(
  `KV:            ${JSON.stringify(kvInput)}`
);

console.log(
  `Selection:     ${JSON.stringify(selectionInput)}`
);

console.log(
  `Focused:       ${JSON.stringify(focusedInput)}`
);

console.log(
  `Resized:       ${JSON.stringify(resizedInput)}`
);

/*
 * Page-1 baseline.
 */
const page1Keys =
  [
    ...html.matchAll(
      /ObjectFormResult\.aspx\?[^"'<>]*?\bkey=(\d+)/gi
    )
  ].map(
    x => x[1]
  );

const page1Codes =
  [
    ...html.matchAll(
      /\b\d{4}[A-Z]{2}\d{3}\b/g
    )
  ].map(
    x => x[0]
  );

console.log('');
console.log('=== PAGE 1 BASELINE ===');

console.log(
  `Key occurrences:  ${page1Keys.length}`
);

console.log(
  `Unique keys:      ${new Set(page1Keys).size}`
);

console.log(
  `Code occurrences: ${page1Codes.length}`
);

console.log(
  `Unique codes:     ${new Set(page1Codes).size}`
);

/*
 * STEP 2
 * Static DXR request solely to obtain the exact
 * CommandId.GotoPage value.
 */
console.log('');
console.log('=== STEP 2: EXACT COMMAND ID ===');

const dxrResponse =
  await fetch(DXR, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.139/1.0',

      Accept:
        'application/javascript,text/javascript,*/*;q=0.5',

      Referer:
        PAGE
    }
  });

const js =
  await dxrResponse.text();

console.log(
  `DXR HTTP:  ${dxrResponse.status}`
);

console.log(
  `DXR bytes: ${Buffer.byteLength(js)}`
);

if (!dxrResponse.ok) {
  throw new Error(
    `DXR HTTP ${dxrResponse.status}`
  );
}

/*
 * Do not assume a command value.
 * Search common DevExpress command-id definitions.
 */
const commandCandidates =
  new Set();

const patterns = [
  /GotoPage\s*:\s*["']([^"']+)["']/gi,
  /GotoPage\s*=\s*["']([^"']+)["']/gi,
  /GotoPage\s*:\s*([A-Z][A-Z0-9_]*)\s*[,}]/g,
  /GotoPage\s*=\s*([A-Z][A-Z0-9_]*)\s*;/g
];

for (
  const pattern
  of patterns
) {
  for (
    const match
    of js.matchAll(pattern)
  ) {
    const candidate =
      String(
        match[1] ?? ''
      ).trim();

    /*
     * Exclude accidental match against function declaration.
     */
    if (
      candidate &&
      candidate.toLowerCase() !==
        'function'
    ) {
      commandCandidates.add(
        candidate
      );
    }
  }
}

console.log(
  `Candidates: ${commandCandidates.size}`
);

for (
  const candidate
  of commandCandidates
) {
  console.log(
    JSON.stringify(candidate)
  );
}

/*
 * Additional diagnostic contexts.
 */
const commandContexts = [];

let commandPos = 0;

while (true) {
  const idx =
    js.indexOf(
      'GotoPage',
      commandPos
    );

  if (idx < 0) {
    break;
  }

  const context =
    js.slice(
      Math.max(
        0,
        idx - 700
      ),
      Math.min(
        js.length,
        idx + 1200
      )
    );

  if (
    /CommandId|GotoPage\s*[:=]/i.test(
      context
    )
  ) {
    commandContexts.push(
      context
    );
  }

  commandPos =
    idx + 8;

  if (
    commandContexts.length >= 30
  ) {
    break;
  }
}

/*
 * Critical safety gate.
 *
 * ZERO or >1 candidates => NO CALLBACK.
 */
if (
  commandCandidates.size !== 1
) {
  const report = {
    version:
      'V5.139',

    countryCode:
      'LT',

    country:
      'Lithuania',

    pageIndex:
      PAGE_INDEX,

    commandCandidates:
      [...commandCandidates],

    commandContexts:
      commandContexts.slice(
        0,
        20
      ),

    requests: {
      listingGet:
        1,

      staticDxrGet:
        1,

      callbackPost:
        0
    },

    callbackExecuted:
      false,

    status:
      'GOTOPAGE_COMMAND_ID_NEEDS_REVIEW'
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
  console.log(' V5.139 STOPPED SAFELY');
  console.log('======================================');

  console.log(
    `Command candidates: ${commandCandidates.size}`
  );

  console.log(
    'Callback POST:      NOT SENT'
  );

  console.log(
    `Status:             ${report.status}`
  );

  console.log('');
  console.log(
    `Created: ${OUTPUT}`
  );

  process.exit(0);
}

const gotoPageCommand =
  [...commandCandidates][0];

console.log(
  `Exact GotoPage command: ${JSON.stringify(gotoPageCommand)}`
);

/*
 * Browser call:
 *
 * GotoPage(1)
 * -> gridCallBack([CommandId.GotoPage, 1])
 *
 * DevExpress:
 * SerializeCallbackArgs([command, 1])
 */
const serializedArgs =
  serializeCallbackArgs([
    gotoPageCommand,
    PAGE_INDEX
  ]);

console.log('');
console.log('=== DEVEXPRESS SERIALIZATION ===');

console.log(
  `Args:       ${JSON.stringify([
    gotoPageCommand,
    PAGE_INDEX
  ])}`
);

console.log(
  `Serialized: ${serializedArgs}`
);

/*
 * prepareCallbackArgs:
 *
 * EV + SR + KV + FR + CR + GB
 *
 * No editor values are present for the read-only listing.
 *
 * Empty fields are omitted exactly like formatCallbackArg().
 */
const callbackParam =
  formatCallbackArg(
    'SR',
    selectionInput
  ) +
  formatCallbackArg(
    'KV',
    kvInput
  ) +
  formatCallbackArg(
    'FR',
    focusedInput
  ) +
  formatCallbackArg(
    'CR',
    resizedInput
  ) +
  formatCallbackArg(
    'GB',
    serializedArgs
  );

console.log('');
console.log('=== EXACT CALLBACK PARAM ===');

console.log(callbackParam);

console.log(
  `Length: ${callbackParam.length}`
);

/*
 * Prepare full ASP.NET form state.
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

body.set(
  '__CALLBACKID',
  CALLBACK_ID
);

body.set(
  '__CALLBACKPARAM',
  callbackParam
);

/*
 * STEP 3
 * ONE exact page-2 callback.
 */
console.log('');
console.log('=== STEP 3: ONE PAGE-2 CALLBACK ===');

console.log(
  `Visible target page: 2`
);

console.log(
  `DevExpress index:     ${PAGE_INDEX}`
);

const headers = {
  'User-Agent':
    'UniMatch-V5.139/1.0',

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
 * Audit page 2 only.
 */
const page2Keys =
  [
    ...responseText.matchAll(
      /ObjectFormResult\.aspx\?[^"'<>]*?\bkey=(\d+)/gi
    )
  ].map(
    x => x[1]
  );

const page2Codes =
  [
    ...responseText.matchAll(
      /\b\d{4}[A-Z]{2}\d{3}\b/g
    )
  ].map(
    x => x[0]
  );

const dataRows =
  [
    ...responseText.matchAll(
      /SearchResult_DXDataRow\d+/g
    )
  ].map(
    x => x[0]
  );

const uniquePage1Keys =
  new Set(page1Keys);

const uniquePage2Keys =
  new Set(page2Keys);

const overlap =
  [
    ...uniquePage2Keys
  ].filter(
    key =>
      uniquePage1Keys.has(key)
  );

const page2Signals =
  [
    ...responseText.matchAll(
      /pageIndex\s*=\s*(\d+)/gi
    )
  ].map(
    x => Number(x[1])
  );

const callbackError =
  /callbackerror|server error|exception|stack trace/i
    .test(responseText);

const responsePreview =
  responseText
    .slice(0, 500)
    .replace(/\s+/g, ' ');

const accepted =
  callbackResponse.ok &&
  !callbackError;

const page2Verified =
  accepted &&
  uniquePage2Keys.size > 0 &&
  (
    overlap.length <
    uniquePage2Keys.size
  );

console.log('');
console.log('=== PAGE-2 STRUCTURE ===');

console.log(
  `Data rows:        ${new Set(dataRows).size}`
);

console.log(
  `Key occurrences:  ${page2Keys.length}`
);

console.log(
  `Unique keys:      ${uniquePage2Keys.size}`
);

console.log(
  `Code occurrences: ${page2Codes.length}`
);

console.log(
  `Unique codes:     ${new Set(page2Codes).size}`
);

console.log(
  `PageIndex signals:${JSON.stringify(page2Signals)}`
);

console.log('');
console.log('=== PAGE 1 vs PAGE 2 ===');

console.log(
  `Page-1 unique keys: ${uniquePage1Keys.size}`
);

console.log(
  `Page-2 unique keys: ${uniquePage2Keys.size}`
);

console.log(
  `Key overlap:        ${overlap.length}`
);

console.log(
  `Different page:     ${page2Verified}`
);

console.log('');
console.log('=== RESPONSE PREVIEW ===');

console.log(
  responsePreview
);

let status;

if (
  callbackResponse.status === 403
) {
  status =
    'EXACT_PAGE2_CALLBACK_STILL_FORBIDDEN';
} else if (
  page2Verified
) {
  status =
    'PAGE2_CALLBACK_VERIFIED';
} else if (
  accepted
) {
  status =
    'PAGE2_CALLBACK_ACCEPTED_NEEDS_REVIEW';
} else {
  status =
    'PAGE2_CALLBACK_FAILED';
}

const report = {
  version:
    'V5.139',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  target: {
    visiblePage:
      2,

    devExpressPageIndex:
      PAGE_INDEX
  },

  command: {
    gotoPage:
      gotoPageCommand,

    args:
      [
        gotoPageCommand,
        PAGE_INDEX
      ],

    serializedArgs,

    callbackParam
  },

  requests: {
    listingGet:
      1,

    staticDxrGet:
      1,

    callbackPost:
      1,

    total:
      3
  },

  response: {
    http:
      callbackResponse.status,

    bytes:
      Buffer.byteLength(
        responseText
      ),

    callbackError,

    dataRows:
      new Set(dataRows).size,

    keyOccurrences:
      page2Keys.length,

    uniqueKeys:
      uniquePage2Keys.size,

    codeOccurrences:
      page2Codes.length,

    uniqueCodes:
      new Set(page2Codes).size,

    pageIndexSignals:
      page2Signals
  },

  comparison: {
    page1UniqueKeys:
      uniquePage1Keys.size,

    page2UniqueKeys:
      uniquePage2Keys.size,

    overlap:
      overlap.length,

    differentPage:
      page2Verified
  },

  callbackResponseSaved:
    false,

  paginationLoop:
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
console.log(' V5.139 RESULT');
console.log('======================================');

console.log(
  `GotoPage command: ${JSON.stringify(gotoPageCommand)}`
);

console.log(
  `HTTP:             ${callbackResponse.status}`
);

console.log(
  `Page-2 keys:      ${uniquePage2Keys.size}`
);

console.log(
  `Page-1 overlap:   ${overlap.length}`
);

console.log(
  `Different page:   ${page2Verified}`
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
console.log('🔒 ONE STATIC DXR GET');
console.log('🔒 ONE PAGE-2 CALLBACK ONLY');
console.log('🔒 PAGE INDEX 1 ONLY');
console.log('🔒 NO LOOP');
console.log('🔒 NO PAGE 3+');
console.log('🔒 CALLBACK RESPONSE NOT SAVED');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 NO PROVIDER REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
