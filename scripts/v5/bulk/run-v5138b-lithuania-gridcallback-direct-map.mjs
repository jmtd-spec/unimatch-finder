import fs from 'node:fs';

const DXR =
  'https://www.aikos.smm.lt/DXR.axd?r=1_145,1_81,1_137,1_80,1_91,1_114,1_99,1_106-fjIP8';

const OUTPUT =
  'scripts/data/v5-discovery/v5138b-lithuania-gridcallback-direct-map.json';

console.log('');
console.log('======================================');
console.log(' V5.138B LITHUANIA GRIDCALLBACK MAP');
console.log('======================================');

const r =
  await fetch(DXR, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.138B/1.0',
      Accept:
        'application/javascript,text/javascript,*/*;q=0.5',
      Referer:
        'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx'
    }
  });

const js =
  await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Bytes: ${Buffer.byteLength(js)}`);

if (!r.ok) {
  throw new Error(
    `DXR HTTP ${r.status}`
  );
}

function contextAround(term, radius = 5000, limit = 20) {
  const hits = [];
  const lower = js.toLowerCase();
  const needle = term.toLowerCase();

  let pos = 0;

  while (true) {
    const idx =
      lower.indexOf(
        needle,
        pos
      );

    if (idx < 0) {
      break;
    }

    hits.push(
      js.slice(
        Math.max(
          0,
          idx - radius
        ),
        Math.min(
          js.length,
          idx + needle.length + radius
        )
      )
    );

    pos =
      idx + needle.length;

    if (
      hits.length >= limit
    ) {
      break;
    }
  }

  return hits;
}

const terms = [
  'gridCallBack',
  'gridCallback',
  'CommandId',
  'GotoPage',
  'PerformCallback',
  'CreateCallback',
  'SendCallback',
  'PrepareCallback',
  'callbackArg'
];

const contexts = {};

console.log('');
console.log('=== DIRECT CONTEXTS ===');

for (const term of terms) {
  const hits =
    contextAround(term);

  contexts[term] =
    hits;

  console.log('');
  console.log(
    `--- ${term} | hits=${hits.length} ---`
  );

  for (
    const hit
    of hits.slice(0, 8)
  ) {
    console.log('');
    console.log(
      hit
        .replace(/\s+/g, ' ')
        .slice(0, 12000)
    );
  }
}

/*
 * More permissive function extraction.
 */
const functionPatterns = [
  {
    name:
      'gridCallBack-colon',

    regex:
      /gridCallBack\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,20000}?\}(?=,\s*\w+\s*:|\}\s*;)/gi
  },
  {
    name:
      'gridCallBack-assignment',

    regex:
      /gridCallBack\s*=\s*function\s*\([^)]*\)\s*\{[\s\S]{0,20000}?\}/gi
  },
  {
    name:
      'gridCallback-colon',

    regex:
      /gridCallback\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,20000}?\}(?=,\s*\w+\s*:|\}\s*;)/gi
  },
  {
    name:
      'GotoPage',

    regex:
      /GotoPage\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,5000}?\}/gi
  }
];

const functions = [];

for (
  const item
  of functionPatterns
) {
  for (
    const m
    of js.matchAll(
      item.regex
    )
  ) {
    functions.push({
      name:
        item.name,

      body:
        m[0]
    });
  }
}

console.log('');
console.log('=== FUNCTION BODIES ===');

console.log(
  `Count: ${functions.length}`
);

for (
  const fn
  of functions
) {
  console.log('');
  console.log(
    `--- ${fn.name} ---`
  );
  console.log(
    fn.body.slice(0, 25000)
  );
}

/*
 * CommandId object / assignments.
 */
const commandSignals = [];

for (
  const regex
  of [
    /CommandId\s*=\s*\{[\s\S]{0,12000}?\}/gi,
    /CommandId\s*:\s*\{[\s\S]{0,12000}?\}/gi,
    /CommandId\.GotoPage\s*=\s*[^;]+/gi,
    /GotoPage\s*:\s*["']?[^,}\n]+/gi
  ]
) {
  for (
    const m
    of js.matchAll(regex)
  ) {
    commandSignals.push(
      m[0]
    );
  }
}

const uniqueCommandSignals =
  [...new Set(commandSignals)];

console.log('');
console.log('=== COMMAND SIGNALS ===');

for (
  const signal
  of uniqueCommandSignals
) {
  console.log('');
  console.log(signal);
}

/*
 * Search likely serialization expressions around gridCallBack.
 */
const serializationSignals = [];

for (
  const regex
  of [
    /gridCallBack\s*\([^)]{0,3000}\)/gi,
    /join\s*\(\s*["'][^"']*["']\s*\)/gi,
    /args?\s*=\s*[^;]{0,3000}/gi,
    /callbackArg\s*=\s*[^;]{0,3000}/gi,
    /PerformCallback\s*\([^)]{0,4000}\)/gi,
    /CreateCallback\s*\([^)]{0,4000}\)/gi
  ]
) {
  for (
    const m
    of js.matchAll(regex)
  ) {
    serializationSignals.push(
      m[0]
    );
  }
}

const uniqueSerialization =
  [...new Set(serializationSignals)];

console.log('');
console.log('=== SERIALIZATION SIGNALS ===');

for (
  const signal
  of uniqueSerialization.slice(0, 150)
) {
  console.log('');
  console.log(signal);
}

const gridCallbackFound =
  /gridCallBack\s*[:=]\s*function/i
    .test(js) ||
  /gridCallback\s*[:=]\s*function/i
    .test(js);

const gotoPageFound =
  /GotoPage\s*:\s*function/i
    .test(js);

const commandIdFound =
  uniqueCommandSignals.length > 0;

const serializationFound =
  uniqueSerialization.length > 0;

const status =
  gridCallbackFound &&
  gotoPageFound &&
  commandIdFound &&
  serializationFound
    ? 'GRID_CALLBACK_CHAIN_FOUND'
    : (
        gridCallbackFound ||
        commandIdFound ||
        serializationFound
      )
      ? 'GRID_CALLBACK_CHAIN_PARTIAL'
      : 'GRID_CALLBACK_CHAIN_NOT_FOUND';

const report = {
  version:
    'V5.138B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS DevExpress DXR bundle',

  url:
    DXR,

  http:
    r.status,

  bytes:
    Buffer.byteLength(js),

  contexts,

  functions,

  commandSignals:
    uniqueCommandSignals,

  serializationSignals:
    uniqueSerialization,

  gridCallbackFound,

  gotoPageFound,

  commandIdFound,

  serializationFound,

  networkRequests:
    1,

  paginationRequests:
    0,

  callbackRequests:
    0,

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
console.log(' V5.138B RESULT');
console.log('======================================');

console.log(
  `gridCallBack:       ${gridCallbackFound}`
);

console.log(
  `GotoPage:           ${gotoPageFound}`
);

console.log(
  `CommandId signals:  ${uniqueCommandSignals.length}`
);

console.log(
  `Serialization sigs: ${uniqueSerialization.length}`
);

console.log(
  `Status:             ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE STATIC DXR GET ONLY');
console.log('🔒 ZERO LISTING REQUESTS');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 ZERO CALLBACK REQUESTS');
console.log('🔒 ZERO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
