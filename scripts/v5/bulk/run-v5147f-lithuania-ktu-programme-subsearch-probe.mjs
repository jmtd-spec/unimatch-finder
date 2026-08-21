import fs from 'node:fs';

const PROVIDER_KEY =
  '88603090113';

const EXPECTED_PROVIDER =
  'Kaunas University of Technology';

const EXPECTED_PROGRAMME_CODE =
  '6213PX003';

const SUBSEARCH_URL =
  'https://www.aikos.smm.lt/en/Study/_layouts/15/Asw.Aikos.RegisterSearch/ObjectFormSubsearchResult.aspx?o=INST&f=InstEn&key=88603090113&searchCode=InstProgListEn&ro=11704&ctx_of=D5QSTS%2bVfiU9kt57ro0G6cxkARc%3d&pt=osr';

const OUTPUT =
  'scripts/data/v5-discovery/v5147f-lithuania-ktu-programme-subsearch-probe.json';

function decode(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x2f;/gi, '/')
    .replace(/&#47;/gi, '/');
}

function clean(v = '') {
  return decode(
    String(v)
      .replace(/&nbsp;/gi, ' ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.147F KTU PROGRAMME SUBSEARCH');
console.log('======================================');

console.log('');
console.log('=== TARGET ===');
console.log(`Provider:      ${EXPECTED_PROVIDER}`);
console.log(`Provider key:  ${PROVIDER_KEY}`);
console.log(`Expected code: ${EXPECTED_PROGRAMME_CODE}`);
console.log(`URL: ${SUBSEARCH_URL}`);

const r =
  await fetch(
    SUBSEARCH_URL,
    {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch-V5.147F/1.0',

        Accept:
          'text/html,application/xhtml+xml'
      }
    }
  );

const html =
  await r.text();

console.log('');
console.log('=== RESPONSE ===');
console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Type:  ${r.headers.get('content-type') ?? ''}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(
    `KTU programme subsearch HTTP ${r.status}`
  );
}

/*
 * Total count.
 */
const totalMatches = [
  ...html.matchAll(
    /Total:\s*([0-9]+)/gi
  )
].map(
  m => Number(m[1])
);

const totals =
  [...new Set(totalMatches)];

console.log('');
console.log('=== TOTAL SIGNALS ===');

console.log(
  totals.length
    ? totals.join(', ')
    : 'NONE'
);

/*
 * Programme detail URLs.
 *
 * We intentionally inspect only URLs already present
 * in the returned HTML. No programme detail GET.
 */
const detailCandidates = [];

for (
  const m
  of html.matchAll(
    /href=["']([^"']*ObjectFormResult\.aspx[^"']*)["']/gi
  )
) {
  const raw =
    decode(m[1]);

  try {
    const u =
      new URL(
        raw,
        r.url
      );

    const key =
      u.searchParams.get('key');

    const o =
      u.searchParams.get('o');

    const f =
      u.searchParams.get('f');

    detailCandidates.push({
      url:
        u.href,

      o,

      f,

      key
    });
  } catch {}
}

const detailMap =
  new Map();

for (
  const item
  of detailCandidates
) {
  detailMap.set(
    item.url,
    item
  );
}

const uniqueDetails =
  [...detailMap.values()];

console.log('');
console.log('=== DETAIL LINK CANDIDATES ===');
console.log(
  `Count: ${uniqueDetails.length}`
);

for (
  const item
  of uniqueDetails.slice(0, 30)
) {
  console.log('');
  console.log(
    JSON.stringify(
      item,
      null,
      2
    )
  );
}

/*
 * Extract table rows conservatively.
 */
const rows = [];

for (
  const m
  of html.matchAll(
    /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
  )
) {
  const rowHtml =
    m[1];

  if (
    !/ObjectFormResult\.aspx/i.test(
      rowHtml
    )
  ) {
    continue;
  }

  const text =
    clean(rowHtml);

  const hrefMatch =
    rowHtml.match(
      /href=["']([^"']*ObjectFormResult\.aspx[^"']*)["']/i
    );

  let url = null;
  let key = null;
  let o = null;
  let f = null;

  if (
    hrefMatch
  ) {
    try {
      const u =
        new URL(
          decode(
            hrefMatch[1]
          ),
          r.url
        );

      url =
        u.href;

      key =
        u.searchParams.get(
          'key'
        );

      o =
        u.searchParams.get(
          'o'
        );

      f =
        u.searchParams.get(
          'f'
        );
    } catch {}
  }

  rows.push({
    text,
    url,
    key,
    o,
    f
  });
}

console.log('');
console.log('=== VISIBLE PROGRAMME ROWS ===');
console.log(
  `Count: ${rows.length}`
);

for (
  const row
  of rows.slice(0, 30)
) {
  console.log('');
  console.log(
    JSON.stringify(
      row,
      null,
      2
    )
  );
}

/*
 * National programme-code signals.
 *
 * Lithuanian programme codes observed in the official
 * programme export have forms such as 6213PX003.
 * Keep extraction deliberately narrow.
 */
const nationalCodes =
  [
    ...html.matchAll(
      /\b[0-9]{4}[A-Z]{2}[0-9]{3}\b/g
    )
  ].map(
    m => m[0]
  );

const uniqueNationalCodes =
  [...new Set(
    nationalCodes
  )];

console.log('');
console.log('=== NATIONAL CODE SIGNALS ===');
console.log(
  `Count: ${uniqueNationalCodes.length}`
);

console.log(
  uniqueNationalCodes.length
    ? uniqueNationalCodes.join('\n')
    : 'NONE'
);

/*
 * Programme keys.
 */
const programmeKeys =
  uniqueDetails
    .map(
      item => item.key
    )
    .filter(Boolean);

const uniqueProgrammeKeys =
  [...new Set(
    programmeKeys
  )];

console.log('');
console.log('=== PROGRAMME KEY SIGNALS ===');
console.log(
  `Count: ${uniqueProgrammeKeys.length}`
);

console.log(
  uniqueProgrammeKeys.length
    ? uniqueProgrammeKeys.join('\n')
    : 'NONE'
);

/*
 * XLSX/export signal only.
 * Do NOT execute export.
 */
const exportSignals = [];

for (
  const m
  of html.matchAll(
    /(?:href|onclick)=["']([^"']*(?:xlsx|ExportResults)[^"']*)["']/gi
  )
) {
  exportSignals.push(
    decode(
      m[1]
    )
  );
}

const uniqueExportSignals =
  [...new Set(
    exportSignals
  )];

console.log('');
console.log('=== XLSX / EXPORT SIGNALS ===');

console.log(
  `Count: ${uniqueExportSignals.length}`
);

for (
  const signal
  of uniqueExportSignals
) {
  console.log(signal);
}

/*
 * Pager/callback signals.
 * Inspection only.
 */
const pagerSignals = [];

for (
  const m
  of html.matchAll(
    /PerformCallback\(([^)]{0,300})\)/gi
  )
) {
  pagerSignals.push(
    clean(
      m[0]
    )
  );
}

const uniquePagerSignals =
  [...new Set(
    pagerSignals
  )];

console.log('');
console.log('=== PAGER / CALLBACK SIGNALS ===');
console.log(
  `Count: ${uniquePagerSignals.length}`
);

for (
  const signal
  of uniquePagerSignals.slice(0, 30)
) {
  console.log(signal);
}

const expectedCodePresent =
  html.includes(
    EXPECTED_PROGRAMME_CODE
  );

console.log('');
console.log('=== EXPECTED PROGRAMME ===');

console.log(
  `${EXPECTED_PROGRAMME_CODE} present: ${expectedCodePresent}`
);

let status =
  'KTU_PROGRAMME_SUBSEARCH_STRUCTURE_FOUND';

if (
  expectedCodePresent
) {
  status =
    'KTU_EXPECTED_PROGRAMME_CODE_FOUND';
} else if (
  rows.length === 0 &&
  uniqueDetails.length === 0
) {
  status =
    'KTU_PROGRAMME_SUBSEARCH_NO_VISIBLE_RESULTS';
}

const report = {
  version:
    'V5.147F',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  provider: {
    name:
      EXPECTED_PROVIDER,

    key:
      PROVIDER_KEY
  },

  request: {
    url:
      SUBSEARCH_URL,

    http:
      r.status,

    finalUrl:
      r.url,

    bytes:
      Buffer.byteLength(
        html
      )
  },

  totals,

  visibleProgrammeRows:
    rows,

  detailLinks:
    uniqueDetails,

  nationalCodes:
    uniqueNationalCodes,

  programmeKeys:
    uniqueProgrammeKeys,

  exportSignals:
    uniqueExportSignals,

  pagerSignals:
    uniquePagerSignals,

  expectedProgramme: {
    nationalCode:
      EXPECTED_PROGRAMME_CODE,

    present:
      expectedCodePresent
  },

  requests: {
    programmeSubsearch:
      1,

    programmeDetail:
      0,

    export:
      0
  },

  pagination:
    false,

  collection:
    false,

  normalization:
    false,

  automaticApproval:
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
console.log(' V5.147F RESULT');
console.log('======================================');

console.log(
  `HTTP:               ${r.status}`
);

console.log(
  `Totals:             ${totals.join(', ') || 'NONE'}`
);

console.log(
  `Visible rows:       ${rows.length}`
);

console.log(
  `Detail links:       ${uniqueDetails.length}`
);

console.log(
  `National codes:     ${uniqueNationalCodes.length}`
);

console.log(
  `Programme keys:     ${uniqueProgrammeKeys.length}`
);

console.log(
  `Expected code:      ${expectedCodePresent}`
);

console.log(
  `Export signals:     ${uniqueExportSignals.length}`
);

console.log(
  `Pager signals:      ${uniquePagerSignals.length}`
);

console.log(
  `Status:             ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE KTU PROGRAMME SUBSEARCH GET');
console.log('🔒 EXACT URL DISCOVERED IN V5.147E');
console.log('🔒 PROVIDER KEY 88603090113 ONLY');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROGRAMME DETAIL REQUESTS');
console.log('🔒 XLSX EXPORT NOT EXECUTED');
console.log('🔒 NO SECOND PROVIDER');
console.log('🔒 NO COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
