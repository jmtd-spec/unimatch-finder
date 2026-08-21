/**
 * UniMatch V5.101
 * CZECHIA — OFFICIAL MŠMT CSV COLLECTOR
 *
 * APPROVED SOURCE
 * ---------------
 * scripts/data/v5-compliance/v5100-czechia-approved-source.json
 *
 * RULES
 * -----
 * - official MŠMT CSV only
 * - Windows-1250
 * - logical record starts with SP;
 * - continuation lines joined
 * - 65 deterministic OV-field repairs
 * - missing institutions preserved as null
 * - no normalization
 */

import fs from 'node:fs';
import crypto from 'node:crypto';

const APPROVAL =
  'scripts/data/v5-compliance/v5100-czechia-approved-source.json';

const PAGE =
  'https://regvssp.msmt.cz/registrvssp/csplist.aspx';

const OUTPUT =
  'scripts/data/v5-raw/czechia/msmt-study-programmes.json';

const UA =
  'UniMatch-V5.101-Czechia/1.0';

const approval =
  JSON.parse(
    fs.readFileSync(
      APPROVAL,
      'utf8'
    )
  );

if (
  approval.approved !== true ||
  approval.collection_enabled !== true
) {
  throw new Error(
    'Czechia source not approved for collection'
  );
}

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

function clean(value) {
  return String(value ?? '').trim();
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
  return /^\d+(?:[,.]\d+)?$/.test(
    clean(v)
  );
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

function structurallyValid25(row) {
  if (row.length !== 25) {
    return false;
  }

  if (!validKind(row[0])) return false;
  if (!validAccreditation(row[1])) return false;

  if (!clean(row[2])) return false;
  if (!validType(row[3])) return false;
  if (!clean(row[4])) return false;

  /*
   * institution intentionally NOT mandatory
   */

  if (!validFs(row[7])) return false;
  if (!validIsced(row[8])) return false;
  if (!validSds(row[9])) return false;
  if (!validLanguage(row[10])) return false;
  if (!validProfile(row[11])) return false;

  for (
    const index
    of [13, 15, 17, 19, 21]
  ) {
    if (!validPercent(row[index])) {
      return false;
    }
  }

  if (!validDate(row[23])) {
    return false;
  }

  if (clean(row[24]) !== '') {
    return false;
  }

  return true;
}

function sha256(value) {
  return crypto
    .createHash('sha256')
    .update(value)
    .digest('hex');
}

console.log('');
console.log('======================================');
console.log(' V5.101 CZECHIA MŠMT COLLECTOR');
console.log('======================================');

console.log(`Approved: ${approval.approved}`);
console.log(
  `Expected: ${approval.expected_logical_records}`
);

/*
 * GET catalogue page
 */
const page =
  await fetch(
    PAGE,
    {
      redirect: 'follow',

      headers: {
        'User-Agent': UA,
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
      attr(form[1], 'action') ||
      PAGE
    ),
    page.url
  ).href;

const params =
  buildParams(
    form[2]
  );

/*
 * POST official CSV
 */
const response =
  await fetch(
    action,
    {
      method: 'POST',
      redirect: 'follow',

      headers: {
        'User-Agent': UA,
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

/*
 * Reconstruct logical records.
 */
const logical = [];

let current = null;
let continuationLines = 0;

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
    continuationLines++;
  }
}

if (current !== null) {
  logical.push(current);
}

if (
  logical.length !==
  approval.expected_logical_records
) {
  throw new Error(
    `Expected ${approval.expected_logical_records} logical records, got ${logical.length}`
  );
}

/*
 * Parse + repair 26-column records.
 */
const allowedMergePositions =
  [12, 14, 16, 18, 20];

const rows = [];

let repairedCount = 0;

for (
  let index = 0;
  index < logical.length;
  index++
) {
  const raw =
    logical[index];

  let cells =
    parse(raw);

  let repaired = false;
  let repairIndex = null;

  if (
    cells.length === 26
  ) {
    const candidates = [];

    for (
      const mergeIndex
      of allowedMergePositions
    ) {
      const candidate =
        mergeAt(
          cells,
          mergeIndex
        );

      if (
        structurallyValid25(
          candidate
        )
      ) {
        candidates.push({
          mergeIndex,
          cells:
            candidate
        });
      }
    }

    if (
      candidates.length !== 1
    ) {
      throw new Error(
        `Record ${index + 1}: expected one deterministic repair, got ${candidates.length}`
      );
    }

    cells =
      candidates[0].cells;

    repaired =
      true;

    repairIndex =
      candidates[0].mergeIndex;

    repairedCount++;
  }

  if (
    !structurallyValid25(
      cells
    )
  ) {
    throw new Error(
      `Record ${index + 1}: structural validation failed`
    );
  }

  /*
   * Canonical row preserves official field values.
   */
  const canonical =
    cells
      .slice(0, 24)
      .map(clean);

  rows.push({
    source_row:
      index + 1,

    source_kind:
      canonical[0],

    new_accreditation:
      canonical[1],

    combined_name:
      canonical[2],

    programme_type:
      canonical[3],

    programme_name:
      canonical[4],

    institution:
      canonical[5] || null,

    faculty:
      canonical[6] || null,

    fs:
      canonical[7] || null,

    isced_f:
      canonical[8] || null,

    sds:
      canonical[9] || null,

    language:
      canonical[10] || null,

    profile:
      canonical[11] || null,

    ov1:
      canonical[12] || null,

    ov1_share:
      canonical[13] || null,

    ov2:
      canonical[14] || null,

    ov2_share:
      canonical[15] || null,

    ov3:
      canonical[16] || null,

    ov3_share:
      canonical[17] || null,

    ov4:
      canonical[18] || null,

    ov4_share:
      canonical[19] || null,

    ov5:
      canonical[20] || null,

    ov5_share:
      canonical[21] || null,

    region:
      canonical[22] || null,

    accreditation_valid_until:
      canonical[23] || null,

    csv_repaired:
      repaired,

    csv_repair_merge_index:
      repairIndex,

    canonical_row_hash:
      sha256(
        canonical.join('\u001F')
      )
  });
}

/*
 * Exact duplicate ordinals.
 */
const seen =
  new Map();

for (const row of rows) {
  const hash =
    row.canonical_row_hash;

  const ordinal =
    (seen.get(hash) ?? 0) + 1;

  seen.set(
    hash,
    ordinal
  );

  row.duplicate_ordinal =
    ordinal;

  row.source_identity =
    `CZ:MSMT:${hash}:${ordinal}`;
}

const duplicateRows =
  rows.filter(
    row =>
      row.duplicate_ordinal > 1
  ).length;

const missingInstitutions =
  rows.filter(
    row =>
      !row.institution
  ).length;

const uniqueIdentities =
  new Set(
    rows.map(
      row =>
        row.source_identity
    )
  ).size;

const data = {
  version:
    'V5.101',

  collected_at:
    new Date().toISOString(),

  countryCode:
    'CZ',

  country:
    'Czechia',

  source:
    'MŠMT Register of Higher Education Institutions and Study Programmes',

  source_url:
    PAGE,

  collection_method:
    'OFFICIAL_WEB_REGISTER_CSV_EXPORT',

  encoding:
    'windows-1250',

  official_logical_records:
    rows.length,

  continuation_lines:
    continuationLines,

  repaired_records:
    repairedCount,

  missing_institutions:
    missingInstitutions,

  exact_duplicate_occurrences:
    duplicateRows,

  identity_policy:
    'sha256(canonical official row) + duplicate ordinal',

  header:
    header.slice(0, 24),

  programmes:
    rows
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    data,
    null,
    2
  ) + '\n'
);

const complete =
  rows.length === 5134 &&
  repairedCount === 65 &&
  missingInstitutions === 5 &&
  uniqueIdentities === 5134;

console.log('');
console.log('======================================');
console.log(' V5.101 COLLECTION RESULT');
console.log('======================================');

console.log(
  `Logical records:      ${rows.length}`
);

console.log(
  `Continuation lines:   ${continuationLines}`
);

console.log(
  `Repaired records:     ${repairedCount}`
);

console.log(
  `Missing institutions: ${missingInstitutions}`
);

console.log(
  `Duplicate occurrences:${duplicateRows}`
);

console.log(
  `Unique identities:    ${uniqueIdentities}`
);

console.log(
  `Complete:             ${complete}`
);

if (!complete) {
  console.log('');
  console.log(
    '❌ CZECHIA COLLECTION QUALITY CHECK FAILED'
  );

  process.exitCode = 1;
} else {
  console.log('');
  console.log(
    '✅ CZECHIA COLLECTION COMPLETE'
  );

  console.log(
    '✅ 5134 official logical records preserved'
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 MŠMT CSV ONLY');
console.log('🔒 WINDOWS-1250 PRESERVED');
console.log('🔒 5 MISSING INSTITUTIONS NOT GUESSED');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
