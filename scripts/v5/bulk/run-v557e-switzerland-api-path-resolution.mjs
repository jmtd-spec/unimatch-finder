/**
 * UniMatch V5.57E
 * SWITZERLAND — PXWEB API PATH RESOLUTION
 *
 * V5.57D returned HTTP 400 because we used:
 *
 *   /api/v1/en/{dbid}
 *
 * The official PX-Web UI shows the table hierarchy as:
 *
 *   /pxweb/en/{dbid}/-/{dbid}.px/
 *
 * This script tests only a handful of METADATA URL shapes
 * for ONE known dbid.
 *
 * NO POST
 * NO table data query
 * NO dataset download
 */

import fs from 'node:fs';

const DBID =
  'px-x-0304010000_101';

const OUTPUT =
  'scripts/data/v5-discovery/v557e-switzerland-api-path-resolution.json';

const BASE =
  'https://www.pxweb.bfs.admin.ch/api/v1/en';

const CANDIDATES = [
  `${BASE}/${DBID}/`,
  `${BASE}/${DBID}/${DBID}`,
  `${BASE}/${DBID}/${DBID}.px`,
  `${BASE}/${DBID}/-/${DBID}.px`,
];

async function probe(url) {
  try {
    const response =
      await fetch(url, {
        method: 'GET',
        redirect: 'follow',

        headers: {
          'User-Agent':
            'UniMatch-V5.57E-PxWeb-path-resolution/1.0',

          Accept:
            'application/json',
        },
      });

    const contentType =
      response.headers.get(
        'content-type'
      ) ?? '';

    let body = '';

    /*
     * Metadata responses only.
     * Limit inspection to 256 KB.
     */
    if (response.body) {
      const reader =
        response.body.getReader();

      const chunks = [];
      let bytes = 0;

      while (bytes < 262144) {
        const {
          value,
          done,
        } =
          await reader.read();

        if (done) break;
        if (!value) continue;

        const remaining =
          262144 - bytes;

        const part =
          value.length > remaining
            ? value.slice(0, remaining)
            : value;

        chunks.push(
          Buffer.from(part)
        );

        bytes += part.length;

        if (bytes >= 262144) {
          try {
            await reader.cancel();
          } catch {}

          break;
        }
      }

      body =
        Buffer.concat(chunks)
          .toString('utf8');
    }

    let json = null;

    if (
      /json/i.test(contentType)
    ) {
      try {
        json =
          JSON.parse(body);
      } catch {}
    }

    return {
      url,

      status:
        response.status,

      ok:
        response.ok,

      final_url:
        response.url,

      content_type:
        contentType,

      json:
        json !== null,

      json_value:
        json,

      body_preview:
        json
          ? null
          : body.slice(0, 500),
    };

  } catch (error) {
    return {
      url,

      status:
        null,

      ok:
        false,

      json:
        false,

      error:
        error.message,
    };
  }
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.57E SWITZERLAND API PATH'
);
console.log(
  '======================================'
);

console.log(
  `Known dbid: ${DBID}`
);

const results = [];

for (const url of CANDIDATES) {
  console.log('');
  console.log(
    `Probe: ${url}`
  );

  const result =
    await probe(url);

  results.push(result);

  console.log(
    `  HTTP: ${result.status ?? 'ERROR'}`
  );

  console.log(
    `  Type: ${result.content_type ?? '?'}`
  );

  console.log(
    `  JSON: ${result.json}`
  );

  if (
    result.json &&
    result.json_value
  ) {
    const value =
      result.json_value;

    console.log(
      `  Shape: ${
        Array.isArray(value)
          ? `array(${value.length})`
          : typeof value
      }`
    );

    if (
      !Array.isArray(value) &&
      typeof value === 'object'
    ) {
      console.log(
        `  Keys: ${Object.keys(value).slice(0, 30).join(', ')}`
      );

      if (value.title) {
        console.log(
          `  Title: ${value.title}`
        );
      }

      if (
        Array.isArray(
          value.variables
        )
      ) {
        console.log(
          `  Variables: ${value.variables.length}`
        );

        for (
          const variable
          of value.variables.slice(
            0,
            10
          )
        ) {
          console.log(
            `    • ${variable.code ?? '?'} | ${variable.text ?? '?'} | values=${variable.values?.length ?? '?'}`
          );
        }
      }
    }
  }
}

const valid =
  results.filter(
    row =>
      row.ok &&
      row.json
  );

const preferred =
  valid.find(
    row =>
      row.json_value &&
      !Array.isArray(
        row.json_value
      ) &&
      Array.isArray(
        row.json_value.variables
      )
  ) ??
  valid[0] ??
  null;

const report = {
  version:
    'V5.57E',

  generated_at:
    new Date()
      .toISOString(),

  countryCode:
    'CH',

  country:
    'Switzerland',

  known_dbid:
    DBID,

  probes:
    results,

  preferred_metadata_url:
    preferred?.url ??
    null,

  status:
    preferred
      ? 'PXWEB_METADATA_PATH_RESOLVED'
      : 'PXWEB_METADATA_PATH_UNRESOLVED',

  table_data_queries:
    0,

  programme_collection:
    false,

  automatic_approval:
    false,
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
  ' V5.57E RESULT'
);
console.log(
  '======================================'
);

console.log(
  `Valid JSON paths: ${valid.length}`
);

console.log(
  `Preferred: ${
    preferred?.url ??
    'NONE'
  }`
);

console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 GET METADATA ONLY'
);

console.log(
  '🔒 NO POST / TABLE DATA QUERY'
);

console.log(
  '🔒 NO PROGRAMME COLLECTION'
);

console.log(
  '🔒 NO APPROVAL'
);

console.log(
  '🔒 PL/IT/NL FROZEN'
);

console.log(
  '🔒 FR/SI DEFERRED'
);

console.log(
  '🔒 HU DISCOVERY'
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
