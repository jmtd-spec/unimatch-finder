import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const JS =
  'https://www.aikos.smm.lt/_layouts/15/asw.aikos.registersearch/asw.registersearch.js?rev=rakwJzbtzOkVLlCWkFVy5A%3D%3D';

const OUTPUT =
  'scripts/data/v5-discovery/v5125-lithuania-aikos-export-js-map.json';

console.log('');
console.log('======================================');
console.log(' V5.125 LITHUANIA AIKOS EXPORT JS MAP');
console.log('======================================');

const r =
  await fetch(JS, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.125/1.0',
      Accept:
        'application/javascript,text/javascript,*/*;q=0.5',
      Referer:
        PAGE
    }
  });

const js =
  await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(
  `Type:  ${r.headers.get('content-type') ?? '?'}`
);
console.log(
  `Bytes: ${Buffer.byteLength(js)}`
);

if (!r.ok) {
  throw new Error(
    `AIKOS JS HTTP ${r.status}`
  );
}

function contextsFor(pattern, radius = 2200, limit = 20) {
  const out = [];

  const lower =
    js.toLowerCase();

  const needle =
    pattern.toLowerCase();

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

    out.push(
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
      out.length >= limit
    ) {
      break;
    }
  }

  return out;
}

const keywords = [
  'ExportResults',
  'xlsx',
  'excel',
  'FilterParameters',
  'FilterExecuted',
  '__REQUESTDIGEST',
  'RequestDigest',
  '$.ajax',
  '$.post',
  'fetch(',
  'XMLHttpRequest',
  'window.location',
  'form.submit',
  'download',
  'Export'
];

const contexts = {};

console.log('');
console.log('=== KEYWORD CONTEXTS ===');

for (const keyword of keywords) {
  const hits =
    contextsFor(keyword);

  contexts[keyword] =
    hits;

  console.log('');
  console.log(
    `--- ${keyword} | hits=${hits.length} ---`
  );

  if (!hits.length) {
    console.log('NONE');
    continue;
  }

  for (
    const hit
    of hits.slice(0, 6)
  ) {
    console.log('');
    console.log(
      hit
        .replace(/\s+/g, ' ')
        .slice(0, 6000)
    );
  }
}

/*
 * Locate definition(s) around Asw.ExportResults.
 */
const exportDefs = [];

for (
  const pattern
  of [
    /Asw\.ExportResults\s*=\s*function\s*\([^)]*\)\s*\{[\s\S]{0,8000}?\n?\}/gi,
    /ExportResults\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,8000}?\n?\}/gi,
    /function\s+ExportResults\s*\([^)]*\)\s*\{[\s\S]{0,8000}?\n?\}/gi
  ]
) {
  for (
    const m
    of js.matchAll(pattern)
  ) {
    exportDefs.push(
      m[0]
    );
  }
}

console.log('');
console.log('=== EXPORT FUNCTION CANDIDATES ===');

console.log(
  `Count: ${exportDefs.length}`
);

if (!exportDefs.length) {
  console.log('NONE');
}

for (
  const def
  of exportDefs.slice(0, 10)
) {
  console.log('');
  console.log(
    def.slice(0, 10000)
  );
}

/*
 * Generic URL-like strings around export logic.
 */
const urlSignals =
  new Set();

for (
  const context
  of contexts.ExportResults ?? []
) {
  for (
    const m
    of context.matchAll(
      /["']([^"']*(?:export|xlsx|excel|registersearch)[^"']*)["']/gi
    )
  ) {
    urlSignals.add(
      m[1]
    );
  }
}

console.log('');
console.log('=== EXPORT URL SIGNALS ===');

if (!urlSignals.size) {
  console.log('NONE');
}

for (
  const value
  of [...urlSignals].slice(0, 100)
) {
  console.log(value);
}

/*
 * HTTP method signals near export.
 */
const methodSignals =
  new Set();

for (
  const context
  of contexts.ExportResults ?? []
) {
  for (
    const m
    of context.matchAll(
      /\b(GET|POST|PUT|PATCH|DELETE)\b/gi
    )
  ) {
    methodSignals.add(
      m[1].toUpperCase()
    );
  }

  for (
    const m
    of context.matchAll(
      /method\s*:\s*["']([^"']+)["']/gi
    )
  ) {
    methodSignals.add(
      m[1].toUpperCase()
    );
  }

  for (
    const m
    of context.matchAll(
      /type\s*:\s*["']([^"']+)["']/gi
    )
  ) {
    const value =
      m[1].toUpperCase();

    if (
      [
        'GET',
        'POST',
        'PUT',
        'PATCH',
        'DELETE'
      ].includes(value)
    ) {
      methodSignals.add(value);
    }
  }
}

console.log('');
console.log('=== METHOD SIGNALS ===');

if (!methodSignals.size) {
  console.log('NONE');
}

for (
  const value
  of methodSignals
) {
  console.log(value);
}

const report = {
  version:
    'V5.125',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS register-search JavaScript',

  js_url:
    JS,

  http_status:
    r.status,

  bytes:
    Buffer.byteLength(js),

  keyword_contexts:
    contexts,

  export_function_candidates:
    exportDefs,

  export_url_signals:
    [...urlSignals],

  method_signals:
    [...methodSignals],

  xlsx_downloaded:
    false,

  export_called:
    false,

  programme_collection:
    false,

  status:
    (contexts.ExportResults?.length || exportDefs.length)
      ? 'EXPORT_LOGIC_FOUND'
      : 'EXPORT_LOGIC_NEEDS_REVIEW'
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
console.log(' V5.125 RESULT');
console.log('======================================');

console.log(
  `Export contexts:   ${contexts.ExportResults?.length ?? 0}`
);

console.log(
  `Export functions:  ${exportDefs.length}`
);

console.log(
  `URL signals:       ${urlSignals.size}`
);

console.log(
  `Method signals:    ${[...methodSignals].join(', ') || 'NONE'}`
);

console.log(
  `Status:            ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE STATIC JS REQUEST ONLY');
console.log('🔒 NO XLSX DOWNLOAD');
console.log('🔒 NO EXPORT CALL');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
