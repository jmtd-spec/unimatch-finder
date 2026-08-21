/**
 * UniMatch V5.48
 * SLOVENIA + HUNGARY EXACT DATASET VERIFICATION
 *
 * SLOVENIA
 * --------
 * Verify the official XLSX candidates discovered on gov.si.
 *
 * HUNGARY
 * -------
 * Use the already-confirmed official CKAN API to search metadata
 * for higher-education / study-programme datasets.
 *
 * IMPORTANT
 * ---------
 * - metadata / bounded verification only
 * - no catalogue collection
 * - no automatic approval
 * - no Supabase
 * - no App.tsx
 * - no matching changes
 */

import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-compliance/v548-si-hu-dataset-verification.json';

const USER_AGENT =
  'UniMatch-V5-official-dataset-verification/1.0';

const TIMEOUT_MS =
  20000;

const MAX_INSPECT =
  256 * 1024;

const SI_CANDIDATES = [
  {
    label:
      'University programmes 2025/2026',

    url:
      'https://www.gov.si/assets/ministrstva/MVZI/Visoko-solstvo/RAZPISI-2025_26/SKUPNI-RAZPIS/un_programi_samo_s_SM_2025_2026.xlsx',
  },

  {
    label:
      'Secondary-school programmes mapped to university programmes 2025/2026',

    url:
      'https://www.gov.si/assets/ministrstva/MVZI/Visoko-solstvo/RAZPISI-2025_26/SKUPNI-RAZPIS/srednjesolski_programi_na_un_programe_2025_2026.xlsx',
  },

  {
    label:
      'Count of study programmes by study type',

    url:
      'https://www.gov.si/assets/ministrstva/MVZI/Visoko-solstvo/RAZPISI-2025_26/SKUPNI-RAZPIS/Stevilo-studijskih-programov-loceno-po-vrsti-studija.xlsx',
  },
];

const HU_API =
  'https://opendata.gov.hu/api/3/action/package_search';

const HU_QUERIES = [
  'felsőoktatás',
  'felsőoktatási képzés',
  'egyetem képzés',
  'egyetemi szak',
  'képzési program',
];

function clean(value = '') {
  return String(value ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchBounded(
  url,
  {
    accept =
      '*/*',
  } = {}
) {
  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () =>
        controller.abort(),
      TIMEOUT_MS
    );

  try {
    const response =
      await fetch(
        url,
        {
          redirect:
            'follow',

          headers: {
            'User-Agent':
              USER_AGENT,

            Accept:
              accept,
          },

          signal:
            controller.signal,
        }
      );

    const reader =
      response.body?.getReader();

    let buffer =
      Buffer.alloc(0);

    if (reader) {
      while (
        buffer.length <
        MAX_INSPECT
      ) {
        const {
          done,
          value,
        } =
          await reader.read();

        if (done) {
          break;
        }

        if (!value) {
          continue;
        }

        const remaining =
          MAX_INSPECT -
          buffer.length;

        buffer =
          Buffer.concat([
            buffer,

            Buffer
              .from(value)
              .subarray(
                0,
                remaining
              ),
          ]);
      }

      try {
        await reader.cancel();
      } catch {
        // bounded verification complete
      }
    }

    return {
      ok:
        response.ok,

      status:
        response.status,

      final_url:
        response.url,

      content_type:
        response.headers.get(
          'content-type'
        ) ?? '',

      content_length:
        response.headers.get(
          'content-length'
        ),

      content_disposition:
        response.headers.get(
          'content-disposition'
        ) ?? '',

      bytes_inspected:
        buffer.length,

      buffer,
    };
  } catch (error) {
    return {
      ok:
        false,

      status:
        null,

      final_url:
        url,

      content_type:
        '',

      content_length:
        null,

      content_disposition:
        '',

      bytes_inspected:
        0,

      buffer:
        Buffer.alloc(0),

      error:
        error?.name ===
        'AbortError'
          ? 'TIMEOUT'
          : error?.message ??
            String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}

function isXlsx(buffer) {
  /*
   * XLSX is ZIP-based and begins PK.
   */
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b
  );
}

function scoreHungaryDataset(
  dataset
) {
  const text =
    clean(
      [
        dataset.title,
        dataset.name,
        dataset.notes,
        ...(dataset.tags ?? [])
          .map(
            tag =>
              tag?.display_name ??
              tag?.name
          ),
      ]
        .filter(Boolean)
        .join(' ')
    )
      .toLowerCase();

  let score = 0;

  const reasons = [];

  function add(
    points,
    reason
  ) {
    score += points;

    reasons.push(
      `${points > 0 ? '+' : ''}${points} ${reason}`
    );
  }

  if (
    /felsőoktat|higher education/i
      .test(text)
  ) {
    add(
      100,
      'higher education'
    );
  }

  if (
    /képzés|képzési|szak|program|programme|course/i
      .test(text)
  ) {
    add(
      100,
      'programme/course'
    );
  }

  if (
    /egyetem|főiskola|university|institution/i
      .test(text)
  ) {
    add(
      60,
      'institution'
    );
  }

  if (
    /hallgat|student|létszám|statistic/i
      .test(text)
  ) {
    add(
      -50,
      'student/statistical data'
    );
  }

  const resources =
    dataset.resources ?? [];

  const machineResources =
    resources.filter(
      resource =>
        /csv|json|xml|xlsx?|ods|zip|api/i
          .test(
            `${resource.format ?? ''} ${resource.url ?? ''}`
          )
    );

  if (
    machineResources.length
  ) {
    add(
      80,
      `machine-readable resources (${machineResources.length})`
    );
  }

  return {
    score,
    reasons,
    text,

    machine_resources:
      machineResources.map(
        resource => ({
          id:
            resource.id,

          name:
            resource.name,

          format:
            resource.format,

          url:
            resource.url,

          description:
            resource.description,
        })
      ),
  };
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.48 SI + HU DATASET VERIFICATION'
);
console.log(
  '======================================'
);

/*
 * ==========================================================
 * SLOVENIA
 * ==========================================================
 */

console.log('');
console.log(
  '=== SLOVENIA ==='
);

const slovenia = [];

for (
  const candidate
  of SI_CANDIDATES
) {
  console.log('');
  console.log(
    candidate.label
  );

  console.log(
    candidate.url
  );

  const result =
    await fetchBounded(
      candidate.url,
      {
        accept:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream,*/*;q=0.5',
      }
    );

  const xlsx =
    isXlsx(
      result.buffer
    );

  const headerSignal =
    /spreadsheet|excel|officedocument|octet-stream/i
      .test(
        result.content_type
      ) ||
    /\.xlsx/i
      .test(
        result.content_disposition
      );

  const verified =
    result.ok &&
    xlsx &&
    headerSignal;

  console.log(
    `HTTP:          ${result.status ?? 'ERROR'}`
  );

  console.log(
    `Content-Type:  ${result.content_type || '?'}`
  );

  console.log(
    `Length:        ${result.content_length ?? '?'}`
  );

  console.log(
    `Bytes checked: ${result.bytes_inspected}`
  );

  console.log(
    `XLSX magic:    ${xlsx}`
  );

  console.log(
    `Verified:      ${verified}`
  );

  slovenia.push({
    ...candidate,

    http: {
      ok:
        result.ok,

      status:
        result.status,

      final_url:
        result.final_url,

      content_type:
        result.content_type,

      content_length:
        result.content_length,

      content_disposition:
        result.content_disposition,

      error:
        result.error ??
        null,
    },

    xlsx_magic:
      xlsx,

    endpoint_verified:
      verified,
  });
}

const siPreferred =
  slovenia.find(
    row =>
      row.endpoint_verified &&
      /university programmes/i
        .test(row.label)
  ) ??
  slovenia.find(
    row =>
      row.endpoint_verified
  ) ??
  null;

const siStatus =
  siPreferred
    ? 'EXACT_OFFICIAL_DOWNLOAD_CANDIDATE_VERIFIED'
    : 'SLOVENIA_DOWNLOAD_REVIEW_REQUIRED';

console.log('');
console.log(
  `Slovenia status: ${siStatus}`
);

if (siPreferred) {
  console.log(
    `Preferred: ${siPreferred.url}`
  );
}

/*
 * ==========================================================
 * HUNGARY
 * ==========================================================
 */

console.log('');
console.log(
  '=== HUNGARY ==='
);

const huDatasets =
  new Map();

const huQueries = [];

for (
  const query
  of HU_QUERIES
) {
  const url =
    new URL(HU_API);

  url.searchParams.set(
    'q',
    query
  );

  url.searchParams.set(
    'rows',
    '20'
  );

  console.log('');
  console.log(
    `Query: ${query}`
  );

  const result =
    await fetchBounded(
      url.href,
      {
        accept:
          'application/json',
      }
    );

  console.log(
    `HTTP: ${result.status ?? 'ERROR'}`
  );

  let json =
    null;

  try {
    json =
      JSON.parse(
        result.buffer
          .toString(
            'utf8'
          )
      );
  } catch {
    // handled below
  }

  const packages =
    json?.result?.results ??
    [];

  console.log(
    `Results: ${packages.length}`
  );

  huQueries.push({
    query,

    url:
      url.href,

    http_status:
      result.status,

    success:
      json?.success === true,

    result_count:
      packages.length,
  });

  for (
    const dataset
    of packages
  ) {
    const scored =
      scoreHungaryDataset(
        dataset
      );

    const existing =
      huDatasets.get(
        dataset.id ??
        dataset.name
      );

    const row = {
      id:
        dataset.id,

      name:
        dataset.name,

      title:
        dataset.title,

      notes:
        dataset.notes,

      organization:
        dataset.organization?.title ??
        dataset.organization?.name ??
        null,

      metadata_created:
        dataset.metadata_created,

      metadata_modified:
        dataset.metadata_modified,

      score:
        scored.score,

      reasons:
        scored.reasons,

      machine_resources:
        scored.machine_resources,

      source_queries: [
        query,
      ],
    };

    if (!existing) {
      huDatasets.set(
        dataset.id ??
        dataset.name,
        row
      );
    } else {
      existing.source_queries.push(
        query
      );

      if (
        row.score >
        existing.score
      ) {
        huDatasets.set(
          dataset.id ??
          dataset.name,
          {
            ...row,

            source_queries:
              [
                ...new Set([
                  ...existing.source_queries,
                  query,
                ]),
              ],
          }
        );
      }
    }
  }
}

const huRanked =
  [...huDatasets.values()]
    .sort(
      (a, b) =>
        b.score -
        a.score
    );

console.log('');
console.log(
  '=== HUNGARY BEST DATASETS ==='
);

for (
  const row
  of huRanked.slice(
    0,
    15
  )
) {
  console.log('');
  console.log(
    `[${row.score}] ${row.title ?? row.name}`
  );

  console.log(
    `  Organisation: ${row.organization ?? '?'}`
  );

  console.log(
    `  Reasons: ${row.reasons.join(' | ')}`
  );

  console.log(
    `  Resources: ${row.machine_resources.length}`
  );

  for (
    const resource
    of row.machine_resources.slice(
      0,
      5
    )
  ) {
    console.log(
      `    ${resource.format ?? '?'} | ${resource.name ?? '?'}`
    );

    console.log(
      `      ${resource.url}`
    );
  }
}

const huHighConfidence =
  huRanked.filter(
    row =>
      row.score >=
      200 &&
      row.machine_resources.length >
      0
  );

const huPreferred =
  huHighConfidence[0] ??
  null;

const huStatus =
  huPreferred
    ? 'PROGRAMME_DATASET_CANDIDATE_FOUND'
    : 'HUNGARY_DATASET_DISCOVERY_REQUIRED';

console.log('');
console.log(
  `Hungary status: ${huStatus}`
);

if (huPreferred) {
  console.log(
    `Preferred dataset: ${huPreferred.title ?? huPreferred.name}`
  );
}

/*
 * ==========================================================
 * REPORT
 * ==========================================================
 */

const report = {
  version:
    'V5.48',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    bounded_verification:
      true,

    recursive_crawl:
      false,

    programme_collection:
      false,

    automatic_approval:
      false,

    source_files_written:
      false,
  },

  slovenia: {
    countryCode:
      'SI',

    country:
      'Slovenia',

    status:
      siStatus,

    candidates:
      slovenia,

    preferred_candidate:
      siPreferred,

    human_approved:
      false,

    collection_enabled:
      false,
  },

  hungary: {
    countryCode:
      'HU',

    country:
      'Hungary',

    status:
      huStatus,

    api:
      HU_API,

    queries:
      huQueries,

    datasets:
      huRanked,

    high_confidence:
      huHighConfidence,

    preferred_dataset:
      huPreferred,

    human_approved:
      false,

    collection_enabled:
      false,
  },
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.48 RESULT'
);
console.log(
  '======================================'
);

console.log(
  `SI: ${siStatus}`
);

console.log(
  `HU: ${huStatus}`
);

console.log('');
console.log(
  'Human approvals:     0'
);

console.log(
  'Collection enabled:  0'
);

console.log(
  'Programme downloads: 0'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 VERIFICATION ONLY'
);

console.log(
  '🔒 NO CATALOGUE COLLECTION'
);

console.log(
  '🔒 NO AUTOMATIC APPROVAL'
);

console.log(
  '🔒 PL/IT/NL FROZEN'
);

console.log(
  '🔒 FR DEFERRED'
);

console.log(
  '🔒 DE BLOCKED'
);

console.log(
  '🔒 Supabase untouched'
);

console.log(
  '🔒 App.tsx untouched'
);

console.log(
  '🔒 Matching untouched'
);
