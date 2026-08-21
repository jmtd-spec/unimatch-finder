/**
 * UniMatch V5.85B
 * CROATIA — EXACT USP FORM SUBMISSION
 *
 * PURPOSE
 * -------
 * Reproduce the official GET form exactly as served,
 * overriding ONLY:
 *
 *   naziv = informatika
 *
 * This avoids manually guessing Spring MVC form parameters.
 *
 * SAFETY
 * ------
 * - one index GET
 * - one bounded search GET
 * - no pagination
 * - no detail requests
 * - no catalogue collection
 */

import fs from 'node:fs';

const INDEX =
  'https://hko.srce.hr/usp/index';

const OUTPUT =
  'scripts/data/v5-discovery/v585b-croatia-exact-form-submit.json';

const UA =
  'UniMatch-V5.85B-Croatia-USP/1.0';

function attrs(value = '') {
  const out = {};

  for (
    const m of value.matchAll(
      /([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
    )
  ) {
    out[m[1].toLowerCase()] =
      m[2] ?? m[3] ?? m[4] ?? true;
  }

  return out;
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

function absolute(value, base) {
  return new URL(
    String(value || '')
      .replace(/&amp;/gi, '&'),
    base
  ).href;
}

console.log('');
console.log('======================================');
console.log(' V5.85B CROATIA EXACT FORM SUBMISSION');
console.log('======================================');

/*
 * REQUEST 1
 * Official form.
 */
const first =
  await fetch(INDEX, {
    redirect: 'follow',

    headers: {
      'User-Agent': UA,
      Accept: 'text/html,*/*;q=0.5'
    }
  });

const indexHtml =
  await first.text();

console.log(`Index HTTP: ${first.status}`);

if (!first.ok) {
  throw new Error(
    `Index HTTP ${first.status}`
  );
}

/*
 * Preserve any session cookies.
 */
const cookies =
  typeof first.headers.getSetCookie === 'function'
    ? first.headers
        .getSetCookie()
        .map(v => v.split(';')[0])
        .join('; ')
    : '';

console.log(
  `Cookies: ${cookies ? 'YES' : 'NONE'}`
);

const form =
  indexHtml.match(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/i
  );

if (!form) {
  throw new Error(
    'USP form not found'
  );
}

const formAttrs =
  attrs(form[1]);

const formBody =
  form[2];

const method =
  String(
    formAttrs.method ?? 'GET'
  ).toUpperCase();

const action =
  absolute(
    formAttrs.action || INDEX,
    first.url
  );

console.log(`Method: ${method}`);
console.log(`Action: ${action}`);

/*
 * Build successful browser controls.
 */
const params =
  new URLSearchParams();

/*
 * INPUTS
 */
for (
  const m of formBody.matchAll(
    /<input\b([^>]*)>/gi
  )
) {
  const a =
    attrs(m[1]);

  if (!a.name) {
    continue;
  }

  if ('disabled' in a) {
    continue;
  }

  const type =
    String(
      a.type ?? 'text'
    ).toLowerCase();

  if (
    [
      'submit',
      'button',
      'reset',
      'file',
      'image'
    ].includes(type)
  ) {
    continue;
  }

  /*
   * Browser submits checkbox/radio only
   * when checked.
   */
  if (
    (
      type === 'checkbox' ||
      type === 'radio'
    ) &&
    !('checked' in a)
  ) {
    continue;
  }

  params.append(
    String(a.name),
    a.value === true
      ? ''
      : String(
          a.value ?? ''
        )
  );
}

/*
 * SELECTS
 */
for (
  const m of formBody.matchAll(
    /<select\b([^>]*)>([\s\S]*?)<\/select>/gi
  )
) {
  const a =
    attrs(m[1]);

  if (
    !a.name ||
    'disabled' in a
  ) {
    continue;
  }

  const options =
    [...m[2].matchAll(
      /<option\b([^>]*)>([\s\S]*?)<\/option>/gi
    )];

  if (!options.length) {
    continue;
  }

  let selected =
    options.filter(
      option =>
        'selected' in attrs(option[1])
    );

  /*
   * Browser default:
   * first option when none explicitly selected.
   */
  if (!selected.length) {
    selected =
      [options[0]];
  }

  /*
   * Non-multiple select submits one value.
   */
  if (!('multiple' in a)) {
    selected =
      selected.slice(0, 1);
  }

  for (const option of selected) {
    const oa =
      attrs(option[1]);

    params.append(
      String(a.name),
      oa.value === true
        ? ''
        : String(
            oa.value ??
            clean(option[2])
          )
    );
  }
}

/*
 * Override ONLY the search name.
 */
params.delete('naziv');
params.set(
  'naziv',
  'informatika'
);

console.log('');
console.log('=== EXACT SUBMISSION PARAMETERS ===');

for (
  const [key, value]
  of params.entries()
) {
  console.log(
    `${key}=${JSON.stringify(value)}`
  );
}

/*
 * GET form confirmed.
 */
const u =
  new URL(action);

for (
  const [key, value]
  of params.entries()
) {
  u.searchParams.append(
    key,
    value
  );
}

console.log('');
console.log('=== SEARCH ===');
console.log(`GET ${u.href}`);

/*
 * REQUEST 2
 */
const search =
  await fetch(
    u.href,
    {
      redirect: 'follow',

      headers: {
        'User-Agent': UA,
        Accept:
          'text/html,*/*;q=0.5',

        Referer:
          first.url,

        ...(cookies
          ? { Cookie: cookies }
          : {})
      }
    }
  );

const html =
  await search.text();

console.log('');
console.log('=== RESPONSE ===');

console.log(
  `HTTP: ${search.status}`
);

console.log(
  `Final: ${search.url}`
);

console.log(
  `Type: ${
    search.headers.get('content-type') ?? '?'
  }`
);

console.log(
  `Bytes: ${html.length}`
);

if (!search.ok) {
  console.log('');
  console.log('=== ERROR BODY ===');

  console.log(
    clean(html)
      .slice(0, 3000)
  );

  throw new Error(
    `USP search HTTP ${search.status}`
  );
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
console.log(
  `Count: ${tables.length}`
);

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
      .map(x =>
        clean(x[1])
      )
      .filter(Boolean);

  const trs =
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
    `TR count: ${trs.length}`
  );

  const sample = [];

  for (
    const row
    of trs.slice(0, 12)
  ) {
    const cells =
      [...row[1].matchAll(
        /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      )]
        .map(x =>
          clean(x[1])
        )
        .filter(Boolean);

    if (!cells.length) {
      continue;
    }

    sample.push(cells);

    console.log(
      `ROW: ${cells.join(' | ')}`
    );
  }

  tableReport.push({
    headers,
    row_count:
      trs.length,
    sample
  });
}

/*
 * DETAIL / PROGRAMME LINKS
 */
const links = [];

for (
  const m of html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  let href;

  try {
    href =
      absolute(
        m[1],
        search.url
      );
  } catch {
    continue;
  }

  const text =
    clean(m[2]);

  if (
    /studijskiprogram|studij|program|detalj|pregled/i
      .test(
        `${href} ${text}`
      )
  ) {
    links.push({
      text,
      href
    });
  }
}

const uniqueLinks =
  [
    ...new Map(
      links.map(row => [
        row.href,
        row
      ])
    ).values()
  ];

console.log('');
console.log('=== RESULT / DETAIL LINKS ===');

console.log(
  `Count: ${uniqueLinks.length}`
);

for (
  const row
  of uniqueLinks.slice(0, 30)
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
 * DataTables / pagination signals.
 */
const technical =
  new Set();

for (
  const pattern of [
    /DataTable\s*\([^;]{0,2000}/gi,
    /dataTable\s*\([^;]{0,2000}/gi,
    /ajax\s*:\s*[^,}\n]{0,500}/gi,
    /serverSide\s*:\s*[^,}\n]+/gi,
    /processing\s*:\s*[^,}\n]+/gi,
    /url\s*:\s*["'][^"']+["']/gi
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
  of [...technical].slice(0, 50)
) {
  console.log(value);
}

/*
 * Useful textual signals.
 */
const plain =
  clean(html);

console.log('');
console.log('=== TEXT SIGNALS ===');

for (
  const term of [
    'informatika',
    'rezultat',
    'studijski program',
    'pronađeno',
    'ukupno'
  ]
) {
  const count =
    (
      plain.match(
        new RegExp(
          term,
          'gi'
        )
      ) ?? []
    ).length;

  console.log(
    `${term}: ${count}`
  );
}

const report = {
  version:
    'V5.85B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HR',

  country:
    'Croatia',

  source:
    'Upisnik studijskih programa',

  index:
    INDEX,

  action,

  query:
    'informatika',

  parameters:
    [...params.entries()],

  http_status:
    search.status,

  response_bytes:
    html.length,

  tables:
    tableReport,

  result_links:
    uniqueLinks,

  technical_signals:
    [...technical],

  status:
    tables.some(
      table =>
        table.row_count > 1
    )
      ? 'USP_SEARCH_RESULTS_FOUND'
      : uniqueLinks.length
        ? 'USP_RESULT_LINKS_FOUND'
        : 'USP_SEARCH_STRUCTURE_NEEDS_REVIEW',

  requests:
    2,

  pagination_followed:
    false,

  detail_requests:
    0,

  programme_collection:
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
console.log(' V5.85B RESULT');
console.log('======================================');

console.log(
  `Tables:            ${tables.length}`
);

console.log(
  `Result links:      ${uniqueLinks.length}`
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
console.log('🔒 EXACT FORM REPLAY');
console.log('🔒 ONLY naziv OVERRIDDEN');
console.log('🔒 NO PAGINATION FOLLOWED');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
