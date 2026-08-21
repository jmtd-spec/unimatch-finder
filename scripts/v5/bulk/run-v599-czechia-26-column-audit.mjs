/**
 * UniMatch V5.99
 * CZECHIA — 26-COLUMN ANOMALY AUDIT
 *
 * PURPOSE
 * -------
 * Inspect only the logical Czech CSV records that produce
 * 26 columns instead of the expected 25.
 *
 * Goal:
 * - locate the extra semicolon
 * - determine whether one deterministic repair rule exists
 *
 * NO COLLECTION.
 * NO REPAIR.
 * NO APPROVAL.
 */

const PAGE =
  'https://regvssp.msmt.cz/registrvssp/csplist.aspx';

const UA =
  'UniMatch-V5.99-Czechia/1.0';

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
        row =>
          /\bselected\b/i.test(
            row[1]
          )
      ) || options[0];

    params.append(
      decodeHtml(name),
      decodeHtml(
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

function parse(line) {
  const out = [];

  let value = '';
  let quoted = false;

  for (
    let i = 0;
    i < line.length;
    i++
  ) {
    const ch =
      line[i];

    if (quoted) {
      if (ch === '"') {
        if (
          line[i + 1] === '"'
        ) {
          value += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        value += ch;
      }

      continue;
    }

    if (ch === '"') {
      quoted = true;
      continue;
    }

    if (ch === ';') {
      out.push(value);
      value = '';
      continue;
    }

    value += ch;
  }

  out.push(value);

  return out;
}

function clean(v) {
  return String(v ?? '')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.99 CZECHIA 26-COLUMN AUDIT');
console.log('======================================');

/*
 * Official CSV export.
 */
const page =
  await fetch(PAGE, {
    headers: {
      'User-Agent': UA,
      Accept: 'text/html,*/*;q=0.5'
    }
  });

const html =
  await page.text();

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

const response =
  await fetch(action, {
    method: 'POST',

    headers: {
      'User-Agent': UA,
      Accept: 'text/csv,*/*;q=0.5',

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

if (!response.ok) {
  throw new Error(
    `Export HTTP ${response.status}`
  );
}

const text =
  new TextDecoder(
    'windows-1250'
  ).decode(buffer);

const physical =
  text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);

const header =
  parse(
    physical.shift() ?? ''
  );

const logical = [];

let current = null;

for (
  const line
  of physical
) {
  if (!line.trim()) {
    continue;
  }

  if (
    /^(?:SP|SO);/.test(line)
  ) {
    if (current !== null) {
      logical.push(current);
    }

    current = line;
  } else {
    if (current === null) {
      throw new Error(
        'Continuation before first record'
      );
    }

    current += line;
  }
}

if (current !== null) {
  logical.push(current);
}

const parsed =
  logical.map(
    (line, index) => ({
      index:
        index + 1,

      raw:
        line,

      cells:
        parse(line)
    })
  );

const bad =
  parsed.filter(
    row =>
      row.cells.length === 26
  );

console.log(
  `Logical records: ${parsed.length}`
);

console.log(
  `25 columns: ${
    parsed.filter(
      row =>
        row.cells.length === 25
    ).length
  }`
);

console.log(
  `26 columns: ${bad.length}`
);

console.log('');
console.log('=== EXPECTED HEADER ===');

header.forEach(
  (name, index) => {
    console.log(
      `${String(index).padStart(2)} | ${name}`
    );
  }
);

/*
 * Schema validators.
 */
function isKind(v) {
  return /^(SP|SO)$/.test(
    clean(v)
  );
}

function isYesNo(v) {
  return /^(ANO|NE)?$/i.test(
    clean(v)
  );
}

function isType(v) {
  return /^(bakalářský|magisterský|navazující magisterský|doktorský)$/i.test(
    clean(v)
  );
}

function isFs(v) {
  return (
    clean(v) === '' ||
    /^[1-9](?:\s*,\s*[1-9])*$/.test(
      clean(v)
    )
  );
}

function isIsced(v) {
  return /^\d{4}$/.test(
    clean(v)
  );
}

function isSds(v) {
  return /^\d+$/.test(
    clean(v)
  );
}

function isPercent(v) {
  return (
    clean(v) === '' ||
    /^\d+(?:[,.]\d+)?$/.test(
      clean(v)
    )
  );
}

function isDate(v) {
  return (
    clean(v) === '' ||
    /^\d{2}\.\d{2}\.\d{4}/.test(
      clean(v)
    )
  );
}

/*
 * Test every possible adjacent merge.
 *
 * A 26-column row can become 25 columns by
 * merging exactly one adjacent pair with ";".
 */
function mergeAt(cells, index) {
  return [
    ...cells.slice(
      0,
      index
    ),

    `${cells[index]};${cells[index + 1]}`,

    ...cells.slice(
      index + 2
    )
  ];
}

function score(row) {
  if (row.length !== 25) {
    return -Infinity;
  }

  let n = 0;

  if (isKind(row[0])) n += 10;
  if (isYesNo(row[1])) n += 5;
  if (clean(row[2])) n += 3;
  if (isType(row[3])) n += 10;
  if (clean(row[4])) n += 3;
  if (clean(row[5])) n += 3;

  if (isFs(row[7])) n += 5;
  if (isIsced(row[8])) n += 8;
  if (isSds(row[9])) n += 5;

  if (clean(row[10])) n += 3;

  for (
    const index
    of [13, 15, 17, 19, 21]
  ) {
    if (
      isPercent(
        row[index]
      )
    ) {
      n += 2;
    }
  }

  if (
    isDate(
      row[23]
    )
  ) {
    n += 8;
  }

  if (
    clean(row[24]) === ''
  ) {
    n += 5;
  }

  return n;
}

const mergePositions = {};

let uniquelyRepairable = 0;
let ambiguous = 0;

console.log('');
console.log('=== 26-COLUMN RECORDS ===');

for (
  const item
  of bad
) {
  const candidates =
    [];

  for (
    let i = 0;
    i < item.cells.length - 1;
    i++
  ) {
    const repaired =
      mergeAt(
        item.cells,
        i
      );

    candidates.push({
      mergeIndex:
        i,

      score:
        score(repaired),

      repaired
    });
  }

  candidates.sort(
    (a, b) =>
      b.score - a.score
  );

  const best =
    candidates[0];

  const second =
    candidates[1];

  const uniqueBest =
    best.score >
    second.score;

  if (uniqueBest) {
    uniquelyRepairable++;

    mergePositions[
      best.mergeIndex
    ] =
      (
        mergePositions[
          best.mergeIndex
        ] ??
        0
      ) + 1;
  } else {
    ambiguous++;
  }

  console.log('');
  console.log(
    `--- RECORD ${item.index} ---`
  );

  console.log(
    `Best merge: ${best.mergeIndex} + ${best.mergeIndex + 1}`
  );

  console.log(
    `Best score: ${best.score}`
  );

  console.log(
    `Second:     ${second.score}`
  );

  console.log(
    `Unique best: ${uniqueBest}`
  );

  console.log('');
  console.log(
    'Current 26 cells:'
  );

  item.cells.forEach(
    (value, index) => {
      console.log(
        `${String(index).padStart(2)} | ${JSON.stringify(value)}`
      );
    }
  );

  console.log('');
  console.log(
    'Best repaired 25 cells:'
  );

  best.repaired.forEach(
    (value, index) => {
      console.log(
        `${String(index).padStart(2)} | ${header[index] ?? '?'} | ${JSON.stringify(value)}`
      );
    }
  );
}

console.log('');
console.log('=== MERGE POSITION DISTRIBUTION ===');

for (
  const [index, count]
  of Object.entries(
    mergePositions
  )
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(4)} | merge ${index}+${Number(index) + 1} | expected field=${header[index] ?? '?'}`
  );
}

console.log('');
console.log('=== REPAIRABILITY ===');

console.log(
  `26-column records:  ${bad.length}`
);

console.log(
  `Unique best merge:  ${uniquelyRepairable}`
);

console.log(
  `Ambiguous:          ${ambiguous}`
);

console.log('');
console.log('======================================');
console.log(' V5.99 RESULT');
console.log('======================================');

console.log(
  `Logical records:    ${parsed.length}`
);

console.log(
  `Malformed width:    ${bad.length}`
);

console.log(
  `Unique repair:      ${uniquelyRepairable}`
);

console.log(
  `Ambiguous repair:   ${ambiguous}`
);

console.log(
  `Status: ${
    bad.length ===
      uniquelyRepairable
      ? 'DETERMINISTIC_REPAIR_CANDIDATE_FOUND'
      : 'MANUAL_SCHEMA_REVIEW_REQUIRED'
  }`
);

console.log('');
console.log('🔒 AUDIT ONLY');
console.log('🔒 NO DATA MODIFIED');
console.log('🔒 CSV NOT SAVED');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
