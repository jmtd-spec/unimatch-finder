import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v521-compliance-probe.json';

const OUTPUT =
  'scripts/data/v5-discovery/v522-endpoint-shortlist.json';

const data = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreLink(link, bucket) {
  const text = clean(
    `${link.label ?? ''} ${link.url ?? ''}`
  ).toLowerCase();

  let score = 0;
  const reasons = [];

  const bucketScore = {
    api: 120,
    download: 110,
    dataset: 80,
    programme: 60,
    open_data: 70,
  };

  if (bucketScore[bucket]) {
    score += bucketScore[bucket];

    reasons.push(
      `+${bucketScore[bucket]} ${bucket}`
    );
  }

  const formatSignals = [
    [/\.csv(?:$|\?)/i, 120, 'CSV'],
    [/\.json(?:$|\?)/i, 120, 'JSON'],
    [/\.xlsx?(?:$|\?)/i, 100, 'Excel'],
    [/\.zip(?:$|\?)/i, 90, 'ZIP'],
    [/\.xml(?:$|\?)/i, 80, 'XML'],
    [/\.parquet(?:$|\?)/i, 120, 'Parquet'],
    [/swagger|openapi/i, 130, 'OpenAPI'],
    [/\bapi\b|\/api\/|api\./i, 100, 'API'],
  ];

  for (const [
    pattern,
    points,
    reason,
  ] of formatSignals) {
    if (pattern.test(text)) {
      score += points;
      reasons.push(
        `+${points} ${reason}`
      );
    }
  }

  const programmeSignals = [
    ['programme', 40],
    ['programmes', 40],
    ['program', 25],
    ['course', 30],
    ['courses', 30],
    ['degree', 30],
    ['study', 20],
    ['studies', 20],
    ['studien', 35],
    ['opleiding', 35],
    ['formation', 25],
    ['corso', 35],
    ['corsi', 35],
    ['qualification', 25],
    ['higher education', 25],
    ['university', 20],
  ];

  for (const [
    term,
    points,
  ] of programmeSignals) {
    if (text.includes(term)) {
      score += points;
      reasons.push(
        `+${points} ${term}`
      );
    }
  }

  if (
    /dataset|catalogue|catalog|register|registry|database/i
      .test(text)
  ) {
    score += 35;

    reasons.push(
      '+35 dataset/register'
    );
  }

  if (
    link.same_origin === true
  ) {
    score += 10;

    reasons.push(
      '+10 same origin'
    );
  }

  if (
    /privacy|cookie|contact|accessibility|facebook|instagram|linkedin|youtube|press|news/i
      .test(text)
  ) {
    score -= 150;

    reasons.push(
      '-150 navigation/noise'
    );
  }

  if (
    /login|signin|authentication|account/i
      .test(text)
  ) {
    score -= 100;

    reasons.push(
      '-100 authentication'
    );
  }

  return {
    score,
    reasons,
  };
}

function buildCandidates(row) {
  const evidence =
    row.evidence_links ?? {};

  const buckets = [
    'api',
    'download',
    'dataset',
    'programme',
    'open_data',
  ];

  const map = new Map();

  for (const bucket of buckets) {
    for (
      const link
      of evidence[bucket] ?? []
    ) {
      if (!link?.url) continue;

      const url =
        clean(link.url);

      if (!url) continue;

      const ranked =
        scoreLink(
          link,
          bucket
        );

      if (!map.has(url)) {
        map.set(url, {
          url,

          label:
            clean(link.label),

          same_origin:
            link.same_origin === true,

          buckets: [
            bucket,
          ],

          score:
            ranked.score,

          reasons:
            ranked.reasons,
        });

        continue;
      }

      const current =
        map.get(url);

      if (
        !current.buckets
          .includes(bucket)
      ) {
        current.buckets.push(
          bucket
        );
      }

      current.score =
        Math.max(
          current.score,
          ranked.score
        );

      current.reasons = [
        ...new Set([
          ...current.reasons,
          ...ranked.reasons,
        ]),
      ];
    }
  }

  return [
    ...map.values(),
  ]
    .sort(
      (a, b) =>
        b.score - a.score
    );
}

const countries = [];

for (
  const row
  of data.countries ?? []
) {
  const candidates =
    buildCandidates(row);

  let endpointStatus;

  if (
    row.http?.ok !== true
  ) {
    endpointStatus =
      'SOURCE_UNAVAILABLE';

  } else if (
    candidates.some(
      candidate =>
        candidate.score >= 180
    )
  ) {
    endpointStatus =
      'HIGH_CONFIDENCE_ENDPOINT_CANDIDATE';

  } else if (
    candidates.length
  ) {
    endpointStatus =
      'ENDPOINT_CANDIDATES_FOUND';

  } else {
    endpointStatus =
      'DEEPER_DISCOVERY_REQUIRED';
  }

  countries.push({
    country_code:
      row.country_code,

    country:
      row.country,

    source_name:
      row.source_name,

    source_url:
      row.candidate_url,

    v521_status:
      row.technical_assessment
        ?.status ??
      'UNKNOWN',

    endpoint_status:
      endpointStatus,

    endpoint_candidates:
      candidates.slice(
        0,
        30
      ),

    endpoint_verified:
      false,

    licence_checked:
      false,

    terms_checked:
      false,

    commercial_reuse:
      'UNKNOWN',

    automated_access:
      'UNKNOWN',

    compliance_status:
      'REVIEW_REQUIRED',

    human_approved:
      false,

    collection_enabled:
      false,
  });
}

const summary = {
  countries:
    countries.length,

  high_confidence:
    countries.filter(
      row =>
        row.endpoint_status ===
        'HIGH_CONFIDENCE_ENDPOINT_CANDIDATE'
    ).length,

  candidates_found:
    countries.filter(
      row =>
        row.endpoint_status ===
        'ENDPOINT_CANDIDATES_FOUND'
    ).length,

  deeper_discovery:
    countries.filter(
      row =>
        row.endpoint_status ===
        'DEEPER_DISCOVERY_REQUIRED'
    ).length,

  unavailable:
    countries.filter(
      row =>
        row.endpoint_status ===
        'SOURCE_UNAVAILABLE'
    ).length,
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      version:
        'V5.22',

      generated_at:
        new Date()
          .toISOString(),

      network_used:
        false,

      programme_collection:
        false,

      automatic_approval:
        false,

      summary,

      countries,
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
  ' V5.22 BULK ENDPOINT SHORTLIST'
);
console.log(
  '======================================'
);

console.log(
  `Countries:        ${summary.countries}`
);

console.log(
  `High confidence:  ${summary.high_confidence}`
);

console.log(
  `Candidates found: ${summary.candidates_found}`
);

console.log(
  `Deeper discovery: ${summary.deeper_discovery}`
);

console.log(
  `Unavailable:      ${summary.unavailable}`
);

console.log('');
console.log(
  '=== COUNTRY RESULTS ==='
);

for (const row of countries) {
  console.log('');
  console.log(
    `${row.country_code} | ${row.country}`
  );

  console.log(
    `  ${row.endpoint_status}`
  );

  if (
    !row.endpoint_candidates
      .length
  ) {
    console.log(
      '  No endpoint candidate'
    );

    continue;
  }

  for (
    const candidate
    of row.endpoint_candidates
      .slice(0, 5)
  ) {
    console.log(
      `  [${candidate.score}] ${candidate.url}`
    );

    if (candidate.label) {
      console.log(
        `      ${candidate.label}`
      );
    }
  }
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 OFFLINE ONLY'
);
console.log(
  '🔒 NO NETWORK'
);
console.log(
  '🔒 NO DOWNLOAD'
);
console.log(
  '🔒 NO APPROVAL'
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
