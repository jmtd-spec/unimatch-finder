/**
 * UniMatch V5.53
 * SLOVENIA — COMPLETE CATALOGUE SHORTLIST
 *
 * INPUT
 * -----
 * V5.52 discovered many official resources on the gov.si
 * enrolment page.
 *
 * PURPOSE
 * -------
 * Remove admission-statistics / minimum-score / application-count
 * resources and keep only plausible study-programme catalogue files.
 *
 * OFFLINE ONLY.
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-compliance/v552-slovenia-coverage-discovery.json';

const OUTPUT =
  'scripts/data/v5-compliance/v553-slovenia-catalogue-shortlist.json';

const data =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const rows =
  data.new_candidates ?? [];

function text(row) {
  return `${row.label ?? ''} ${row.url ?? ''}`
    .toLowerCase();
}

const REJECT = [
  /stevilo[_ -]?prijav/i,
  /število prijav/i,

  /stevilo[_ -]?sprejet/i,
  /število sprejet/i,

  /minimum/i,
  /minimumi/i,

  /omejitve[_ -]?vpisa/i,
  /omejitve vpisa/i,

  /prijavn.*rok/i,
  /prijavnem roku/i,

  /rok[_ -]?za[_ -]?zapolnitev/i,

  /statistik/i,

  /srednjesol/i,
  /srednješol/i,

  /stevilo-studijskih-programov/i,
  /število študijskih programov/i,

  /razpolozljiv/i,
  /prosta[_ -]?mesta/i,
  /prosta mesta/i,

  /sprejeti/i,
  /vpisani/i,
];

const POSITIVE = [
  /študijsk.*program/i,
  /studijsk.*program/i,

  /dodiplomsk/i,
  /magistrsk/i,

  /univerzitetn/i,
  /visokošol/i,
  /visokosol/i,

  /programi/i,
  /programov/i,

  /razpis.*vpis/i,
];

function rejected(row) {
  const value =
    text(row);

  return REJECT.some(
    pattern =>
      pattern.test(value)
  );
}

function rescore(row) {
  const value =
    text(row);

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
    /študijsk.*program|studijsk.*program/i
      .test(value)
  ) {
    add(
      220,
      'study-programme wording'
    );
  }

  if (
    /dodiplomsk/i
      .test(value)
  ) {
    add(
      120,
      'undergraduate'
    );
  }

  if (
    /magistrsk/i
      .test(value)
  ) {
    add(
      120,
      'master'
    );
  }

  if (
    /univerzitetn|visokošol|visokosol/i
      .test(value)
  ) {
    add(
      80,
      'higher education'
    );
  }

  if (
    /programi|programov/i
      .test(value)
  ) {
    add(
      80,
      'programme list signal'
    );
  }

  if (
    /\.(xlsx?|csv|json|xml|ods|zip)(?:$|[?#])/i
      .test(value)
  ) {
    add(
      150,
      'machine-readable file'
    );
  }

  if (
    /\.pdf(?:$|[?#])/i
      .test(value)
  ) {
    add(
      60,
      'official document'
    );
  }

  return {
    ...row,

    catalogue_score:
      score,

    catalogue_reasons:
      reasons,
  };
}

const rejectedRows =
  rows.filter(
    rejected
  );

const candidates =
  rows
    .filter(
      row =>
        !rejected(row)
    )
    .filter(
      row =>
        POSITIVE.some(
          pattern =>
            pattern.test(
              text(row)
            )
        )
    )
    .map(
      rescore
    )
    .filter(
      row =>
        row.catalogue_score > 0
    )
    .sort(
      (a, b) =>
        b.catalogue_score -
        a.catalogue_score
    );

const machineReadable =
  candidates.filter(
    row =>
      /\.(xlsx?|csv|json|xml|ods|zip)(?:$|[?#])/i
        .test(row.url)
  );

const preferred =
  machineReadable[0] ??
  candidates[0] ??
  null;

const report = {
  version:
    'V5.53',

  generated_at:
    new Date()
      .toISOString(),

  countryCode:
    'SI',

  country:
    'Slovenia',

  previous_partial_resource: {
    url:
      data.current_verified_resource?.url ??
      'https://www.gov.si/assets/ministrstva/MVZI/Visoko-solstvo/RAZPISI-2025_26/SKUPNI-RAZPIS/un_programi_samo_s_SM_2025_2026.xlsx',

    programme_rows:
      33,

    status:
      'PARTIAL_CATALOGUE',
  },

  discovered_resources:
    rows.length,

  rejected_statistics:
    rejectedRows.map(
      row => ({
        label:
          row.label,

        url:
          row.url,

        previous_score:
          row.score,
      })
    ),

  catalogue_candidates:
    candidates,

  machine_readable_candidates:
    machineReadable,

  preferred_candidate:
    preferred,

  status:
    preferred
      ? 'CATALOGUE_CANDIDATE_SHORTLISTED'
      : 'COMPLETE_CATALOGUE_STILL_NOT_FOUND',

  human_approved:
    false,

  collection_enabled:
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
  ' V5.53 SLOVENIA CATALOGUE SHORTLIST'
);
console.log(
  '======================================'
);

console.log(
  `Discovered resources:   ${rows.length}`
);

console.log(
  `Statistics rejected:    ${rejectedRows.length}`
);

console.log(
  `Catalogue candidates:   ${candidates.length}`
);

console.log(
  `Machine-readable:       ${machineReadable.length}`
);

console.log('');
console.log(
  '=== CATALOGUE CANDIDATES ==='
);

if (!candidates.length) {
  console.log(
    'NONE'
  );
}

for (
  const row
  of candidates.slice(
    0,
    40
  )
) {
  console.log('');
  console.log(
    `[${row.catalogue_score}] ${row.label || '(no label)'}`
  );

  console.log(
    row.url
  );

  console.log(
    `  ${row.catalogue_reasons.join(' | ')}`
  );
}

console.log('');
console.log(
  '=== PREFERRED ==='
);

console.log(
  preferred?.label ??
  'NONE'
);

console.log(
  preferred?.url ??
  'NONE'
);

console.log('');
console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 OFFLINE ONLY'
);

console.log(
  '🔒 NO DOWNLOAD'
);

console.log(
  '🔒 NO NEW APPROVAL'
);

console.log(
  '🔒 SLOVENIA NOT FROZEN'
);

console.log(
  '🔒 EXISTING 33-ROW FILE PRESERVED'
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
