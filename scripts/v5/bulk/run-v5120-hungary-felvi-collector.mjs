import fs from 'node:fs';

const APPROVAL =
  'scripts/data/v5-compliance/v5119-hungary-approved-source.json';

const CHECKPOINT =
  'scripts/data/v5-state/v5120-hungary-felvi-checkpoint.json';

const OUTPUT =
  'scripts/data/v5-raw/hungary/felvi-study-programmes.json';

const META =
  'scripts/data/v5-raw/hungary/felvi-study-programmes.meta.json';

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
    'Hungary collection is not approved'
  );
}

const ENDPOINT =
  approval.exact_endpoint;

const EXPECTED_TOTAL =
  approval.verified_records;

const EXPECTED_PAGES =
  approval.verified_pages;

const EXPECTED_PAGE_SIZE =
  approval.verified_page_size;

if (
  !ENDPOINT ||
  !EXPECTED_TOTAL ||
  !EXPECTED_PAGES
) {
  throw new Error(
    'Approval metadata incomplete'
  );
}

const BASE_MODEL = {
  kepzesiSzintek: [],
  szakNev: null,
  intezmenyId: null,
  karId: null,
  munkarendek: [],
  finanszirozasok: [],
  telephelyek: [],
  nyelvek: [],
  kepzesiTeruletek: [],
  erettsegiKovetelmenyek: []
};

function saveCheckpoint(state) {
  fs.writeFileSync(
    CHECKPOINT,
    JSON.stringify(
      state,
      null,
      2
    ) + '\n'
  );
}

function clean(v) {
  return String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractIdentity(link) {
  const value =
    clean(link);

  const match =
    value.match(
      /\/intezmenyek\/(\d+)\/kepzesek\/(\d+)(?:\/|$|\?)/
    );

  if (!match) {
    return null;
  }

  return {
    institutionId:
      Number(match[1]),

    trainingId:
      Number(match[2]),

    sourceIdentity:
      `${match[1]}:${match[2]}`
  };
}

/*
 * Preserve API rows as delivered.
 *
 * sourcePage and sourcePosition are collection provenance only.
 */
let state = {
  version:
    'V5.120',

  countryCode:
    'HU',

  country:
    'Hungary',

  source:
    'Felvi — Szakkereső 2026',

  endpoint:
    ENDPOINT,

  expectedTotal:
    EXPECTED_TOTAL,

  expectedPages:
    EXPECTED_PAGES,

  pageSize:
    EXPECTED_PAGE_SIZE,

  nextPage:
    1,

  rows:
    [],

  startedAt:
    new Date().toISOString(),

  updatedAt:
    null
};

if (fs.existsSync(CHECKPOINT)) {
  state =
    JSON.parse(
      fs.readFileSync(
        CHECKPOINT,
        'utf8'
      )
    );

  if (
    state.endpoint !== ENDPOINT ||
    state.expectedTotal !== EXPECTED_TOTAL ||
    state.expectedPages !== EXPECTED_PAGES
  ) {
    throw new Error(
      'Checkpoint does not match approved HU source state'
    );
  }
}

console.log('');
console.log('======================================');
console.log(' V5.120 HUNGARY FELVI COLLECTOR');
console.log('======================================');

console.log(`Endpoint: ${ENDPOINT}`);
console.log(`Approved: ${approval.approved}`);
console.log(`Expected: ${EXPECTED_TOTAL}`);
console.log(`Pages:    ${EXPECTED_PAGES}`);
console.log(`Page size:${EXPECTED_PAGE_SIZE}`);

console.log('');
console.log('=== RESUME ===');

console.log(
  `Checkpoint rows: ${state.rows.length}`
);

console.log(
  `Next page:       ${state.nextPage}`
);

let failed =
  false;

for (
  let pageNumber = state.nextPage;
  pageNumber <= EXPECTED_PAGES;
  pageNumber++
) {
  console.log('');
  console.log(
    `Fetching page ${pageNumber}/${EXPECTED_PAGES}`
  );

  const body = {
    ...BASE_MODEL,
    pageNumber
  };

  let response;

  try {
    response =
      await fetch(
        ENDPOINT,
        {
          method:
            'POST',

          redirect:
            'follow',

          headers: {
            'User-Agent':
              'UniMatch-V5.120/1.0',

            Accept:
              'application/json',

            'Content-Type':
              'application/json',

            Referer:
              'https://www.felvi.hu/felveteli/szakkereso_a'
          },

          body:
            JSON.stringify(body)
        }
      );
  } catch (error) {
    console.log(
      `  NETWORK ERROR: ${
        error instanceof Error
          ? error.message
          : String(error)
      }`
    );

    failed =
      true;

    break;
  }

  const text =
    await response.text();

  if (!response.ok) {
    console.log(
      `  HTTP ERROR: ${response.status}`
    );

    failed =
      true;

    break;
  }

  let json;

  try {
    json =
      JSON.parse(text);
  } catch {
    console.log(
      '  JSON ERROR: response was not valid JSON'
    );

    failed =
      true;

    break;
  }

  if (
    json?.code !== 200 ||
    !json?.data
  ) {
    console.log(
      `  API ERROR: code=${json?.code ?? 'ABSENT'}`
    );

    failed =
      true;

    break;
  }

  const data =
    json.data;

  const rows =
    Array.isArray(data.talalatok)
      ? data.talalatok
      : [];

  console.log(
    `  HTTP OK | rows=${rows.length} | total=${data.totalCount} | pages=${data.numberOfPages}`
  );

  /*
   * Dataset-drift protection.
   */
  if (
    data.totalCount !== EXPECTED_TOTAL
  ) {
    console.log(
      `  ❌ TOTAL DRIFT: expected ${EXPECTED_TOTAL}, received ${data.totalCount}`
    );

    failed =
      true;

    break;
  }

  if (
    data.numberOfPages !== EXPECTED_PAGES
  ) {
    console.log(
      `  ❌ PAGE COUNT DRIFT: expected ${EXPECTED_PAGES}, received ${data.numberOfPages}`
    );

    failed =
      true;

    break;
  }

  if (
    data.currentPageNumber !== pageNumber
  ) {
    console.log(
      `  ❌ PAGE MISMATCH: requested ${pageNumber}, received ${data.currentPageNumber}`
    );

    failed =
      true;

    break;
  }

  if (
    pageNumber < EXPECTED_PAGES &&
    rows.length !== EXPECTED_PAGE_SIZE
  ) {
    console.log(
      `  ❌ PAGE SIZE MISMATCH: expected ${EXPECTED_PAGE_SIZE}, received ${rows.length}`
    );

    failed =
      true;

    break;
  }

  if (
    pageNumber === EXPECTED_PAGES
  ) {
    const expectedLast =
      EXPECTED_TOTAL -
      (
        EXPECTED_PAGE_SIZE *
        (EXPECTED_PAGES - 1)
      );

    if (
      rows.length !== expectedLast
    ) {
      console.log(
        `  ❌ LAST PAGE SIZE MISMATCH: expected ${expectedLast}, received ${rows.length}`
      );

      failed =
        true;

      break;
    }
  }

  /*
   * Add this page exactly once.
   *
   * Because nextPage is persisted after each successful page,
   * resumed runs cannot normally append the same page again.
   */
  for (
    let i = 0;
    i < rows.length;
    i++
  ) {
    const row =
      rows[i];

    const identity =
      extractIdentity(
        row.fftMegjelenitoLink
      );

    state.rows.push({
      ...row,

      _sourcePage:
        pageNumber,

      _sourcePosition:
        i + 1,

      _institutionId:
        identity?.institutionId ?? null,

      _trainingId:
        identity?.trainingId ?? null,

      _sourceIdentity:
        identity?.sourceIdentity ?? null
    });
  }

  state.nextPage =
    pageNumber + 1;

  state.updatedAt =
    new Date().toISOString();

  saveCheckpoint(
    state
  );

  console.log(
    `  Saved checkpoint: ${state.rows.length}/${EXPECTED_TOTAL}`
  );

  /*
   * Small voluntary delay between official API requests.
   */
  if (
    pageNumber < EXPECTED_PAGES
  ) {
    await new Promise(
      resolve =>
        setTimeout(
          resolve,
          150
        )
    );
  }
}

/*
 * Offline collection audit.
 */
const rows =
  state.rows;

const primaryLinks =
  rows
    .map(
      row =>
        clean(
          row.fftMegjelenitoLink
        )
    )
    .filter(Boolean);

const sourceIds =
  rows
    .map(
      row =>
        clean(
          row._sourceIdentity
        )
    )
    .filter(Boolean);

const missingDetailLinks =
  rows.filter(
    row =>
      !clean(
        row.fftMegjelenitoLink
      )
  ).length;

const missingProgrammeNames =
  rows.filter(
    row =>
      !clean(
        row.szak
      )
  ).length;

const missingInstitutions =
  rows.filter(
    row =>
      !clean(
        row.intezmeny
      )
  ).length;

const missingLevels =
  rows.filter(
    row =>
      !clean(
        row.kepzesiSzint
      )
  ).length;

const missingLanguages =
  rows.filter(
    row =>
      !clean(
        row.nyelv
      )
  ).length;

const duplicateDetailLinks =
  primaryLinks.length -
  new Set(
    primaryLinks
  ).size;

const duplicateSourceIds =
  sourceIds.length -
  new Set(
    sourceIds
  ).size;

const complete =
  !failed &&
  state.nextPage === EXPECTED_PAGES + 1 &&
  rows.length === EXPECTED_TOTAL;

console.log('');
console.log('======================================');
console.log(' V5.120 COLLECTION RESULT');
console.log('======================================');

console.log(
  `API total:             ${EXPECTED_TOTAL}`
);

console.log(
  `Collected:             ${rows.length}`
);

console.log(
  `Detail links:          ${primaryLinks.length}`
);

console.log(
  `Unique detail links:   ${new Set(primaryLinks).size}`
);

console.log(
  `Duplicate detail links:${duplicateDetailLinks}`
);

console.log(
  `Parsed source IDs:     ${sourceIds.length}`
);

console.log(
  `Unique source IDs:     ${new Set(sourceIds).size}`
);

console.log(
  `Duplicate source IDs:  ${duplicateSourceIds}`
);

console.log(
  `Missing detail links:  ${missingDetailLinks}`
);

console.log(
  `Missing names:         ${missingProgrammeNames}`
);

console.log(
  `Missing institutions:  ${missingInstitutions}`
);

console.log(
  `Missing levels:        ${missingLevels}`
);

console.log(
  `Missing languages:     ${missingLanguages}`
);

console.log(
  `Complete:              ${complete}`
);

if (!complete) {
  console.log('');
  console.log(
    '⚠️ HUNGARY COLLECTION INCOMPLETE'
  );

  console.log(
    `Checkpoint preserved: ${CHECKPOINT}`
  );

  console.log(
    'Run the same command again to resume.'
  );

  console.log('');
  console.log('🔒 FELVI API ONLY');
  console.log('🔒 RAW DATA ONLY');
  console.log('🔒 NO NORMALIZATION');
  console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
  console.log('🔒 Supabase NOT TOUCHED');
  console.log('🔒 App.tsx NOT TOUCHED');
  console.log('🔒 Matching NOT TOUCHED');

  process.exitCode =
    2;
} else {
  const output = {
    version:
      'V5.120',

    generated_at:
      new Date().toISOString(),

    countryCode:
      'HU',

    country:
      'Hungary',

    academicCycle:
      'Felvi general admissions 2026',

    source:
      'Felvi — Szakkereső 2026',

    endpoint:
      ENDPOINT,

    officialTotal:
      EXPECTED_TOTAL,

    pages:
      EXPECTED_PAGES,

    pageSize:
      EXPECTED_PAGE_SIZE,

    programmes:
      rows
  };

  fs.writeFileSync(
    OUTPUT,
    JSON.stringify(
      output,
      null,
      2
    ) + '\n'
  );

  const meta = {
    version:
      'V5.120',

    generated_at:
      new Date().toISOString(),

    countryCode:
      'HU',

    country:
      'Hungary',

    source:
      'Felvi — Szakkereső 2026',

    endpoint:
      ENDPOINT,

    official_total:
      EXPECTED_TOTAL,

    collected:
      rows.length,

    detail_links:
      primaryLinks.length,

    unique_detail_links:
      new Set(primaryLinks).size,

    duplicate_detail_links:
      duplicateDetailLinks,

    parsed_source_ids:
      sourceIds.length,

    unique_source_ids:
      new Set(sourceIds).size,

    duplicate_source_ids:
      duplicateSourceIds,

    missing_detail_links:
      missingDetailLinks,

    missing_names:
      missingProgrammeNames,

    missing_institutions:
      missingInstitutions,

    missing_levels:
      missingLevels,

    missing_languages:
      missingLanguages,

    complete:
      true
  };

  fs.writeFileSync(
    META,
    JSON.stringify(
      meta,
      null,
      2
    ) + '\n'
  );

  console.log('');
  console.log(
    '✅ HUNGARY COLLECTION COMPLETE'
  );

  console.log(
    `✅ ${rows.length} official Felvi rows preserved`
  );

  console.log('');
  console.log(
    `Created: ${OUTPUT}`
  );

  console.log(
    `Created: ${META}`
  );

  console.log('');
  console.log('🔒 FELVI API ONLY');
  console.log('🔒 RAW RESPONSE FIELDS PRESERVED');
  console.log('🔒 NO DETAIL-PAGE CRAWL');
  console.log('🔒 NO NORMALIZATION');
  console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
  console.log('🔒 Supabase NOT TOUCHED');
  console.log('🔒 App.tsx NOT TOUCHED');
  console.log('🔒 Matching NOT TOUCHED');
}
