/**
 * UniMatch V5.97B
 * CZECHIA — ENCODING + PHYSICAL ROW AUDIT
 *
 * PURPOSE
 * -------
 * Resolve two open questions from V5.97:
 *
 * 1. Correct character encoding.
 * 2. Why parsed rows = 5246 while register count = 5134.
 *
 * SAFETY
 * ------
 * - one catalogue GET
 * - one official CSV POST
 * - audit only
 * - CSV not saved
 * - no pagination
 * - no approval
 */

const PAGE =
  'https://regvssp.msmt.cz/registrvssp/csplist.aspx';

const UA =
  'UniMatch-V5.97B-Czechia/1.0';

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

function htmlDecode(value = '') {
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
    const tag =
      m[1];

    const name =
      attr(tag, 'name');

    if (!name) continue;

    const type =
      (
        attr(tag, 'type') ||
        'text'
      ).toLowerCase();

    if (
      [
        'submit',
        'button',
        'image',
        'file'
      ].includes(type)
    ) {
      continue;
    }

    if (
      (
        type === 'checkbox' ||
        type === 'radio'
      ) &&
      !/\bchecked\b/i.test(tag)
    ) {
      continue;
    }

    params.append(
      htmlDecode(name),
      htmlDecode(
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

    if (!options.length) {
      continue;
    }

    const selected =
      options.find(
        x =>
          /\bselected\b/i.test(
            x[1]
          )
      ) ||
      options[0];

    params.append(
      htmlDecode(name),
      htmlDecode(
        attr(
          selected[1],
          'value'
        ) || ''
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
    const ch =
      text[i];

    if (quoted) {
      if (ch === '"') {
        if (
          text[i + 1] === '"'
        ) {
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
console.log(' V5.97B CZECHIA ENCODING + ROW AUDIT');
console.log('======================================');

/*
 * REQUEST 1
 */
const page =
  await fetch(PAGE, {
    redirect: 'follow',

    headers: {
      'User-Agent': UA,
      Accept:
        'text/html,*/*;q=0.5'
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
    htmlDecode(
      attr(
        form[1],
        'action'
      ) || PAGE
    ),
    page.url
  ).href;

const params =
  buildParams(
    form[2]
  );

/*
 * REQUEST 2
 */
const response =
  await fetch(
    action,
    {
      method:
        'POST',

      redirect:
        'follow',

      headers: {
        'User-Agent':
          UA,

        Accept:
          'text/csv,*/*;q=0.5',

        'Content-Type':
          'application/x-www-form-urlencoded',

        Referer:
          page.url
      },

      body:
        params.toString()
    }
  );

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
 * ENCODING
 */
const candidates =
  [
    'utf-8',
    'windows-1250',
    'windows-1252',
    'iso-8859-2'
  ];

console.log('');
console.log('=== ENCODING CANDIDATES ===');

const decoded = {};

for (
  const encoding
  of candidates
) {
  try {
    const decoder =
      new TextDecoder(
        encoding,
        {
          fatal: false
        }
      );

    const text =
      decoder.decode(buffer);

    decoded[encoding] =
      text;

    const replacements =
      (
        text.match(/\uFFFD/g) ??
        []
      ).length;

    const czechSignals =
      (
        text.match(
          /[ěščřžýáíéůúťďňĚŠČŘŽÝÁÍÉŮÚŤĎŇ]/g
        ) ??
        []
      ).length;

    console.log(
      `${encoding.padEnd(12)} replacements=${replacements} czech_chars=${czechSignals}`
    );
  } catch (error) {
    console.log(
      `${encoding.padEnd(12)} UNSUPPORTED`
    );
  }
}

if (
  !decoded['windows-1250']
) {
  throw new Error(
    'Node TextDecoder does not support windows-1250'
  );
}

const text =
  decoded['windows-1250'];

console.log('');
console.log(
  'Selected encoding: windows-1250'
);

console.log('');
console.log('=== DECODED HEADER ===');

console.log(
  text.split(/\r?\n/)[0]
);

/*
 * CSV PARSE
 */
const parsed =
  parseCsv(
    text,
    ';'
  )
    .filter(
      row =>
        row.some(
          cell =>
            String(cell)
              .trim()
        )
    );

const header =
  parsed[0];

const rows =
  parsed.slice(1);

console.log('');
console.log('=== PARSED STRUCTURE ===');

console.log(
  `Rows incl header: ${parsed.length}`
);

console.log(
  `Parsed data rows: ${rows.length}`
);

console.log(
  `Header width:     ${header.length}`
);

/*
 * WIDTHS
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
        Number(a[0]) -
        Number(b[0])
    )
) {
  console.log(
    `${width} columns | ${count}`
  );
}

/*
 * FIRST COLUMN DISTRIBUTION
 */
const kinds = {};

for (const row of rows) {
  const key =
    String(
      row[0] ?? ''
    ).trim() ||
    '(empty)';

  kinds[key] =
    (kinds[key] ?? 0) + 1;
}

console.log('');
console.log('=== FIRST COLUMN / DRUH ===');

for (
  const [key, count]
  of Object.entries(kinds)
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(5)} | ${key}`
  );
}

/*
 * Candidate real records:
 * DRUH should identify a record type.
 */
const rowsWithKind =
  rows.filter(
    row =>
      String(
        row[0] ?? ''
      ).trim()
  );

const rowsWithoutKind =
  rows.filter(
    row =>
      !String(
        row[0] ?? ''
      ).trim()
  );

console.log('');
console.log('=== RECORD COUNT TEST ===');

console.log(
  `Rows with DRUH:    ${rowsWithKind.length}`
);

console.log(
  `Rows without DRUH: ${rowsWithoutKind.length}`
);

console.log(
  `Register UI count: 5134`
);

console.log(
  `Matches UI:        ${
    rowsWithKind.length === 5134
  }`
);

/*
 * Inspect suspicious rows.
 */
console.log('');
console.log('=== ROWS WITHOUT DRUH SAMPLE ===');

for (
  const row
  of rowsWithoutKind.slice(
    0,
    25
  )
) {
  console.log('');
  console.log(
    `WIDTH ${row.length}`
  );

  console.log(
    JSON.stringify(
      row,
      null,
      2
    )
  );
}

console.log('');
console.log('=== NON-25-WIDTH ROWS SAMPLE ===');

for (
  const row
  of rows
    .filter(
      row =>
        row.length !==
        header.length
    )
    .slice(
      0,
      30
    )
) {
  console.log('');
  console.log(
    `WIDTH ${row.length} | DRUH=${JSON.stringify(row[0] ?? '')}`
  );

  console.log(
    JSON.stringify(
      row,
      null,
      2
    )
  );
}

/*
 * Look at raw physical lines around lines
 * that do NOT begin as ordinary records.
 */
const physicalLines =
  text.split(/\r?\n/);

const likelyStarts =
  physicalLines.filter(
    line =>
      /^(?:SP|SO);/.test(
        line
      )
  );

console.log('');
console.log('=== PHYSICAL LINE AUDIT ===');

console.log(
  `Physical lines:            ${physicalLines.length}`
);

console.log(
  `Lines beginning SP;/SO;:   ${likelyStarts.length}`
);

console.log(
  `UI expected records:       5134`
);

console.log('');
console.log('=== NON-RECORD PHYSICAL LINE SAMPLE ===');

let shown = 0;

for (
  let i = 1;
  i < physicalLines.length &&
  shown < 30;
  i++
) {
  const line =
    physicalLines[i];

  if (
    !line.trim() ||
    /^(?:SP|SO);/.test(line)
  ) {
    continue;
  }

  console.log('');
  console.log(
    `LINE ${i + 1}`
  );

  console.log(
    line.slice(
      0,
      1500
    )
  );

  shown++;
}

console.log('');
console.log('======================================');
console.log(' V5.97B RESULT');
console.log('======================================');

console.log(
  'Encoding:       windows-1250'
);

console.log(
  `Parsed rows:    ${rows.length}`
);

console.log(
  `Rows with DRUH: ${rowsWithKind.length}`
);

console.log(
  `UI count:       5134`
);

console.log(
  `Count aligned:  ${
    rowsWithKind.length === 5134
  }`
);

console.log('');
console.log('🔒 AUDIT ONLY');
console.log('🔒 CSV NOT SAVED');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO DETAIL REQUESTS');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
