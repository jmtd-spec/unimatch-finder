/**
 * UniMatch V5.98
 * CZECHIA — LOGICAL RECORD + IDENTITY AUDIT
 *
 * PURPOSE
 * -------
 * Re-export the official Czech CSV and:
 *
 * 1. Decode Windows-1250.
 * 2. Reconstruct logical records:
 *      SP;... or SO;... starts a new record.
 *      Any following physical line is continuation data.
 * 3. Confirm exactly 5134 records.
 * 4. Audit widths, types, levels and candidate identities.
 *
 * SAFETY
 * ------
 * - audit only
 * - one catalogue GET
 * - one official CSV POST
 * - CSV not saved
 * - no pagination
 * - no detail requests
 * - no approval
 */

import crypto from 'node:crypto';

const PAGE =
  'https://regvssp.msmt.cz/registrvssp/csplist.aspx';

const UA =
  'UniMatch-V5.98-Czechia/1.0';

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

    if (!name) {
      continue;
    }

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

    if (!name) {
      continue;
    }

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

function parseDelimitedRecord(line, sep = ';') {
  const fields = [];

  let field = '';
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
      fields.push(field);
      field = '';
      continue;
    }

    field += ch;
  }

  fields.push(field);

  return fields;
}

function clean(value) {
  return String(
    value ?? ''
  ).trim();
}

function hash(value) {
  return crypto
    .createHash('sha256')
    .update(value)
    .digest('hex');
}

console.log('');
console.log('======================================');
console.log(' V5.98 CZECHIA LOGICAL RECORD AUDIT');
console.log('======================================');

/*
 * REQUEST 1 — catalogue page.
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
    'Official form not found'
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
 * REQUEST 2 — official CSV.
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
 * Correct encoding.
 */
const decoder =
  new TextDecoder(
    'windows-1250',
    {
      fatal: false
    }
  );

const text =
  decoder.decode(
    buffer
  );

const replacements =
  (
    text.match(/\uFFFD/g) ??
    []
  ).length;

console.log('');
console.log('=== ENCODING ===');

console.log(
  'Encoding: windows-1250'
);

console.log(
  `Replacement chars: ${replacements}`
);

/*
 * Physical lines.
 */
const physical =
  text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);

const headerLine =
  physical.shift() ?? '';

const header =
  parseDelimitedRecord(
    headerLine
  );

/*
 * Official exporter sometimes inserts physical
 * line breaks inside records without quoting them.
 *
 * New record starts ONLY with:
 *
 *   SP;
 *   SO;
 */
const logicalLines = [];

let current = null;
let continuationLines = 0;

for (
  const physicalLine
  of physical
) {
  if (
    !physicalLine.trim()
  ) {
    continue;
  }

  if (
    /^(?:SP|SO);/.test(
      physicalLine
    )
  ) {
    if (current !== null) {
      logicalLines.push(
        current
      );
    }

    current =
      physicalLine;

    continue;
  }

  if (current === null) {
    throw new Error(
      `Continuation encountered before first record: ${physicalLine.slice(0, 200)}`
    );
  }

  /*
   * IMPORTANT:
   * Do not insert a newline or space.
   * These physical breaks occur exactly between
   * CSV field fragments.
   */
  current +=
    physicalLine;

  continuationLines++;
}

if (current !== null) {
  logicalLines.push(
    current
  );
}

console.log('');
console.log('=== LOGICAL RECONSTRUCTION ===');

console.log(
  `Header columns:      ${header.length}`
);

console.log(
  `Physical data lines: ${physical.filter(x => x.trim()).length}`
);

console.log(
  `Continuation lines:  ${continuationLines}`
);

console.log(
  `Logical records:     ${logicalLines.length}`
);

console.log(
  `UI expected:         5134`
);

console.log(
  `Count aligned:       ${logicalLines.length === 5134}`
);

/*
 * Parse reconstructed records.
 */
const rows =
  logicalLines.map(
    line =>
      parseDelimitedRecord(
        line
      )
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
console.log('=== LOGICAL ROW WIDTHS ===');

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
 * Remove known trailing empty export column
 * for semantic inspection.
 */
const semanticHeader =
  header.at(-1) === ''
    ? header.slice(0, -1)
    : header;

const semanticRows =
  rows.map(
    row => {
      if (
        row.length === header.length &&
        clean(row.at(-1)) === ''
      ) {
        return row.slice(
          0,
          -1
        );
      }

      return row;
    }
  );

console.log('');
console.log('=== HEADER ===');

semanticHeader.forEach(
  (name, index) => {
    console.log(
      `${String(index).padStart(2)} | ${name}`
    );
  }
);

/*
 * Kind distribution.
 */
const kindDist = {};

for (
  const row
  of semanticRows
) {
  const key =
    clean(row[0]) ||
    '(missing)';

  kindDist[key] =
    (kindDist[key] ?? 0) + 1;
}

console.log('');
console.log('=== DRUH ===');

for (
  const [name, count]
  of Object.entries(kindDist)
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(5)} | ${name}`
  );
}

/*
 * Main programme-type distribution.
 *
 * Expected semantic column:
 * 3 = TYP SP
 */
const typeDist = {};

for (
  const row
  of semanticRows
) {
  const key =
    clean(row[3]) ||
    '(missing)';

  typeDist[key] =
    (typeDist[key] ?? 0) + 1;
}

console.log('');
console.log('=== PROGRAMME TYPES ===');

for (
  const [name, count]
  of Object.entries(typeDist)
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(5)} | ${name}`
  );
}

/*
 * Candidate level mapping.
 */
function levelFromType(type) {
  switch (
    clean(type)
      .toLocaleLowerCase('cs')
  ) {
    case 'bakalářský':
      return 'undergraduate';

    case 'magisterský':
    case 'navazující magisterský':
    case 'doktorský':
      return 'postgraduate';

    default:
      return null;
  }
}

const levels = {};

for (
  const row
  of semanticRows
) {
  const level =
    levelFromType(
      row[3]
    ) ??
    '(missing)';

  levels[level] =
    (levels[level] ?? 0) + 1;
}

console.log('');
console.log('=== LEVELS ===');

for (
  const [name, count]
  of Object.entries(levels)
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(5)} | ${name}`
  );
}

/*
 * Coverage of essential columns.
 *
 * 0 DRUH
 * 2 NÁZEV SP/SO
 * 3 TYP SP
 * 4 NÁZEV SP
 * 5 VYSOKÁ ŠKOLA
 * 6 FAKULTA
 * 8 ISCED-F
 * 10 JAZYK
 */
const essentials = {
  kind:
    0,

  combinedName:
    2,

  type:
    3,

  name:
    4,

  institution:
    5,

  faculty:
    6,

  isced:
    8,

  language:
    10
};

console.log('');
console.log('=== ESSENTIAL COVERAGE ===');

for (
  const [label, index]
  of Object.entries(
    essentials
  )
) {
  const count =
    semanticRows.filter(
      row =>
        clean(
          row[index]
        )
    ).length;

  console.log(
    `${label.padEnd(16)} ${count}/${semanticRows.length}`
  );
}

/*
 * Identity audits.
 */
function auditIdentity(
  label,
  indexes
) {
  const keys =
    semanticRows.map(
      row =>
        indexes
          .map(
            index =>
              clean(
                row[index]
              )
          )
          .join(' || ')
    );

  const unique =
    new Set(keys).size;

  console.log(
    `${label}: unique=${unique} duplicates=${semanticRows.length - unique}`
  );
}

console.log('');
console.log('=== IDENTITY AUDIT ===');

auditIdentity(
  'name + institution + faculty + type + language',
  [
    4,
    5,
    6,
    3,
    10
  ]
);

auditIdentity(
  'name + institution + faculty + type + language + validUntil',
  [
    4,
    5,
    6,
    3,
    10,
    23
  ]
);

auditIdentity(
  'combinedName + institution + faculty + type + language + validUntil',
  [
    2,
    5,
    6,
    3,
    10,
    23
  ]
);

/*
 * Full official row identity.
 */
const fullCanonicalRows =
  semanticRows.map(
    row =>
      row.map(clean)
        .join('\u001F')
  );

const uniqueFullRows =
  new Set(
    fullCanonicalRows
  ).size;

console.log('');
console.log('=== FULL ROW IDENTITY ===');

console.log(
  `Unique canonical rows: ${uniqueFullRows}`
);

console.log(
  `Exact duplicates:      ${semanticRows.length - uniqueFullRows}`
);

/*
 * Hash-based source identities.
 *
 * This does NOT modify data.
 * It only establishes whether hashing the complete
 * official row gives a collision-free technical ID.
 */
const hashes =
  fullCanonicalRows.map(
    value =>
      hash(value)
  );

const uniqueHashes =
  new Set(hashes).size;

console.log('');
console.log('=== HASH IDENTITY TEST ===');

console.log(
  `Hashes:          ${hashes.length}`
);

console.log(
  `Unique hashes:   ${uniqueHashes}`
);

console.log(
  `Hash collisions: ${hashes.length - uniqueHashes}`
);

/*
 * Exact duplicate samples if any.
 */
const groups =
  new Map();

for (
  let i = 0;
  i < fullCanonicalRows.length;
  i++
) {
  const key =
    fullCanonicalRows[i];

  if (!groups.has(key)) {
    groups.set(
      key,
      []
    );
  }

  groups
    .get(key)
    .push(i);
}

const duplicateGroups =
  [...groups.entries()]
    .filter(
      ([, indexes]) =>
        indexes.length > 1
    );

console.log('');
console.log('=== EXACT DUPLICATE GROUPS ===');

console.log(
  `Groups: ${duplicateGroups.length}`
);

for (
  const [, indexes]
  of duplicateGroups.slice(0, 10)
) {
  console.log('');
  console.log(
    `Rows: ${indexes.map(i => i + 1).join(', ')}`
  );

  const row =
    semanticRows[
      indexes[0]
    ];

  console.log(
    JSON.stringify(
      {
        kind:
          row[0],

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

        language:
          row[10],

        validUntil:
          row[23]
      },
      null,
      2
    )
  );
}

console.log('');
console.log('=== SAMPLE RECONSTRUCTED RECORDS ===');

for (
  const row
  of semanticRows.slice(0, 8)
) {
  console.log('');

  console.log(
    JSON.stringify(
      Object.fromEntries(
        semanticHeader.map(
          (name, index) => [
            name || `col_${index}`,
            row[index] ?? ''
          ]
        )
      ),
      null,
      2
    )
  );
}

const structuralPass =
  logicalLines.length === 5134 &&
  semanticRows.every(
    row =>
      row.length ===
      semanticHeader.length
  );

console.log('');
console.log('======================================');
console.log(' V5.98 RESULT');
console.log('======================================');

console.log(
  `Logical records:  ${logicalLines.length}`
);

console.log(
  `Expected:         5134`
);

console.log(
  `Structural pass:  ${structuralPass}`
);

console.log(
  `Exact duplicates: ${semanticRows.length - uniqueFullRows}`
);

console.log(
  `Hash collisions:  ${hashes.length - uniqueHashes}`
);

console.log(
  `Status:           ${
    structuralPass
      ? 'LOGICAL_RECORD_STRUCTURE_VERIFIED'
      : 'LOGICAL_RECORD_STRUCTURE_NEEDS_REVIEW'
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
