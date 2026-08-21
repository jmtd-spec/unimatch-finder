/**
 * UniMatch V5.55
 * PRIORITY COUNTRIES — EXACT DATASET DISCOVERY
 *
 * TARGETS
 * -------
 * AT Austria
 * HU Hungary
 * NO Norway
 * CZ Czechia
 * PT Portugal
 * CH Switzerland
 *
 * PURPOSE
 * -------
 * Inspect a small bounded set of already-discovered official sources
 * and identify plausible programme-level datasets/endpoints.
 *
 * SAFETY
 * ------
 * - metadata/discovery requests only
 * - no recursive crawl
 * - no programme catalogue collection
 * - no approval
 * - no Supabase / App.tsx / Matching
 */

import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-discovery/v555-priority-dataset-discovery.json';

const SOURCES = [
  {
    countryCode: 'AT',
    country: 'Austria',
    source: 'data.gv.at Studiengänge',
    url:
      'https://www.data.gv.at/datasets/ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1',
  },
  {
    countryCode: 'HU',
    country: 'Hungary',
    source: 'Hungarian National Public Data Portal',
    url:
      'https://opendata.gov.hu/api/3/action/package_search?q=fels%C5%91oktat%C3%A1s&rows=10',
  },
  {
    countryCode: 'NO',
    country: 'Norway',
    source: 'DBH Higher Education',
    url:
      'https://dbh.hkdir.no/datainnhold/tabell-dokumentasjon',
  },
  {
    countryCode: 'CZ',
    country: 'Czechia',
    source:
      'Register of Higher Education Institutions and Study Programmes',
    url:
      'https://regvssp.msmt.cz/registrvssp/',
  },
  {
    countryCode: 'PT',
    country: 'Portugal',
    source: 'DGES Degree Programme Registry',
    url:
      'https://www.dges.gov.pt/simges/public/www/cursos_instituicoes?plid=1515',
  },
  {
    countryCode: 'CH',
    country: 'Switzerland',
    source: 'Swiss Federal Statistical Office PxWeb',
    url:
      'https://www.pxweb.bfs.admin.ch/',
  },
];

const UA =
  'UniMatch-V5.55-official-dataset-discovery/1.0';

function clean(value = '') {
  return String(value)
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
      String(value).replace(/&amp;/gi, '&'),
      base
    ).href;
  } catch {
    return null;
  }
}

function extractLinks(html, base) {
  const output = [];
  const seen = new Set();

  const regex =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while ((match = regex.exec(html))) {
    const url =
      absoluteUrl(match[1], base);

    if (!url || seen.has(url)) {
      continue;
    }

    seen.add(url);

    output.push({
      url,
      label: clean(match[2]),
    });
  }

  return output;
}

function scoreCandidate(row) {
  const value =
    `${row.label ?? ''} ${row.url ?? ''}`.toLowerCase();

  let score = 0;
  const reasons = [];

  function add(points, reason) {
    score += points;
    reasons.push(
      `${points > 0 ? '+' : ''}${points} ${reason}`
    );
  }

  if (
    /study.?program|study.?programme|studiengang|studiengänge|studijski|studijn|opleiding|curso|cursos|formation|programme/i
      .test(value)
  ) {
    add(160, 'programme wording');
  }

  if (
    /higher.?education|hochschul|univer|universit|ensino.?superior|felsőoktat|hoyere|høyere/i
      .test(value)
  ) {
    add(100, 'higher education');
  }

  if (
    /api|datastore|dataset|resource|download|pxweb/i
      .test(value)
  ) {
    add(100, 'structured-data signal');
  }

  if (
    /\.(csv|json|xlsx?|xml|ods|zip)(?:$|[?#])/i
      .test(value)
  ) {
    add(180, 'machine-readable resource');
  }

  if (
    /recaptcha|matomo|analytics|facebook|instagram|youtube|twitter/i
      .test(value)
  ) {
    add(-300, 'unrelated technical/social link');
  }

  return {
    ...row,
    score,
    reasons,
  };
}

async function probe(source) {
  console.log('');
  console.log('--------------------------------------');
  console.log(
    `${source.countryCode} | ${source.country}`
  );
  console.log(`Source: ${source.source}`);
  console.log(`URL:    ${source.url}`);

  try {
    const response =
      await fetch(source.url, {
        redirect: 'follow',
        headers: {
          'User-Agent': UA,
          Accept:
            'application/json,text/html,application/xml,text/xml,*/*;q=0.5',
        },
      });

    const contentType =
      response.headers.get('content-type') ?? '';

    console.log(`HTTP:   ${response.status}`);
    console.log(`Type:   ${contentType || '?'}`);

    /*
     * Keep the discovery bounded.
     * We inspect at most ~1 MB of response text.
     */
    const reader =
      response.body?.getReader();

    let bytes = 0;
    const chunks = [];
    const MAX = 1_000_000;

    if (reader) {
      while (bytes < MAX) {
        const {
          value,
          done,
        } = await reader.read();

        if (done) break;

        const remaining =
          MAX - bytes;

        const chunk =
          value.length > remaining
            ? value.slice(0, remaining)
            : value;

        chunks.push(chunk);
        bytes += chunk.length;

        if (bytes >= MAX) {
          try {
            await reader.cancel();
          } catch {}
          break;
        }
      }
    }

    const buffer =
      Buffer.concat(
        chunks.map(
          chunk => Buffer.from(chunk)
        )
      );

    const text =
      buffer.toString('utf8');

    const isJson =
      /application\/json/i.test(contentType);

    let json = null;

    if (isJson) {
      try {
        json =
          JSON.parse(text);
      } catch {}
    }

    const candidates =
      !isJson
        ? extractLinks(
            text,
            response.url
          )
            .map(scoreCandidate)
            .filter(
              row =>
                row.score >= 100
            )
            .sort(
              (a, b) =>
                b.score - a.score
            )
            .slice(0, 30)
        : [];

    let jsonSummary = null;

    if (json) {
      const result =
        json.result ?? json;

      jsonSummary = {
        success:
          json.success ?? null,

        count:
          result?.count ??
          result?.total ??
          null,

        result_keys:
          result &&
          typeof result === 'object'
            ? Object.keys(result).slice(0, 30)
            : [],

        sample_dataset_names:
          Array.isArray(result?.results)
            ? result.results
                .slice(0, 10)
                .map(
                  row =>
                    row?.title ??
                    row?.name ??
                    row?.id ??
                    null
                )
                .filter(Boolean)
            : [],
      };
    }

    console.log(
      `Candidates: ${candidates.length}`
    );

    for (
      const row of candidates.slice(0, 8)
    ) {
      console.log(
        `  [${row.score}] ${row.url}`
      );

      if (row.label) {
        console.log(
          `        ${row.label.slice(0, 180)}`
        );
      }
    }

    if (jsonSummary) {
      console.log('JSON: machine-readable');

      if (
        jsonSummary.count !== null
      ) {
        console.log(
          `Count: ${jsonSummary.count}`
        );
      }

      for (
        const name
        of jsonSummary.sample_dataset_names
      ) {
        console.log(
          `  • ${name}`
        );
      }
    }

    return {
      ...source,

      http_status:
        response.status,

      final_url:
        response.url,

      content_type:
        contentType,

      bytes_inspected:
        buffer.length,

      machine_readable_json:
        Boolean(json),

      json_summary:
        jsonSummary,

      candidates,

      status:
        json
          ? 'MACHINE_READABLE_METADATA_FOUND'
          : candidates.length
            ? 'DATASET_CANDIDATES_FOUND'
            : response.ok
              ? 'DEEPER_DISCOVERY_REQUIRED'
              : 'UNAVAILABLE',
    };
  } catch (error) {
    console.log(
      `ERROR: ${error.message}`
    );

    return {
      ...source,

      http_status:
        null,

      error:
        error.message,

      candidates: [],

      status:
        'UNAVAILABLE',
    };
  }
}

console.log(
  '======================================'
);
console.log(
  ' V5.55 PRIORITY DATASET DISCOVERY'
);
console.log(
  '======================================'
);
console.log(
  `Countries: ${SOURCES.length}`
);

const results = [];

for (const source of SOURCES) {
  results.push(
    await probe(source)
  );
}

const machineReadable =
  results.filter(
    row =>
      row.machine_readable_json
  );

const candidatesFound =
  results.filter(
    row =>
      row.candidates?.length
  );

const report = {
  version:
    'V5.55',

  generated_at:
    new Date().toISOString(),

  purpose:
    'Bounded exact-dataset discovery for priority remaining countries.',

  countries:
    results,

  summary: {
    countries:
      results.length,

    machine_readable_metadata:
      machineReadable.length,

    candidate_pages:
      candidatesFound.length,

    unavailable:
      results.filter(
        row =>
          row.status ===
          'UNAVAILABLE'
      ).length,
  },

  exclusions: {
    frozen:
      ['PL', 'IT', 'NL'],

    deferred:
      ['FR', 'SI'],

    blocked:
      ['DE'],
  },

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
  ' V5.55 SUMMARY'
);
console.log(
  '======================================'
);

for (const row of results) {
  console.log(
    `${row.countryCode} | ${row.status}`
  );
}

console.log('');
console.log(
  `Machine-readable metadata: ${machineReadable.length}`
);
console.log(
  `Countries with candidates: ${candidatesFound.length}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 DISCOVERY ONLY'
);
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
