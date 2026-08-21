import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const OUTPUT =
  'scripts/data/v5-discovery/v5140-lithuania-search-mechanism-map.json';

function decode(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x2f;/gi, '/');
}

function clean(v = '') {
  return decode(
    String(v)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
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
console.log(' V5.140 LITHUANIA SEARCH MECHANISM');
console.log('======================================');

/*
 * Exactly ONE listing GET.
 */
const r =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.140/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const html =
  await r.text();

console.log('');
console.log('=== RESPONSE ===');
console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(
    `AIKOS HTTP ${r.status}`
  );
}

/*
 * Inspect all text/select inputs that could participate
 * in programme search.
 */
const controls = [];

for (
  const m
  of html.matchAll(
    /<(input|select|textarea|button)\b([^>]*)>([\s\S]*?)(?:<\/\1>)?/gi
  )
) {
  const tag =
    m[1].toLowerCase();

  const attrs =
    m[2];

  const name =
    attr(attrs, 'name');

  const id =
    attr(attrs, 'id');

  const type =
    attr(attrs, 'type');

  const value =
    decode(
      attr(attrs, 'value') ?? ''
    );

  const onclick =
    decode(
      attr(attrs, 'onclick') ?? ''
    );

  const onchange =
    decode(
      attr(attrs, 'onchange') ?? ''
    );

  const text =
    clean(
      m[3] ?? ''
    );

  controls.push({
    tag,
    type,
    name,
    id,
    value,
    text,
    onclick,
    onchange
  });
}

const interestingControls =
  controls.filter(
    c =>
      /code|programme|program|study|search|filter|national|name|pavad|kodas/i
        .test(
          [
            c.name,
            c.id,
            c.value,
            c.text,
            c.onclick,
            c.onchange
          ].join(' ')
        )
  );

console.log('');
console.log('=== SEARCH-LIKE CONTROLS ===');
console.log(
  `Count: ${interestingControls.length}`
);

for (
  const c
  of interestingControls
) {
  console.log('');
  console.log(
    JSON.stringify(
      c,
      null,
      2
    )
  );
}

/*
 * Labels may identify otherwise opaque generated controls.
 */
const labels = [];

for (
  const m
  of html.matchAll(
    /<label\b([^>]*)>([\s\S]*?)<\/label>/gi
  )
) {
  const text =
    clean(m[2]);

  if (!text) continue;

  labels.push({
    for:
      attr(
        m[1],
        'for'
      ),

    text
  });
}

console.log('');
console.log('=== LABELS ===');

for (
  const label
  of labels.filter(
    x =>
      /code|programme|program|study|national|name/i
        .test(x.text)
  )
) {
  console.log(
    JSON.stringify(label)
  );
}

/*
 * Extract JavaScript contexts around likely search mechanisms.
 */
const TERMS = [
  'PerformSearch',
  'SearchResult',
  'FilterParameters',
  'FilterExecuted',
  'Search(',
  'DoSearch',
  'ApplyFilter',
  'filter',
  'national code',
  'programme code',
  'program code',
  'kodas'
];

const contexts = {};

console.log('');
console.log('=== SEARCH JS CONTEXTS ===');

const lower =
  html.toLowerCase();

for (
  const term
  of TERMS
) {
  const hits = [];

  const needle =
    term.toLowerCase();

  let pos = 0;

  while (true) {
    const idx =
      lower.indexOf(
        needle,
        pos
      );

    if (idx < 0) break;

    hits.push(
      html.slice(
        Math.max(
          0,
          idx - 1800
        ),
        Math.min(
          html.length,
          idx + needle.length + 3500
        )
      )
    );

    pos =
      idx + needle.length;

    if (
      hits.length >= 15
    ) {
      break;
    }
  }

  contexts[term] =
    hits;

  console.log('');
  console.log(
    `--- ${term} | hits=${hits.length} ---`
  );

  for (
    const hit
    of hits.slice(0, 5)
  ) {
    console.log('');
    console.log(
      clean(hit)
        .slice(0, 8000)
    );
  }
}

/*
 * Form map.
 */
const forms = [];

for (
  const m
  of html.matchAll(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/gi
  )
) {
  const attrs =
    m[1];

  const body =
    m[2];

  const fields = [];

  for (
    const f
    of body.matchAll(
      /<(input|select|textarea|button)\b([^>]*)>/gi
    )
  ) {
    fields.push({
      tag:
        f[1].toLowerCase(),

      name:
        attr(
          f[2],
          'name'
        ),

      id:
        attr(
          f[2],
          'id'
        ),

      type:
        attr(
          f[2],
          'type'
        ),

      value:
        decode(
          attr(
            f[2],
            'value'
          ) ?? ''
        )
    });
  }

  forms.push({
    method:
      (
        attr(
          attrs,
          'method'
        ) ?? 'GET'
      ).toUpperCase(),

    action:
      attr(
        attrs,
        'action'
      ),

    id:
      attr(
        attrs,
        'id'
      ),

    fields
  });
}

console.log('');
console.log('=== FORMS ===');

for (
  let i = 0;
  i < forms.length;
  i++
) {
  console.log('');
  console.log(
    `Form ${i + 1}`
  );

  console.log(
    `Method: ${forms[i].method}`
  );

  console.log(
    `Action: ${forms[i].action}`
  );

  console.log(
    `Fields: ${forms[i].fields.length}`
  );
}

/*
 * Search for explicit parameter names / JSON model.
 */
const parameterSignals =
  new Set();

for (
  const re
  of [
    /FilterParameters[^"'<>]{0,1000}/gi,
    /FilterExecuted[^"'<>]{0,500}/gi,
    /(?:programme|program|code|national)[A-Za-z0-9_$.-]{0,80}/gi,
    /["'][A-Za-z0-9_$.-]*(?:Code|Kodas|Programme|Program)[A-Za-z0-9_$.-]*["']\s*:/gi
  ]
) {
  for (
    const m
    of html.matchAll(re)
  ) {
    parameterSignals.add(
      clean(
        m[0]
      )
    );
  }
}

console.log('');
console.log('=== PARAMETER SIGNALS ===');

if (!parameterSignals.size) {
  console.log('NONE');
}

for (
  const signal
  of [...parameterSignals].slice(0, 150)
) {
  console.log(signal);
}

/*
 * Identify static JS files likely implementing AIKOS search.
 * Do NOT request them in V5.140.
 */
const scriptSources =
  [
    ...html.matchAll(
      /<script\b[^>]*src=["']([^"']+)["']/gi
    )
  ]
    .map(
      m => {
        try {
          return new URL(
            decode(
              m[1]
            ),
            r.url
          ).href;
        } catch {
          return null;
        }
      }
    )
    .filter(Boolean);

const searchScripts =
  scriptSources.filter(
    src =>
      /aikos|register|search|asw/i
        .test(src)
  );

console.log('');
console.log('=== SEARCH SCRIPT CANDIDATES ===');

for (
  const src
  of searchScripts
) {
  console.log(src);
}

const hasFilterParameters =
  /FilterParameters/i
    .test(html);

const hasSearchControls =
  interestingControls.length > 0;

const hasSearchScript =
  searchScripts.length > 0;

const status =
  hasSearchControls ||
  hasFilterParameters ||
  hasSearchScript
    ? 'SEARCH_MECHANISM_SIGNALS_FOUND'
    : 'SEARCH_MECHANISM_NEEDS_REVIEW';

const report = {
  version:
    'V5.140',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS Study Programmes listing',

  http:
    r.status,

  bytes:
    Buffer.byteLength(html),

  interestingControls,

  labels,

  forms,

  contexts,

  parameterSignals:
    [...parameterSignals],

  scriptSources,

  searchScripts,

  networkRequests:
    1,

  searchRequests:
    0,

  callbackRequests:
    0,

  paginationRequests:
    0,

  detailRequests:
    0,

  programmeCollection:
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
console.log(' V5.140 RESULT');
console.log('======================================');

console.log(
  `Search controls:    ${interestingControls.length}`
);

console.log(
  `Parameter signals:  ${parameterSignals.size}`
);

console.log(
  `Search JS files:    ${searchScripts.length}`
);

console.log(
  `Status:             ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE LISTING GET ONLY');
console.log('🔒 SEARCH NOT EXECUTED');
console.log('🔒 ZERO CALLBACK REQUESTS');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 ZERO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 DEVEXPRESS CALLBACK PATH ABANDONED');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
