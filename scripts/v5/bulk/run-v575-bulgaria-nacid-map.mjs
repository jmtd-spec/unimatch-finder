/**
 * UniMatch V5.75
 * BULGARIA — NACID HIGHER EDUCATION REGISTER MAP
 *
 * PURPOSE
 * -------
 * Inspect the official public higher-education register:
 * - programme/speciality URLs
 * - university URLs
 * - pagination
 * - forms
 * - API/AJAX signals
 *
 * DISCOVERY ONLY.
 */

import fs from 'node:fs';

const ROOT =
  'https://rvu.nacid.bg/';

const OUTPUT =
  'scripts/data/v5-discovery/v575-bulgaria-nacid-map.json';

console.log('');
console.log('======================================');
console.log(' V5.75 BULGARIA NACID REGISTER MAP');
console.log('======================================');

const r =
  await fetch(ROOT, {
    redirect: 'follow',

    headers: {
      'User-Agent':
        'UniMatch-V5.75-Bulgaria-NACID/1.0',

      Accept:
        'text/html,*/*;q=0.5'
    }
  });

const html =
  await r.text();

console.log(`HTTP: ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Bytes: ${html.length}`);

if (!r.ok) {
  throw new Error(
    `NACID HTTP ${r.status}`
  );
}

function clean(value = '') {
  return String(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function abs(value) {
  try {
    return new URL(
      String(value)
        .replace(/&amp;/gi, '&'),
      r.url
    ).href;
  } catch {
    return null;
  }
}

/*
 * LINKS
 */

const links = [];

for (
  const m of html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const href =
    abs(m[1]);

  if (!href) continue;

  links.push({
    href,
    text:
      clean(m[2])
  });
}

const specialityLinks =
  links.filter(row =>
    /\/specialit(?:y|ies)\//i
      .test(row.href) ||
    /специалност|specialit/i
      .test(
        `${row.text} ${row.href}`
      )
  );

const institutionLinks =
  links.filter(row =>
    /universit|institution|higher|school|училищ|университет/i
      .test(
        `${row.text} ${row.href}`
      )
  );

const pagination =
  links.filter(row =>
    /[?&]page=|\/page\/|next|следващ|следваща/i
      .test(
        `${row.text} ${row.href}`
      )
  );

/*
 * FORMS
 */

const forms = [];

for (
  const m of html.matchAll(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/gi
  )
) {
  const attrs =
    m[1] ?? '';

  const body =
    m[2] ?? '';

  const action =
    attrs.match(
      /\baction=["']([^"']*)["']/i
    )?.[1] ?? '';

  const method =
    attrs.match(
      /\bmethod=["']([^"']*)["']/i
    )?.[1] ?? 'GET';

  const fields = [];

  for (
    const f of body.matchAll(
      /<(input|select|textarea)\b([^>]*)>/gi
    )
  ) {
    const a =
      f[2] ?? '';

    const name =
      a.match(
        /\bname=["']([^"']+)["']/i
      )?.[1];

    const id =
      a.match(
        /\bid=["']([^"']+)["']/i
      )?.[1];

    if (name || id) {
      fields.push({
        tag:
          f[1].toLowerCase(),

        name:
          name ?? null,

        id:
          id ?? null
      });
    }
  }

  forms.push({
    method:
      method.toUpperCase(),

    action:
      abs(action || r.url),

    fields
  });
}

/*
 * SCRIPT / API SIGNALS
 */

const scripts =
  [
    ...html.matchAll(
      /<script\b[^>]*src=["']([^"']+)["']/gi
    )
  ]
    .map(m =>
      abs(m[1])
    )
    .filter(Boolean);

const technical = new Set();

const patterns = [
  /https?:\/\/[^\s"'<>\\]+/gi,
  /\/[A-Za-z0-9_?=&./-]*(?:api|ajax|json|specialit|register|search)[A-Za-z0-9_?=&./-]*/gi,
  /(?:fetch|axios(?:\.get|\.post)?|\$\.ajax|\$\.get|\$\.post)\s*\([^;\n]{0,500}/gi
];

for (const pattern of patterns) {
  for (
    const match
    of html.matchAll(pattern)
  ) {
    const value =
      match[0]
        .replace(/\s+/g, ' ')
        .trim();

    if (
      !/google|facebook|youtube|analytics|font/i
        .test(value)
    ) {
      technical.add(value);
    }
  }
}

console.log('');
console.log('=== SPECIALITY LINKS ===');
console.log(
  `Count: ${specialityLinks.length}`
);

for (
  const row of specialityLinks.slice(
    0,
    30
  )
) {
  console.log('');
  console.log(
    `• ${row.text || '(no text)'}`
  );
  console.log(
    `  ${row.href}`
  );
}

console.log('');
console.log('=== INSTITUTION LINKS ===');
console.log(
  `Count: ${institutionLinks.length}`
);

for (
  const row of institutionLinks.slice(
    0,
    20
  )
) {
  console.log('');
  console.log(
    `• ${row.text || '(no text)'}`
  );
  console.log(
    `  ${row.href}`
  );
}

console.log('');
console.log('=== FORMS ===');
console.log(
  `Count: ${forms.length}`
);

for (
  const [i, form]
  of forms.entries()
) {
  console.log('');
  console.log(
    `Form ${i + 1}`
  );

  console.log(
    `${form.method} ${form.action}`
  );

  console.log(
    `Fields: ${
      form.fields
        .map(x =>
          x.name ?? x.id
        )
        .join(', ') || 'NONE'
    }`
  );
}

console.log('');
console.log('=== PAGINATION ===');

console.log(
  `Count: ${pagination.length}`
);

for (
  const row of pagination.slice(
    0,
    20
  )
) {
  console.log(
    `${row.text || '?'} | ${row.href}`
  );
}

console.log('');
console.log('=== TECHNICAL SIGNALS ===');

for (
  const value
  of [...technical].slice(
    0,
    60
  )
) {
  console.log(value);
}

console.log('');
console.log('=== SCRIPT SOURCES ===');

for (const src of scripts) {
  console.log(src);
}

const report = {
  version:
    'V5.75',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'BG',

  country:
    'Bulgaria',

  source:
    'NACID Register of Higher Education Institutions',

  source_url:
    ROOT,

  http_status:
    r.status,

  speciality_links:
    specialityLinks,

  institution_links:
    institutionLinks,

  forms,

  pagination,

  scripts,

  technical_signals:
    [...technical],

  status:
    specialityLinks.length
      ? 'BULGARIA_SPECIALITY_STRUCTURE_FOUND'
      : technical.size
        ? 'BULGARIA_TECHNICAL_SIGNALS_FOUND'
        : 'BULGARIA_DEEPER_DISCOVERY_REQUIRED',

  programme_collection:
    false,

  automatic_approval:
    false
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
console.log('======================================');
console.log(' V5.75 RESULT');
console.log('======================================');

console.log(
  `Speciality links:   ${specialityLinks.length}`
);

console.log(
  `Institution links:  ${institutionLinks.length}`
);

console.log(
  `Forms:              ${forms.length}`
);

console.log(
  `Pagination links:   ${pagination.length}`
);

console.log(
  `Technical signals:  ${technical.size}`
);

console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE OFFICIAL REGISTER REQUEST');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO RECURSIVE CRAWL');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT FROZEN');
console.log('🔒 RO DEFERRED TECHNICAL');
console.log('🔒 FR/SI/CH/NO DEFERRED');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
