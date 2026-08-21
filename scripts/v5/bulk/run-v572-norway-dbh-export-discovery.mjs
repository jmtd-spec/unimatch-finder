import fs from 'node:fs';

const URL =
  'https://dbh.hkdir.no/tall-og-statistikk/statistikk-meny/studenter/statistikk-side/1.1';

const OUTPUT =
  'scripts/data/v5-discovery/v572-norway-dbh-export-discovery.json';

const r =
  await fetch(URL, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.72-Norway-DBH-export-discovery/1.0',
      Accept:
        'text/html,*/*;q=0.5'
    }
  });

const html =
  await r.text();

console.log('');
console.log('======================================');
console.log(' V5.72 NORWAY DBH EXPORT DISCOVERY');
console.log('======================================');

console.log(`HTTP: ${r.status}`);
console.log(`Bytes: ${html.length}`);

if (!r.ok) {
  throw new Error(
    `DBH HTTP ${r.status}`
  );
}

function clean(value = '') {
  return String(value)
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
      String(value).replace(/&amp;/gi, '&'),
      r.url
    ).href;
  } catch {
    return null;
  }
}

const links = [];

for (
  const m of html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const href = abs(m[1]);

  if (!href) continue;

  links.push({
    href,
    text: clean(m[2])
  });
}

const technical =
  links.filter(row =>
    /excel|xlsx|xls|csv|download|last ned|export|rapport|studieprogram/i
      .test(
        `${row.text} ${row.href}`
      )
  );

console.log('');
console.log('=== TECHNICAL LINKS ===');

if (!technical.length) {
  console.log('NONE');
}

for (const row of technical.slice(0, 50)) {
  console.log('');
  console.log(`• ${row.text || '(no text)'}`);
  console.log(`  ${row.href}`);
}

/*
 * Inspect script/form snippets around "Excel" and "Last ned".
 */

const needles = [
  'Last ned til Excel',
  'Excel',
  'xlsx',
  'download',
  'export'
];

console.log('');
console.log('=== HTML CONTEXT ===');

const contexts = [];

for (const needle of needles) {
  let pos = 0;
  let found = 0;

  while (
    (pos = html.toLowerCase()
      .indexOf(
        needle.toLowerCase(),
        pos
      )) >= 0 &&
    found < 5
  ) {
    const text =
      html
        .slice(
          Math.max(0, pos - 800),
          Math.min(
            html.length,
            pos + 1800
          )
        )
        .replace(/\s+/g, ' ');

    contexts.push({
      needle,
      text
    });

    console.log('');
    console.log(`--- ${needle} ---`);
    console.log(
      clean(text).slice(0, 2200)
    );

    pos += needle.length;
    found++;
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

  if (
    !/excel|download|export|rapport/i
      .test(
        `${attrs} ${body}`
      )
  ) {
    continue;
  }

  const action =
    attrs.match(
      /\baction=["']([^"']*)["']/i
    )?.[1] ?? '';

  const method =
    attrs.match(
      /\bmethod=["']([^"']*)["']/i
    )?.[1] ?? 'GET';

  forms.push({
    method:
      method.toUpperCase(),

    action:
      abs(action || r.url),

    preview:
      clean(body).slice(0, 1500)
  });
}

console.log('');
console.log('=== EXPORT FORMS ===');

if (!forms.length) {
  console.log('NONE');
}

for (const form of forms) {
  console.log('');
  console.log(
    `${form.method} ${form.action}`
  );
  console.log(
    form.preview
  );
}

const report = {
  version: 'V5.72',
  generated_at:
    new Date().toISOString(),

  countryCode: 'NO',
  country: 'Norway',

  source:
    'DBH / HK-dir',

  report_url:
    URL,

  http_status:
    r.status,

  technical_links:
    technical,

  export_forms:
    forms,

  contexts,

  status:
    technical.length || forms.length
      ? 'DBH_EXPORT_SIGNAL_FOUND'
      : 'DBH_EXPORT_PATH_UNRESOLVED',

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
console.log(' V5.72 RESULT');
console.log('======================================');

console.log(
  `Technical links: ${technical.length}`
);

console.log(
  `Export forms:    ${forms.length}`
);

console.log(
  `Status:          ${report.status}`
);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 DISCOVERY ONLY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT FROZEN');
console.log('🔒 FR/SI/CH DEFERRED');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
