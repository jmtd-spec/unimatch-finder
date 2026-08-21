/**
 * UniMatch V5.86
 * CROATIA — OFFICIAL USP CSV EXPORT PROBE
 *
 * PURPOSE
 * -------
 * Verify the official /usp/createCsv export mechanism using
 * the SAME bounded query:
 *
 *   naziv=informatika
 *
 * SAFETY
 * ------
 * - bounded query only
 * - no empty/full-catalogue query
 * - one index request
 * - one bounded search request
 * - one CSV export request maximum
 * - no pagination
 * - no detail requests
 * - no automatic approval
 */

import fs from 'node:fs';

const INDEX =
  'https://hko.srce.hr/usp/index';

const OUTPUT =
  'scripts/data/v5-discovery/v586-croatia-csv-export-probe.json';

const UA =
  'UniMatch-V5.86-Croatia-USP/1.0';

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

function absolute(value, base) {
  return new URL(
    String(value || '').replace(/&amp;/gi, '&'),
    base
  ).href;
}

function buildSuccessfulControls(formBody) {
  const params =
    new URLSearchParams();

  for (
    const m of formBody.matchAll(
      /<input\b([^>]*)>/gi
    )
  ) {
    const a = attrs(m[1]);

    if (!a.name || 'disabled' in a) {
      continue;
    }

    const type =
      String(a.type ?? 'text').toLowerCase();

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
    const a = attrs(m[1]);

    if (!a.name || 'disabled' in a) {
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
      selected = selected.slice(0, 1);
    }

    for (const option of selected) {
      const oa = attrs(option[1]);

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
console.log(' V5.86 CROATIA CSV EXPORT PROBE');
console.log('======================================');

/*
 * REQUEST 1 — official form
 */
const index =
  await fetch(INDEX, {
    redirect: 'follow',
    headers: {
      'User-Agent': UA,
      Accept: 'text/html,*/*;q=0.5'
    }
  });

const indexHtml =
  await index.text();

console.log(`Index HTTP: ${index.status}`);

if (!index.ok) {
  throw new Error(
    `Index HTTP ${index.status}`
  );
}

const cookies =
  typeof index.headers.getSetCookie === 'function'
    ? index.headers
        .getSetCookie()
        .map(v => v.split(';')[0])
        .join('; ')
    : '';

const form =
  indexHtml.match(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/i
  );

if (!form) {
  throw new Error('USP form not found');
}

const formAttrs =
  attrs(form[1]);

const params =
  buildSuccessfulControls(form[2]);

params.delete('naziv');
params.set('naziv', 'informatika');

const action =
  absolute(
    formAttrs.action || '/usp/pretrazivanje',
    index.url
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

console.log(`Search: ${searchUrl.href}`);

/*
 * REQUEST 2 — bounded search
 */
const search =
  await fetch(searchUrl.href, {
    redirect: 'follow',

    headers: {
      'User-Agent': UA,
      Accept: 'text/html,*/*;q=0.5',
      Referer: index.url,

      ...(cookies
        ? { Cookie: cookies }
        : {})
    }
  });

const searchHtml =
  await search.text();

console.log(`Search HTTP: ${search.status}`);
console.log(`Search bytes: ${searchHtml.length}`);

if (!search.ok) {
  throw new Error(
    `Search HTTP ${search.status}`
  );
}

/*
 * Inspect exact createCsv JavaScript/form context.
 */
console.log('');
console.log('=== CREATE CSV CONTEXT ===');

const csvContexts = [];

for (
  const m of searchHtml.matchAll(
    /.{0,1000}createCsv.{0,2000}/gis
  )
) {
  const value =
    m[0]
      .replace(/\s+/g, ' ')
      .trim();

  csvContexts.push(value);

  console.log(
    value.slice(0, 3000)
  );

  console.log('---');
}

if (!csvContexts.length) {
  throw new Error(
    'createCsv signal not found'
  );
}

/*
 * Detect whether createCsv appears to be GET or POST,
 * and capture surrounding forms if present.
 */
const forms =
  [...searchHtml.matchAll(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/gi
  )];

const csvForms = [];

for (const f of forms) {
  const a = attrs(f[1]);

  const combined =
    `${f[1]} ${f[2]}`;

  if (!/createCsv/i.test(combined)) {
    continue;
  }

  csvForms.push({
    method:
      String(a.method ?? 'GET').toUpperCase(),

    action:
      a.action
        ? absolute(a.action, search.url)
        : null,

    html:
      combined
        .replace(/\s+/g, ' ')
        .slice(0, 5000)
  });
}

console.log('');
console.log('=== CSV FORMS ===');
console.log(`Count: ${csvForms.length}`);

for (
  const [i, f]
  of csvForms.entries()
) {
  console.log('');
  console.log(`Form ${i + 1}`);
  console.log(`Method: ${f.method}`);
  console.log(`Action: ${f.action}`);
  console.log(f.html);
}

/*
 * Determine export invocation from JS.
 */
let exportMethod = null;
let exportUrl = null;
let exportBody = null;

const ajaxBlock =
  searchHtml.match(
    /\$\.ajax\s*\(\s*\{[\s\S]{0,5000}?createCsv[\s\S]{0,5000}?\}\s*\)/i
  );

if (ajaxBlock) {
  const block =
    ajaxBlock[0];

  const urlMatch =
    block.match(
      /url\s*:\s*["']([^"']*createCsv[^"']*)["']/i
    );

  const typeMatch =
    block.match(
      /(?:type|method)\s*:\s*["']([^"']+)["']/i
    );

  if (urlMatch) {
    exportUrl =
      absolute(
        urlMatch[1],
        search.url
      );
  }

  if (typeMatch) {
    exportMethod =
      typeMatch[1].toUpperCase();
  }

  console.log('');
  console.log('=== AJAX EXPORT DETECTED ===');
  console.log(`Method: ${exportMethod ?? '?'}`);
  console.log(`URL:    ${exportUrl ?? '?'}`);
}

/*
 * Form-based export takes precedence if explicit.
 */
if (
  !exportUrl &&
  csvForms.length
) {
  exportMethod =
    csvForms[0].method;

  exportUrl =
    csvForms[0].action;
}

/*
 * Fallback only for the URL already explicitly observed
 * in V5.85B.
 */
if (!exportUrl) {
  exportUrl =
    absolute(
      '/usp/createCsv',
      search.url
    );
}

if (!exportMethod) {
  /*
   * Do NOT guess POST.
   *
   * The discovered endpoint is probed as GET with the
   * exact bounded search parameters.
   */
  exportMethod = 'GET';
}

console.log('');
console.log('=== EXPORT REQUEST ===');
console.log(`Method: ${exportMethod}`);
console.log(`Base:   ${exportUrl}`);

/*
 * Keep the export bounded to informatika.
 */
if (exportMethod === 'GET') {
  const u =
    new URL(exportUrl);

  for (
    const [key, value]
    of params.entries()
  ) {
    u.searchParams.append(
      key,
      value
    );
  }

  exportUrl = u.href;
} else if (exportMethod === 'POST') {
  exportBody =
    params.toString();
}

console.log(`URL: ${exportUrl}`);

if (exportBody) {
  console.log(
    `Body: ${exportBody}`
  );
}

/*
 * REQUEST 3 — one bounded export request
 */
const exportResponse =
  await fetch(exportUrl, {
    method: exportMethod,
    redirect: 'follow',

    headers: {
      'User-Agent': UA,
      Accept:
        'text/csv,application/csv,text/plain,application/octet-stream,*/*;q=0.5',

      Referer:
        search.url,

      ...(cookies
        ? { Cookie: cookies }
        : {}),

      ...(exportBody
        ? {
            'Content-Type':
              'application/x-www-form-urlencoded'
          }
        : {})
    },

    ...(exportBody
      ? { body: exportBody }
      : {})
  });

const buffer =
  Buffer.from(
    await exportResponse.arrayBuffer()
  );

const type =
  exportResponse.headers.get(
    'content-type'
  ) ?? '';

const disposition =
  exportResponse.headers.get(
    'content-disposition'
  ) ?? '';

console.log('');
console.log('=== EXPORT RESPONSE ===');

console.log(
  `HTTP: ${exportResponse.status}`
);

console.log(
  `Final: ${exportResponse.url}`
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
 * Do not save the exported dataset.
 */
const preview =
  buffer
    .subarray(0, 12000)
    .toString('utf8');

console.log('');
console.log('=== EXPORT PREVIEW ===');

console.log(
  preview
    .replace(/\u0000/g, '')
    .slice(0, 6000)
);

const lines =
  preview
    .replace(/\r/g, '')
    .split('\n')
    .filter(line =>
      line.trim().length
    );

console.log('');
console.log('=== PREVIEW STRUCTURE ===');

console.log(
  `Non-empty preview lines: ${lines.length}`
);

for (
  const line
  of lines.slice(0, 12)
) {
  console.log(
    line.slice(0, 1000)
  );
}

const looksCsv =
  /csv/i.test(type) ||
  /csv/i.test(disposition) ||
  (
    lines.length >= 2 &&
    /[,;\t]/.test(lines[0])
  );

const report = {
  version:
    'V5.86',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HR',

  source:
    'Upisnik studijskih programa',

  bounded_query: {
    naziv:
      'informatika'
  },

  search_http:
    search.status,

  search_bytes:
    searchHtml.length,

  csv_contexts:
    csvContexts,

  csv_forms:
    csvForms,

  export: {
    method:
      exportMethod,

    url:
      exportUrl,

    http_status:
      exportResponse.status,

    content_type:
      type,

    content_disposition:
      disposition,

    bytes:
      buffer.length,

    looks_csv:
      looksCsv,

    preview_lines:
      lines.slice(0, 20)
  },

  raw_export_saved:
    false,

  full_catalogue_requested:
    false,

  pagination_followed:
    false,

  detail_requests:
    0,

  status:
    exportResponse.ok && looksCsv
      ? 'OFFICIAL_BOUNDED_CSV_EXPORT_VERIFIED'
      : exportResponse.ok
        ? 'EXPORT_RESPONSE_NEEDS_REVIEW'
        : 'EXPORT_REQUEST_FAILED'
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
console.log(' V5.86 RESULT');
console.log('======================================');

console.log(
  `Export HTTP: ${exportResponse.status}`
);

console.log(
  `Looks CSV:   ${looksCsv}`
);

console.log(
  `Bytes:       ${buffer.length}`
);

console.log(
  `Status:      ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 BOUNDED informatika QUERY ONLY');
console.log('🔒 ONE EXPORT REQUEST ONLY');
console.log('🔒 RAW EXPORT NOT SAVED');
console.log('🔒 NO FULL-CATALOGUE QUERY');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
