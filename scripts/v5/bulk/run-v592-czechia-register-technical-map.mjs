/**
 * UniMatch V5.92
 * CZECHIA — OFFICIAL REGISTER TECHNICAL MAP
 *
 * SOURCE
 * ------
 * Register of Higher Education Institutions
 * and Study Programmes.
 *
 * PURPOSE
 * -------
 * Inspect ONE official register page for:
 * - forms
 * - scripts
 * - programme/detail links
 * - API/AJAX/download signals
 * - query parameters
 *
 * DISCOVERY ONLY.
 */

import fs from 'node:fs';

const URL =
  'https://regvssp.msmt.cz/registrvssp/';

const OUTPUT =
  'scripts/data/v5-discovery/v592-czechia-register-technical-map.json';

const UA =
  'UniMatch-V5.92-Czechia-register/1.0';

function clean(value = '') {
  return String(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function abs(value, base) {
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

function attrs(value = '') {
  const out = {};

  for (
    const m of value.matchAll(
      /([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
    )
  ) {
    out[m[1].toLowerCase()] =
      m[2] ?? m[3] ?? m[4] ?? true;
  }

  return out;
}

console.log('');
console.log('======================================');
console.log(' V5.92 CZECHIA REGISTER TECHNICAL MAP');
console.log('======================================');

const r =
  await fetch(URL, {
    redirect: 'follow',

    headers: {
      'User-Agent': UA,
      Accept:
        'text/html,application/json,*/*;q=0.5'
    }
  });

const html =
  await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(
  `Type:  ${r.headers.get('content-type') ?? '?'}`
);
console.log(`Bytes: ${html.length}`);

if (!r.ok) {
  throw new Error(
    `Register HTTP ${r.status}`
  );
}

/*
 * FORMS
 */
const forms = [];

for (
  const m of html.matchAll(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/gi
  )
) {
  const a =
    attrs(m[1]);

  const body =
    m[2];

  const fields = [];

  for (
    const f of body.matchAll(
      /<(input|select|textarea|button)\b([^>]*)>/gi
    )
  ) {
    const fa =
      attrs(f[2]);

    if (
      fa.name ||
      fa.id
    ) {
      fields.push({
        tag:
          f[1].toLowerCase(),

        type:
          fa.type ?? null,

        name:
          fa.name ?? null,

        id:
          fa.id ?? null,

        value:
          fa.value ?? null
      });
    }
  }

  forms.push({
    method:
      String(
        a.method ?? 'GET'
      ).toUpperCase(),

    action:
      abs(
        a.action || r.url,
        r.url
      ),

    id:
      a.id ?? null,

    fields
  });
}

console.log('');
console.log('=== FORMS ===');
console.log(`Count: ${forms.length}`);

for (
  const [i, form]
  of forms.entries()
) {
  console.log('');
  console.log(`Form ${i + 1}`);
  console.log(
    `${form.method} ${form.action}`
  );

  console.log(
    `id=${form.id ?? '?'}`
  );

  console.log(
    `fields=${
      form.fields
        .map(
          x =>
            x.name ??
            x.id
        )
        .join(', ') ||
      'NONE'
    }`
  );
}

/*
 * SCRIPTS
 */
const scripts =
  [...html.matchAll(
    /<script\b[^>]*src=["']([^"']+)["']/gi
  )]
    .map(
      m =>
        abs(
          m[1],
          r.url
        )
    )
    .filter(Boolean);

console.log('');
console.log('=== SCRIPT SOURCES ===');

if (!scripts.length) {
  console.log('NONE');
}

for (const src of scripts) {
  console.log(src);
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
    abs(
      m[1],
      r.url
    );

  if (!href) continue;

  links.push({
    href,
    text:
      clean(m[2])
  });
}

const programmeLinks =
  links.filter(
    row =>
      /studijn|program|programme|obor|detail|registr|vysok|škola|skola/i
        .test(
          `${row.text} ${row.href}`
        )
  );

console.log('');
console.log('=== PROGRAMME / REGISTER LINKS ===');

console.log(
  `Count: ${programmeLinks.length}`
);

for (
  const row
  of programmeLinks.slice(0, 50)
) {
  console.log('');
  console.log(
    `• ${row.text || '(no text)'}`
  );
  console.log(
    `  ${row.href}`
  );
}

/*
 * TECHNICAL SIGNALS
 */
const technical =
  new Set();

const patterns = [
  /https?:\/\/[^\s"'<>\\]+/gi,

  /\/[A-Za-z0-9_.?=&/-]*(?:api|ajax|json|xml|csv|xlsx?|search|studijn|program|registr)[A-Za-z0-9_.?=&/-]*/gi,

  /(?:fetch|axios(?:\.get|\.post)?|\$\.ajax|\$\.get|\$\.post)\s*\([^;\n]{0,1000}/gi,

  /url\s*:\s*["'][^"']+["']/gi,

  /action\s*=\s*["'][^"']+["']/gi
];

for (
  const pattern
  of patterns
) {
  for (
    const m
    of html.matchAll(pattern)
  ) {
    const value =
      m[0]
        .replace(/\s+/g, ' ')
        .trim();

    if (
      !/google|facebook|youtube|analytics|font|bootstrap|jquery/i
        .test(value)
    ) {
      technical.add(value);
    }
  }
}

console.log('');
console.log('=== TECHNICAL SIGNALS ===');

if (!technical.size) {
  console.log('NONE');
}

for (
  const value
  of [...technical].slice(0, 100)
) {
  console.log(value);
}

/*
 * SELECT SCHEMA
 */
console.log('');
console.log('=== SELECTS ===');

const selects = [];

for (
  const m of html.matchAll(
    /<select\b([^>]*)>([\s\S]*?)<\/select>/gi
  )
) {
  const a =
    attrs(m[1]);

  const options =
    [...m[2].matchAll(
      /<option\b([^>]*)>([\s\S]*?)<\/option>/gi
    )]
      .map(
        option => {
          const oa =
            attrs(option[1]);

          return {
            value:
              oa.value ?? '',

            label:
              clean(option[2])
          };
        }
      );

  const item = {
    name:
      a.name ?? null,

    id:
      a.id ?? null,

    options
  };

  selects.push(item);

  console.log('');
  console.log(
    `SELECT name=${item.name ?? '?'} id=${item.id ?? '?'}`
  );

  console.log(
    `Options: ${options.length}`
  );

  for (
    const option
    of options.slice(0, 30)
  ) {
    console.log(
      `${JSON.stringify(option.value)} | ${option.label}`
    );
  }

  if (options.length > 30) {
    console.log(
      `... ${options.length - 30} more`
    );
  }
}

const report = {
  version:
    'V5.92',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'CZ',

  country:
    'Czechia',

  source:
    'Register of Higher Education Institutions and Study Programmes',

  source_url:
    URL,

  http_status:
    r.status,

  final_url:
    r.url,

  forms,

  scripts,

  programme_links:
    programmeLinks,

  selects,

  technical_signals:
    [...technical],

  status:
    technical.size
      ? 'TECHNICAL_SIGNALS_FOUND'
      : forms.length
        ? 'FORM_STRUCTURE_FOUND'
        : programmeLinks.length
          ? 'REGISTER_LINK_STRUCTURE_FOUND'
          : 'DEEPER_DISCOVERY_REQUIRED',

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
console.log(' V5.92 RESULT');
console.log('======================================');

console.log(
  `Forms:             ${forms.length}`
);

console.log(
  `Scripts:           ${scripts.length}`
);

console.log(
  `Programme links:   ${programmeLinks.length}`
);

console.log(
  `Selects:           ${selects.length}`
);

console.log(
  `Technical signals: ${technical.size}`
);

console.log(
  `Status:            ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE OFFICIAL REGISTER REQUEST');
console.log('🔒 DISCOVERY ONLY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR FROZEN');
console.log('🔒 RO DEFERRED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
