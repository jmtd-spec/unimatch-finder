import fs from 'node:fs';

const URL =
  'https://www.data.gv.at/datasets/ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1';

const OUTPUT =
  'scripts/data/v5-discovery/v573-austria-datagv-resource-discovery.json';

console.log('======================================');
console.log(' V5.73 AUSTRIA DATA.GV RESOURCE DISCOVERY');
console.log('======================================');

const r =
  await fetch(URL, {
    redirect: 'follow',
    headers: {
      'User-Agent': 'UniMatch-V5.73/1.0',
      Accept: 'text/html,*/*;q=0.5'
    }
  });

const html =
  await r.text();

console.log(`HTTP: ${r.status}`);
console.log(`Bytes: ${html.length}`);

if (!r.ok) {
  throw new Error(
    `data.gv.at HTTP ${r.status}`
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

const resources =
  links
    .filter(row =>
      /download|resource|ressource|csv|json|xml|xlsx|xls|ods|zip|studien|hochschul|dataset|daten/i
        .test(
          `${row.text} ${row.href}`
        )
    )
    .filter(row =>
      !/facebook|twitter|linkedin|youtube|instagram|google/i
        .test(row.href)
    );

console.log('');
console.log('=== RESOURCE CANDIDATES ===');

if (!resources.length) {
  console.log('NONE');
}

for (
  const row of resources.slice(0, 50)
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
 * Also inspect raw URLs embedded in page source.
 */
const rawUrls =
  [
    ...html.matchAll(
      /https?:\/\/[^\s"'<>\\]+/gi
    )
  ]
    .map(m =>
      m[0].replace(/[),.;]+$/, '')
    )
    .filter(url =>
      /\.(csv|json|xml|xlsx?|ods|zip)(?:$|[?#])/i
        .test(url)
    );

console.log('');
console.log('=== DIRECT MACHINE-READABLE URLS ===');

const uniqueRaw =
  [...new Set(rawUrls)];

if (!uniqueRaw.length) {
  console.log('NONE');
}

for (const url of uniqueRaw) {
  console.log(url);
}

const report = {
  version: 'V5.73',
  generated_at:
    new Date().toISOString(),

  countryCode: 'AT',
  country: 'Austria',

  source:
    'data.gv.at Studiengänge',

  source_url:
    URL,

  http_status:
    r.status,

  resource_candidates:
    resources,

  direct_machine_readable_urls:
    uniqueRaw,

  status:
    uniqueRaw.length
      ? 'DIRECT_RESOURCE_FOUND'
      : resources.length
        ? 'RESOURCE_CANDIDATES_FOUND'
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
console.log(' V5.73 RESULT');
console.log('======================================');

console.log(
  `Resource candidates: ${resources.length}`
);

console.log(
  `Direct files:        ${uniqueRaw.length}`
);

console.log(
  `Status:              ${report.status}`
);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 DISCOVERY ONLY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT FROZEN');
console.log('🔒 FR/SI/CH/NO DEFERRED');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
