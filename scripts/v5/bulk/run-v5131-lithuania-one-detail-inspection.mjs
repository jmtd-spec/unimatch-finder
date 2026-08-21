import fs from 'node:fs';

const DETAIL =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/_layouts/15/Asw.Aikos.RegisterSearch/ObjectFormResult.aspx?o=PROG&f=ProgEn&key=2264&pt=of';

const OUTPUT =
  'scripts/data/v5-discovery/v5131-lithuania-one-detail-inspection.json';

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
console.log(' V5.131 LITHUANIA ONE DETAIL PAGE');
console.log('======================================');

console.log(`URL: ${DETAIL}`);

const r =
  await fetch(DETAIL, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.131/1.0',
      Accept:
        'text/html,application/xhtml+xml',
      Referer:
        'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx'
    }
  });

const html =
  await r.text();

console.log('');
console.log('=== RESPONSE ===');
console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(
  `Type:  ${r.headers.get('content-type') ?? '?'}`
);
console.log(
  `Bytes: ${Buffer.byteLength(html)}`
);

if (!r.ok) {
  throw new Error(
    `AIKOS detail HTTP ${r.status}`
  );
}

/*
 * Page title / headings.
 */
const headings = [];

for (
  const m of html.matchAll(
    /<(h1|h2|h3|h4|h5|legend)\b[^>]*>([\s\S]*?)<\/\1>/gi
  )
) {
  const text =
    clean(m[2]);

  if (text) {
    headings.push(text);
  }
}

console.log('');
console.log('=== HEADINGS ===');

for (
  const h
  of [...new Set(headings)]
) {
  console.log(h);
}

/*
 * Generic table rows:
 *
 * LABEL | VALUE
 *
 * AIKOS detail pages often render fields in table structures.
 */
const tablePairs = [];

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
      .map(
        x => clean(x[1])
      )
      .filter(Boolean);

  if (
    cells.length >= 2
  ) {
    tablePairs.push({
      label:
        cells[0],

      value:
        cells
          .slice(1)
          .join(' | ')
    });
  }
}

console.log('');
console.log('=== TABLE FIELD PAIRS ===');
console.log(
  `Count: ${tablePairs.length}`
);

for (
  const row
  of tablePairs.slice(0, 150)
) {
  console.log(
    `${row.label} => ${row.value}`
  );
}

/*
 * Definition lists, if present.
 */
const definitionPairs = [];

for (
  const m of html.matchAll(
    /<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi
  )
) {
  definitionPairs.push({
    label:
      clean(m[1]),

    value:
      clean(m[2])
  });
}

console.log('');
console.log('=== DEFINITION FIELD PAIRS ===');

if (!definitionPairs.length) {
  console.log('NONE');
}

for (
  const row
  of definitionPairs
) {
  console.log(
    `${row.label} => ${row.value}`
  );
}

/*
 * Search explicit contexts around likely useful terms.
 */
const keywords = [
  'institution',
  'provider',
  'university',
  'college',

  'study programme',
  'national code',

  'level',
  'cycle',
  'degree',
  'qualification',

  'credit',
  'ECTS',

  'language',

  'duration',

  'form of study',
  'study form',

  'location',
  'municipality',

  'accredit',
  'registration',

  'valid',
  'status'
];

const keywordContexts = {};

console.log('');
console.log('=== KEYWORD CONTEXTS ===');

const lower =
  html.toLowerCase();

for (
  const keyword
  of keywords
) {
  const contexts = [];

  let pos = 0;

  while (true) {
    const idx =
      lower.indexOf(
        keyword.toLowerCase(),
        pos
      );

    if (idx < 0) {
      break;
    }

    contexts.push(
      clean(
        html.slice(
          Math.max(
            0,
            idx - 500
          ),
          Math.min(
            html.length,
            idx + 1200
          )
        )
      )
    );

    pos =
      idx + keyword.length;

    if (
      contexts.length >= 8
    ) {
      break;
    }
  }

  if (
    contexts.length
  ) {
    keywordContexts[keyword] =
      contexts;

    console.log('');
    console.log(
      `--- ${keyword} | hits=${contexts.length} ---`
    );

    for (
      const context
      of contexts.slice(0, 4)
    ) {
      console.log('');
      console.log(
        context.slice(0, 2500)
      );
    }
  }
}

/*
 * Links that may identify institution/provider.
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

  const text =
    clean(m[2]);

  if (
    url &&
    (
      /provider|institution|school|university|college|istaig|svietimo/i.test(
        `${text} ${url}`
      )
    )
  ) {
    links.push({
      text,
      url
    });
  }
}

console.log('');
console.log('=== PROVIDER-LIKE LINKS ===');
console.log(
  `Count: ${links.length}`
);

for (
  const link
  of links.slice(0, 50)
) {
  console.log('');
  console.log(
    `• ${link.text || '(no text)'}`
  );
  console.log(
    `  ${link.url}`
  );
}

/*
 * Plain page text preview.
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
console.log('=== PAGE TEXT PREVIEW ===');

console.log(
  pageText.slice(0, 12000)
);

/*
 * Simple evidence booleans.
 */
const evidence = {
  institution:
    /institution|university|college|provider/i
      .test(pageText),

  level:
    /\blevel\b|\bcycle\b/i
      .test(pageText),

  qualification:
    /qualification|degree/i
      .test(pageText),

  ects:
    /\bECTS\b|\bcredits?\b/i
      .test(pageText),

  language:
    /\blanguage\b/i
      .test(pageText),

  duration:
    /\bduration\b/i
      .test(pageText),

  accreditation:
    /accredit|registration/i
      .test(pageText)
};

console.log('');
console.log('=== FIELD EVIDENCE ===');

for (
  const [field, found]
  of Object.entries(evidence)
) {
  console.log(
    `${field.padEnd(16)} ${found}`
  );
}

const usefulFields =
  Object.values(evidence)
    .filter(Boolean)
    .length;

const report = {
  version:
    'V5.131',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS programme detail',

  key:
    2264,

  detail_url:
    DETAIL,

  http_status:
    r.status,

  final_url:
    r.url,

  bytes:
    Buffer.byteLength(html),

  headings:
    [...new Set(headings)],

  table_field_pairs:
    tablePairs,

  definition_field_pairs:
    definitionPairs,

  keyword_contexts:
    keywordContexts,

  provider_like_links:
    links,

  field_evidence:
    evidence,

  detail_requests:
    1,

  other_detail_requests:
    0,

  pagination:
    false,

  programme_collection:
    false,

  normalization:
    false,

  automatic_approval:
    false,

  status:
    evidence.institution
      ? 'DETAIL_PROVIDER_SIGNAL_FOUND'
      : usefulFields >= 3
        ? 'DETAIL_METADATA_FOUND_PROVIDER_NEEDS_REVIEW'
        : 'DETAIL_PAGE_NEEDS_REVIEW'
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
console.log(' V5.131 RESULT');
console.log('======================================');

console.log(
  `Detail requests: 1`
);

console.log(
  `Table pairs:     ${tablePairs.length}`
);

console.log(
  `Provider links:  ${links.length}`
);

console.log(
  `Useful signals:  ${usefulFields}`
);

console.log(
  `Status:          ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE DETAIL REQUEST ONLY');
console.log('🔒 KEY=2264 ONLY');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO OTHER DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
