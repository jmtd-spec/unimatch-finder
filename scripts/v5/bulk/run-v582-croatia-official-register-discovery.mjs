/**
 * UniMatch V5.82
 * CROATIA — OFFICIAL STUDY PROGRAMME REGISTER DISCOVERY
 *
 * PURPOSE
 * -------
 * Discover the current technical endpoint behind Croatia's
 * official Register of Study Programmes (Upisnik studijskih programa).
 *
 * SAFETY
 * ------
 * - bounded discovery only
 * - no programme collection
 * - no recursive crawl
 * - no automatic approval
 * - frozen countries untouched
 */

import fs from 'node:fs';

const SOURCES = [
  {
    label: 'AZVO official programme register information',
    url: 'https://www.azvo.hr/en/evaluation/higher-education/mozvag-information-system/'
  },
  {
    label: 'AZVO Croatian notice about current official register',
    url: 'https://www.azvo.hr/2025/02/11/obavijest-korisnicima/'
  }
];

const OUTPUT =
  'scripts/data/v5-discovery/v582-croatia-official-register-discovery.json';

const UA =
  'UniMatch-V5.82-Croatia-register-discovery/1.0';

function clean(value = '') {
  return String(value ?? '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function absolute(value, base) {
  try {
    return new URL(
      String(value ?? '').replace(/&amp;/gi, '&'),
      base
    ).href;
  } catch {
    return null;
  }
}

async function get(url) {
  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () => controller.abort(),
      20000
    );

  try {
    const r =
      await fetch(url, {
        redirect: 'follow',

        headers: {
          'User-Agent':
            UA,

          Accept:
            'text/html,application/json,*/*;q=0.5'
        },

        signal:
          controller.signal
      });

    return {
      status:
        r.status,

      finalUrl:
        r.url,

      contentType:
        r.headers.get('content-type') ?? '',

      body:
        await r.text()
    };

  } finally {
    clearTimeout(timer);
  }
}

console.log('');
console.log('======================================');
console.log(' V5.82 CROATIA REGISTER DISCOVERY');
console.log('======================================');

const results = [];

for (const source of SOURCES) {
  console.log('');
  console.log(`Source: ${source.label}`);
  console.log(`URL:    ${source.url}`);

  const response =
    await get(source.url);

  console.log(
    `HTTP: ${response.status}`
  );

  console.log(
    `Type: ${response.contentType || '?'}`
  );

  const links = [];

  for (
    const m of response.body.matchAll(
      /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
    )
  ) {
    const href =
      absolute(
        m[1],
        response.finalUrl
      );

    if (!href) continue;

    const text =
      clean(m[2]);

    if (
      /upisnik|studij|study.?program|programme|programa|register|registar|evidenc/i
        .test(`${text} ${href}`)
    ) {
      links.push({
        text,
        href
      });
    }
  }

  console.log('');
  console.log('=== REGISTER LINKS ===');

  if (!links.length) {
    console.log('NONE');
  }

  for (const row of links.slice(0, 30)) {
    console.log('');
    console.log(
      `• ${row.text || '(no text)'}`
    );
    console.log(
      `  ${row.href}`
    );
  }

  results.push({
    source,
    http_status:
      response.status,

    final_url:
      response.finalUrl,

    content_type:
      response.contentType,

    register_links:
      links
  });
}

/*
 * Pick register-looking URLs only.
 */
const candidates =
  [
    ...new Map(
      results
        .flatMap(x =>
          x.register_links
        )
        .map(row => [
          row.href,
          row
        ])
    ).values()
  ]
    .filter(row =>
      /upisnik|studij|program|register/i
        .test(`${row.text} ${row.href}`)
    );

console.log('');
console.log('======================================');
console.log(' V5.82 RESULT');
console.log('======================================');

console.log(
  `Register candidates: ${candidates.length}`
);

for (const row of candidates) {
  console.log('');
  console.log(
    `${row.text || '(no text)'}`
  );
  console.log(
    row.href
  );
}

const report = {
  version:
    'V5.82',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'HR',

  country:
    'Croatia',

  sources:
    results,

  register_candidates:
    candidates,

  status:
    candidates.length
      ? 'OFFICIAL_REGISTER_CANDIDATES_FOUND'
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
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 DISCOVERY ONLY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 RO DEFERRED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
