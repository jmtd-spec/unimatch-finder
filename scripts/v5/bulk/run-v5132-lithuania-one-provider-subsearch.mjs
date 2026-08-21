import fs from 'node:fs';

const URL =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/_layouts/15/Asw.Aikos.RegisterSearch/ObjectFormSubsearchResult.aspx?o=PROG&f=ProgEn&key=2264&searchCode=InstProgPazEn&ro=11854&pt=osr';

const OUTPUT =
  'scripts/data/v5-discovery/v5132-lithuania-one-provider-subsearch.json';

function clean(v = '') {
  return String(v)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.132 LITHUANIA PROVIDER SUBSEARCH');
console.log('======================================');
console.log(`URL: ${URL}`);

const r =
  await fetch(URL, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.132/1.0',
      Accept:
        'text/html,application/xhtml+xml',
      Referer:
        'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/_layouts/15/Asw.Aikos.RegisterSearch/ObjectFormResult.aspx?o=PROG&f=ProgEn&key=2264&pt=of'
    }
  });

const html =
  await r.text();

console.log('');
console.log('=== RESPONSE ===');
console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Type:  ${r.headers.get('content-type') ?? '?'}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(`AIKOS provider subsearch HTTP ${r.status}`);
}

/*
 * Extract table rows.
 */
const rows = [];

for (
  const tr of html.matchAll(
    /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
  )
) {
  const cells =
    [
      ...tr[1].matchAll(
        /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
      )
    ]
      .map(x => clean(x[1]))
      .filter(Boolean);

  if (cells.length) {
    rows.push(cells);
  }
}

console.log('');
console.log('=== TABLE ROWS ===');
console.log(`Count: ${rows.length}`);

for (const row of rows.slice(0, 100)) {
  console.log(JSON.stringify(row));
}

/*
 * Extract all links from the subsearch response.
 */
const links = [];

for (
  const m of html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  let url = null;

  try {
    url =
      new URL(
        m[1].replace(/&amp;/gi, '&'),
        r.url
      ).href;
  } catch {}

  if (!url) {
    continue;
  }

  links.push({
    text: clean(m[2]),
    url
  });
}

console.log('');
console.log('=== LINKS ===');
console.log(`Count: ${links.length}`);

for (const link of links.slice(0, 100)) {
  console.log('');
  console.log(`• ${link.text || '(no text)'}`);
  console.log(`  ${link.url}`);
}

/*
 * Look specifically for AIKOS object links.
 */
const objectLinks =
  links.filter(
    x =>
      /ObjectForm(Result)?\.aspx/i.test(x.url) ||
      /[?&](o|key)=/i.test(x.url)
  );

console.log('');
console.log('=== OBJECT LINKS ===');
console.log(`Count: ${objectLinks.length}`);

for (const link of objectLinks) {
  console.log('');
  console.log(`• ${link.text || '(no text)'}`);
  console.log(`  ${link.url}`);
}

/*
 * Clean page text.
 */
const pageText =
  clean(
    html
      .replace(
        /<script\b[\s\S]*?<\/script>/gi,
        ' '
      )
      .replace(
        /<style\b[\s\S]*?<\/style>/gi,
        ' '
      )
  );

console.log('');
console.log('=== PAGE TEXT ===');
console.log(
  pageText.slice(0, 12000)
);

/*
 * Provider signal detection.
 */
const providerTerms = [
  'university',
  'college',
  'academy',
  'institution',
  'school',
  'provider'
];

const providerSignals =
  providerTerms.filter(
    term =>
      pageText
        .toLowerCase()
        .includes(term)
  );

const namedObjectLinks =
  objectLinks.filter(
    x =>
      x.text &&
      x.text.length >= 3
  );

console.log('');
console.log('=== PROVIDER SIGNALS ===');

console.log(
  `Provider terms: ${providerSignals.join(', ') || 'NONE'}`
);

console.log(
  `Named object links: ${namedObjectLinks.length}`
);

for (
  const link
  of namedObjectLinks.slice(0, 30)
) {
  console.log(
    `${link.text} => ${link.url}`
  );
}

const status =
  namedObjectLinks.length
    ? 'PROVIDER_OBJECT_FOUND'
    : providerSignals.length
      ? 'PROVIDER_TEXT_SIGNAL_FOUND'
      : rows.length
        ? 'PROVIDER_SUBSEARCH_STRUCTURE_FOUND'
        : 'PROVIDER_SUBSEARCH_NEEDS_REVIEW';

const report = {
  version:
    'V5.132',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  programme_key:
    2264,

  national_code:
    '6121IX007',

  programme:
    'Landscape Design',

  source:
    'AIKOS Institutions providing this programme subsearch',

  url:
    URL,

  http_status:
    r.status,

  final_url:
    r.url,

  bytes:
    Buffer.byteLength(html),

  table_rows:
    rows,

  links,

  object_links:
    objectLinks,

  provider_terms:
    providerSignals,

  named_object_links:
    namedObjectLinks,

  requests:
    1,

  pagination:
    false,

  programme_collection:
    false,

  normalization:
    false,

  automatic_approval:
    false,

  status
};

fs.mkdirSync(
  'scripts/data/v5-discovery',
  { recursive: true }
);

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
console.log(' V5.132 RESULT');
console.log('======================================');

console.log(`Requests:           1`);
console.log(`Table rows:         ${rows.length}`);
console.log(`Links:              ${links.length}`);
console.log(`Object links:       ${objectLinks.length}`);
console.log(`Named object links: ${namedObjectLinks.length}`);
console.log(`Status:             ${status}`);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 ONE PROVIDER SUBSEARCH GET ONLY');
console.log('🔒 KEY=2264 ONLY');
console.log('🔒 NO PROVIDER DETAIL REQUEST');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO OTHER PROGRAMME REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
