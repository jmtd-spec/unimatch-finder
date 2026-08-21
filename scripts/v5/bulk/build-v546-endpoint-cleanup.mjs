/**
 * UniMatch V5.46
 * ENDPOINT FALSE-POSITIVE CLEANUP
 *
 * PURPOSE
 * -------
 * Clean V5.45 results before any further probing.
 *
 * Known false positives removed:
 * - Google reCAPTCHA API
 * - Matomo tracking API
 * - Sweden BEDA grades API
 * - unrelated government/resource pages
 *
 * Preserve only programme/catalogue/data candidates.
 *
 * OFFLINE ONLY.
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v545-recovered-endpoint-probe.json';

const OUTPUT =
  'scripts/data/v5-discovery/v546-endpoint-cleanup.json';

const data =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const REJECT = [
  /google\.com\/recaptcha/i,
  /matomo\.org/i,

  /*
   * Sweden BEDA = national grades database,
   * not the higher-education programme catalogue.
   */
  /betygsdatabasen-beda/i,
  /\bbeda\b/i,

  /facebook|twitter|linkedin|youtube|instagram/i,
  /cookie|privacy|login|signin/i,

  /*
   * Clearly unrelated government topic pages.
   */
  /human-resources/i,
  /natural-resources/i,
  /export-control/i,
  /master-plan-for-nature/i,
  /european-union\.europa\.eu\/live-work-study/i,
];

const STRONG_PROGRAMME = [
  /study.?program/i,
  /study.?programme/i,
  /studieprogram/i,
  /studieng/i,
  /studij/i,
  /opleiding/i,
  /koulutus/i,
  /utbildning/i,
  /course/i,
  /degree/i,
  /formation/i,
  /programme/i,
  /program/i,
];

const STRONG_DATA = [
  /\bapi\b/i,
  /dataset/i,
  /download/i,
  /export/i,
  /catalog/i,
  /registry/i,
  /register/i,
  /\.(csv|json|xml|xlsx?|ods|zip|parquet)(?:$|[?#])/i,
];

function text(row) {
  return `${row?.label ?? ''} ${row?.url ?? ''}`;
}

function rejected(row) {
  const value =
    text(row);

  return REJECT.some(
    pattern =>
      pattern.test(value)
  );
}

function programmeSignal(row) {
  const value =
    text(row);

  return STRONG_PROGRAMME.some(
    pattern =>
      pattern.test(value)
  );
}

function dataSignal(row) {
  const value =
    text(row);

  return STRONG_DATA.some(
    pattern =>
      pattern.test(value)
  );
}

function rescore(row) {
  let score = 0;
  const reasons = [];

  const value =
    text(row);

  if (programmeSignal(row)) {
    score += 140;
    reasons.push(
      '+140 programme/catalogue signal'
    );
  }

  if (dataSignal(row)) {
    score += 100;
    reasons.push(
      '+100 data/API/register signal'
    );
  }

  if (
    /higher.?education|university|universit|hochschul|högskol/i
      .test(value)
  ) {
    score += 60;
    reasons.push(
      '+60 higher-education signal'
    );
  }

  if (
    /\.(json|csv|xml|xlsx?|ods|zip|parquet)(?:$|[?#])/i
      .test(value)
  ) {
    score += 100;
    reasons.push(
      '+100 direct data file'
    );
  }

  return {
    ...row,
    cleaned_score:
      score,
    cleaned_reasons:
      reasons,
  };
}

const cleaned = [];

for (
  const country
  of data.results ?? []
) {
  const accepted =
    (country.endpoint_candidates ?? [])
      .filter(
        row =>
          !rejected(row)
      )
      .map(
        rescore
      )
      .filter(
        row =>
          row.cleaned_score > 0
      )
      .sort(
        (a, b) =>
          b.cleaned_score -
          a.cleaned_score
      );

  const rejectedRows =
    (country.endpoint_candidates ?? [])
      .filter(
        rejected
      );

  let status =
    'DEEPER_DISCOVERY_REQUIRED';

  if (
    accepted.some(
      row =>
        row.cleaned_score >=
        240
    )
  ) {
    status =
      'PLAUSIBLE_PROGRAMME_ENDPOINT';
  }

  else if (
    accepted.length
  ) {
    status =
      'CANDIDATES_REMAIN';
  }

  cleaned.push({
    countryCode:
      country.countryCode,

    source_name:
      country.source_name,

    source_url:
      country.source_url,

    previous_result:
      country.result,

    status,

    candidates:
      accepted,

    false_positives_removed:
      rejectedRows.map(
        row => ({
          url:
            row.url,

          label:
            row.label,

          previous_score:
            row.score,
        })
      ),
  });
}

/*
 * Add explicitly-known programme catalogue candidates already
 * exposed by official pages in prior discovery.
 *
 * These are candidates only — not approved endpoints.
 */
const manualCandidates = {
  CZ: [
    {
      url:
        'https://regvssp.msmt.cz/registrvssp/',

      label:
        'Register of Higher Education Institutions and Study Programmes',

      basis:
        'Official Czech government page linked this register.',
    },
  ],

  IS: [
    {
      url:
        'https://study.iceland.is/',

      label:
        'Study in Iceland',

      basis:
        'Official Iceland government education page linked this study portal.',
    },
  ],

  SE: [
    {
      url:
        'https://www.antagning.se/',

      label:
        'Antagning.se',

      basis:
        'UHR directs applicants to Antagning.se for university and higher-education programmes.',
    },
  ],

  NO: [
    {
      url:
        'https://dbh.hkdir.no/datainnhold/tabell-dokumentasjon',

      label:
        'DBH study programme data documentation',

      basis:
        'Official HK-dir DBH documents Study programme data reported by institutions.',
    },
  ],

  AT: [
    {
      url:
        'https://www.data.gv.at/datasets/ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1',

      label:
        'Studiengänge',

      basis:
        'Official Austrian open-data dataset contains study programmes and JSON distributions.',
    },
  ],
};

for (
  const row
  of cleaned
) {
  const additions =
    manualCandidates[
      row.countryCode
    ] ?? [];

  for (
    const item
    of additions
  ) {
    if (
      !row.candidates.some(
        candidate =>
          candidate.url ===
          item.url
      )
    ) {
      row.candidates.unshift({
        ...item,

        cleaned_score:
          300,

        cleaned_reasons: [
          '+300 targeted official programme candidate',
        ],
      });
    }
  }

  if (
    row.candidates.some(
      candidate =>
        candidate.cleaned_score >=
        240
    )
  ) {
    row.status =
      'PLAUSIBLE_PROGRAMME_ENDPOINT';
  }
}

const plausible =
  cleaned.filter(
    row =>
      row.status ===
      'PLAUSIBLE_PROGRAMME_ENDPOINT'
  );

const deeper =
  cleaned.filter(
    row =>
      row.status ===
      'DEEPER_DISCOVERY_REQUIRED'
  );

const report = {
  version:
    'V5.46',

  generated_at:
    new Date()
      .toISOString(),

  policy: {
    offline_only:
      true,

    network:
      false,

    collection:
      false,

    approvals:
      false,
  },

  summary: {
    countries:
      cleaned.length,

    plausible_endpoints:
      plausible.length,

    deeper_discovery:
      deeper.length,

    false_positives_removed:
      cleaned.reduce(
        (
          total,
          row
        ) =>
          total +
          row.false_positives_removed.length,
        0
      ),
  },

  countries:
    cleaned,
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
  ' V5.46 ENDPOINT CLEANUP'
);
console.log(
  '======================================'
);

console.log(
  `Countries:               ${report.summary.countries}`
);

console.log(
  `Plausible endpoints:     ${report.summary.plausible_endpoints}`
);

console.log(
  `Deeper discovery:        ${report.summary.deeper_discovery}`
);

console.log(
  `False positives removed: ${report.summary.false_positives_removed}`
);

console.log('');
console.log(
  '=== PLAUSIBLE ENDPOINTS ==='
);

for (
  const row
  of plausible
) {
  console.log('');
  console.log(
    row.countryCode
  );

  for (
    const candidate
    of row.candidates.slice(
      0,
      3
    )
  ) {
    console.log(
      `  [${candidate.cleaned_score}] ${candidate.url}`
    );
  }
}

console.log('');
console.log(
  '=== FALSE POSITIVES REMOVED ==='
);

for (
  const row
  of cleaned
) {
  for (
    const rejected
    of row.false_positives_removed
  ) {
    console.log(
      `${row.countryCode} | ${rejected.url}`
    );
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
  '🔒 NO PROGRAMME COLLECTION'
);

console.log(
  '🔒 NO APPROVAL'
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
