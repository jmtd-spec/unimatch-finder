import fs from 'node:fs';
import path from 'node:path';

const STATE =
  'scripts/data/v5-compliance/v565-portugal-approved-source.json';

const OUTPUT =
  'scripts/data/v5-raw/portugal/dges-active-courses.json';

const PAGE =
  'https://www.dges.gov.pt/pt/pesquisa_cursos_instituicoes';

const state =
  JSON.parse(
    fs.readFileSync(
      STATE,
      'utf8'
    )
  );

if (
  state.countryCode !== 'PT' ||
  state.human_approved !== true ||
  state.collection_enabled !== true
) {
  throw new Error(
    'Portugal DGES source is not approved for collection'
  );
}

const UA =
  'UniMatch-V5.66-Portugal-DGES-collector/1.0';

function clean(value = '') {
  return String(value ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#0?39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function sleep(ms) {
  return new Promise(
    resolve =>
      setTimeout(resolve, ms)
  );
}

function getSearchForm(html) {
  const forms =
    [...html.matchAll(
      /<form\b([^>]*)>([\s\S]*?)<\/form>/gi
    )];

  return forms.find(
    m =>
      /name=["']filter_1["']/i.test(
        m[2]
      )
  );
}

function buildActiveSearch(
  html,
  baseUrl
) {
  const target =
    getSearchForm(html);

  if (!target) {
    throw new Error(
      'DGES course-search form not found'
    );
  }

  const attrs =
    target[1];

  const body =
    target[2];

  const actionRaw =
    attrs.match(
      /\baction=["']([^"']*)["']/i
    )?.[1] || baseUrl;

  const action =
    new URL(
      actionRaw,
      baseUrl
    );

  const params =
    new URLSearchParams();

  for (
    const m of body.matchAll(
      /<input\b([^>]*)>/gi
    )
  ) {
    const a =
      m[1];

    const name =
      a.match(
        /\bname=["']([^"']+)["']/i
      )?.[1];

    const type =
      a.match(
        /\btype=["']([^"']+)["']/i
      )?.[1]?.toLowerCase();

    const value =
      a.match(
        /\bvalue=["']([^"']*)["']/i
      )?.[1] || '';

    if (
      name &&
      type === 'hidden'
    ) {
      params.append(
        name,
        value
      );
    }
  }

  params.set(
    'filter_0',
    'true'
  );

  params.delete(
    'filter_10'
  );

  params.delete(
    'filter_1'
  );

  params.delete(
    'filter_5[]'
  );

  params.append(
    'filter_5[]',
    '1'
  );

  action.search =
    params.toString();

  return action.href;
}

function extractCourseRows(html, baseUrl) {
  const rows = [];

  for (
    const match of html.matchAll(
      /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
    )
  ) {
    const rowHtml =
      match[1];

    const courseLink =
      rowHtml.match(
        /<a\b[^>]*href=["']([^"']*\/cursos\/(\d+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i
      );

    if (!courseLink) {
      continue;
    }

    const cells =
      [...rowHtml.matchAll(
        /<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi
      )]
        .map(
          cell =>
            clean(cell[1])
        )
        .filter(Boolean);

    let url;

    try {
      url =
        new URL(
          courseLink[1],
          baseUrl
        ).href;
    } catch {
      continue;
    }

    rows.push({
      id:
        courseLink[2],

      registration_code:
        clean(courseLink[3]),

      url,

      cells,
    });
  }

  return rows;
}

async function fetchText(url) {
  const response =
    await fetch(
      url,
      {
        redirect: 'follow',

        headers: {
          'User-Agent':
            UA,

          Accept:
            'text/html,*/*;q=0.5',
        },
      }
    );

  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} for ${url}`
    );
  }

  return {
    html:
      await response.text(),

    final_url:
      response.url,
  };
}

function extractDetail(
  html,
  source
) {
  const text =
    clean(html);

  const titleMatch =
    text.match(
      /([^\n]{0,250}?)\s+-\s+(Licenciatura|Mestrado|Doutoramento|Mestrado Integrado|Curso técnico superior profissional)[^]*?/i
    );

  const ectsMatch =
    text.match(
      /\b(\d{2,3})\s+ECTS\b/i
    );

  const institutionMatch =
    text.match(
      /Ministrado por\s+(.+?)\s+Denominação do curso/i
    );

  const statusMatch =
    text.match(
      /Estado do curso\s*\*?\s*(Ativo|Inativo|A cessar)/i
    );

  const degreeMatch =
    text.match(
      /Grau ou diploma atribuído\s+(.+?)\s+Código do curso/i
    );

  const localityMatch =
    text.match(
      /Localidade de ministração\s+(.+?)\s+Observações/i
    );

  return {
    id:
      source.id,

    url:
      source.url,

    registration_code:
      source.registration_code,

    list_cells:
      source.cells,

    title_text:
      titleMatch?.[1]?.trim() ??
      null,

    degree_type:
      titleMatch?.[2] ??
      null,

    ects:
      ectsMatch
        ? Number(ectsMatch[1])
        : null,

    institution:
      institutionMatch?.[1]?.trim() ??
      null,

    status:
      statusMatch?.[1] ??
      null,

    degree_or_diploma:
      degreeMatch?.[1]?.trim() ??
      null,

    locality:
      localityMatch?.[1]?.trim() ??
      null,

    raw_text_preview:
      text.slice(
        0,
        5000
      ),
  };
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.66 PORTUGAL DGES COLLECTOR'
);
console.log(
  '======================================'
);

console.log(
  'Human approved: true'
);

console.log(
  'Collection enabled: true'
);

console.log('');
console.log(
  'Fetching DGES search page...'
);

const initial =
  await fetchText(
    PAGE
  );

const searchUrl =
  buildActiveSearch(
    initial.html,
    initial.final_url
  );

console.log(
  `Active search: ${searchUrl}`
);

const search =
  await fetchText(
    searchUrl
  );

const discovered =
  extractCourseRows(
    search.html,
    search.final_url
  );

const unique =
  [
    ...new Map(
      discovered.map(
        row => [
          row.id,
          row,
        ]
      )
    ).values(),
  ];

console.log('');
console.log(
  `Course rows discovered: ${discovered.length}`
);

console.log(
  `Unique course IDs:       ${unique.length}`
);

if (!unique.length) {
  throw new Error(
    'No active DGES course IDs discovered'
  );
}

const collected = [];
const failures = [];

for (
  let i = 0;
  i < unique.length;
  i++
) {
  const row =
    unique[i];

  console.log(
    `[${i + 1}/${unique.length}] ${row.registration_code} | ${row.id}`
  );

  try {
    const detail =
      await fetchText(
        row.url
      );

    collected.push(
      extractDetail(
        detail.html,
        row
      )
    );
  } catch (error) {
    failures.push({
      id:
        row.id,

      url:
        row.url,

      error:
        error.message,
    });
  }

  /*
   * Conservative delay between DGES detail requests.
   */
  await sleep(250);
}

const output = {
  version:
    'V5.66',

  collected_at:
    new Date().toISOString(),

  countryCode:
    'PT',

  country:
    'Portugal',

  source_name:
    state.source_name,

  source_url:
    state.source_url,

  collection_method:
    state.collection_method,

  active_only:
    true,

  discovered_rows:
    discovered.length,

  unique_course_ids:
    unique.length,

  collected:
    collected.length,

  failures:
    failures.length,

  programmes:
    collected,

  failed_requests:
    failures,
};

fs.mkdirSync(
  path.dirname(OUTPUT),
  {
    recursive:
      true,
  }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    output,
    null,
    2
  ) + '\n'
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' COLLECTION COMPLETE'
);
console.log(
  '======================================'
);

console.log(
  `Unique IDs: ${unique.length}`
);

console.log(
  `Collected:  ${collected.length}`
);

console.log(
  `Failures:   ${failures.length}`
);

console.log(
  `Output:     ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 DGES APPROVED SCOPE ONLY'
);

console.log(
  '🔒 ACTIVE COURSES ONLY'
);

console.log(
  '🔒 PL/IT/NL FROZEN'
);

console.log(
  '🔒 FR/SI/CH DEFERRED'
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
