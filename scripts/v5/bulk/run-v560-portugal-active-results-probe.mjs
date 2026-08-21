/**
 * UniMatch V5.60
 * PORTUGAL — ACTIVE COURSES RESULT PROBE
 *
 * PURPOSE
 * -------
 * Submit one bounded DGES GET search:
 *
 *   Estado do curso = Cursos ativos
 *
 * Then inspect:
 * - result count text
 * - pagination
 * - course links
 * - institution links
 * - result row structure
 *
 * NO recursive crawl.
 * NO catalogue collection.
 * NO automatic approval.
 */

import fs from 'node:fs';

const BASE =
  'https://www.dges.gov.pt/pt/pesquisa_cursos_instituicoes';

const OUTPUT =
  'scripts/data/v5-discovery/v560-portugal-active-results-probe.json';

const url =
  new URL(BASE);

url.searchParams.append(
  'filter_5[]',
  '1'
);

const response =
  await fetch(
    url.href,
    {
      redirect: 'follow',

      headers: {
        'User-Agent':
          'UniMatch-V5.60-DGES-active-probe/1.0',

        Accept:
          'text/html,*/*;q=0.5',
      },
    }
  );

if (!response.ok) {
  throw new Error(
    `DGES HTTP ${response.status}`
  );
}

const html =
  await response.text();

function clean(value = '') {
  return String(value ?? '')
    .replace(/&nbsp;/gi, ' ')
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
      String(value ?? '')
        .replace(/&amp;/gi, '&'),
      response.url
    ).href;
  } catch {
    return null;
  }
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.60 PORTUGAL ACTIVE RESULTS PROBE'
);
console.log(
  '======================================'
);

console.log(
  `URL:  ${url.href}`
);

console.log(
  `HTTP: ${response.status}`
);

console.log(
  `Bytes: ${Buffer.byteLength(html)}`
);

/*
 * Extract all links.
 */
const links = [];

for (
  const match of html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const href =
    abs(match[1]);

  if (!href) continue;

  links.push({
    href,
    text:
      clean(match[2]),
  });
}

/*
 * Course-like links.
 */
const courseLinks =
  links
    .filter(row =>
      /curso|cursos|course/i
        .test(
          `${row.href} ${row.text}`
        )
    )
    .filter(row =>
      !/pesquisa_cursos_instituicoes/i
        .test(row.href)
    );

/*
 * Institution-like links.
 */
const institutionLinks =
  links
    .filter(row =>
      /institui|estabelecimento|escola|universidade|instituto/i
        .test(
          `${row.href} ${row.text}`
        )
    );

/*
 * Pagination candidates.
 */
const pagination =
  links
    .filter(row =>
      /page=|pagina=|página|próxima|seguinte|next/i
        .test(
          `${row.href} ${row.text}`
        )
    );

/*
 * Extract possible result-count phrases.
 */
const textOnly =
  clean(html);

const countMatches =
  [
    ...textOnly.matchAll(
      /.{0,80}(?:resultado|resultados|curso|cursos).{0,80}/gi
    ),
  ]
    .map(row =>
      clean(row[0])
    )
    .filter(row =>
      /\d/.test(row)
    )
    .slice(0, 30);

/*
 * Capture tables for structural inspection.
 */
const tables = [];

for (
  const match of html.matchAll(
    /<table\b[^>]*>([\s\S]*?)<\/table>/gi
  )
) {
  const tableHtml =
    match[1];

  const rows = [];

  for (
    const rowMatch of tableHtml.matchAll(
      /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
    )
  ) {
    const cells =
      [
        ...rowMatch[1].matchAll(
          /<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi
        ),
      ]
        .map(cell =>
          clean(cell[1])
        );

    if (cells.length) {
      rows.push(cells);
    }
  }

  if (rows.length) {
    tables.push(rows);
  }
}

console.log('');
console.log(
  '=== COUNT SIGNALS ==='
);

if (!countMatches.length) {
  console.log('NONE');
}

for (
  const row of countMatches
) {
  console.log(`• ${row}`);
}

console.log('');
console.log(
  '=== COURSE LINKS ==='
);

console.log(
  `Count: ${courseLinks.length}`
);

for (
  const row of courseLinks.slice(
    0,
    30
  )
) {
  console.log(
    `• ${row.text || '(no text)'}`
  );

  console.log(
    `  ${row.href}`
  );
}

console.log('');
console.log(
  '=== INSTITUTION LINKS ==='
);

console.log(
  `Count: ${institutionLinks.length}`
);

for (
  const row of institutionLinks.slice(
    0,
    20
  )
) {
  console.log(
    `• ${row.text || '(no text)'}`
  );

  console.log(
    `  ${row.href}`
  );
}

console.log('');
console.log(
  '=== PAGINATION ==='
);

console.log(
  `Count: ${pagination.length}`
);

for (
  const row of pagination.slice(
    0,
    20
  )
) {
  console.log(
    `• ${row.text || '(no text)'}`
  );

  console.log(
    `  ${row.href}`
  );
}

console.log('');
console.log(
  '=== TABLE SAMPLE ==='
);

console.log(
  `Tables: ${tables.length}`
);

for (
  let i = 0;
  i < Math.min(
    3,
    tables.length
  );
  i++
) {
  console.log('');
  console.log(
    `Table ${i + 1}`
  );

  for (
    const row of tables[i].slice(
      0,
      10
    )
  ) {
    console.log(
      JSON.stringify(row)
    );
  }
}

const report = {
  version:
    'V5.60',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'PT',

  country:
    'Portugal',

  query:
    url.href,

  filters: {
    course_status:
      'ACTIVE',

    filter_5:
      '1',
  },

  http_status:
    response.status,

  bytes:
    Buffer.byteLength(html),

  count_signals:
    countMatches,

  course_links:
    courseLinks.slice(
      0,
      100
    ),

  institution_links:
    institutionLinks.slice(
      0,
      100
    ),

  pagination:
    pagination.slice(
      0,
      100
    ),

  table_samples:
    tables.slice(
      0,
      5
    ),

  status:
    courseLinks.length ||
    tables.length
      ? 'ACTIVE_RESULT_STRUCTURE_FOUND'
      : 'ACTIVE_RESULTS_STRUCTURE_UNRESOLVED',

  programme_collection:
    false,

  automatic_approval:
    false,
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
  '======================================'
);
console.log(
  ' V5.60 RESULT'
);
console.log(
  '======================================'
);

console.log(
  `Course links: ${courseLinks.length}`
);

console.log(
  `Tables:       ${tables.length}`
);

console.log(
  `Pagination:   ${pagination.length}`
);

console.log(
  `Status:       ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 ONE BOUNDED SEARCH REQUEST'
);
console.log(
  '🔒 ACTIVE COURSES ONLY'
);
console.log(
  '🔒 NO RECURSIVE CRAWL'
);
console.log(
  '🔒 NO CATALOGUE COLLECTION'
);
console.log(
  '🔒 NO AUTOMATIC APPROVAL'
);
console.log(
  '🔒 PL/IT/NL FROZEN'
);
console.log(
  '🔒 FR/SI/CH DEFERRED'
);
console.log(
  '🔒 DE BLOCKED'
);
console.log(
  '🔒 Supabase untouched'
);
console.log(
  '🔒 App.tsx untouched'
);
console.log(
  '🔒 Matching untouched'
);
