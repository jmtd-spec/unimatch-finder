import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes';

const OUTPUT =
  'scripts/data/v5-discovery/v5124-lithuania-aikos-technical-map.json';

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
console.log(' V5.124 LITHUANIA AIKOS TECHNICAL MAP');
console.log('======================================');

const response =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.124/1.0',
      Accept:
        'text/html,application/xhtml+xml,*/*;q=0.5'
    }
  });

const html =
  await response.text();

console.log(`HTTP:  ${response.status}`);
console.log(`Final: ${response.url}`);
console.log(
  `Type:  ${response.headers.get('content-type') ?? '?'}`
);
console.log(
  `Bytes: ${Buffer.byteLength(html)}`
);

if (!response.ok) {
  throw new Error(
    `AIKOS HTTP ${response.status}`
  );
}

/*
 * FORMS
 */
const forms = [];

for (
  const match of html.matchAll(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/gi
  )
) {
  const attrs =
    match[1];

  const body =
    match[2];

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
      (
        attr(attrs, 'method') ||
        'GET'
      ).toUpperCase(),

    action:
      absolute(
        response.url,
        attr(attrs, 'action') ||
        response.url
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
 * SELECTS + OPTIONS
 */
const selects = [];

for (
  const match of html.matchAll(
    /<select\b([^>]*)>([\s\S]*?)<\/select>/gi
  )
) {
  const attrs =
    match[1];

  const options = [];

  for (
    const option of match[2].matchAll(
      /<option\b([^>]*)>([\s\S]*?)<\/option>/gi
    )
  ) {
    options.push({
      value:
        attr(
          option[1],
          'value'
        ),

      text:
        clean(
          option[2]
        ),

      selected:
        /\bselected\b/i.test(
          option[1]
        )
    });
  }

  selects.push({
    name:
      attr(
        attrs,
        'name'
      ),

    id:
      attr(
        attrs,
        'id'
      ),

    options
  });
}

console.log('');
console.log('=== SELECTS ===');

if (!selects.length) {
  console.log('NONE');
}

for (
  const select
  of selects
) {
  console.log('');
  console.log(
    `--- ${select.name || select.id || '(unnamed)'} ---`
  );

  console.log(
    `Options: ${select.options.length}`
  );

  for (
    const option
    of select.options.slice(0, 80)
  ) {
    console.log(
      `${JSON.stringify(option.value)} | ${option.text}`
    );
  }

  if (
    select.options.length > 80
  ) {
    console.log(
      `... ${select.options.length - 80} more`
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
      match =>
        absolute(
          response.url,
          match[1]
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
 * XLSX / EXCEL SIGNALS
 */
const xlsxSignals = [];

for (
  const match of html.matchAll(
    /[^"'<>]{0,300}(?:xlsx|excel|export)[^"'<>]{0,500}/gi
  )
) {
  const value =
    clean(
      match[0]
    );

  if (value) {
    xlsxSignals.push(
      value
    );
  }
}

const uniqueXlsxSignals =
  [...new Set(xlsxSignals)];

console.log('');
console.log('=== XLSX / EXPORT SIGNALS ===');

if (!uniqueXlsxSignals.length) {
  console.log('NONE');
}

for (
  const signal
  of uniqueXlsxSignals.slice(0, 80)
) {
  console.log(signal);
}

/*
 * TECHNICAL / AJAX / SHAREPOINT SIGNALS
 */
const technicalSignals =
  new Set();

const patterns = [
  /\$\.ajax\s*\([^;]{0,1800}/gi,
  /\$\.get\s*\([^;]{0,1200}/gi,
  /\$\.post\s*\([^;]{0,1200}/gi,
  /fetch\s*\([^;]{0,1200}/gi,
  /XMLHttpRequest[^;]{0,1200}/gi,

  /\/[^"' <>()]*(?:api|ajax|export|excel|xlsx|search|study|programme|program)[^"' <>()]*/gi,

  /https?:\/\/[^"' <>()]+/gi,

  /_api\/[^"' <>()]+/gi,

  /SharePoint[^"'<>]{0,500}/gi
];

for (
  const pattern
  of patterns
) {
  for (
    const match
    of html.matchAll(pattern)
  ) {
    const value =
      clean(
        match[0]
      ).slice(0, 2000);

    if (value) {
      technicalSignals.add(
        value
      );
    }
  }
}

console.log('');
console.log('=== TECHNICAL SIGNALS ===');

if (!technicalSignals.size) {
  console.log('NONE');
}

for (
  const signal
  of [...technicalSignals].slice(0, 120)
) {
  console.log(signal);
}

/*
 * LINKS potentially related to export/search/programmes.
 */
const links = [];

for (
  const match of html.matchAll(
    /<a\b([^>]*)>([\s\S]*?)<\/a>/gi
  )
) {
  const href =
    attr(
      match[1],
      'href'
    );

  const url =
    absolute(
      response.url,
      href
    );

  if (!url) {
    continue;
  }

  const text =
    clean(
      match[2]
    );

  if (
    /xlsx|excel|export|study|programme|program|search/i
      .test(
        `${text} ${url}`
      )
  ) {
    links.push({
      text,
      url
    });
  }
}

console.log('');
console.log('=== RELEVANT LINKS ===');
console.log(
  `Count: ${links.length}`
);

for (
  const link
  of links.slice(0, 100)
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
 * PAGINATION SIGNALS
 */
const paginationSignals =
  new Set();

const paginationPatterns = [
  /\bpage(?:Number|Size|Index)?\b[^"'<>]{0,250}/gi,
  /\bcurrentPage\b[^"'<>]{0,250}/gi,
  /\btotal(?:Count|Pages|Records)?\b[^"'<>]{0,250}/gi,
  /pagination[^"'<>]{0,500}/gi,
  /paginate[^"'<>]{0,500}/gi
];

for (
  const pattern
  of paginationPatterns
) {
  for (
    const match
    of html.matchAll(pattern)
  ) {
    paginationSignals.add(
      clean(
        match[0]
      ).slice(0, 1000)
    );
  }
}

console.log('');
console.log('=== PAGINATION SIGNALS ===');

if (!paginationSignals.size) {
  console.log('NONE');
}

for (
  const signal
  of [...paginationSignals].slice(0, 100)
) {
  console.log(signal);
}

/*
 * TOTAL COUNT SIGNALS
 */
const totalCandidates =
  [];

const totalPatterns = [
  /(?:total|records|results|found|programmes|programs)[^0-9]{0,50}([0-9][0-9\s,.]{2,})/gi,

  /([0-9][0-9\s,.]{2,})[^A-Za-z]{0,20}(?:programmes|programs|results|records)/gi
];

for (
  const pattern
  of totalPatterns
) {
  for (
    const match
    of html.matchAll(pattern)
  ) {
    totalCandidates.push({
      raw:
        clean(
          match[0]
        ),

      number:
        clean(
          match[1]
        )
    });
  }
}

console.log('');
console.log('=== TOTAL COUNT CANDIDATES ===');

if (!totalCandidates.length) {
  console.log('NONE');
}

for (
  const item
  of totalCandidates.slice(0, 50)
) {
  console.log(
    `${item.number} | ${item.raw}`
  );
}

/*
 * Page text snippets around XLSX.
 */
const xlsxContexts =
  [];

const lower =
  html.toLowerCase();

let position =
  0;

while (true) {
  const index =
    lower.indexOf(
      'xlsx',
      position
    );

  if (index < 0) {
    break;
  }

  xlsxContexts.push(
    clean(
      html.slice(
        Math.max(
          0,
          index - 1500
        ),

        Math.min(
          html.length,
          index + 2500
        )
      )
    )
  );

  position =
    index + 4;

  if (
    xlsxContexts.length >= 20
  ) {
    break;
  }
}

console.log('');
console.log('=== XLSX CONTEXT ===');

if (!xlsxContexts.length) {
  console.log('NONE');
}

for (
  const context
  of xlsxContexts.slice(0, 10)
) {
  console.log('');
  console.log(
    context.slice(0, 5000)
  );
}

const report = {
  version:
    'V5.124',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS — Study Programmes',

  source_url:
    PAGE,

  http_status:
    response.status,

  final_url:
    response.url,

  content_type:
    response.headers.get(
      'content-type'
    ),

  bytes:
    Buffer.byteLength(
      html
    ),

  forms,

  selects,

  scripts,

  xlsx_signals:
    uniqueXlsxSignals,

  technical_signals:
    [...technicalSignals],

  relevant_links:
    links,

  pagination_signals:
    [...paginationSignals],

  total_count_candidates:
    totalCandidates,

  xlsx_contexts:
    xlsxContexts,

  xlsx_downloaded:
    false,

  pagination_followed:
    false,

  programme_collection:
    false,

  automatic_approval:
    false,

  status:
    uniqueXlsxSignals.length
      ? 'XLSX_SIGNAL_FOUND'
      : technicalSignals.size
        ? 'TECHNICAL_SIGNALS_FOUND'
        : 'DEEPER_DISCOVERY_REQUIRED'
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
console.log(' V5.124 RESULT');
console.log('======================================');

console.log(
  `Forms:              ${forms.length}`
);

console.log(
  `Selects:            ${selects.length}`
);

console.log(
  `Scripts:            ${scripts.length}`
);

console.log(
  `XLSX signals:       ${uniqueXlsxSignals.length}`
);

console.log(
  `Technical signals:  ${technicalSignals.size}`
);

console.log(
  `Pagination signals: ${paginationSignals.size}`
);

console.log(
  `Total candidates:   ${totalCandidates.length}`
);

console.log(
  `Status:             ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE OFFICIAL PAGE REQUEST');
console.log('🔒 DISCOVERY ONLY');
console.log('🔒 NO XLSX DOWNLOAD');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
