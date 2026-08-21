/**
 * UniMatch V5.99B
 * CZECHIA — SEMANTIC OV-FIELD REPAIR AUDIT
 *
 * PURPOSE
 * -------
 * Resolve the 65 official CSV rows containing one extra semicolon.
 *
 * Hypothesis from V5.99:
 * the extra semicolon belongs inside one of:
 *
 *   OV1, OV2, OV3, OV4, OV5
 *
 * We do NOT permit merging:
 * - language + profile
 * - institution/faculty
 * - programme type/name
 *
 * AUDIT ONLY.
 */

const PAGE =
  'https://regvssp.msmt.cz/registrvssp/csplist.aspx';

const UA =
  'UniMatch-V5.99B-Czechia/1.0';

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

    if (!options.length) {
      continue;
    }

    const selected =
      options.find(
        row =>
          /\bselected\b/i.test(
            row[1]
          )
      ) ||
      options[0];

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
        if (
          line[i + 1] === '"'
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

function clean(value) {
  return String(
    value ?? ''
  ).trim();
}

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

/*
 * Strong semantic validators.
 */

function validKind(v) {
  return (
    clean(v) === 'SP'
  );
}

function validAccreditation(v) {
  return /^(ANO|NE)$/i.test(
    clean(v)
  );
}

function validType(v) {
  return /^(bakalářský|magisterský|navazující magisterský|doktorský)$/i.test(
    clean(v)
  );
}

function validFs(v) {
  const x =
    clean(v);

  return (
    x === '' ||
    /^\d+(?:\s*,\s*\d+)*$/.test(x)
  );
}

function validIsced(v) {
  return /^\d{4}$/.test(
    clean(v)
  );
}

function validSds(v) {
  return /^\d+(?:[,.]\d+)?$/.test(
    clean(v)
  );
}

function validLanguage(v) {
  const x =
    clean(v)
      .toLocaleLowerCase('cs');

  /*
   * No programme language should contain
   * profile terminology.
   */
  if (
    /zaměřen/.test(x)
  ) {
    return false;
  }

  return (
    x.length > 0 &&
    !x.includes(';')
  );
}

function validProfile(v) {
  const x =
    clean(v)
      .toLocaleLowerCase('cs');

  return (
    x === '' ||
    x === 'akademicky zaměřený' ||
    x === 'profesně zaměřený'
  );
}

function validPercent(v) {
  const x =
    clean(v);

  return (
    x === '' ||
    /^\d+(?:[,.]\d+)?$/.test(x)
  );
}

function validDate(v) {
  const x =
    clean(v);

  return (
    x === '' ||
    /^\d{2}\.\d{2}\.\d{4}/.test(x)
  );
}

/*
 * Validate complete expected 25-column row.
 */
function validate25(row) {
  if (
    row.length !== 25
  ) {
    return false;
  }

  if (!validKind(row[0])) {
    return false;
  }

  if (
    !validAccreditation(
      row[1]
    )
  ) {
    return false;
  }

  if (!clean(row[2])) {
    return false;
  }

  if (!validType(row[3])) {
    return false;
  }

  if (!clean(row[4])) {
    return false;
  }

  if (!validFs(row[7])) {
    return false;
  }

  if (!validIsced(row[8])) {
    return false;
  }

  if (!validSds(row[9])) {
    return false;
  }

  if (
    !validLanguage(
      row[10]
    )
  ) {
    return false;
  }

  if (
    !validProfile(
      row[11]
    )
  ) {
    return false;
  }

  /*
   * Each OV percentage column must remain numeric.
   */
  for (
    const index
    of [13, 15, 17, 19, 21]
  ) {
    if (
      !validPercent(
        row[index]
      )
    ) {
      return false;
    }
  }

  if (
    !validDate(
      row[23]
    )
  ) {
    return false;
  }

  /*
   * Export always has trailing empty column.
   */
  if (
    clean(row[24]) !== ''
  ) {
    return false;
  }

  return true;
}

console.log('');
console.log('======================================');
console.log(' V5.99D CZECHIA FINAL STRUCTURE AUDIT');
console.log('======================================');

/*
 * GET register page.
 */
const page =
  await fetch(
    PAGE,
    {
      headers: {
        'User-Agent':
          UA,

        Accept:
          'text/html,*/*;q=0.5'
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
    'Official form not found'
  );
}

const action =
  new URL(
    decodeHtml(
      attr(
        form[1],
        'action'
      ) ||
      PAGE
    ),
    page.url
  ).href;

const params =
  buildParams(
    form[2]
  );

/*
 * POST official CSV.
 */
const response =
  await fetch(
    action,
    {
      method:
        'POST',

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

if (!response.ok) {
  throw new Error(
    `Export HTTP ${response.status}`
  );
}

const text =
  new TextDecoder(
    'windows-1250'
  ).decode(buffer);

/*
 * Rebuild logical records.
 */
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
    /^SP;/.test(line)
  ) {
    if (
      current !== null
    ) {
      logical.push(
        current
      );
    }

    current =
      line;
  } else {
    if (
      current === null
    ) {
      throw new Error(
        'Continuation before first record'
      );
    }

    current +=
      line;
  }
}

if (
  current !== null
) {
  logical.push(
    current
  );
}

const rows =
  logical.map(
    (raw, index) => ({
      index:
        index + 1,

      raw,

      cells:
        parse(raw)
    })
  );

const malformed =
  rows.filter(
    row =>
      row.cells.length === 26
  );

console.log('');
console.log('=== INPUT ===');

console.log(
  `Logical records: ${rows.length}`
);

console.log(
  `25 columns: ${
    rows.filter(
      row =>
        row.cells.length === 25
    ).length
  }`
);

console.log(
  `26 columns: ${malformed.length}`
);

/*
 * For a 26-cell row, test ONLY merges in
 * OV textual fields:
 *
 * expected:
 *
 * 12 OV1
 * 14 OV2
 * 16 OV3
 * 18 OV4
 * 20 OV5
 *
 * Because an extra semicolon inside one OV shifts
 * everything after it by one.
 */
const allowedMergePositions =
  [
    12,
    14,
    16,
    18,
    20
  ];

const distribution = {};

let deterministic = 0;
let unresolved = 0;

const repairs = [];

console.log('');
console.log('=== SEMANTIC REPAIR RESULTS ===');

for (
  const item
  of malformed
) {
  const validCandidates =
    [];

  for (
    const mergeIndex
    of allowedMergePositions
  ) {
    const repaired =
      mergeAt(
        item.cells,
        mergeIndex
      );

    if (
      validate25(
        repaired
      )
    ) {
      validCandidates.push({
        mergeIndex,
        repaired
      });
    }
  }

  if (
    validCandidates.length === 1
  ) {
    deterministic++;

    const winner =
      validCandidates[0];

    distribution[
      winner.mergeIndex
    ] =
      (
        distribution[
          winner.mergeIndex
        ] ?? 0
      ) + 1;

    repairs.push({
      record:
        item.index,

      mergeIndex:
        winner.mergeIndex,

      field:
        header[
          winner.mergeIndex
        ],

      before:
        [
          item.cells[
            winner.mergeIndex
          ],
          item.cells[
            winner.mergeIndex + 1
          ]
        ],

      after:
        winner.repaired[
          winner.mergeIndex
        ]
    });

    continue;
  }

  unresolved++;

  console.log('');
  console.log(
    `UNRESOLVED RECORD ${item.index}`
  );

  console.log(
    `Valid candidates: ${validCandidates.length}`
  );

  item.cells.forEach(
    (value, index) => {
      console.log(
        `${String(index).padStart(2)} | ${JSON.stringify(value)}`
      );
    }
  );
}

console.log('');
console.log('=== MERGE POSITION DISTRIBUTION ===');

for (
  const [position, count]
  of Object.entries(
    distribution
  )
    .sort(
      (a, b) =>
        Number(a[0]) -
        Number(b[0])
    )
) {
  console.log(
    `${String(count).padStart(4)} | ${
      header[
        Number(position)
      ] ?? '?'
    } | merge ${position}+${Number(position) + 1}`
  );
}

console.log('');
console.log('=== REPAIR SAMPLE ===');

for (
  const repair
  of repairs.slice(
    0,
    20
  )
) {
  console.log('');
  console.log(
    `Record ${repair.record}`
  );

  console.log(
    `Field: ${repair.field}`
  );

  console.log(
    `Before: ${JSON.stringify(repair.before)}`
  );

  console.log(
    `After:  ${JSON.stringify(repair.after)}`
  );
}

/*
 * Simulate repaired dataset.
 */
const finalRows =
  rows.map(
    row => {
      if (
        row.cells.length === 25
      ) {
        return row.cells;
      }

      const repair =
        repairs.find(
          x =>
            x.record ===
            row.index
        );

      if (!repair) {
        return row.cells;
      }

      return mergeAt(
        row.cells,
        repair.mergeIndex
      );
    }
  );

const finalWidths = {};

for (
  const row
  of finalRows
) {
  finalWidths[
    row.length
  ] =
    (
      finalWidths[
        row.length
      ] ?? 0
    ) + 1;
}

const invalidFinal =
  finalRows.filter(
    row =>
      !validate25(
        row
      )
  );

console.log('');
console.log('=== POST-REPAIR SIMULATION ===');

for (
  const [width, count]
  of Object.entries(
    finalWidths
  )
) {
  console.log(
    `${width} columns | ${count}`
  );
}

console.log(
  `Schema-invalid rows: ${invalidFinal.length}`
);

console.log('');
console.log('======================================');
console.log(' V5.99B RESULT');
console.log('======================================');

console.log(
  `Logical records:       ${rows.length}`
);

console.log(
  `Malformed input rows:  ${malformed.length}`
);

console.log(
  `Deterministic repairs: ${deterministic}`
);

console.log(
  `Unresolved:            ${unresolved}`
);

console.log(
  `Final invalid rows:    ${invalidFinal.length}`
);


const structurallyValid =
  finalRows.filter(
    row =>
      validate25(row)
  );

const pendingInstitution =
  structurallyValid.filter(
    row =>
      !clean(row[5])
  );

const matchReady =
  structurallyValid.filter(
    row =>
      clean(row[5])
  );

console.log('');
console.log('=== PENDING INSTITUTION ENRICHMENT ===');

for (
  const row
  of pendingInstitution
) {
  console.log('');
  console.log(
    JSON.stringify(
      {
        combinedName:
          row[2],

        type:
          row[3],

        name:
          row[4],

        institution:
          row[5],

        faculty:
          row[6],

        fs:
          row[7],

        isced:
          row[8],

        sds:
          row[9],

        language:
          row[10],

        profile:
          row[11],

        region:
          row[22],

        validUntil:
          row[23]
      },
      null,
      2
    )
  );
}

const pass =
  rows.length === 5134 &&
  malformed.length === 65 &&
  deterministic === 65 &&
  unresolved === 0 &&
  structurallyValid.length === 5134 &&
  pendingInstitution.length === 5 &&
  matchReady.length === 5129 &&
  finalRows.every(
    row =>
      row.length === 25
  );

console.log('');
console.log('======================================');
console.log(' V5.99D RESULT');
console.log('======================================');

console.log(
  `Logical records:        ${rows.length}`
);

console.log(
  `Malformed input rows:   ${malformed.length}`
);

console.log(
  `Deterministic repairs:  ${deterministic}`
);

console.log(
  `Unresolved repairs:     ${unresolved}`
);

console.log(
  `Structurally valid:     ${structurallyValid.length}`
);

console.log(
  `Pending enrichment:     ${pendingInstitution.length}`
);

console.log(
  `Match ready:            ${matchReady.length}`
);

console.log(
  `Structural pass:        ${pass}`
);

console.log(
  `Status: ${
    pass
      ? 'CZECHIA_FINAL_STRUCTURE_VERIFIED'
      : 'CZECHIA_FINAL_STRUCTURE_NEEDS_REVIEW'
  }`
);

console.log('');
console.log('🔒 AUDIT ONLY');
console.log('🔒 NO RAW CSV SAVED');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
