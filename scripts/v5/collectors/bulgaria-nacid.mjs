/**
 * UniMatch V5.78
 * BULGARIA — NACID OFFICIAL API COLLECTOR
 *
 * SOURCE
 * ------
 * NACID Register of Higher Education Institutions
 *
 * ENDPOINT
 * --------
 * POST /api/RuPublic/Speciality/Filtered
 *
 * SAFETY
 * ------
 * - requires V5.77 human approval
 * - pagination only
 * - 100 rows/page
 * - checkpoint after every page
 * - resumable
 * - no Supabase
 * - no App.tsx
 * - no Matching
 */

import fs from 'node:fs';
import path from 'node:path';

const APPROVAL =
  'scripts/data/v5-compliance/v577-bulgaria-approved-source.json';

const OUTPUT =
  'scripts/data/v5-raw/bulgaria/nacid-specialities.json';

const CHECKPOINT =
  'scripts/data/v5-state/v578-bulgaria-checkpoint.json';

const ENDPOINT =
  'https://rvu.nacid.bg/api/RuPublic/Speciality/Filtered';

const PAGE_SIZE = 100;

const USER_AGENT =
  'UniMatch-V5.78-Bulgaria-NACID-collector/1.0';

function readJson(file) {
  return JSON.parse(
    fs.readFileSync(file, 'utf8')
  );
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(
    path.dirname(file),
    { recursive: true }
  );

  const tmp =
    `${file}.tmp`;

  fs.writeFileSync(
    tmp,
    JSON.stringify(
      data,
      null,
      2
    ) + '\n'
  );

  fs.renameSync(
    tmp,
    file
  );
}

function sleep(ms) {
  return new Promise(
    resolve =>
      setTimeout(resolve, ms)
  );
}

async function fetchPage(offset) {
  const body = {
    limit:
      PAGE_SIZE,

    offset,

    currentPage:
      Math.floor(offset / PAGE_SIZE) + 1,

    loadAll:
      false,

    specialityName:
      null,

    educationalQualificationId:
      null
  };

  const attempts = 3;

  for (
    let attempt = 1;
    attempt <= attempts;
    attempt++
  ) {
    const controller =
      new AbortController();

    const timer =
      setTimeout(
        () => controller.abort(),
        30000
      );

    try {
      const r =
        await fetch(
          ENDPOINT,
          {
            method:
              'POST',

            headers: {
              'User-Agent':
                USER_AGENT,

              Accept:
                'application/json',

              'Content-Type':
                'application/json',

              Origin:
                'https://rvu.nacid.bg',

              Referer:
                'https://rvu.nacid.bg/'
            },

            body:
              JSON.stringify(body),

            signal:
              controller.signal
          }
        );

      const text =
        await r.text();

      if (!r.ok) {
        throw new Error(
          `HTTP ${r.status}`
        );
      }

      let json;

      try {
        json =
          JSON.parse(text);
      } catch {
        throw new Error(
          'Response is not JSON'
        );
      }

      if (
        !Array.isArray(
          json.result
        )
      ) {
        throw new Error(
          'Missing result array'
        );
      }

      return json;

    } catch (error) {
      console.log(
        `  Attempt ${attempt}/${attempts} failed: ${error.message}`
      );

      if (
        attempt === attempts
      ) {
        return {
          error:
            error.message
        };
      }

      await sleep(
        attempt * 1000
      );

    } finally {
      clearTimeout(timer);
    }
  }
}

/*
 * APPROVAL CHECK
 */

if (
  !fs.existsSync(APPROVAL)
) {
  throw new Error(
    `Missing approval: ${APPROVAL}`
  );
}

const approval =
  readJson(APPROVAL);

if (
  approval.countryCode !== 'BG' ||
  approval.human_approved !== true ||
  approval.collection_enabled !== true ||
  approval.endpoint_verified !== true ||
  approval.dataset_verified !== true
) {
  throw new Error(
    'Bulgarian collection is not approved'
  );
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.78 BULGARIA NACID COLLECTOR'
);
console.log(
  '======================================'
);

console.log(
  `Endpoint: ${ENDPOINT}`
);

console.log(
  `Approved: ${approval.human_approved}`
);

console.log(
  `Expected: ${approval.verified_total}`
);

console.log(
  `Page size: ${PAGE_SIZE}`
);

/*
 * RESTORE CHECKPOINT
 */

let collected = [];
let offset = 0;
let apiTotal = null;

if (
  fs.existsSync(
    CHECKPOINT
  )
) {
  const state =
    readJson(
      CHECKPOINT
    );

  if (
    state.countryCode === 'BG' &&
    Array.isArray(
      state.records
    )
  ) {
    collected =
      state.records;

    offset =
      Number(
        state.next_offset ?? 0
      );

    apiTotal =
      state.api_total ?? null;

    console.log('');
    console.log(
      '=== RESUME ==='
    );

    console.log(
      `Checkpoint rows: ${collected.length}`
    );

    console.log(
      `Next offset:     ${offset}`
    );
  }
}

/*
 * COLLECTION
 */

let complete = false;
let failure = null;

while (true) {
  const page =
    Math.floor(
      offset / PAGE_SIZE
    ) + 1;

  console.log('');
  console.log(
    `Fetching page ${page} | offset=${offset}`
  );

  const data =
    await fetchPage(
      offset
    );

  if (data.error) {
    failure = {
      offset,
      error:
        data.error
    };

    console.log(
      `⚠️ Stopped at offset ${offset}: ${data.error}`
    );

    break;
  }

  const rows =
    data.result;

  apiTotal =
    Number(
      data.totalCount
    );

  console.log(
    `  HTTP OK | rows=${rows.length} | total=${apiTotal}`
  );

  collected.push(
    ...rows
  );

  /*
   * LOSSLESS COLLECTION
   * -------------------
   * Do NOT deduplicate here.
   *
   * V5.78 showed specialityId is not unique.
   * V5.78B showed commitId is not unique.
   *
   * Preserve every row returned by the official
   * paginated API. Identity analysis is performed
   * offline after collection.
   */

  offset +=
    rows.length;

  writeJsonAtomic(
    CHECKPOINT,
    {
      version:
        'V5.78',

      updated_at:
        new Date().toISOString(),

      countryCode:
        'BG',

      country:
        'Bulgaria',

      endpoint:
        ENDPOINT,

      page_size:
        PAGE_SIZE,

      api_total:
        apiTotal,

      collected:
        collected.length,

      next_offset:
        offset,

      complete:
        false,

      records:
        collected
    }
  );

  console.log(
    `  Saved checkpoint: ${collected.length}/${apiTotal}`
  );

  /*
   * Stop conditions.
   */
  if (
    rows.length === 0 ||
    collected.length >= apiTotal ||
    offset >= apiTotal
  ) {
    complete = true;
    break;
  }

  /*
   * Small polite pause.
   */
  await sleep(100);
}

/*
 * FINAL AUDIT
 */

const specialityIds =
  collected
    .map(row =>
      String(
        row.specialityId ?? ''
      )
    )
    .filter(Boolean);

const commitIds =
  collected
    .map(row =>
      String(
        row.commitId ?? ''
      )
    )
    .filter(Boolean);

const uniqueSpecialityIds =
  new Set(specialityIds);

const uniqueCommitIds =
  new Set(commitIds);

const missingIds =
  collected.filter(
    row =>
      row.specialityId === null ||
      row.specialityId === undefined
  ).length;

const missingNames =
  collected.filter(
    row =>
      !String(
        row.nameAlt ??
        row.name ??
        ''
      ).trim()
  ).length;

const qualityComplete =
  complete &&
  Number.isFinite(apiTotal) &&
  collected.length === apiTotal &&
  missingIds === 0;

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.78 COLLECTION RESULT'
);
console.log(
  '======================================'
);

console.log(
  `API total:       ${apiTotal ?? '?'}`
);

console.log(
  `Collected:       ${collected.length}`
);

console.log(
  `Unique specialityId: ${uniqueSpecialityIds.size}`
);

console.log(
  `Unique commitId:     ${uniqueCommitIds.size}`
);

console.log(
  `Missing IDs:     ${missingIds}`
);

console.log(
  `Missing names:   ${missingNames}`
);

console.log(
  `Complete:        ${qualityComplete}`
);

if (qualityComplete) {
  const output = {
    version:
      'V5.78',

    generated_at:
      new Date().toISOString(),

    countryCode:
      'BG',

    country:
      'Bulgaria',

    source_name:
      approval.source_name,

    source_url:
      approval.source_url,

    endpoint:
      ENDPOINT,

    collection_method:
      'OFFICIAL_API',

    metadata: {
      api_total:
        apiTotal,

      collected:
        collected.length,

      unique_speciality_ids:
        uniqueSpecialityIds.size,

      unique_commit_ids:
        uniqueCommitIds.size,

      missing_ids:
        missingIds,

      missing_names:
        missingNames,

      complete:
        true
    },

    programmes:
      collected
  };

  writeJsonAtomic(
    OUTPUT,
    output
  );

  writeJsonAtomic(
    CHECKPOINT,
    {
      version:
        'V5.78',

      updated_at:
        new Date().toISOString(),

      countryCode:
        'BG',

      country:
        'Bulgaria',

      endpoint:
        ENDPOINT,

      api_total:
        apiTotal,

      collected:
        collected.length,

      next_offset:
        apiTotal,

      complete:
        true,

      output:
        OUTPUT
    }
  );

  console.log('');
  console.log(
    '✅ BULGARIA COLLECTION COMPLETE'
  );

  console.log(
    `✅ ${collected.length} official specialities`
  );

  console.log(
    `Created: ${OUTPUT}`
  );

} else {
  console.log('');
  console.log(
    '⚠️ BULGARIA COLLECTION INCOMPLETE'
  );

  console.log(
    `Checkpoint preserved: ${CHECKPOINT}`
  );

  if (failure) {
    console.log(
      `Failure: ${JSON.stringify(failure)}`
    );
  }

  console.log(
    'Run the same command again to resume.'
  );
}

console.log('');
console.log(
  '🔒 NACID API ONLY'
);
console.log(
  '🔒 NO NORMALIZATION'
);
console.log(
  '🔒 PL/IT/NL/PT FROZEN'
);
console.log(
  '🔒 RO DEFERRED'
);
console.log(
  '🔒 Supabase NOT TOUCHED'
);
console.log(
  '🔒 App.tsx NOT TOUCHED'
);
console.log(
  '🔒 Matching NOT TOUCHED'
);
