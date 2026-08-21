/**
 * UniMatch V5.56
 * EXACT TECHNICAL DISCOVERY
 *
 * TARGETS
 * -------
 * AT Austria
 * CZ Czechia
 * NO Norway
 * PT Portugal
 * CH Switzerland
 *
 * HU remains discovery-only because V5.55 found statistical
 * higher-education data, not yet a programme catalogue.
 *
 * SAFETY
 * ------
 * - bounded requests
 * - no recursive crawling
 * - no programme collection
 * - no automatic approval
 */

import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-discovery/v556-exact-technical-discovery.json';

const TARGETS = [
  {
    countryCode: 'AT',
    country: 'Austria',
    urls: [
      'https://www.data.gv.at/datasets/ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1',
      'https://www.data.gv.at/katalog/api/3/action/package_show?id=ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1',
    ],
  },

  {
    countryCode: 'CZ',
    country: 'Czechia',
    urls: [
      'https://regvssp.msmt.cz/registrvssp/',
    ],
  },

  {
    countryCode: 'NO',
    country: 'Norway',
    urls: [
      'https://dbh.hkdir.no/',
      'https://dbh.hkdir.no/datainnhold/tabell-dokumentasjon',
    ],
  },

  {
    countryCode: 'PT',
    country: 'Portugal',
    urls: [
      'https://www.dges.gov.pt/simges/public/www/cursos_instituicoes?plid=1515',
    ],
  },

  {
    countryCode: 'CH',
    country: 'Switzerland',
    urls: [
      'https://www.pxweb.bfs.admin.ch/api/v1/en/',
      'https://www.pxweb.bfs.admin.ch/api/v1/de/',
      'https://www.pxweb.bfs.admin.ch/pxweb/en/',
    ],
  },
];

const UA =
  'UniMatch-V5.56-exact-technical-discovery/1.0';

const TIMEOUT_MS =
  20000;

const MAX_BYTES =
  1500000;

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function absoluteUrl(value, base) {
  try {
    return new URL(
      String(value ?? '')
        .replace(/&amp;/gi, '&'),
      base
    ).href;
  } catch {
    return null;
  }
}

async function fetchBounded(url) {
  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () => controller.abort(),
      TIMEOUT_MS
    );

  try {
    const response =
      await fetch(url, {
        redirect: 'follow',

        headers: {
          'User-Agent': UA,

          Accept:
            'application/json,text/html,text/plain,application/xml,text/xml,*/*;q=0.5',
        },

        signal:
          controller.signal,
      });

    const reader =
      response.body?.getReader();

    let bytes = 0;
    const chunks = [];

    if (reader) {
      while (bytes < MAX_BYTES) {
        const {
          value,
          done,
        } =
          await reader.read();

        if (done) break;
        if (!value) continue;

        const remaining =
          MAX_BYTES - bytes;

        const chunk =
          value.length > remaining
            ? value.slice(0, remaining)
            : value;

        chunks.push(
          Buffer.from(chunk)
        );

        bytes +=
          chunk.length;

        if (
          bytes >=
          MAX_BYTES
        ) {
          try {
            await reader.cancel();
          } catch {}

          break;
        }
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

      body:
        Buffer
          .concat(chunks)
          .toString('utf8'),

      bytes_inspected:
        bytes,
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

      body:
        '',

      bytes_inspected:
        0,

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

function extractLinks(
  html,
  base
) {
  const found =
    new Map();

  const regex =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while (
    (match = regex.exec(html))
  ) {
    const url =
      absoluteUrl(
        match[1],
        base
      );

    if (
      !url ||
      !/^https?:/i.test(url)
    ) {
      continue;
    }

    found.set(
      url,
      {
        url,
        label:
          clean(match[2]),
      }
    );
  }

  /*
   * Also capture explicit API/download URLs embedded in scripts.
   */
  const rawRegex =
    /https?:\/\/[^\s"'<>\\]+/gi;

  while (
    (match =
      rawRegex.exec(html))
  ) {
    const url =
      match[0]
        .replace(/[),.;]+$/, '');

    if (!found.has(url)) {
      found.set(
        url,
        {
          url,
          label: '',
        }
      );
    }
  }

  return [
    ...found.values(),
  ];
}

function scoreLink(row) {
  const text =
    clean(
      `${row.label} ${row.url}`
    ).toLowerCase();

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
    /\bapi\b|openapi|swagger|ckan|pxweb|datastore/i
      .test(text)
  ) {
    add(
      150,
      'API/data-system'
    );
  }

  if (
    /dataset|resource|download|export|datafile/i
      .test(text)
  ) {
    add(
      120,
      'dataset/resource'
    );
  }

  if (
    /study.?program|study.?programme|studiengang|studiengänge|studijn|studij|curso|cursos|opleiding|degree|programme/i
      .test(text)
  ) {
    add(
      160,
      'programme wording'
    );
  }

  if (
    /register|registry|catalog|catalogue/i
      .test(text)
  ) {
    add(
      100,
      'register/catalogue'
    );
  }

  if (
    /\.(csv|json|xml|xlsx?|ods|zip|parquet)(?:$|[?#])/i
      .test(text)
  ) {
    add(
      180,
      'machine-readable file'
    );
  }

  if (
    /statistik|statistics|applicant|admission|student|recaptcha|matomo|analytics/i
      .test(text)
  ) {
    add(
      -180,
      'statistics/noise'
    );
  }

  return {
    ...row,
    score,
    reasons,
  };
}

function inspectJson(json) {
  if (
    !json ||
    typeof json !== 'object'
  ) {
    return null;
  }

  const result =
    json.result ?? json;

  const resources =
    result?.resources ??
    [];

  return {
    top_keys:
      Object.keys(json)
        .slice(0, 30),

    result_keys:
      result &&
      typeof result === 'object'
        ? Object.keys(result)
            .slice(0, 50)
        : [],

    title:
      result?.title ??
      null,

    name:
      result?.name ??
      null,

    count:
      result?.count ??
      result?.total ??
      null,

    resources:
      Array.isArray(resources)
        ? resources.map(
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
          )
        : [],

    list_sample:
      Array.isArray(result)
        ? result.slice(0, 20)
        : Array.isArray(result?.results)
          ? result.results
              .slice(0, 20)
              .map(row => ({
                id:
                  row?.id,

                name:
                  row?.name,

                title:
                  row?.title,

                path:
                  row?.path,
              }))
          : [],
  };
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.56 EXACT TECHNICAL DISCOVERY'
);
console.log(
  '======================================'
);

console.log(
  `Countries: ${TARGETS.length}`
);

const results = [];

for (
  const target
  of TARGETS
) {
  console.log('');
  console.log(
    '--------------------------------------'
  );

  console.log(
    `${target.countryCode} | ${target.country}`
  );

  const probes = [];

  for (
    const url
    of target.urls
  ) {
    console.log('');
    console.log(
      `Probe: ${url}`
    );

    const response =
      await fetchBounded(url);

    console.log(
      `  HTTP: ${
        response.status ??
        'ERROR'
      }`
    );

    console.log(
      `  Type: ${
        response.content_type ||
        '?'
      }`
    );

    let json =
      null;

    if (
      /json/i.test(
        response.content_type
      )
    ) {
      try {
        json =
          JSON.parse(
            response.body
          );
      } catch {}
    }

    const jsonInfo =
      inspectJson(json);

    let candidates = [];

    if (
      response.ok &&
      !json
    ) {
      candidates =
        extractLinks(
          response.body,
          response.final_url
        )
          .map(
            scoreLink
          )
          .filter(
            row =>
              row.score > 0
          )
          .sort(
            (a, b) =>
              b.score - a.score
          )
          .slice(
            0,
            30
          );
    }

    if (jsonInfo) {
      console.log(
        '  JSON: YES'
      );

      console.log(
        `  Resources: ${jsonInfo.resources.length}`
      );

      if (
        jsonInfo.title
      ) {
        console.log(
          `  Title: ${jsonInfo.title}`
        );
      }

      for (
        const resource
        of jsonInfo.resources.slice(
          0,
          10
        )
      ) {
        console.log(
          `    ${resource.format ?? '?'} | ${resource.name ?? '?'}`
        );

        console.log(
          `      ${resource.url ?? '?'}`
        );
      }

      for (
        const item
        of jsonInfo.list_sample.slice(
          0,
          10
        )
      ) {
        console.log(
          `    • ${item.title ?? item.name ?? item.id ?? item.path ?? '?'}`
        );
      }
    }

    if (
      candidates.length
    ) {
      console.log(
        `  Candidates: ${candidates.length}`
      );

      for (
        const row
        of candidates.slice(
          0,
          8
        )
      ) {
        console.log(
          `    [${row.score}] ${row.url}`
        );

        if (row.label) {
          console.log(
            `        ${row.label.slice(0, 180)}`
          );
        }
      }
    }

    probes.push({
      url,

      http: {
        ok:
          response.ok,

        status:
          response.status,

        final_url:
          response.final_url,

        content_type:
          response.content_type,

        bytes_inspected:
          response.bytes_inspected,

        error:
          response.error ??
          null,
      },

      json:
        Boolean(json),

      json_info:
        jsonInfo,

      candidates,
    });
  }

  const machineReadable =
    probes.some(
      probe =>
        probe.json === true
    );

  const resourceFound =
    probes.some(
      probe =>
        (
          probe.json_info
            ?.resources
            ?.length ??
          0
        ) > 0
    );

  const highCandidate =
    probes
      .flatMap(
        probe =>
          probe.candidates
      )
      .some(
        row =>
          row.score >= 300
      );

  let status =
    'DEEPER_DISCOVERY_REQUIRED';

  if (
    resourceFound
  ) {
    status =
      'MACHINE_READABLE_RESOURCES_FOUND';
  }

  else if (
    machineReadable
  ) {
    status =
      'MACHINE_READABLE_ENDPOINT_FOUND';
  }

  else if (
    highCandidate
  ) {
    status =
      'HIGH_CONFIDENCE_ENDPOINT_FOUND';
  }

  else if (
    probes.some(
      probe =>
        probe.candidates.length
    )
  ) {
    status =
      'ENDPOINT_CANDIDATES_FOUND';
  }

  results.push({
    countryCode:
      target.countryCode,

    country:
      target.country,

    status,

    probes,
  });

  console.log('');
  console.log(
    `Result: ${status}`
  );
}

const report = {
  version:
    'V5.56',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    bounded_discovery:
      true,

    recursive_crawl:
      false,

    programme_collection:
      false,

    automatic_approval:
      false,
  },

  exclusions: {
    frozen: [
      'PL',
      'IT',
      'NL',
    ],

    deferred: [
      'FR',
      'SI',
    ],

    blocked: [
      'DE',
    ],

    discovery_only: [
      'HU',
    ],
  },

  countries:
    results,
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
  ' V5.56 SUMMARY'
);
console.log(
  '======================================'
);

for (
  const row
  of results
) {
  console.log(
    `${row.countryCode} | ${row.status}`
  );
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 NO PROGRAMME COLLECTION'
);

console.log(
  '🔒 NO AUTOMATIC APPROVAL'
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
