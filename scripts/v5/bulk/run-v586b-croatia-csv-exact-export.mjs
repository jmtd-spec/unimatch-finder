/**
 * UniMatch V5.86B
 * CROATIA — EXACT BOUNDED CSV EXPORT
 *
 * PURPOSE
 * -------
 * 1. Replay official USP search form.
 * 2. Search ONLY naziv=informatika.
 * 3. Extract the exact hidden input[name="sifre"] values generated
 *    by the result page.
 * 4. POST ONLY those sifre to /usp/createCsv.
 *
 * NO full catalogue.
 * NO pagination.
 * NO detail requests.
 * NO raw export retained.
 */

import fs from 'node:fs';

const INDEX =
  'https://hko.srce.hr/usp/index';

const OUTPUT =
  'scripts/data/v5-discovery/v586b-croatia-csv-exact-export.json';

const UA =
  'UniMatch-V5.86B-Croatia-USP/1.0';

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
      selected = [options[0]];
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

console.log('');
console.log('======================================');
console.log(' V5.86B CROATIA EXACT CSV EXPORT');
console.log('======================================');

/*
 * REQUEST 1 — official form
 */
const first =
  await fetch(INDEX, {
    redirect: 'follow',

    headers: {
      'User-Agent': UA,
      Accept:
        'text/html,*/*;q=0.5'
    }
  });

const indexHtml =
  await first.text();

console.log(
  `Index HTTP: ${first.status}`
);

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
    'Official USP search form not found'
  );
}

const formAttrs =
  attrs(form[1]);

const params =
  buildFormParams(form[2]);

params.delete('naziv');

params.set(
  'naziv',
  'informatika'
);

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
 * REQUEST 2 — bounded search
 */
console.log('');
console.log('=== SEARCH ===');

console.log(
  searchUrl.href
);

const search =
  await fetch(
    searchUrl.href,
    {
      redirect: 'follow',

      headers: {
        'User-Agent': UA,

        Accept:
          'text/html,*/*;q=0.5',

        Referer:
          first.url
      }
    }
  );

const html =
  await search.text();

console.log(
  `HTTP:  ${search.status}`
);

console.log(
  `Bytes: ${html.length}`
);

if (!search.ok) {
  throw new Error(
    `Search HTTP ${search.status}`
  );
}

/*
 * EXACT EXPORT IDENTIFIERS
 *
 * This is what USP's own Javascript reads:
 *
 *   input[name="sifre"]
 */
const sifre = [];

for (
  const m of html.matchAll(
    /<input\b([^>]*)>/gi
  )
) {
  const a =
    attrs(m[1]);

  if (
    a.name !== 'sifre'
  ) {
    continue;
  }

  const value =
    String(
      a.value ?? ''
    ).trim();

  if (value) {
    sifre.push(value);
  }
}

console.log('');
console.log('=== SIFRE ===');

console.log(
  `Found: ${sifre.length}`
);

console.log(
  `Unique: ${new Set(sifre).size}`
);

for (
  const value
  of sifre.slice(0, 50)
) {
  console.log(value);
}

if (!sifre.length) {
  /*
   * Give useful context if our regex missed the markup.
   */
  const pos =
    html.indexOf(
      'name="sifre"'
    );

  console.log('');
  console.log('=== SIFRE CONTEXT ===');

  console.log(
    pos >= 0
      ? html
          .slice(
            Math.max(
              0,
              pos - 1500
            ),
            pos + 3000
          )
          .replace(/\s+/g, ' ')
      : 'NO name="sifre" FOUND'
  );

  throw new Error(
    'No sifre values discovered'
  );
}

/*
 * Build exactly what the official page sends:
 *
 * $.param({ sifre: sifre }, true)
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
  'https://hko.srce.hr/usp/createCsv';

console.log('');
console.log('=== EXPORT REQUEST ===');

console.log(
  `POST ${EXPORT}`
);

console.log(
  `sifre count: ${sifre.length}`
);

console.log(
  `Body bytes: ${Buffer.byteLength(exportParams.toString())}`
);

/*
 * REQUEST 3 — bounded CSV export
 */
const response =
  await fetch(
    EXPORT,
    {
      method:
        'POST',

      redirect:
        'follow',

      headers: {
        'User-Agent':
          UA,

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

/*
 * Diagnostic only.
 * Do not persist CSV.
 */
const utf8 =
  buffer
    .toString('utf8')
    .replace(/\u0000/g, '');

console.log('');
console.log('=== CSV PREVIEW ===');

console.log(
  utf8.slice(
    0,
    7000
  )
);

const lines =
  utf8
    .replace(/\r/g, '')
    .split('\n')
    .filter(
      line =>
        line.trim().length
    );

console.log('');
console.log('=== CSV STRUCTURE ===');

console.log(
  `Non-empty lines: ${lines.length}`
);

for (
  const line
  of lines.slice(0, 15)
) {
  console.log(
    line.slice(0, 1200)
  );
}

const looksCsv =
  response.ok &&
  (
    /csv/i.test(type) ||
    /csv/i.test(disposition) ||
    (
      lines.length >= 2 &&
      /[;,\t]/.test(
        lines[0]
      )
    )
  );

const report = {
  version:
    'V5.86B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HR',

  country:
    'Croatia',

  source:
    'Upisnik studijskih programa',

  bounded_query:
    'informatika',

  search_http:
    search.status,

  sifre_count:
    sifre.length,

  unique_sifre:
    new Set(sifre).size,

  export_endpoint:
    EXPORT,

  export_http:
    response.status,

  content_type:
    type,

  content_disposition:
    disposition,

  bytes:
    buffer.length,

  preview_nonempty_lines:
    lines.length,

  looks_csv:
    looksCsv,

  status:
    looksCsv
      ? 'OFFICIAL_BOUNDED_CSV_EXPORT_VERIFIED'
      : response.ok
        ? 'CSV_RESPONSE_NEEDS_REVIEW'
        : 'CSV_EXPORT_FAILED',

  raw_csv_saved:
    false,

  full_catalogue:
    false,

  programme_collection:
    false,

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
console.log(' V5.86B RESULT');
console.log('======================================');

console.log(
  `Sifre:       ${sifre.length}`
);

console.log(
  `Unique:      ${new Set(sifre).size}`
);

console.log(
  `Export HTTP: ${response.status}`
);

console.log(
  `Looks CSV:   ${looksCsv}`
);

console.log(
  `Lines:       ${lines.length}`
);

console.log(
  `Status:      ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 BOUNDED informatika ONLY');
console.log('🔒 EXACT USP sifre EXPORT');
console.log('🔒 NO FULL CATALOGUE');
console.log('🔒 CSV NOT SAVED');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
