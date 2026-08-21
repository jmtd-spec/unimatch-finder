/**
 * UniMatch V5.96
 * CZECHIA — OFFICIAL REGISTER CSV EXPORT PROBE
 *
 * PURPOSE
 * -------
 * Verify whether the official MŠMT Czech study-programme register
 * can export its current result set as CSV.
 *
 * SAFETY
 * ------
 * - one catalogue-page GET
 * - one CSV export POST
 * - no pagination
 * - no detail requests
 * - CSV response NOT saved
 * - no automatic approval
 */

const PAGE =
  'https://regvssp.msmt.cz/registrvssp/csplist.aspx';

const UA =
  'UniMatch-V5.96-Czechia/1.0';

console.log('======================================');
console.log(' V5.96 CZECHIA CSV EXPORT PROBE');
console.log('======================================');

const first = await fetch(PAGE, {
  redirect: 'follow',
  headers: {
    'User-Agent': UA,
    Accept: 'text/html,*/*;q=0.5'
  }
});

const html = await first.text();

console.log(`Page HTTP: ${first.status}`);
console.log(`Page final: ${first.url}`);
console.log(`Page bytes: ${html.length}`);

function attr(tag, name) {
  const re =
    new RegExp(
      `\\b${name}=["']([^"']*)["']`,
      'i'
    );

  return tag.match(re)?.[1] ?? null;
}

function decodeHtml(value = '') {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

const formMatch =
  html.match(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/i
  );

if (!formMatch) {
  throw new Error('Form not found');
}

const formAttrs =
  formMatch[1];

const formHtml =
  formMatch[2];

const method =
  (attr(formAttrs, 'method') || 'GET')
    .toUpperCase();

const actionRaw =
  attr(formAttrs, 'action') || first.url;

const action =
  new URL(
    decodeHtml(actionRaw),
    first.url
  ).href;

console.log('');
console.log('=== FORM ===');
console.log(`Method: ${method}`);
console.log(`Action: ${action}`);

const params =
  new URLSearchParams();

for (
  const m of formHtml.matchAll(
    /<input\b([^>]*)>/gi
  )
) {
  const tag = m[1];

  const type =
    (attr(tag, 'type') || 'text')
      .toLowerCase();

  const name =
    attr(tag, 'name');

  if (!name) continue;

  if (
    type === 'submit' ||
    type === 'button' ||
    type === 'image' ||
    type === 'file'
  ) {
    continue;
  }

  if (
    (type === 'checkbox' ||
      type === 'radio') &&
    !/\bchecked\b/i.test(tag)
  ) {
    continue;
  }

  params.append(
    decodeHtml(name),
    decodeHtml(attr(tag, 'value') || '')
  );
}

/*
 * Preserve SELECT state exactly as rendered.
 */
for (
  const m of formHtml.matchAll(
    /<select\b([^>]*)>([\s\S]*?)<\/select>/gi
  )
) {
  const name =
    attr(m[1], 'name');

  if (!name) continue;

  const options =
    [...m[2].matchAll(
      /<option\b([^>]*)>([\s\S]*?)<\/option>/gi
    )];

  if (!options.length) continue;

  const selected =
    options.find(
      x => /\bselected\b/i.test(x[1])
    ) || options[0];

  params.append(
    decodeHtml(name),
    decodeHtml(
      attr(selected[1], 'value') || ''
    )
  );
}

/*
 * Exact official CSV submit button discovered in V5.95.
 */
params.set(
  'ctl00$ContentPlaceHolder1$csv_btn',
  'Export CSV'
);

console.log('');
console.log('=== EXPORT BUTTON ===');
console.log(
  'ctl00$ContentPlaceHolder1$csv_btn'
);

console.log('');
console.log('=== EXPORT REQUEST ===');
console.log('Method: POST');
console.log(`URL: ${action}`);

const response =
  await fetch(action, {
    method: 'POST',
    redirect: 'follow',

    headers: {
      'User-Agent': UA,

      Accept:
        'text/csv,application/csv,text/plain,application/octet-stream,*/*;q=0.5',

      'Content-Type':
        'application/x-www-form-urlencoded',

      Referer:
        first.url
    },

    body:
      params.toString()
  });

const bytes =
  Buffer.from(
    await response.arrayBuffer()
  );

const type =
  response.headers.get(
    'content-type'
  ) || '';

const disposition =
  response.headers.get(
    'content-disposition'
  ) || '';

console.log('');
console.log('=== EXPORT RESPONSE ===');

console.log(
  `HTTP: ${response.status}`
);

console.log(
  `Final: ${response.url}`
);

console.log(
  `Type: ${type || 'NONE'}`
);

console.log(
  `Disposition: ${disposition || 'NONE'}`
);

console.log(
  `Bytes: ${bytes.length}`
);

const preview =
  bytes
    .subarray(0, 12000)
    .toString('utf8');

const firstLines =
  preview
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(x => x.trim())
    .slice(0, 15);

const htmlLike =
  /^\s*<!doctype html|^\s*<html/i
    .test(preview);

const dispositionCsv =
  /\.csv\b/i.test(disposition);

const typeCsv =
  /csv/i.test(type);

const delimiterLike =
  firstLines.length >= 2 &&
  firstLines
    .slice(0, Math.min(5, firstLines.length))
    .every(
      line =>
        line.includes(';') ||
        line.includes(',') ||
        line.includes('\t')
    );

const looksCsv =
  response.ok &&
  !htmlLike &&
  (
    dispositionCsv ||
    typeCsv ||
    delimiterLike
  );

console.log('');
console.log('=== PREVIEW ===');

for (
  const line
  of firstLines
) {
  console.log(
    line.slice(0, 1000)
  );
}

console.log('');
console.log('=== DETECTION ===');

console.log(
  `HTML-like:       ${htmlLike}`
);

console.log(
  `Disposition CSV: ${dispositionCsv}`
);

console.log(
  `Content-Type CSV:${typeCsv}`
);

console.log(
  `Delimiter-like:  ${delimiterLike}`
);

console.log(
  `Looks CSV:       ${looksCsv}`
);

console.log('');
console.log('======================================');
console.log(' V5.96 RESULT');
console.log('======================================');

console.log(
  `Export HTTP: ${response.status}`
);

console.log(
  `Looks CSV:   ${looksCsv}`
);

console.log(
  `Bytes:       ${bytes.length}`
);

console.log(
  `Status:      ${
    looksCsv
      ? 'OFFICIAL_CSV_EXPORT_VERIFIED'
      : 'CSV_EXPORT_NOT_VERIFIED'
  }`
);

console.log('');
console.log('🔒 ONE CSV EXPORT REQUEST ONLY');
console.log('🔒 CSV RESPONSE NOT SAVED');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 RO DEFERRED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
