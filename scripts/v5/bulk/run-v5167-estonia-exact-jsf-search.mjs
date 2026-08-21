import fs from 'node:fs';

const AUDIT =
  'scripts/data/v5-discovery/v5166b-estonia-jsf-controls-probe.json';

const PAGE =
  'https://enda.ehis.ee/avalik/avalik/oppekava/OppekavaOtsi.faces';

const OUTPUT =
  'scripts/data/v5-discovery/v5167-estonia-exact-jsf-search.json';

function decode(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"');
}

function clean(v = '') {
  return String(v)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.167 ESTONIA EXACT JSF SEARCH');
console.log('======================================');

const audit =
  JSON.parse(
    fs.readFileSync(
      AUDIT,
      'utf8'
    )
  );

if (
  audit.deterministicCandidate !== true ||
  !audit.actionCandidates?.length
) {
  throw new Error(
    'V5.166B deterministic action candidate missing'
  );
}

const candidate =
  audit.actionCandidates[0];

console.log('');
console.log('=== ACTION CANDIDATE ===');

console.log(
  JSON.stringify(
    candidate,
    null,
    2
  )
);

/*
 * STEP 1 — fresh form GET.
 */
console.log('');
console.log('=== STEP 1: FORM GET ===');

const getResponse =
  await fetch(
    PAGE,
    {
      redirect:
        'follow',

      headers: {
        'User-Agent':
          'UniMatch-V5.167/1.0',

        Accept:
          'text/html,application/xhtml+xml'
      }
    }
  );

const html =
  await getResponse.text();

console.log(
  `HTTP:  ${getResponse.status}`
);

console.log(
  `Final: ${getResponse.url}`
);

console.log(
  `Bytes: ${Buffer.byteLength(html)}`
);

if (!getResponse.ok) {
  throw new Error(
    `Form GET HTTP ${getResponse.status}`
  );
}

/*
 * Preserve session cookie.
 */
const setCookie =
  getResponse.headers.get(
    'set-cookie'
  ) ?? '';

const cookie =
  setCookie
    .split(',')
    .map(x => x.split(';')[0])
    .filter(Boolean)
    .join('; ');

/*
 * Find focusForm.
 */
const formTags =
  [...html.matchAll(
    /<form\b[^>]*>/gi
  )]
    .map(x => x[0]);

const focusForm =
  formTags.find(
    tag =>
      /id=["']focusForm["']/i
        .test(tag)
  );

if (!focusForm) {
  throw new Error(
    'focusForm not found'
  );
}

const actionMatch =
  focusForm.match(
    /action=["']([^"']+)["']/i
  );

if (!actionMatch) {
  throw new Error(
    'focusForm action missing'
  );
}

const postUrl =
  new URL(
    decode(
      actionMatch[1]
    ),
    getResponse.url
  ).href;

console.log('');
console.log('=== POST URL ===');
console.log(postUrl);

/*
 * Hidden fields.
 */
const params =
  new URLSearchParams();

for (
  const m
  of html.matchAll(
    /<input\b[^>]*>/gi
  )
) {
  const tag =
    m[0];

  const type =
    tag.match(
      /type=["']([^"']+)["']/i
    )?.[1] ?? '';

  if (
    type &&
    type.toLowerCase() !== 'hidden'
  ) {
    continue;
  }

  const name =
    tag.match(
      /name=["']([^"']+)["']/i
    )?.[1];

  if (!name) {
    continue;
  }

  const value =
    tag.match(
      /value=["']([^"']*)["']/i
    )?.[1] ?? '';

  params.set(
    decode(name),
    decode(value)
  );
}

params.set(
  'focusForm',
  'focusForm'
);

/*
 * Exact selected action.
 */
if (candidate.name) {
  params.set(
    candidate.name,
    candidate.value ||
    candidate.name
  );
} else if (candidate.id) {
  params.set(
    candidate.id,
    candidate.id
  );
} else {
  throw new Error(
    'Selected action has neither name nor id'
  );
}

console.log('');
console.log('=== STEP 2: ONE EXACT SEARCH POST ===');

console.log(
  `Action name: ${
    candidate.name || candidate.id
  }`
);

const postResponse =
  await fetch(
    postUrl,
    {
      method:
        'POST',

      redirect:
        'follow',

      headers: {
        'User-Agent':
          'UniMatch-V5.167/1.0',

        'Content-Type':
          'application/x-www-form-urlencoded',

        Accept:
          'text/html,application/xhtml+xml',

        Referer:
          getResponse.url,

        ...(cookie
          ? {
              Cookie:
                cookie
            }
          : {})
      },

      body:
        params.toString()
    }
  );

const result =
  await postResponse.text();

console.log('');
console.log('=== SEARCH RESPONSE ===');

console.log(
  `HTTP:  ${postResponse.status}`
);

console.log(
  `Final: ${postResponse.url}`
);

console.log(
  `Bytes: ${Buffer.byteLength(result)}`
);

/*
 * Extract tables/rows.
 */
const tableRows = [];

for (
  const tr
  of result.matchAll(
    /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
  )
) {
  const cells =
    [...tr[1].matchAll(
      /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi
    )]
      .map(
        x => clean(x[1])
      )
      .filter(Boolean);

  if (cells.length) {
    tableRows.push(
      cells
    );
  }
}

/*
 * Curriculum/detail links.
 */
const curriculumLinks = [];

for (
  const m
  of result.matchAll(
    /href=["']([^"']+)["']/gi
  )
) {
  const href =
    decode(
      m[1]
    );

  if (
    !/oppekava/i.test(href)
  ) {
    continue;
  }

  try {
    curriculumLinks.push(
      new URL(
        href,
        postResponse.url
      ).href
    );
  } catch {}
}

const uniqueLinks =
  [...new Set(
    curriculumLinks
  )];

console.log('');
console.log('=== RESULT STRUCTURE ===');

console.log(
  `Table rows:       ${tableRows.length}`
);

console.log(
  `Curriculum links: ${uniqueLinks.length}`
);

console.log('');
console.log('=== FIRST TABLE ROWS ===');

for (
  const row
  of tableRows.slice(0, 15)
) {
  console.log(
    JSON.stringify(row)
  );
}

console.log('');
console.log('=== FIRST CURRICULUM LINKS ===');

for (
  const link
  of uniqueLinks.slice(0, 15)
) {
  console.log(link);
}

/*
 * Search useful textual signals.
 */
const pageText =
  clean(result);

const totalMatches =
  [...pageText.matchAll(
    /\b(?:kokku|total|leitud|found)\D{0,20}(\d+)/gi
  )]
    .map(
      x => Number(x[1])
    )
    .filter(
      Number.isFinite
    );

const hasInstitution =
  /õppeasutus|kool|institution|university/i
    .test(pageText);

const hasCurriculum =
  /õppekava|oppekava|curriculum/i
    .test(pageText);

console.log('');
console.log('=== SIGNALS ===');

console.log(
  `Total candidates: ${JSON.stringify(totalMatches)}`
);

console.log(
  `Curriculum:       ${hasCurriculum}`
);

console.log(
  `Institution:      ${hasInstitution}`
);

const viable =
  postResponse.ok &&
  tableRows.length > 1 &&
  (
    uniqueLinks.length > 0 ||
    hasCurriculum
  );

const status =
  viable
    ? 'ESTONIA_JSF_SEARCH_RESULTS_VIABLE'
    : 'ESTONIA_JSF_SEARCH_RESULTS_NOT_FAST_TRACK';

const report = {
  version:
    'V5.167',

  generatedAt:
    new Date().toISOString(),

  countryCode:
    'EE',

  country:
    'Estonia',

  actionCandidate:
    candidate,

  formGet: {
    http:
      getResponse.status,

    bytes:
      Buffer.byteLength(html)
  },

  searchPost: {
    http:
      postResponse.status,

    bytes:
      Buffer.byteLength(result),

    finalUrl:
      postResponse.url
  },

  resultStructure: {
    tableRows:
      tableRows.length,

    sampleRows:
      tableRows.slice(0, 30),

    curriculumLinks:
      uniqueLinks.slice(0, 100),

    totalCandidates:
      totalMatches,

    hasCurriculum,

    hasInstitution
  },

  viable,

  requests: {
    formGet:
      1,

    searchPost:
      1,

    pagination:
      0,

    detail:
      0
  },

  collection:
    false,

  normalization:
    false,

  approval:
    false,

  status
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
console.log(' V5.167 RESULT');
console.log('======================================');

console.log(
  `Table rows:       ${tableRows.length}`
);

console.log(
  `Curriculum links: ${uniqueLinks.length}`
);

console.log(
  `Viable:           ${viable}`
);

console.log(
  `Status:           ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE EHIS FORM GET');
console.log('🔒 ONE EXACT JSF POST');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO CURRICULUM DETAILS');
console.log('🔒 ZERO BULK COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 FROZEN COUNTRIES NOT TOUCHED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
