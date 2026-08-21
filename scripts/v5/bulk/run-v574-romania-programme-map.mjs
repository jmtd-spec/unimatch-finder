import fs from 'node:fs';

const URL =
  'https://studyinromania.gov.ro/choose-program';

const OUTPUT =
  'scripts/data/v5-discovery/v574-romania-programme-map.json';

console.log('======================================');
console.log(' V5.74 ROMANIA PROGRAMME MAP');
console.log('======================================');

const r =
  await fetch(URL, {
    redirect: 'follow',
    headers: {
      'User-Agent': 'UniMatch-V5.74/1.0',
      Accept: 'text/html,*/*;q=0.5'
    }
  });

const html =
  await r.text();

console.log(`HTTP: ${r.status}`);
console.log(`Bytes: ${html.length}`);

if (!r.ok) {
  throw new Error(
    `Romania HTTP ${r.status}`
  );
}

function clean(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function abs(v) {
  try {
    return new URL(
      String(v).replace(/&amp;/gi, '&'),
      r.url
    ).href;
  } catch {
    return null;
  }
}

const forms = [];

for (
  const m of html.matchAll(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/gi
  )
) {
  const attrs = m[1] ?? '';
  const body = m[2] ?? '';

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
      /<(input|select)\b([^>]*)>/gi
    )
  ) {
    const tag = f[1];
    const a = f[2] ?? '';

    const name =
      a.match(
        /\bname=["']([^"']+)["']/i
      )?.[1];

    if (name) {
      fields.push(name);
    }
  }

  forms.push({
    method: method.toUpperCase(),
    action: abs(action || r.url),
    fields: [...new Set(fields)]
  });
}

const links = [];

for (
  const m of html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const href = abs(m[1]);

  if (!href) continue;

  const text = clean(m[2]);

  if (
    /program|programme|study|degree|university|universit|api|json|ajax/i
      .test(`${href} ${text}`)
  ) {
    links.push({
      href,
      text
    });
  }
}

const scripts =
  [...html.matchAll(
    /<script\b[^>]*src=["']([^"']+)["']/gi
  )]
    .map(m => abs(m[1]))
    .filter(Boolean);

const inlineSignals = [];

for (
  const m of html.matchAll(
    /(?:fetch|axios|\$\.ajax|\$\.get|\$\.post|url\s*:)[^;\n]{0,500}/gi
  )
) {
  inlineSignals.push(
    clean(m[0])
  );
}

console.log('');
console.log('=== FORMS ===');

for (const form of forms) {
  console.log('');
  console.log(
    `${form.method} ${form.action}`
  );
  console.log(
    `Fields: ${form.fields.join(', ') || 'NONE'}`
  );
}

console.log('');
console.log('=== PROGRAMME / TECH LINKS ===');

for (const row of links.slice(0, 40)) {
  console.log('');
  console.log(`• ${row.text || '(no text)'}`);
  console.log(`  ${row.href}`);
}

console.log('');
console.log('=== SCRIPTS ===');

for (const src of scripts) {
  console.log(src);
}

console.log('');
console.log('=== INLINE AJAX SIGNALS ===');

if (!inlineSignals.length) {
  console.log('NONE');
}

for (
  const row of [...new Set(inlineSignals)]
    .slice(0, 40)
) {
  console.log(row);
}

const report = {
  version: 'V5.74',
  generated_at:
    new Date().toISOString(),

  countryCode: 'RO',
  country: 'Romania',

  source:
    'Study in Romania — Find a Study Program',

  source_url:
    URL,

  http_status:
    r.status,

  forms,
  links,
  scripts,
  inline_ajax_signals:
    [...new Set(inlineSignals)],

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
console.log(' V5.74 RESULT');
console.log('======================================');

console.log(`Forms:   ${forms.length}`);
console.log(`Links:   ${links.length}`);
console.log(`Scripts: ${scripts.length}`);
console.log(
  `AJAX:    ${new Set(inlineSignals).size}`
);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 DISCOVERY ONLY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 PL/IT/NL/PT FROZEN');
console.log('🔒 FR/SI/CH/NO DEFERRED');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase untouched');
console.log('🔒 Matching untouched');
