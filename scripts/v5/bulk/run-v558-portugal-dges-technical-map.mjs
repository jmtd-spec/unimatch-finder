/**
 * UniMatch V5.58
 * PORTUGAL — DGES TECHNICAL MAP
 *
 * PURPOSE
 * -------
 * Inspect ONE official DGES national course-search page and identify:
 * - forms
 * - form actions/methods
 * - query parameters
 * - scripts
 * - AJAX/API/download candidates
 * - course-detail link patterns
 *
 * SAFETY
 * ------
 * ONE GET request only.
 * NO recursive crawl.
 * NO programme collection.
 * NO automatic approval.
 * NO Supabase / App.tsx / Matching.
 */

import fs from 'node:fs';

const URL =
  'https://www.dges.gov.pt/pt/pesquisa_cursos_instituicoes';

const OUTPUT =
  'scripts/data/v5-discovery/v558-portugal-dges-technical-map.json';

const USER_AGENT =
  'UniMatch-V5.58-DGES-technical-map/1.0';

function decodeHtml(value = '') {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#039;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>');
}

function absoluteUrl(value) {
  try {
    return new URL(
      decodeHtml(value),
      URL
    ).href;
  } catch {
    return null;
  }
}

function unique(values) {
  return [
    ...new Set(
      values.filter(Boolean)
    ),
  ];
}

console.log('');
console.log('======================================');
console.log(' V5.58 PORTUGAL DGES TECHNICAL MAP');
console.log('======================================');
console.log(`URL: ${URL}`);
console.log('');

const response =
  await fetch(URL, {
    redirect: 'follow',
    headers: {
      'User-Agent': USER_AGENT,
      Accept:
        'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
    },
  });

const contentType =
  response.headers.get('content-type') ?? '';

const html =
  await response.text();

console.log(`HTTP: ${response.status}`);
console.log(`Type: ${contentType}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!response.ok) {
  throw new Error(
    `DGES HTTP ${response.status}`
  );
}

/*
 * Forms
 */

const forms = [];

for (
  const match of
  html.matchAll(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/gi
  )
) {
  const attrs =
    match[1] ?? '';

  const body =
    match[2] ?? '';

  const action =
    attrs.match(
      /\baction=["']([^"']*)["']/i
    )?.[1] ?? '';

  const method =
    attrs.match(
      /\bmethod=["']([^"']*)["']/i
    )?.[1] ?? 'GET';

  const id =
    attrs.match(
      /\bid=["']([^"']*)["']/i
    )?.[1] ?? null;

  const fields = [];

  for (
    const field of
    body.matchAll(
      /<(input|select|textarea)\b([^>]*)>/gi
    )
  ) {
    const tag =
      field[1].toLowerCase();

    const fieldAttrs =
      field[2] ?? '';

    const name =
      fieldAttrs.match(
        /\bname=["']([^"']+)["']/i
      )?.[1];

    const type =
      fieldAttrs.match(
        /\btype=["']([^"']+)["']/i
      )?.[1] ?? tag;

    if (name) {
      fields.push({
        tag,
        name,
        type,
      });
    }
  }

  forms.push({
    id,
    method:
      method.toUpperCase(),

    action:
      absoluteUrl(action || URL),

    fields,
  });
}

/*
 * Links
 */

const links = [];

for (
  const match of
  html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const href =
    absoluteUrl(match[1]);

  if (!href) {
    continue;
  }

  const text =
    decodeHtml(
      (match[2] ?? '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    );

  links.push({
    href,
    text,
  });
}

/*
 * Scripts
 */

const scripts =
  unique(
    [
      ...html.matchAll(
        /<script\b[^>]*src=["']([^"']+)["']/gi
      ),
    ]
      .map(match =>
        absoluteUrl(match[1])
      )
  );

/*
 * Candidate technical endpoints.
 */

const endpointPattern =
  /api|ajax|json|xml|csv|xlsx|download|export|simges|curso|cursos|institui|search|pesquisa/i;

const falsePositivePattern =
  /google|facebook|twitter|linkedin|youtube|instagram|analytics|matomo|recaptcha|fonts|doubleclick/i;

const candidates =
  unique(
    [
      ...links
        .map(row => row.href),

      ...scripts,

      ...forms
        .map(row => row.action),
    ]
  )
    .filter(url =>
      endpointPattern.test(url)
    )
    .filter(url =>
      !falsePositivePattern.test(url)
    )
    .slice(0, 100);

/*
 * Query parameter names seen in links.
 */

const queryParameters =
  new Set();

for (const row of links) {
  try {
    const parsed =
      new URL(row.href);

    for (
      const key of
      parsed.searchParams.keys()
    ) {
      queryParameters.add(key);
    }
  } catch {
    // Ignore malformed URLs.
  }
}

/*
 * Course/detail-like links.
 */

const courseLinks =
  links
    .filter(row =>
      /curso|course|ciclo|licenci|mestrado|doutor/i
        .test(
          `${row.href} ${row.text}`
        )
    )
    .slice(0, 50);

/*
 * Search/result signals in HTML.
 */

const signals = {
  cursos:
    /cursos/i.test(html),

  instituicoes:
    /institui[cç][oõ]es/i.test(html),

  ects:
    /\bECTS\b/i.test(html),

  resultados:
    /resultados da pesquisa/i.test(html),

  active_status:
    /\bAtivo\b/i.test(html),

  registration:
    /\bRegisto\b/i.test(html),

  ajax:
    /\bajax\b/i.test(html),

  json:
    /\bjson\b/i.test(html),

  simges:
    /\bSIMGES\b/i.test(html),
};

const report = {
  version:
    'V5.58',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'PT',

  country:
    'Portugal',

  source_name:
    'DGES — Pesquisa de Cursos e Instituições',

  source_url:
    URL,

  request_policy: {
    requests: 1,
    recursive_crawl: false,
    programme_collection: false,
    automatic_approval: false,
  },

  http: {
    status:
      response.status,

    final_url:
      response.url,

    content_type:
      contentType,

    bytes:
      Buffer.byteLength(html),
  },

  forms,

  scripts,

  query_parameters:
    [...queryParameters].sort(),

  technical_candidates:
    candidates,

  course_link_sample:
    courseLinks,

  signals,

  status:
    candidates.length
      ? 'TECHNICAL_CANDIDATES_FOUND'
      : 'DGES_HTML_SEARCH_CONFIRMED_ENDPOINT_UNRESOLVED',
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  )
);

console.log('');
console.log('=== FORMS ===');

if (!forms.length) {
  console.log('NONE');
}

for (
  const [index, form] of
  forms.entries()
) {
  console.log('');
  console.log(
    `Form ${index + 1}`
  );

  console.log(
    `  Method: ${form.method}`
  );

  console.log(
    `  Action: ${form.action}`
  );

  console.log(
    `  Fields: ${
      form.fields
        .map(row => row.name)
        .join(', ') || 'NONE'
    }`
  );
}

console.log('');
console.log('=== QUERY PARAMETERS ===');

if (!queryParameters.size) {
  console.log('NONE');
} else {
  for (
    const name of
    [...queryParameters].sort()
  ) {
    console.log(`• ${name}`);
  }
}

console.log('');
console.log('=== TECHNICAL CANDIDATES ===');

if (!candidates.length) {
  console.log('NONE');
} else {
  candidates
    .slice(0, 30)
    .forEach(url =>
      console.log(`• ${url}`)
    );
}

console.log('');
console.log('=== COURSE LINK SAMPLE ===');

if (!courseLinks.length) {
  console.log('NONE');
} else {
  for (
    const row of
    courseLinks.slice(0, 20)
  ) {
    console.log(
      `• ${row.text || '(no text)'}`
    );

    console.log(
      `  ${row.href}`
    );
  }
}

console.log('');
console.log('=== SIGNALS ===');

for (
  const [key, value] of
  Object.entries(signals)
) {
  console.log(
    `${key}: ${value}`
  );
}

console.log('');
console.log('======================================');
console.log(' V5.58 RESULT');
console.log('======================================');

console.log(
  `Forms:                ${forms.length}`
);

console.log(
  `Scripts:              ${scripts.length}`
);

console.log(
  `Query parameters:     ${queryParameters.size}`
);

console.log(
  `Technical candidates: ${candidates.length}`
);

console.log(
  `Course links sampled: ${courseLinks.length}`
);

console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 ONE DGES REQUEST ONLY');
console.log('🔒 NO RECURSIVE CRAWL');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL FROZEN');
console.log('🔒 FR/SI/CH DEFERRED');
console.log('🔒 DE BLOCKED');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
