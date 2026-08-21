import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const OUTPUT =
  'scripts/data/v5-discovery/v5126b-lithuania-exact-export-mode.json';

console.log('');
console.log('======================================');
console.log(' V5.126B LITHUANIA EXACT EXPORT MODE');
console.log('======================================');

const r =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.126B/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const html =
  await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(
  `Bytes: ${Buffer.byteLength(html)}`
);

if (!r.ok) {
  throw new Error(
    `AIKOS page HTTP ${r.status}`
  );
}

/*
 * Raw contexts — no HTML attribute parser.
 */
const contexts = [];

let pos = 0;

while (true) {
  const idx =
    html.indexOf(
      'Asw.ExportResults',
      pos
    );

  if (idx < 0) {
    break;
  }

  contexts.push(
    html.slice(
      Math.max(0, idx - 800),
      Math.min(
        html.length,
        idx + 1200
      )
    )
  );

  pos =
    idx + 1;

  if (
    contexts.length >= 20
  ) {
    break;
  }
}

console.log('');
console.log('=== RAW EXPORT CONTEXTS ===');

for (
  const context
  of contexts
) {
  console.log('');
  console.log(context);
}

/*
 * Match common forms:
 *
 * Asw.ExportResults('xlsx')
 * Asw.ExportResults("xlsx")
 * Asw.ExportResults(&#39;xlsx&#39;)
 * Asw.ExportResults(&quot;xlsx&quot;)
 * Asw.ExportResults(xlsx)
 */
const decoded =
  html
    .replace(/&quot;/gi, '"')
    .replace(/&#34;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, '&');

const calls = [
  ...decoded.matchAll(
    /Asw\.ExportResults\s*\(\s*([^)]*?)\s*\)/gi
  )
].map(
  m =>
    m[1].trim()
);

console.log('');
console.log('=== RAW ARGUMENTS ===');

if (!calls.length) {
  console.log('NONE');
}

for (
  const arg
  of calls
) {
  console.log(
    JSON.stringify(arg)
  );
}

const modes =
  new Set();

for (
  const arg
  of calls
) {
  let value =
    arg.trim();

  const quoted =
    value.match(
      /^(['"])(.*?)\1$/
    );

  if (quoted) {
    value =
      quoted[2];
  }

  if (
    value &&
    /^[A-Za-z0-9_.-]+$/.test(value)
  ) {
    modes.add(value);
  }
}

console.log('');
console.log('=== MODE CANDIDATES ===');

if (!modes.size) {
  console.log('NONE');
}

for (
  const mode
  of modes
) {
  console.log(
    JSON.stringify(mode)
  );
}

const exactMode =
  modes.size === 1
    ? [...modes][0]
    : null;

console.log('');
console.log('=== EXACT EXPORT URL ===');

const exportUrl =
  exactMode
    ? new URL(
        `${r.url}${
          r.url.includes('?')
            ? '&'
            : '?'
        }export=${encodeURIComponent(exactMode)}`
      ).href
    : null;

console.log(
  exportUrl ?? 'NONE'
);

const report = {
  version:
    'V5.126B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source_url:
    r.url,

  raw_arguments:
    calls,

  mode_candidates:
    [...modes],

  exact_mode:
    exactMode,

  exact_export_url:
    exportUrl,

  network_requests:
    1,

  export_called:
    false,

  xlsx_downloaded:
    false,

  programme_collection:
    false,

  status:
    exactMode
      ? 'EXACT_EXPORT_MODE_FOUND'
      : 'EXPORT_MODE_STILL_AMBIGUOUS'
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
console.log(' V5.126B RESULT');
console.log('======================================');

console.log(
  `Export contexts: ${contexts.length}`
);

console.log(
  `Raw calls:       ${calls.length}`
);

console.log(
  `Mode candidates: ${modes.size}`
);

console.log(
  `Exact mode:      ${exactMode ?? 'NONE'}`
);

console.log(
  `Status:          ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE OFFICIAL PAGE REQUEST ONLY');
console.log('🔒 NO EXPORT REQUEST');
console.log('🔒 NO XLSX DOWNLOAD');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
