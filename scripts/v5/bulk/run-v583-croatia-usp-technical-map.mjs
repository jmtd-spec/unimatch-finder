/**
 * UniMatch V5.83
 * CROATIA — USP TECHNICAL MAP
 *
 * TARGET
 * ------
 * https://hko.srce.hr/usp/index
 *
 * PURPOSE
 * -------
 * Identify:
 * - scripts
 * - forms
 * - API/AJAX signals
 * - programme/detail link patterns
 *
 * SAFETY
 * ------
 * ONE register request only.
 * NO programme collection.
 * NO recursive crawl.
 */

import fs from 'node:fs';

const URL =
  'https://hko.srce.hr/usp/index';

const OUTPUT =
  'scripts/data/v5-discovery/v583-croatia-usp-technical-map.json';

const r =
  await fetch(URL, {
    redirect: 'follow',

    headers: {
      'User-Agent':
        'UniMatch-V5.83-Croatia-USP/1.0',

      Accept:
        'text/html,*/*;q=0.5'
    }
  });

const html =
  await r.text();

console.log('');
console.log('======================================');
console.log(' V5.83 CROATIA USP TECHNICAL MAP');
console.log('======================================');

console.log(`HTTP: ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Type: ${r.headers.get('content-type') ?? '?'}`);
console.log(`Bytes: ${html.length}`);

if (!r.ok) {
  throw new Error(
    `USP HTTP ${r.status}`
  );
}

function clean(value = '') {
  return String(value ?? '')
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
      String(value ?? '').replace(/&amp;/gi, '&'),
      r.url
    ).href;
  } catch {
    return null;
  }
}

/*
 * SCRIPTS
 */
const scripts =
  [...html.matchAll(
    /<script\b[^>]*src=["']([^"']+)["']/gi
  )]
    .map(m => abs(m[1]))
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
    `Fields: ${
      form.fields
        .map(x => x.name ?? x.id)
        .join(', ') || 'NONE'
    }`
  );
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

const programmeLinks =
  links.filter(row =>
    /studij|program|programme|smjer|qualification|kvalifik|usp/i
      .test(
        `${row.text} ${row.href}`
      )
  );

console.log('');
console.log('=== PROGRAMME-LIKE LINKS ===');
console.log(`Count: ${programmeLinks.length}`);

for (
  const row of programmeLinks.slice(0, 40)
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

  /\/[A-Za-z0-9_?=&./-]*(?:api|ajax|json|search|studij|program|usp|qualification)[A-Za-z0-9_?=&./-]*/gi,

  /(?:fetch|axios(?:\.get|\.post)?|\$\.ajax|\$\.get|\$\.post)\s*\([^;\n]{0,500}/gi
];

for (const pattern of patterns) {
  for (
    const m of html.matchAll(pattern)
  ) {
    const value =
      m[0]
        .replace(/\s+/g, ' ')
        .trim();

    if (
      !/google|facebook|youtube|analytics|font|matomo/i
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
  of [...technical].slice(0, 80)
) {
  console.log(value);
}

const report = {
  version:
    'V5.83',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HR',

  country:
    'Croatia',

  source:
    'Upisnik studijskih programa',

  source_url:
    URL,

  http_status:
    r.status,

  final_url:
    r.url,

  scripts,

  forms,

  programme_links:
    programmeLinks,

  technical_signals:
    [...technical],

  status:
    scripts.length
      ? 'USP_SCRIPT_STRUCTURE_FOUND'
      : technical.size
        ? 'USP_TECHNICAL_SIGNALS_FOUND'
        : forms.length
          ? 'USP_FORM_STRUCTURE_FOUND'
          : 'USP_DEEPER_DISCOVERY_REQUIRED',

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
console.log(' V5.83 RESULT');
console.log('======================================');

console.log(
  `Scripts:           ${scripts.length}`
);

console.log(
  `Forms:             ${forms.length}`
);

console.log(
  `Programme links:   ${programmeLinks.length}`
);

console.log(
  `Technical signals: ${technical.size}`
);

console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE USP REQUEST ONLY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO RECURSIVE CRAWL');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 RO DEFERRED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
