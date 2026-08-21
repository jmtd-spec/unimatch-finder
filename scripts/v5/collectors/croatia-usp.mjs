/**
 * UniMatch V5.88
 * CROATIA — USP OFFICIAL CSV COLLECTOR
 *
 * FLOW
 * ----
 * 1. Load official search form.
 * 2. Replay it with NO programme-name restriction.
 * 3. Extract unique input[name="sifre"] values.
 * 4. POST those exact sifre to /usp/createCsv.
 * 5. Save raw CSV + metadata.
 *
 * SAFETY
 * ------
 * - requires V5.87 human approval
 * - official USP only
 * - one full search
 * - one CSV export
 * - no pagination crawling
 * - no detail requests
 * - no normalization
 * - no Supabase / App.tsx / Matching
 */

import fs from 'node:fs';
import path from 'node:path';

const APPROVAL =
  'scripts/data/v5-compliance/v587-croatia-approved-source.json';

const INDEX =
  'https://hko.srce.hr/usp/index';

const RAW_CSV =
  'scripts/data/v5-raw/croatia/usp-study-programmes.csv';

const META =
  'scripts/data/v5-raw/croatia/usp-study-programmes.meta.json';

const STATE =
  'scripts/data/v5-state/v588-croatia-usp.json';

const UA =
  'UniMatch-V5.88-Croatia-USP-collector/1.0';

function readJson(file) {
  return JSON.parse(
    fs.readFileSync(file, 'utf8')
  );
}

function writeAtomic(file, data) {
  fs.mkdirSync(
    path.dirname(file),
    { recursive: true }
  );

  const tmp =
    `${file}.tmp`;

  fs.writeFileSync(
    tmp,
    data
  );

  fs.renameSync(
    tmp,
    file
  );
}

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
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function abs(value, base) {
  return new URL(
    String(value ?? '')
      .replace(/&amp;/gi, '&'),
    base
  ).href;
}

function buildFormParams(formBody) {
  const params =
    new URLSearchParams();

  for (
    const m of formBody.matchAll(
      /<input\b([^>]*)>/gi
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
        : String(a.value ?? '')
    );
  }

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

    if (!selected.length) {
      selected =
        [options[0]];
    }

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

  return params;
}

/*
 * APPROVAL
 */
if (!fs.existsSync(APPROVAL)) {
  throw new Error(
    `Missing approval: ${APPROVAL}`
  );
}

const approval =
  readJson(APPROVAL);

if (
  approval.countryCode !== 'HR' ||
  approval.human_approved !== true ||
  approval.collection_enabled !== true ||
  approval.bounded_csv_verified !== true
) {
  throw new Error(
    'Croatia collection is not approved'
  );
}

console.log('');
console.log('======================================');
console.log(' V5.88 CROATIA USP COLLECTOR');
console.log('======================================');

console.log(`Source: ${approval.source_name}`);
console.log(`Approved: ${approval.human_approved}`);

/*
 * REQUEST 1 — official form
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

console.log('');
console.log(`Index HTTP: ${first.status}`);

if (!first.ok) {
  throw new Error(
    `Index HTTP ${first.status}`
  );
}

const form =
  indexHtml.match(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/i
  );

if (!form) {
  throw new Error(
    'Official USP form not found'
  );
}

const formAttrs =
  attrs(form[1]);

const params =
  buildFormParams(form[2]);

/*
 * Full official search:
 * remove only programme-name restriction.
 */
params.delete('naziv');
params.set('naziv', '');

const action =
  abs(
    formAttrs.action ||
    '/usp/pretrazivanje',
    first.url
  );

const searchUrl =
  new URL(action);

for (
  const [key, value]
  of params.entries()
) {
  searchUrl.searchParams.append(
    key,
    value
  );
}

/*
 * REQUEST 2 — full search
 */
console.log('');
console.log('=== FULL SEARCH ===');
console.log(searchUrl.href);

const search =
  await fetch(
    searchUrl.href,
    {
      redirect: 'follow',

      headers: {
        'User-Agent': UA,
        Accept: 'text/html,*/*;q=0.5',
        Referer: first.url
      }
    }
  );

const html =
  await search.text();

console.log(`HTTP:  ${search.status}`);
console.log(`Bytes: ${html.length}`);

if (!search.ok) {
  throw new Error(
    `Search HTTP ${search.status}`
  );
}

/*
 * Extract exact USP export identifiers.
 */
const allSifre = [];

for (
  const m of html.matchAll(
    /<input\b([^>]*)>/gi
  )
) {
  const a =
    attrs(m[1]);

  if (a.name !== 'sifre') {
    continue;
  }

  const value =
    String(
      a.value ?? ''
    ).trim();

  if (value) {
    allSifre.push(value);
  }
}

const sifre =
  [...new Set(allSifre)];

console.log('');
console.log('=== EXPORT IDENTIFIERS ===');

console.log(
  `Raw sifre:    ${allSifre.length}`
);

console.log(
  `Unique sifre: ${sifre.length}`
);

if (!sifre.length) {
  throw new Error(
    'No export sifre found'
  );
}

/*
 * Build exact official export request.
 */
const exportParams =
  new URLSearchParams();

for (const value of sifre) {
  exportParams.append(
    'sifre',
    value
  );
}

const EXPORT =
  approval.export_endpoint;

console.log('');
console.log('=== CSV EXPORT ===');
console.log(`POST ${EXPORT}`);
console.log(`sifre=${sifre.length}`);

/*
 * REQUEST 3 — one official CSV export
 */
const response =
  await fetch(
    EXPORT,
    {
      method: 'POST',
      redirect: 'follow',

      headers: {
        'User-Agent': UA,

        Accept:
          'text/csv,application/csv,text/plain,application/octet-stream,*/*;q=0.5',

        'Content-Type':
          'application/x-www-form-urlencoded; charset=UTF-8',

        Referer:
          search.url,

        'X-Requested-With':
          'XMLHttpRequest'
      },

      body:
        exportParams.toString()
    }
  );

const buffer =
  Buffer.from(
    await response.arrayBuffer()
  );

const type =
  response.headers.get(
    'content-type'
  ) ?? '';

const disposition =
  response.headers.get(
    'content-disposition'
  ) ?? '';

console.log('');
console.log('=== EXPORT RESPONSE ===');

console.log(
  `HTTP: ${response.status}`
);

console.log(
  `Type: ${type || '?'}`
);

console.log(
  `Disposition: ${disposition || 'NONE'}`
);

console.log(
  `Bytes: ${buffer.length}`
);

if (!response.ok) {
  throw new Error(
    `CSV export HTTP ${response.status}`
  );
}

const text =
  buffer
    .toString('utf8')
    .replace(/\u0000/g, '');

const lines =
  text
    .replace(/\r/g, '')
    .split('\n')
    .filter(
      line =>
        line.trim().length
    );

const looksCsv =
  /csv/i.test(type) ||
  /csv/i.test(disposition) ||
  (
    lines.length >= 2 &&
    /[;,\t]/.test(
      lines[0]
    )
  );

if (!looksCsv) {
  throw new Error(
    'Export does not look like CSV'
  );
}

console.log('');
console.log('=== CSV SUMMARY ===');

console.log(
  `Non-empty lines: ${lines.length}`
);

console.log(
  `Header: ${lines[0]?.slice(0, 1000) ?? '?'}`
);

/*
 * Save RAW CSV exactly as returned.
 */
writeAtomic(
  RAW_CSV,
  buffer
);

const meta = {
  version:
    'V5.88',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HR',

  country:
    'Croatia',

  source_name:
    approval.source_name,

  source_url:
    approval.source_url,

  collection_method:
    approval.collection_method,

  search_endpoint:
    approval.search_endpoint,

  export_endpoint:
    approval.export_endpoint,

  raw_sifre_count:
    allSifre.length,

  unique_sifre_count:
    sifre.length,

  csv_nonempty_lines:
    lines.length,

  estimated_programme_rows:
    Math.max(
      0,
      lines.length - 1
    ),

  content_type:
    type,

  content_disposition:
    disposition,

  bytes:
    buffer.length,

  complete:
    lines.length - 1 === sifre.length,

  raw_file:
    RAW_CSV
};

writeAtomic(
  META,
  JSON.stringify(
    meta,
    null,
    2
  ) + '\n'
);

writeAtomic(
  STATE,
  JSON.stringify(
    {
      version:
        'V5.88',

      generated_at:
        new Date().toISOString(),

      countryCode:
        'HR',

      status:
        meta.complete
          ? 'COLLECTION_COMPLETE'
          : 'COLLECTION_NEEDS_REVIEW',

      unique_sifre:
        sifre.length,

      csv_programme_rows:
        meta.estimated_programme_rows,

      raw_file:
        RAW_CSV,

      meta_file:
        META
    },
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.88 COLLECTION RESULT');
console.log('======================================');

console.log(
  `Unique sifre:     ${sifre.length}`
);

console.log(
  `CSV programme rows: ${meta.estimated_programme_rows}`
);

console.log(
  `Complete:         ${meta.complete}`
);

console.log('');
console.log(
  `Created: ${RAW_CSV}`
);

console.log(
  `Created: ${META}`
);

console.log('');
console.log(
  meta.complete
    ? '✅ CROATIA COLLECTION COMPLETE'
    : '⚠️ CROATIA COLLECTION NEEDS REVIEW'
);

console.log('');
console.log('🔒 USP ONLY');
console.log('🔒 RAW CSV PRESERVED');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO PAGINATION CRAWL');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
