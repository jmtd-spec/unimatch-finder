import fs from 'node:fs';

const URL =
  'https://www.felvi.hu/felveteli/szakkereso_a';

const OUTPUT =
  'scripts/data/v5-discovery/v5115-hungary-szakkereso-map.json';

function attr(tag, name) {
  return (
    tag.match(
      new RegExp(
        `\\b${name}\\s*=\\s*["']([^"']*)["']`,
        'i'
      )
    )?.[1] ?? null
  );
}

function clean(v = '') {
  return String(v)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, n) =>
      String.fromCharCode(Number(n))
    )
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function absolute(base, href) {
  try {
    return new URL(
      String(href).replace(/&amp;/gi, '&'),
      base
    ).href;
  } catch {
    return null;
  }
}

console.log('');
console.log('======================================');
console.log(' V5.115 HUNGARY SZAKKERESO MAP');
console.log('======================================');

const r =
  await fetch(URL, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.115/1.0',
      Accept:
        'text/html,*/*;q=0.5'
    }
  });

const html =
  await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(
  `Type:  ${r.headers.get('content-type') ?? '?'}`
);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(
    `Felvi HTTP ${r.status}`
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
  const attrs = m[1];
  const body = m[2];

  const fields = [];

  for (
    const f of body.matchAll(
      /<(input|select|textarea|button)\b([^>]*)>/gi
    )
  ) {
    fields.push({
      tag:
        f[1].toLowerCase(),

      type:
        attr(f[2], 'type'),

      name:
        attr(f[2], 'name'),

      id:
        attr(f[2], 'id'),

      value:
        attr(f[2], 'value')
    });
  }

  forms.push({
    method:
      (attr(attrs, 'method') || 'GET')
        .toUpperCase(),

    action:
      absolute(
        r.url,
        attr(attrs, 'action') || r.url
      ),

    id:
      attr(attrs, 'id'),

    fields
  });
}

console.log('');
console.log('=== FORMS ===');
console.log(`Count: ${forms.length}`);

for (
  let i = 0;
  i < forms.length;
  i++
) {
  const form =
    forms[i];

  console.log('');
  console.log(`Form ${i + 1}`);
  console.log(
    `${form.method} ${form.action}`
  );

  for (
    const field
    of form.fields
  ) {
    console.log(
      JSON.stringify(field)
    );
  }
}

/*
 * SELECT OPTIONS
 */
const selects = [];

for (
  const m of html.matchAll(
    /<select\b([^>]*)>([\s\S]*?)<\/select>/gi
  )
) {
  const attrs =
    m[1];

  const options = [];

  for (
    const o of m[2].matchAll(
      /<option\b([^>]*)>([\s\S]*?)<\/option>/gi
    )
  ) {
    options.push({
      value:
        attr(o[1], 'value'),

      text:
        clean(o[2]),

      selected:
        /\bselected\b/i.test(o[1])
    });
  }

  selects.push({
    name:
      attr(attrs, 'name'),

    id:
      attr(attrs, 'id'),

    options
  });
}

console.log('');
console.log('=== SELECTS ===');

for (
  const s
  of selects
) {
  console.log('');
  console.log(
    `--- ${s.name || s.id || '(unnamed)'} ---`
  );

  console.log(
    `Options: ${s.options.length}`
  );

  for (
    const o
    of s.options.slice(0, 60)
  ) {
    console.log(
      `${JSON.stringify(o.value)} | ${o.text}`
    );
  }

  if (
    s.options.length > 60
  ) {
    console.log(
      `... ${s.options.length - 60} more`
    );
  }
}

/*
 * SCRIPT SOURCES
 */
const scripts =
  [
    ...html.matchAll(
      /<script\b[^>]*src=["']([^"']+)["']/gi
    )
  ]
    .map(
      m =>
        absolute(
          r.url,
          m[1]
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
 * INLINE TECHNICAL SIGNALS
 */
const signals = new Set();

const patterns = [
  /\$\.ajax\s*\([^;]{0,1200}/gi,
  /\$\.get\s*\([^;]{0,800}/gi,
  /\$\.post\s*\([^;]{0,800}/gi,
  /fetch\s*\([^;]{0,800}/gi,
  /XMLHttpRequest[^;]{0,800}/gi,
  /\/[^"' <>()]*(?:ajax|search|keres|szak|kepzes|page|lap)[^"' <>()]*/gi
];

for (
  const pattern
  of patterns
) {
  for (
    const m
    of html.matchAll(pattern)
  ) {
    signals.add(
      clean(m[0]).slice(0, 1500)
    );
  }
}

console.log('');
console.log('=== INLINE TECHNICAL SIGNALS ===');

if (!signals.size) {
  console.log('NONE');
}

for (
  const signal
  of [...signals].slice(0, 100)
) {
  console.log(signal);
}

/*
 * RESULT TABLE / PAGINATION CONTEXT
 */
const contexts = [];

for (
  const keyword
  of [
    'Szakok listája',
    'Keresés',
    'Következő',
    'Előző',
    'pagination',
    'paginate',
    'page'
  ]
) {
  const index =
    html.toLowerCase()
      .indexOf(
        keyword.toLowerCase()
      );

  if (index >= 0) {
    contexts.push({
      keyword,
      context:
        clean(
          html.slice(
            Math.max(0, index - 1200),
            Math.min(
              html.length,
              index + 2500
            )
          )
        )
    });
  }
}

console.log('');
console.log('=== RESULT / PAGINATION CONTEXT ===');

for (
  const row
  of contexts
) {
  console.log('');
  console.log(
    `--- ${row.keyword} ---`
  );

  console.log(
    row.context
  );
}

const report = {
  version:
    'V5.115',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HU',

  country:
    'Hungary',

  source:
    'Felvi Szakkereső — general admissions 2026',

  source_url:
    URL,

  http_status:
    r.status,

  forms,

  selects,

  scripts,

  technical_signals:
    [...signals],

  contexts,

  status:
    forms.length
      ? 'SZAKKERESO_FORM_MAPPED'
      : signals.size
        ? 'SZAKKERESO_TECHNICAL_SIGNALS_FOUND'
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
console.log(' V5.115 RESULT');
console.log('======================================');

console.log(
  `Forms:    ${forms.length}`
);

console.log(
  `Selects:  ${selects.length}`
);

console.log(
  `Scripts:  ${scripts.length}`
);

console.log(
  `Signals:  ${signals.size}`
);

console.log(
  `Status:   ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE SZAKKERESO REQUEST ONLY');
console.log('🔒 DISCOVERY ONLY');
console.log('🔒 NO FORM SUBMISSION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
