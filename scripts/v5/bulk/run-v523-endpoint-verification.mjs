/**
 * UniMatch V5.23
 * TARGETED ENDPOINT VERIFICATION
 *
 * Purpose:
 * verify only plausible programme/catalogue endpoints.
 *
 * NO bulk programme download.
 * NO recursive crawl.
 * NO human approval.
 * NO collection enablement.
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v522-endpoint-shortlist.json';

const OUTPUT =
  'scripts/data/v5-compliance/v523-endpoint-verification.json';

const data = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const USER_AGENT =
  'UniMatch-official-programme-endpoint-verifier/1.0';

const MAX_BYTES =
  1024 * 1024;

const DELAY_MS =
  400;

function sleep(ms) {
  return new Promise(
    resolve => setTimeout(resolve, ms)
  );
}

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&#039;|&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreCandidate(candidate) {
  const text =
    clean(
      `${candidate.label ?? ''} ${candidate.url ?? ''}`
    ).toLowerCase();

  let score =
    Number(candidate.score ?? 0);

  const positive = [
    [/study programmes|study program|study programme/i, 100],
    [/\bprograms\b|\bprogrammes\b/i, 80],
    [/studijnych programov|studijnich programu/i, 100],
    [/choose-program|recherche-formations/i, 100],
    [/bachelors-programmes|masters-programmes|doctoral-programmes/i, 90],
    [/register|registry|dataset/i, 60],
  ];

  for (const [pattern, points] of positive) {
    if (pattern.test(text)) {
      score += points;
    }
  }

  /*
   * Remove known false positives:
   * navigation anchors, unrelated API systems, generic pages.
   */
  const negative = [
    [/#(?:main_content|top|headernav|main)?$/i, -300],
    [/\bchapters\b/i, -200],
    [/beda/i, -400],
    [/betygsdatabasen/i, -400],
    [/privacy|cookie|news|actualites/i, -250],
    [/information technology|remote exams|information center/i, -250],
  ];

  for (const [pattern, points] of negative) {
    if (pattern.test(text)) {
      score += points;
    }
  }

  return score;
}

function chooseCandidates(country) {
  return (country.endpoint_candidates ?? [])
    .map(candidate => ({
      ...candidate,
      verification_score:
        scoreCandidate(candidate),
    }))
    .filter(
      candidate =>
        candidate.verification_score >= 100
    )
    .sort(
      (a, b) =>
        b.verification_score -
        a.verification_score
    )
    .slice(0, 4);
}

async function fetchLimited(url) {
  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () => controller.abort(),
      15000
    );

  try {
    const response =
      await fetch(url, {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept:
            'text/html,application/json,text/csv,application/xml,text/plain;q=0.8,*/*;q=0.4',
        },
      });

    const contentType =
      response.headers.get(
        'content-type'
      ) ?? '';

    const buffer =
      Buffer.from(
        await response.arrayBuffer()
      );

    const body =
      buffer
        .subarray(0, MAX_BYTES)
        .toString('utf8');

    return {
      ok: response.ok,
      status: response.status,
      final_url: response.url,
      content_type: contentType,
      bytes_inspected:
        Math.min(
          buffer.length,
          MAX_BYTES
        ),
      truncated:
        buffer.length >
        MAX_BYTES,
      body,
    };
  } catch (error) {
    return {
      ok: false,
      status: null,
      final_url: url,
      content_type: '',
      bytes_inspected: 0,
      truncated: false,
      body: '',
      error:
        error?.name === 'AbortError'
          ? 'TIMEOUT'
          : error?.message ??
            String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}

function inspectContent(result) {
  const body =
    result.body ?? '';

  const text =
    body.toLowerCase();

  const signals = {
    json:
      /application\/json/i.test(
        result.content_type
      ),

    csv:
      /text\/csv/i.test(
        result.content_type
      ),

    programme_terms:
      (
        text.match(
          /\b(programme|program|course|degree|studijn|opleiding|laurea|master|bachelor)\b/g
        ) ?? []
      ).length,

    university_terms:
      (
        text.match(
          /\b(university|universit|college|faculty|institution|ateneo)\b/g
        ) ?? []
      ).length,

    api_terms:
      (
        text.match(
          /\b(api|openapi|swagger|graphql)\b/g
        ) ?? []
      ).length,

    file_terms:
      (
        text.match(
          /\b(csv|json|xlsx|xls|xml|zip|download)\b/g
        ) ?? []
      ).length,
  };

  let classification;

  if (
    signals.json &&
    signals.programme_terms > 0
  ) {
    classification =
      'MACHINE_READABLE_PROGRAMME_ENDPOINT';

  } else if (
    signals.csv
  ) {
    classification =
      'MACHINE_READABLE_DATASET';

  } else if (
    signals.api_terms > 0 &&
    signals.programme_terms > 3
  ) {
    classification =
      'API_CANDIDATE';

  } else if (
    signals.programme_terms >= 10 &&
    signals.university_terms >= 1
  ) {
    classification =
      'PROGRAMME_CATALOGUE_PAGE';

  } else if (
    signals.programme_terms >= 3
  ) {
    classification =
      'PROGRAMME_PAGE_CANDIDATE';

  } else {
    classification =
      'NOT_CONFIRMED';
  }

  return {
    signals,
    classification,
  };
}

const results = [];

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.23 ENDPOINT VERIFICATION'
);
console.log(
  '======================================'
);

for (const country of data.countries ?? []) {
  if (
    country.endpoint_status ===
    'SOURCE_UNAVAILABLE'
  ) {
    continue;
  }

  const selected =
    chooseCandidates(country);

  if (!selected.length) {
    continue;
  }

  console.log('');
  console.log(
    `${country.country_code} | ${country.country}`
  );

  const verified = [];

  for (const candidate of selected) {
    console.log(
      `  Probe: ${candidate.url}`
    );

    const response =
      await fetchLimited(
        candidate.url
      );

    const analysis =
      inspectContent(response);

    console.log(
      `    HTTP=${response.status ?? 'ERR'}`
    );

    console.log(
      `    ${analysis.classification}`
    );

    verified.push({
      url:
        candidate.url,

      label:
        candidate.label,

      shortlist_score:
        candidate.score,

      verification_score:
        candidate.verification_score,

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

        truncated:
          response.truncated,

        error:
          response.error ?? null,
      },

      content_analysis:
        analysis,

      /*
       * Still locked.
       */
      endpoint_verified:
        analysis.classification !==
        'NOT_CONFIRMED',

      compliance_status:
        'REVIEW_REQUIRED',

      human_approved:
        false,

      collection_enabled:
        false,
    });

    await sleep(DELAY_MS);
  }

  results.push({
    country_code:
      country.country_code,

    country:
      country.country,

    source_name:
      country.source_name,

    endpoints:
      verified,
  });
}

const confirmed =
  results.flatMap(
    row =>
      row.endpoints ?? []
  ).filter(
    endpoint =>
      endpoint.endpoint_verified ===
      true
  );

const machineReadable =
  confirmed.filter(
    endpoint =>
      [
        'MACHINE_READABLE_PROGRAMME_ENDPOINT',
        'MACHINE_READABLE_DATASET',
        'API_CANDIDATE',
      ].includes(
        endpoint
          .content_analysis
          .classification
      )
  );

const cataloguePages =
  confirmed.filter(
    endpoint =>
      [
        'PROGRAMME_CATALOGUE_PAGE',
        'PROGRAMME_PAGE_CANDIDATE',
      ].includes(
        endpoint
          .content_analysis
          .classification
      )
  );

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      version:
        'V5.23',

      generated_at:
        new Date()
          .toISOString(),

      policy: {
        targeted_probe_only:
          true,

        recursive_crawl:
          false,

        bulk_programme_collection:
          false,

        automatic_approval:
          false,
      },

      summary: {
        countries_probed:
          results.length,

        endpoints_probed:
          results.reduce(
            (sum, row) =>
              sum +
              row.endpoints.length,
            0
          ),

        endpoints_confirmed:
          confirmed.length,

        machine_readable_candidates:
          machineReadable.length,

        catalogue_page_candidates:
          cataloguePages.length,
      },

      countries:
        results,
    },
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.23 SUMMARY'
);
console.log(
  '======================================'
);

console.log(
  `Countries probed:            ${results.length}`
);

console.log(
  `Endpoints probed:            ${
    results.reduce(
      (sum, row) =>
        sum +
        row.endpoints.length,
      0
    )
  }`
);

console.log(
  `Endpoints confirmed:         ${confirmed.length}`
);

console.log(
  `Machine-readable candidates:${String(machineReadable.length).padStart(3)}`
);

console.log(
  `Catalogue-page candidates:   ${cataloguePages.length}`
);

console.log('');
console.log(
  '=== CONFIRMED ==='
);

for (const row of results) {
  const good =
    row.endpoints.filter(
      endpoint =>
        endpoint.endpoint_verified
    );

  if (!good.length) {
    continue;
  }

  console.log('');
  console.log(
    `${row.country_code} | ${row.country}`
  );

  for (const endpoint of good) {
    console.log(
      `  ${endpoint.content_analysis.classification}`
    );

    console.log(
      `  ${endpoint.url}`
    );
  }
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 NO BULK PROGRAMME DOWNLOAD'
);
console.log(
  '🔒 NO RECURSIVE CRAWL'
);
console.log(
  '🔒 NO HUMAN APPROVAL'
);
console.log(
  '🔒 NO COLLECTION ENABLEMENT'
);
console.log(
  '🔒 PL/IT UNTOUCHED'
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
