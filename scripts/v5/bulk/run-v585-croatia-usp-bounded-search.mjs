/**
 * UniMatch V5.85
 * CROATIA — USP BOUNDED SEARCH STRUCTURE
 *
 * Exact form confirmed:
 *   GET /usp/pretrazivanje
 *
 * This performs ONE bounded search:
 *   naziv=informatika
 *
 * NO pagination following.
 * NO detail requests.
 * NO catalogue collection.
 */

import fs from 'node:fs';

const BASE =
  'https://hko.srce.hr/usp/pretrazivanje';

const OUTPUT =
  'scripts/data/v5-discovery/v585-croatia-usp-bounded-search.json';

const query =
  new URLSearchParams({
    naziv: 'informatika',

    /*
     * Official select defaults.
     */
    nositelj: '0',
    izvodac: '0',
    vlasnistvo: '0',
    podrucje: '0',
    polje: '0',
    mjesto: '0',
    jezikIzvodenja: '0',
    akGodIzvodenja: '0',

    /*
     * Official text/default fields.
     */
    strucniNaziv: '-1',
    sifraUpisnik: '',

    /*
     * Radio "both/all" values identified
     * in the official form.
     */
    tipLokacije: '0',
    stem: '0',
    stemStipendije: '0'
  });

const URL =
  `${BASE}?${query.toString()}`;

console.log('');
console.log('======================================');
console.log(' V5.85 CROATIA USP BOUNDED SEARCH');
console.log('======================================');

console.log('Query: informatika');
console.log(`URL:   ${URL}`);

const r =
  await fetch(URL, {
    redirect: 'follow',

    headers: {
      'User-Agent':
        'UniMatch-V5.85-Croatia-USP/1.0',

      Accept:
        'text/html,*/*;q=0.5',

      Referer:
        'https://hko.srce.hr/usp/index'
    }
  });

const html =
  await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(
  `Type:  ${r.headers.get('content-type') ?? '?'}`
);
console.log(`Bytes: ${html.length}`);

if (!r.ok) {
  throw new Error(
    `USP search HTTP ${r.status}`
  );
}

function clean(value = '') {
  return String(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function abs(value) {
  try {
    return new URL(
      String(value)
        .replace(/&amp;/gi, '&'),
      r.url
    ).href;
  } catch {
    return null;
  }
}

/*
 * TABLES
 */
const tables =
  [...html.matchAll(
    /<table\b([^>]*)>([\s\S]*?)<\/table>/gi
  )];

console.log('');
console.log('=== TABLES ===');
console.log(`Count: ${tables.length}`);

const tableReport = [];

for (
  const [index, table]
  of tables.entries()
) {
  const body =
    table[2];

  const headers =
    [...body.matchAll(
      /<th\b[^>]*>([\s\S]*?)<\/th>/gi
    )]
      .map(x => clean(x[1]))
      .filter(Boolean);

  const tr =
    [...body.matchAll(
      /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
    )];

  console.log('');
  console.log(
    `--- TABLE ${index + 1} ---`
  );

  console.log(
    `Headers: ${
      headers.join(' | ') || 'NONE'
    }`
  );

  console.log(
    `TR count: ${tr.length}`
  );

  const sample = [];

  for (
    const row
    of tr.slice(0, 10)
  ) {
    const cells =
      [...row[1].matchAll(
        /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      )]
        .map(x => clean(x[1]))
        .filter(Boolean);

    if (!cells.length) continue;

    sample.push(cells);

    console.log(
      `ROW: ${cells.join(' | ')}`
    );
  }

  tableReport.push({
    headers,
    rows:
      tr.length,
    sample
  });
}

/*
 * LINKS ASSOCIATED WITH STUDY PROGRAMMES.
 */
const programmeLinks = [];

for (
  const m of html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const href =
    abs(m[1]);

  if (!href) continue;

  const text =
    clean(m[2]);

  if (
    /studijskiprogram|studijski.?program|detalj|pregled/i
      .test(`${href} ${text}`)
  ) {
    programmeLinks.push({
      text,
      href
    });
  }
}

const uniqueProgrammeLinks =
  [
    ...new Map(
      programmeLinks.map(row => [
        row.href,
        row
      ])
    ).values()
  ];

console.log('');
console.log('=== RESULT / DETAIL LINKS ===');

console.log(
  `Count: ${uniqueProgrammeLinks.length}`
);

for (
  const row
  of uniqueProgrammeLinks.slice(0, 30)
) {
  console.log('');
  console.log(
    `• ${row.text || '(no text)'}`
  );

  console.log(
    `  ${row.href}`
  );
}

/*
 * PAGINATION / DATATABLE SIGNALS
 *
 * Inspection only — never follow.
 */
const pagination = [];

for (
  const m of html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const text =
    clean(m[2]);

  const href =
    abs(m[1]);

  if (!href) continue;

  if (
    /^(?:\d+|next|previous|sljedeća|sljedeca|prethodna|›|»|‹|«)$/i
      .test(text) ||
    /(?:page|stranica|start|offset)=/i
      .test(href)
  ) {
    pagination.push({
      text,
      href
    });
  }
}

console.log('');
console.log('=== PAGINATION SIGNALS ===');
console.log(
  `Count: ${pagination.length}`
);

for (
  const row
  of pagination.slice(0, 30)
) {
  console.log(
    `${row.text || '?'} | ${row.href}`
  );
}

/*
 * Search for DataTables / AJAX configuration.
 */
const technical = new Set();

for (
  const pattern of [
    /DataTable\s*\([^;]{0,2000}/gi,
    /dataTable\s*\([^;]{0,2000}/gi,
    /ajax\s*:\s*[^,}\n]{0,500}/gi,
    /url\s*:\s*["'][^"']+["']/gi,
    /\$\.get\([^;\n]{0,500}/gi,
    /\$\.post\([^;\n]{0,500}/gi
  ]
) {
  for (
    const m of html.matchAll(pattern)
  ) {
    technical.add(
      m[0]
        .replace(/\s+/g, ' ')
        .trim()
    );
  }
}

console.log('');
console.log('=== DATATABLE / AJAX SIGNALS ===');

if (!technical.size) {
  console.log('NONE');
}

for (
  const value
  of [...technical].slice(0, 40)
) {
  console.log(value);
}

/*
 * Broad textual result-count signals.
 */
console.log('');
console.log('=== RESULT COUNT CONTEXT ===');

const plain =
  clean(html);

const countPatterns = [
  /\b\d+\s+(?:rezultat|rezultata|programa|studija)\b/gi,
  /\bpronađeno\s+\d+\b/gi,
  /\bukupno\s+\d+\b/gi,
  /\bshowing\s+\d+[^.]{0,100}/gi
];

const countSignals =
  new Set();

for (
  const pattern
  of countPatterns
) {
  for (
    const m of plain.matchAll(pattern)
  ) {
    countSignals.add(
      m[0]
    );
  }
}

if (!countSignals.size) {
  console.log('NONE');
}

for (const value of countSignals) {
  console.log(value);
}

const report = {
  version:
    'V5.85',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HR',

  country:
    'Croatia',

  source:
    'Upisnik studijskih programa',

  query:
    'informatika',

  url:
    URL,

  http_status:
    r.status,

  response_bytes:
    html.length,

  tables:
    tableReport,

  result_links:
    uniqueProgrammeLinks,

  pagination_signals:
    pagination,

  technical_signals:
    [...technical],

  count_signals:
    [...countSignals],

  status:
    tables.length
      ? 'USP_RESULT_TABLE_FOUND'
      : uniqueProgrammeLinks.length
        ? 'USP_RESULT_LINK_STRUCTURE_FOUND'
        : 'USP_RESULT_STRUCTURE_UNRESOLVED',

  requests:
    1,

  programme_collection:
    false,

  pagination_followed:
    false,

  detail_requests:
    0,

  automatic_approval:
    false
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
console.log(' V5.85 RESULT');
console.log('======================================');

console.log(
  `Tables:            ${tables.length}`
);

console.log(
  `Result links:      ${uniqueProgrammeLinks.length}`
);

console.log(
  `Pagination:        ${pagination.length}`
);

console.log(
  `Technical signals: ${technical.size}`
);

console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE BOUNDED SEARCH ONLY');
console.log('🔒 naziv=informatika');
console.log('🔒 NO PAGINATION FOLLOWED');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
