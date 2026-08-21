/**
 * UniMatch V5.52
 * SLOVENIA — COVERAGE CHECK + COMPLETE DATASET DISCOVERY
 *
 * Finding from V5.51C:
 * verified XLSX contains only 33 programme rows.
 *
 * Therefore:
 * - do NOT normalize as national catalogue
 * - do NOT freeze Slovenia
 * - retain XLSX as verified partial source
 *
 * This script inspects only the already-approved official gov.si page
 * for additional programme/catalogue resources.
 */

import fs from 'node:fs';

const PAGE =
  'https://www.gov.si/zbirke/javne-objave/razpis-za-vpis-v-dodiplomske-in-enovite-magistrske-studijske-programe-v-studijskem-letu-2025-2026/';

const OUTPUT =
  'scripts/data/v5-compliance/v552-slovenia-coverage-discovery.json';

const USER_AGENT =
  'UniMatch-Slovenia-complete-catalogue-discovery/1.0';

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&#0?39;/gi, "'")
    .replace(/&quot;/gi, '"')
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

function extractLinks(html, base) {
  const links = [];

  const regex =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while ((match = regex.exec(html))) {
    const url =
      absoluteUrl(
        match[1],
        base
      );

    if (!url) continue;

    links.push({
      url,
      label:
        clean(match[2]),
    });
  }

  return links;
}

function score(row) {
  const text =
    `${row.label} ${row.url}`
      .toLowerCase();

  let score = 0;
  const reasons = [];

  function add(points, reason) {
    score += points;
    reasons.push(
      `${points > 0 ? '+' : ''}${points} ${reason}`
    );
  }

  if (
    /študijsk|studijsk|study.?program|programme/i
      .test(text)
  ) {
    add(
      140,
      'study programme'
    );
  }

  if (
    /dodiplom|magistr|univerz|visokošol|visokosol/i
      .test(text)
  ) {
    add(
      100,
      'higher education'
    );
  }

  if (
    /razpis|vpis/i
      .test(text)
  ) {
    add(
      60,
      'official enrolment call'
    );
  }

  if (
    /\.(xlsx?|csv|json|xml|ods|zip)(?:$|[?#])/i
      .test(text)
  ) {
    add(
      160,
      'machine-readable file'
    );
  }

  if (
    /\.pdf(?:$|[?#])/i
      .test(text)
  ) {
    add(
      80,
      'official document'
    );
  }

  if (
    /stevilo|število|count|statistik/i
      .test(text)
  ) {
    add(
      -100,
      'counts/statistics'
    );
  }

  if (
    /srednjesol|srednješol/i
      .test(text)
  ) {
    add(
      -80,
      'secondary-school mapping'
    );
  }

  return {
    ...row,
    score,
    reasons,
  };
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.52 SLOVENIA COVERAGE DISCOVERY'
);
console.log(
  '======================================'
);

console.log(
  'Current verified XLSX rows: 33'
);

console.log(
  'Current status: PARTIAL_CATALOGUE'
);

console.log('');
console.log(
  `Official page: ${PAGE}`
);

const response =
  await fetch(
    PAGE,
    {
      redirect:
        'follow',

      headers: {
        'User-Agent':
          USER_AGENT,

        Accept:
          'text/html,*/*;q=0.5',
      },
    }
  );

console.log(
  `HTTP: ${response.status}`
);

if (!response.ok) {
  throw new Error(
    `gov.si HTTP ${response.status}`
  );
}

const html =
  await response.text();

const links =
  extractLinks(
    html,
    response.url
  )
    .map(score)
    .filter(
      row =>
        row.score > 0
    )
    .sort(
      (a, b) =>
        b.score - a.score
    );

console.log('');
console.log(
  `Relevant links: ${links.length}`
);

console.log('');
console.log(
  '=== BEST CANDIDATES ==='
);

for (
  const row of links.slice(
    0,
    50
  )
) {
  console.log('');
  console.log(
    `[${row.score}] ${row.label || '(no label)'}`
  );

  console.log(
    row.url
  );

  console.log(
    `  ${row.reasons.join(' | ')}`
  );
}

/*
 * Exclude the three already-understood support files.
 */
const knownPartialPatterns = [
  /un_programi_samo_s_SM_2025_2026\.xlsx/i,
  /srednjesolski_programi_na_un_programe_2025_2026\.xlsx/i,
  /Stevilo-studijskih-programov-loceno-po-vrsti-studija\.xlsx/i,
];

const newCandidates =
  links.filter(
    row =>
      !knownPartialPatterns.some(
        pattern =>
          pattern.test(row.url)
      )
  );

const strongCandidates =
  newCandidates.filter(
    row =>
      row.score >= 200
  );

const report = {
  version:
    'V5.52',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'SI',

  country:
    'Slovenia',

  current_verified_resource: {
    file:
      'scripts/data/v5-raw/slovenia/programmes-2025-2026.xlsx',

    rows_total:
      34,

    programme_rows:
      33,

    columns: [
      'UNIVERZA',
      'VZ',
      'ŠTUDIJSKI PROGRAM',
    ],

    coverage_status:
      'PARTIAL_CATALOGUE',

    match_catalogue_ready:
      false,
  },

  official_page:
    PAGE,

  relevant_links:
    links,

  new_candidates:
    newCandidates,

  strong_candidates:
    strongCandidates,

  status:
    strongCandidates.length
      ? 'COMPLETE_CATALOGUE_CANDIDATES_FOUND'
      : 'COMPLETE_CATALOGUE_DISCOVERY_REQUIRED',

  human_approved_for_new_resource:
    false,

  collection_enabled_for_new_resource:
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
  ' V5.52 RESULT'
);
console.log(
  '======================================'
);

console.log(
  'Existing XLSX: PARTIAL_CATALOGUE'
);

console.log(
  `New candidates: ${newCandidates.length}`
);

console.log(
  `Strong candidates: ${strongCandidates.length}`
);

console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(
  '🔒 SLOVENIA NOT FROZEN'
);

console.log(
  '🔒 NO NORMALIZATION YET'
);

console.log(
  '🔒 NO NEW RESOURCE APPROVED'
);

console.log(
  '🔒 NO PROGRAMME COLLECTION'
);

console.log(
  '🔒 PL/IT/NL FROZEN'
);

console.log(
  '🔒 FR DEFERRED'
);

console.log(
  '🔒 HU DISCOVERY'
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
