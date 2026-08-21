/**
 * UniMatch V5.97
 * CZECHIA — OFFICIAL CSV STRUCTURE AUDIT
 *
 * PURPOSE
 * -------
 * Re-run the official CSV export and inspect:
 * - probable encoding
 * - header
 * - row count
 * - column count
 * - programme type distribution
 * - candidate identity columns
 *
 * SAFETY
 * ------
 * - one catalogue GET
 * - one official CSV POST
 * - no pagination
 * - no detail requests
 * - no raw CSV saved
 * - no approval
 */

const PAGE =
  'https://regvssp.msmt.cz/registrvssp/csplist.aspx';

const UA =
  'UniMatch-V5.97-Czechia/1.0';

function attr(tag, name) {
  return (
    tag.match(
      new RegExp(
        `\\b${name}=["']([^"']*)["']`,
        'i'
      )
    )?.[1] ?? null
  );
}

function decodeHtml(value = '') {
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function buildParams(formHtml) {
  const params =
    new URLSearchParams();

  for (
    const m of formHtml.matchAll(
      /<input\b([^>]*)>/gi
    )
  ) {
    const tag = m[1];

    const name =
      attr(tag, 'name');

    if (!name) continue;

    const type =
      (attr(tag, 'type') || 'text')
        .toLowerCase();

    if (
      ['submit', 'button', 'image', 'file']
        .includes(type)
    ) {
      continue;
    }

    if (
      ['checkbox', 'radio'].includes(type) &&
      !/\bchecked\b/i.test(tag)
    ) {
      continue;
    }

    params.append(
      decodeHtml(name),
      decodeHtml(
        attr(tag, 'value') || ''
      )
    );
  }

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

  params.set(
    'ctl00$ContentPlaceHolder1$csv_btn',
    'Export CSV'
  );

  return params;
}

function parseCsv(text, sep = ';') {
  const rows = [];

  let row = [];
  let field = '';
  let quoted = false;

  for (
    let i = 0;
    i < text.length;
    i++
  ) {
    const ch = text[i];

    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }

      continue;
    }

    if (ch === '"') {
      quoted = true;
      continue;
    }

    if (ch === sep) {
      row.push(field);
      field = '';
      continue;
    }

    if (ch === '\n') {
      row.push(
        field.replace(/\r$/, '')
      );

      rows.push(row);

      row = [];
      field = '';
      continue;
    }

    field += ch;
  }

  if (
    field.length ||
    row.length
  ) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

console.log('');
console.log('======================================');
console.log(' V5.97 CZECHIA CSV STRUCTURE AUDIT');
console.log('======================================');

/*
 * REQUEST 1
 */
const page =
  await fetch(PAGE, {
    redirect: 'follow',

    headers: {
      'User-Agent': UA,
      Accept: 'text/html,*/*;q=0.5'
    }
  });

const html =
  await page.text();

console.log(
  `Page HTTP: ${page.status}`
);

if (!page.ok) {
  throw new Error(
    `Page HTTP ${page.status}`
  );
}

const form =
  html.match(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/i
  );

if (!form) {
  throw new Error(
    'Form not found'
  );
}

const action =
  new URL(
    decodeHtml(
      attr(form[1], 'action') ||
      PAGE
    ),
    page.url
  ).href;

const params =
  buildParams(form[2]);

/*
 * REQUEST 2
 */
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
        page.url
    },

    body:
      params.toString()
  });

const buffer =
  Buffer.from(
    await response.arrayBuffer()
  );

console.log(
  `Export HTTP: ${response.status}`
);

console.log(
  `Bytes: ${buffer.length}`
);

if (!response.ok) {
  throw new Error(
    `Export HTTP ${response.status}`
  );
}

/*
 * ENCODING CHECK
 *
 * Test UTF-8 and Windows-1250.
 */
const utf8 =
  buffer.toString('utf8');

const utf8Replacement =
  (utf8.match(/\uFFFD/g) ?? []).length;

let win1250 = null;
let win1250Available = false;

try {
  const iconv =
    await import('iconv-lite');

  win1250 =
    iconv.default.decode(
      buffer,
      'win1250'
    );

  win1250Available = true;
} catch {
  // iconv-lite may not be installed.
}

console.log('');
console.log('=== ENCODING ===');

console.log(
  `UTF-8 replacement chars: ${utf8Replacement}`
);

console.log(
  `Windows-1250 decoder available: ${win1250Available}`
);

let text =
  utf8;

let encoding =
  'utf8';

if (
  win1250Available &&
  utf8Replacement > 0
) {
  text =
    win1250;

  encoding =
    'windows-1250';
}

console.log(
  `Selected encoding: ${encoding}`
);

console.log('');
console.log('=== HEADER PREVIEW ===');

console.log(
  text
    .split(/\r?\n/)[0]
);

/*
 * STRUCTURE
 */
const parsed =
  parseCsv(text, ';')
    .filter(
      row =>
        row.some(
          cell =>
            String(cell).trim()
        )
    );

if (!parsed.length) {
  throw new Error(
    'CSV empty after parsing'
  );
}

const header =
  parsed[0].map(
    x => String(x).trim()
  );

const rows =
  parsed.slice(1);

console.log('');
console.log('=== STRUCTURE ===');

console.log(
  `Rows incl header: ${parsed.length}`
);

console.log(
  `Programme rows:   ${rows.length}`
);

console.log(
  `Columns:          ${header.length}`
);

console.log('');
console.log('=== HEADER ===');

header.forEach(
  (name, i) => {
    console.log(
      `${String(i).padStart(2)} | ${name}`
    );
  }
);

/*
 * Width distribution.
 */
const widths = {};

for (const row of rows) {
  widths[row.length] =
    (widths[row.length] ?? 0) + 1;
}

console.log('');
console.log('=== ROW WIDTHS ===');

for (
  const [width, count]
  of Object.entries(widths)
    .sort(
      (a, b) =>
        Number(a[0]) - Number(b[0])
    )
) {
  console.log(
    `${width} columns | ${count} rows`
  );
}

/*
 * Coverage.
 */
console.log('');
console.log('=== COLUMN COVERAGE ===');

for (
  let i = 0;
  i < header.length;
  i++
) {
  const count =
    rows.filter(
      row =>
        String(
          row[i] ?? ''
        ).trim()
    ).length;

  console.log(
    `${String(header[i]).padEnd(35)} ${count}/${rows.length}`
  );
}

/*
 * Important map.
 */
function findColumn(patterns) {
  return header.findIndex(
    name =>
      patterns.some(
        re =>
          re.test(name)
      )
  );
}

const idx = {
  kind:
    findColumn([
      /^DRUH$/i
    ]),

  newAccreditation:
    findColumn([
      /NOV.*AKREDITACE/i
    ]),

  combinedName:
    findColumn([
      /N.ZEV SP\/SO/i
    ]),

  type:
    findColumn([
      /^TYP SP$/i
    ]),

  name:
    findColumn([
      /^N.ZEV SP$/i
    ]),

  institution:
    findColumn([
      /VYSOK.*KOLA/i
    ]),

  faculty:
    findColumn([
      /^FAKULTA$/i
    ]),

  isced:
    findColumn([
      /ISCED-F/i
    ]),

  language:
    findColumn([
      /^JAZYK$/i
    ]),

  region:
    findColumn([
      /^KRAJ$/i
    ]),

  validUntil:
    findColumn([
      /PLATNOST.*AKREDITACE/i
    ])
};

console.log('');
console.log('=== IMPORTANT COLUMN MAP ===');

for (
  const [key, value]
  of Object.entries(idx)
) {
  console.log(
    `${key.padEnd(18)} ${
      value >= 0
        ? `${value} | ${header[value]}`
        : 'NOT FOUND'
    }`
  );
}

/*
 * Programme type distribution.
 */
console.log('');
console.log('=== PROGRAMME TYPES ===');

if (idx.type < 0) {
  console.log('TYPE COLUMN NOT FOUND');
} else {
  const dist = {};

  for (const row of rows) {
    const key =
      String(
        row[idx.type] ?? ''
      ).trim() ||
      '(missing)';

    dist[key] =
      (dist[key] ?? 0) + 1;
  }

  for (
    const [name, count]
    of Object.entries(dist)
      .sort(
        (a, b) =>
          b[1] - a[1]
      )
  ) {
    console.log(
      `${String(count).padStart(5)} | ${name}`
    );
  }
}

/*
 * Candidate identities.
 */
function value(row, index) {
  return index >= 0
    ? String(
        row[index] ?? ''
      ).trim()
    : '';
}

function identityAudit(label, indexes) {
  if (
    indexes.some(
      i => i < 0
    )
  ) {
    console.log(
      `${label}: SKIPPED`
    );
    return;
  }

  const keys =
    rows.map(
      row =>
        indexes
          .map(
            i => value(row, i)
          )
          .join(' || ')
    );

  const unique =
    new Set(keys).size;

  console.log(
    `${label}: unique=${unique} duplicates=${rows.length - unique}`
  );
}

console.log('');
console.log('=== IDENTITY AUDIT ===');

identityAudit(
  'name + institution + faculty + type + language',
  [
    idx.name,
    idx.institution,
    idx.faculty,
    idx.type,
    idx.language
  ]
);

identityAudit(
  'combinedName + institution + faculty + language',
  [
    idx.combinedName,
    idx.institution,
    idx.faculty,
    idx.language
  ]
);

identityAudit(
  'name + institution + faculty + type + language + validUntil',
  [
    idx.name,
    idx.institution,
    idx.faculty,
    idx.type,
    idx.language,
    idx.validUntil
  ]
);

console.log('');
console.log('=== SAMPLE ===');

for (
  const row
  of rows.slice(0, 8)
) {
  console.log('');
  console.log(
    JSON.stringify(
      Object.fromEntries(
        header.map(
          (h, i) => [
            h,
            row[i] ?? ''
          ]
        )
      ),
      null,
      2
    )
  );
}

console.log('');
console.log('======================================');
console.log(' V5.97 COMPLETE');
console.log('======================================');

console.log(
  `Programme rows: ${rows.length}`
);

console.log(
  `Encoding:       ${encoding}`
);

console.log('🔒 AUDIT ONLY');
console.log('🔒 CSV NOT SAVED');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
