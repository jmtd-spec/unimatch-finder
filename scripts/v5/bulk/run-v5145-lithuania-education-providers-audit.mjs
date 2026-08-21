import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/EducationProviders/SitePages/Home.aspx';

const OUTPUT =
  'scripts/data/v5-discovery/v5145-lithuania-education-providers-audit.json';

function decode(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x2f;/gi, '/')
    .replace(/&#47;/gi, '/');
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

console.log('');
console.log('======================================');
console.log(' V5.145 LITHUANIA EDUCATION PROVIDERS');
console.log('======================================');

console.log('');
console.log('=== STEP 1: OFFICIAL PAGE ===');

const r =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.145/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const html =
  await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Type:  ${r.headers.get('content-type') ?? ''}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(
    `Education Providers HTTP ${r.status}`
  );
}

/*
 * Basic page text.
 */
const pageText =
  clean(
    html
      .replace(
        /<script\b[\s\S]*?<\/script>/gi,
        ' '
      )
      .replace(
        /<style\b[\s\S]*?<\/style>/gi,
        ' '
      )
  );

console.log('');
console.log('=== PAGE SIGNALS ===');

const signals = {
  educationProvider:
    /education provider/i.test(pageText),

  total:
    /\bTotal:\s*\d+/i.test(pageText),

  xlsx:
    /Export to \.xlsx|>Xlsx</i.test(html),

  objectForm:
    /ObjectFormResult\.aspx/i.test(html),

  subsearch:
    /ObjectFormSubsearchResult\.aspx/i.test(html),

  programmeList:
    /Programmes and certificates/i.test(pageText)
};

for (
  const [k, v]
  of Object.entries(signals)
) {
  console.log(
    `${k.padEnd(20)} ${v}`
  );
}

/*
 * Displayed total.
 */
const totalMatch =
  pageText.match(
    /\bTotal:\s*(\d+)/i
  );

const displayedTotal =
  totalMatch
    ? Number(totalMatch[1])
    : null;

console.log('');
console.log('=== DISPLAYED TOTAL ===');

console.log(
  `Total: ${displayedTotal ?? 'UNKNOWN'}`
);

/*
 * Extract provider detail links.
 */
const detailLinks = [];

for (
  const m
  of html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const href =
    decode(m[1]);

  const text =
    clean(m[2]);

  if (
    !/ObjectFormResult\.aspx/i.test(href)
  ) {
    continue;
  }

  let resolved = null;

  try {
    resolved =
      new URL(
        href,
        r.url
      ).href;
  } catch {}

  if (!resolved) {
    continue;
  }

  const u =
    new URL(resolved);

  const key =
    u.searchParams.get('key');

  const object =
    u.searchParams.get('o');

  const form =
    u.searchParams.get('f');

  detailLinks.push({
    text,
    url:
      resolved,

    key,
    object,
    form
  });
}

const uniqueDetailLinks =
  [
    ...new Map(
      detailLinks.map(
        x => [
          x.url,
          x
        ]
      )
    ).values()
  ];

console.log('');
console.log('=== PROVIDER DETAIL LINKS ===');

console.log(
  `Count: ${uniqueDetailLinks.length}`
);

for (
  const link
  of uniqueDetailLinks.slice(0, 30)
) {
  console.log('');
  console.log(
    `${link.key ?? '?'} | ${link.text || '(no text)'}`
  );

  console.log(
    link.url
  );
}

/*
 * Provider IDs.
 */
const providerKeys =
  uniqueDetailLinks
    .map(
      x => x.key
    )
    .filter(Boolean);

console.log('');
console.log('=== PROVIDER KEY AUDIT ===');

console.log(
  `Keys present: ${providerKeys.length}`
);

console.log(
  `Unique keys:  ${new Set(providerKeys).size}`
);

/*
 * Xlsx export signal / exact call.
 */
const exportCalls = [];

for (
  const m
  of html.matchAll(
    /Asw\.ExportResults\s*\(\s*(['"])(.*?)\1\s*\)/gi
  )
) {
  exportCalls.push(
    m[2]
  );
}

const exportModes =
  [...new Set(exportCalls)];

console.log('');
console.log('=== XLSX EXPORT SIGNALS ===');

console.log(
  `Calls: ${exportCalls.length}`
);

console.log(
  `Modes: ${JSON.stringify(exportModes)}`
);

const exportUrl =
  exportModes.includes('xlsx')
    ? `${r.url}?export=xlsx`
    : null;

console.log(
  `Export URL: ${exportUrl ?? 'NONE'}`
);

/*
 * Pager signals.
 */
const gotoPages =
  [
    ...html.matchAll(
      /SearchResult\.GotoPage\((\-?\d+)\)/gi
    )
  ].map(
    m => Number(m[1])
  );

const pageSizeOptions =
  [
    ...html.matchAll(
      /<option\b[^>]*value=["'](-?\d+)["'][^>]*>(.*?)<\/option>/gi
    )
  ].map(
    m => ({
      value:
        Number(m[1]),

      text:
        clean(m[2])
    })
  );

console.log('');
console.log('=== PAGINATION SIGNALS ===');

console.log(
  `GotoPage refs: ${JSON.stringify(
    [...new Set(gotoPages)].slice(0, 100)
  )}`
);

console.log(
  `Page-size options: ${JSON.stringify(pageSizeOptions)}`
);

/*
 * Table rows visible on page.
 */
const rows = [];

for (
  const tr
  of html.matchAll(
    /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
  )
) {
  const cells =
    [
      ...tr[1].matchAll(
        /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      )
    ]
      .map(
        x => clean(x[1])
      )
      .filter(Boolean);

  if (cells.length) {
    rows.push(cells);
  }
}

console.log('');
console.log('=== TABLE ROW SAMPLE ===');

console.log(
  `Rows: ${rows.length}`
);

for (
  const row
  of rows.slice(0, 25)
) {
  console.log(
    JSON.stringify(row)
  );
}

/*
 * Programme/subsearch contexts.
 */
const contexts = [];

for (
  const term
  of [
    'Programmes and certificates',
    'ObjectFormSubsearchResult',
    'searchCode=',
    'InstProg',
    'ro='
  ]
) {
  const lower =
    html.toLowerCase();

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

    contexts.push({
      term,
      context:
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
    });

    pos =
      idx + needle.length;

    if (
      contexts.filter(
        x => x.term === term
      ).length >= 15
    ) {
      break;
    }
  }
}

console.log('');
console.log('=== PROGRAMME SUBSEARCH SIGNALS ===');

for (
  const item
  of contexts
) {
  console.log('');
  console.log(
    `--- ${item.term} ---`
  );

  console.log(
    clean(
      item.context
    ).slice(0, 9000)
  );
}

/*
 * Determine next-step viability.
 */
const providerIndexViable =
  displayedTotal !== null &&
  uniqueDetailLinks.length > 0 &&
  providerKeys.length ===
    uniqueDetailLinks.length;

const exportSignal =
  exportModes.includes('xlsx');

let status =
  'EDUCATION_PROVIDER_SOURCE_NEEDS_REVIEW';

if (
  providerIndexViable &&
  exportSignal
) {
  status =
    'EDUCATION_PROVIDER_INDEX_AND_XLSX_FOUND';
} else if (
  providerIndexViable
) {
  status =
    'EDUCATION_PROVIDER_INDEX_FOUND';
} else if (
  exportSignal
) {
  status =
    'EDUCATION_PROVIDER_XLSX_SIGNAL_FOUND';
}

const report = {
  version:
    'V5.145',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS Education Providers',

  page:
    PAGE,

  http:
    r.status,

  bytes:
    Buffer.byteLength(html),

  displayedTotal,

  providerDetailLinks:
    uniqueDetailLinks,

  providerKeys:
    [...new Set(providerKeys)],

  exportModes,

  exportUrl,

  pagination: {
    gotoPages:
      [...new Set(gotoPages)],

    pageSizeOptions
  },

  tableSample:
    rows.slice(0, 50),

  programmeSubsearchContexts:
    contexts.map(
      x => ({
        term:
          x.term,

        context:
          clean(
            x.context
          ).slice(0, 12000)
      })
    ),

  signals,

  providerIndexViable,

  networkRequests:
    1,

  xlsxRequests:
    0,

  paginationRequests:
    0,

  providerDetailRequests:
    0,

  programmeRequests:
    0,

  programmeCollection:
    false,

  normalization:
    false,

  automaticApproval:
    false,

  status
};

fs.mkdirSync(
  'scripts/data/v5-discovery',
  { recursive: true }
);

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
console.log(' V5.145 RESULT');
console.log('======================================');

console.log(
  `Displayed providers: ${displayedTotal ?? 'UNKNOWN'}`
);

console.log(
  `Visible detail links:${uniqueDetailLinks.length}`
);

console.log(
  `Unique provider keys:${new Set(providerKeys).size}`
);

console.log(
  `XLSX export:         ${exportSignal}`
);

console.log(
  `Provider index viable:${providerIndexViable}`
);

console.log(
  `Status:              ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE EDUCATION-PROVIDERS PAGE GET');
console.log('🔒 NO XLSX DOWNLOAD');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROVIDER DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
