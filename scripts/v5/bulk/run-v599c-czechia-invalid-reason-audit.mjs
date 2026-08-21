/**
 * UniMatch V5.99C
 * CZECHIA — FINAL INVALID REASON AUDIT
 *
 * PURPOSE
 * -------
 * Explain exactly why 67 rows still fail validate25()
 * after the deterministic OV-field repair.
 *
 * AUDIT ONLY.
 * NO DATA MODIFIED.
 */

const PAGE =
  'https://regvssp.msmt.cz/registrvssp/csplist.aspx';

const UA =
  'UniMatch-V5.99C-Czechia/1.0';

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
    const name = attr(tag, 'name');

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
        row =>
          /\bselected\b/i.test(row[1])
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

function parse(line) {
  const out = [];
  let field = '';
  let quoted = false;

  for (
    let i = 0;
    i < line.length;
    i++
  ) {
    const ch = line[i];

    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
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

    if (ch === ';') {
      out.push(field);
      field = '';
      continue;
    }

    field += ch;
  }

  out.push(field);
  return out;
}

function clean(v) {
  return String(v ?? '').trim();
}

function mergeAt(cells, index) {
  return [
    ...cells.slice(0, index),
    `${cells[index]};${cells[index + 1]}`,
    ...cells.slice(index + 2)
  ];
}

function validKind(v) {
  return clean(v) === 'SP';
}

function validAccreditation(v) {
  return /^(ANO|NE)$/i.test(clean(v));
}

function validType(v) {
  return /^(bakalářský|magisterský|navazující magisterský|doktorský)$/i
    .test(clean(v));
}

function validFs(v) {
  const x = clean(v);

  return (
    x === '' ||
    /^\d+(?:\s*,\s*\d+)*$/.test(x)
  );
}

function validIsced(v) {
  return /^\d{4}$/.test(clean(v));
}

function validSds(v) {
  return /^\d+$/.test(clean(v));
}

function validLanguage(v) {
  const x =
    clean(v).toLocaleLowerCase('cs');

  return (
    x.length > 0 &&
    !x.includes(';') &&
    !/zaměřen/.test(x)
  );
}

function validProfile(v) {
  const x =
    clean(v).toLocaleLowerCase('cs');

  return (
    x === '' ||
    x === 'akademicky zaměřený' ||
    x === 'profesně zaměřený'
  );
}

function validPercent(v) {
  const x = clean(v);

  return (
    x === '' ||
    /^\d+(?:[,.]\d+)?$/.test(x)
  );
}

function validDate(v) {
  const x = clean(v);

  return (
    x === '' ||
    /^\d{2}\.\d{2}\.\d{4}/.test(x)
  );
}

/*
 * Return ALL reasons instead of true/false.
 */
function invalidReasons(row) {
  const reasons = [];

  if (row.length !== 25) {
    reasons.push(
      `width=${row.length}`
    );

    return reasons;
  }

  if (!validKind(row[0])) {
    reasons.push(
      `DRUH=${JSON.stringify(row[0])}`
    );
  }

  if (!validAccreditation(row[1])) {
    reasons.push(
      `NOVÁ AKREDITACE=${JSON.stringify(row[1])}`
    );
  }

  if (!clean(row[2])) {
    reasons.push(
      'NÁZEV SP/SO missing'
    );
  }

  if (!validType(row[3])) {
    reasons.push(
      `TYP SP=${JSON.stringify(row[3])}`
    );
  }

  if (!clean(row[4])) {
    reasons.push(
      'NÁZEV SP missing'
    );
  }

  if (!clean(row[5])) {
    reasons.push(
      'VYSOKÁ ŠKOLA missing'
    );
  }

  if (!validFs(row[7])) {
    reasons.push(
      `FS=${JSON.stringify(row[7])}`
    );
  }

  if (!validIsced(row[8])) {
    reasons.push(
      `ISCED-F=${JSON.stringify(row[8])}`
    );
  }

  if (!validSds(row[9])) {
    reasons.push(
      `SDS=${JSON.stringify(row[9])}`
    );
  }

  if (!validLanguage(row[10])) {
    reasons.push(
      `JAZYK=${JSON.stringify(row[10])}`
    );
  }

  if (!validProfile(row[11])) {
    reasons.push(
      `PROFIL=${JSON.stringify(row[11])}`
    );
  }

  for (
    const index
    of [13, 15, 17, 19, 21]
  ) {
    if (!validPercent(row[index])) {
      reasons.push(
        `PERCENT col ${index}=${JSON.stringify(row[index])}`
      );
    }
  }

  if (!validDate(row[23])) {
    reasons.push(
      `DATE=${JSON.stringify(row[23])}`
    );
  }

  if (clean(row[24]) !== '') {
    reasons.push(
      `TRAILING=${JSON.stringify(row[24])}`
    );
  }

  return reasons;
}

console.log('');
console.log('======================================');
console.log(' V5.99C CZECHIA INVALID REASON AUDIT');
console.log('======================================');

/*
 * Official export.
 */
const page =
  await fetch(
    PAGE,
    {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,*/*;q=0.5'
      }
    }
  );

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
      attr(form[1], 'action') || PAGE
    ),
    page.url
  ).href;

const params =
  buildParams(form[2]);

const response =
  await fetch(
    action,
    {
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
    }
  );

const buffer =
  Buffer.from(
    await response.arrayBuffer()
  );

console.log(
  `Export HTTP: ${response.status}`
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

  if (/^SP;/.test(line)) {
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

const rows =
  logical.map(
    (raw, index) => ({
      index:
        index + 1,

      cells:
        parse(raw)
    })
  );

/*
 * Reproduce V5.99B deterministic OV repair.
 */
const allowedMergePositions =
  [12, 14, 16, 18, 20];

function candidateValid(row) {
  return (
    invalidReasons(row)
      .length === 0
  );
}

const repaired = [];
const repairMap = new Map();

for (
  const item
  of rows
) {
  if (
    item.cells.length !== 26
  ) {
    continue;
  }

  const candidates = [];

  for (
    const mergeIndex
    of allowedMergePositions
  ) {
    const candidate =
      mergeAt(
        item.cells,
        mergeIndex
      );

    if (
      candidateValid(candidate)
    ) {
      candidates.push({
        mergeIndex,
        row:
          candidate
      });
    }
  }

  if (
    candidates.length === 1
  ) {
    repairMap.set(
      item.index,
      candidates[0]
    );

    repaired.push(
      item.index
    );
  }
}

/*
 * Build final simulated rows.
 */
const finalRows =
  rows.map(
    item => {
      const repair =
        repairMap.get(
          item.index
        );

      return {
        index:
          item.index,

        originallyMalformed:
          item.cells.length === 26,

        repaired:
          Boolean(repair),

        original:
          item.cells,

        final:
          repair
            ? repair.row
            : item.cells
      };
    }
  );

const invalid =
  finalRows
    .map(
      item => ({
        ...item,

        reasons:
          invalidReasons(
            item.final
          )
      })
    )
    .filter(
      item =>
        item.reasons.length
    );

console.log('');
console.log('=== INVALID SUMMARY ===');

console.log(
  `Logical rows:            ${finalRows.length}`
);

console.log(
  `Repaired rows:           ${repaired.length}`
);

console.log(
  `Final invalid rows:      ${invalid.length}`
);

console.log(
  `Invalid originally 25:   ${
    invalid.filter(
      x =>
        !x.originallyMalformed
    ).length
  }`
);

console.log(
  `Invalid originally 26:   ${
    invalid.filter(
      x =>
        x.originallyMalformed
    ).length
  }`
);

console.log(
  `Invalid repaired rows:   ${
    invalid.filter(
      x =>
        x.repaired
    ).length
  }`
);

/*
 * Reason distribution.
 */
const reasonDist = {};

for (
  const item
  of invalid
) {
  for (
    const reason
    of item.reasons
  ) {
    const key =
      reason
        .replace(
          /=.*$/,
          ''
        );

    reasonDist[key] =
      (reasonDist[key] ?? 0) + 1;
  }
}

console.log('');
console.log('=== INVALID REASON DISTRIBUTION ===');

for (
  const [reason, count]
  of Object.entries(
    reasonDist
  )
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(4)} | ${reason}`
  );
}

/*
 * Exact values for suspect schema fields.
 */
for (
  const index
  of [
    0, 1, 3, 7, 8, 9,
    10, 11, 23, 24
  ]
) {
  const dist = {};

  for (
    const item
    of invalid
  ) {
    const value =
      JSON.stringify(
        item.final[index] ?? ''
      );

    dist[value] =
      (dist[value] ?? 0) + 1;
  }

  console.log('');
  console.log(
    `=== INVALID VALUES COL ${index} | ${header[index] ?? '?'} ===`
  );

  for (
    const [value, count]
    of Object.entries(dist)
      .sort(
        (a, b) =>
          b[1] - a[1]
      )
      .slice(
        0,
        50
      )
  ) {
    console.log(
      `${String(count).padStart(4)} | ${value}`
    );
  }
}

console.log('');
console.log('=== INVALID ROW SAMPLE ===');

for (
  const item
  of invalid.slice(
    0,
    40
  )
) {
  console.log('');
  console.log(
    `--- RECORD ${item.index} ---`
  );

  console.log(
    `Originally malformed: ${item.originallyMalformed}`
  );

  console.log(
    `Repaired: ${item.repaired}`
  );

  console.log(
    `Reasons: ${item.reasons.join(' | ')}`
  );

  console.log(
    JSON.stringify(
      {
        DRUH:
          item.final[0],

        accreditation:
          item.final[1],

        combinedName:
          item.final[2],

        type:
          item.final[3],

        name:
          item.final[4],

        institution:
          item.final[5],

        faculty:
          item.final[6],

        fs:
          item.final[7],

        isced:
          item.final[8],

        sds:
          item.final[9],

        language:
          item.final[10],

        profile:
          item.final[11],

        region:
          item.final[22],

        validUntil:
          item.final[23],

        trailing:
          item.final[24]
      },
      null,
      2
    )
  );
}

console.log('');
console.log('======================================');
console.log(' V5.99C RESULT');
console.log('======================================');

console.log(
  `Logical rows:          ${finalRows.length}`
);

console.log(
  `Deterministic repairs: ${repaired.length}`
);

console.log(
  `Final invalid rows:    ${invalid.length}`
);

console.log(
  `Originally 25 invalid: ${
    invalid.filter(
      x =>
        !x.originallyMalformed
    ).length
  }`
);

console.log(
  `Originally 26 invalid: ${
    invalid.filter(
      x =>
        x.originallyMalformed
    ).length
  }`
);

console.log('');
console.log('🔒 AUDIT ONLY');
console.log('🔒 NO DATA MODIFIED');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
