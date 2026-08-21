import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const TARGET_CODE =
  '6213PX003';

const TARGET_NAME =
  'Design for Sustainable Future';

const OUTPUT =
  'scripts/data/v5-discovery/v5133-lithuania-shared-provider-cardinality.json';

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

function decodeHref(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"');
}

console.log('');
console.log('======================================');
console.log(' V5.133 LITHUANIA SHARED PROVIDER PROBE');
console.log('======================================');

console.log('');
console.log('=== STEP 1: FIND TARGET KEY ===');

const pageResponse =
  await fetch(PAGE, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.133/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const html =
  await pageResponse.text();

console.log(`HTTP:  ${pageResponse.status}`);
console.log(`Final: ${pageResponse.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!pageResponse.ok) {
  throw new Error(
    `AIKOS page HTTP ${pageResponse.status}`
  );
}

/*
 * Find result rows containing the exact national code.
 */
const matchingRows = [];

for (
  const tr of html.matchAll(
    /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi
  )
) {
  const rowHtml =
    tr[1];

  const rowText =
    clean(rowHtml);

  if (
    !rowText.includes(TARGET_CODE)
  ) {
    continue;
  }

  const links =
    [
      ...rowHtml.matchAll(
        /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
      )
    ].map(
      m => ({
        href:
          decodeHref(m[1]),

        text:
          clean(m[2])
      })
    );

  matchingRows.push({
    text:
      rowText,

    links
  });
}

console.log('');
console.log('=== TARGET ROWS ===');
console.log(
  `Count: ${matchingRows.length}`
);

for (
  const row
  of matchingRows
) {
  console.log('');
  console.log(row.text);

  for (
    const link
    of row.links
  ) {
    console.log(
      `LINK: ${link.text} => ${link.href}`
    );
  }
}

/*
 * Extract programme detail link and key.
 */
const detailCandidates = [];

for (
  const row
  of matchingRows
) {
  for (
    const link
    of row.links
  ) {
    if (
      /ObjectFormResult\.aspx/i.test(
        link.href
      ) &&
      /[?&]o=PROG(?:&|$)/i.test(
        link.href
      )
    ) {
      let resolved = null;

      try {
        resolved =
          new URL(
            link.href,
            pageResponse.url
          ).href;
      } catch {}

      if (!resolved) {
        continue;
      }

      const key =
        new URL(resolved)
          .searchParams
          .get('key');

      detailCandidates.push({
        text:
          link.text,

        url:
          resolved,

        key
      });
    }
  }
}

console.log('');
console.log('=== DETAIL CANDIDATES ===');

for (
  const item
  of detailCandidates
) {
  console.log(
    `${item.key} | ${item.text} | ${item.url}`
  );
}

const exactCandidates =
  detailCandidates.filter(
    x =>
      x.key &&
      clean(x.text).toLowerCase() ===
        TARGET_NAME.toLowerCase()
  );

if (
  exactCandidates.length !== 1
) {
  console.log('');
  console.log(
    `Expected exactly 1 target key, found ${exactCandidates.length}`
  );

  const report = {
    version:
      'V5.133',

    countryCode:
      'LT',

    country:
      'Lithuania',

    targetCode:
      TARGET_CODE,

    targetName:
      TARGET_NAME,

    pageRequests:
      1,

    providerRequests:
      0,

    matchingRows:
      matchingRows.length,

    detailCandidates,

    status:
      'TARGET_KEY_NEEDS_REVIEW'
  };

  fs.writeFileSync(
    OUTPUT,
    JSON.stringify(
      report,
      null,
      2
    ) + '\n'
  );

  console.log(
    `Created: ${OUTPUT}`
  );

  process.exit(0);
}

const target =
  exactCandidates[0];

console.log('');
console.log('=== TARGET ===');

console.log(
  `Code: ${TARGET_CODE}`
);

console.log(
  `Name: ${TARGET_NAME}`
);

console.log(
  `Key:  ${target.key}`
);

console.log(
  `URL:  ${target.url}`
);

/*
 * We need the exact provider-subsearch URL.
 *
 * Obtain one detail page for THIS target only, then extract
 * "Institutions providing this programme".
 *
 * This gives:
 * - 1 listing request
 * - 1 programme detail request
 * - 1 provider subsearch request
 *
 * No other programme requests.
 */
console.log('');
console.log('=== STEP 2: TARGET DETAIL ONLY ===');

const detailResponse =
  await fetch(
    target.url,
    {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch-V5.133/1.0',

        Accept:
          'text/html,application/xhtml+xml',

        Referer:
          pageResponse.url
      }
    }
  );

const detailHtml =
  await detailResponse.text();

console.log(
  `HTTP:  ${detailResponse.status}`
);

console.log(
  `Bytes: ${Buffer.byteLength(detailHtml)}`
);

if (!detailResponse.ok) {
  throw new Error(
    `Target detail HTTP ${detailResponse.status}`
  );
}

const providerLinks = [];

for (
  const m of detailHtml.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const text =
    clean(m[2]);

  if (
    !/Institutions providing this programme/i
      .test(text)
  ) {
    continue;
  }

  let resolved = null;

  try {
    resolved =
      new URL(
        decodeHref(m[1]),
        detailResponse.url
      ).href;
  } catch {}

  if (resolved) {
    providerLinks.push({
      text,
      url:
        resolved
    });
  }
}

console.log('');
console.log('=== PROVIDER SUBSEARCH LINK ===');
console.log(
  `Count: ${providerLinks.length}`
);

for (
  const link
  of providerLinks
) {
  console.log(
    `${link.text} => ${link.url}`
  );
}

if (
  providerLinks.length !== 1
) {
  const report = {
    version:
      'V5.133',

    countryCode:
      'LT',

    country:
      'Lithuania',

    targetCode:
      TARGET_CODE,

    targetName:
      TARGET_NAME,

    targetKey:
      target.key,

    pageRequests:
      1,

    detailRequests:
      1,

    providerRequests:
      0,

    providerLinks,

    status:
      'PROVIDER_LINK_NEEDS_REVIEW'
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

  process.exit(0);
}

/*
 * ONE provider subsearch for this target.
 */
console.log('');
console.log('=== STEP 3: ONE PROVIDER SUBSEARCH ===');

const providerUrl =
  providerLinks[0].url;

const providerResponse =
  await fetch(
    providerUrl,
    {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch-V5.133/1.0',

        Accept:
          'text/html,application/xhtml+xml',

        Referer:
          target.url
      }
    }
  );

const providerHtml =
  await providerResponse.text();

console.log(
  `HTTP:  ${providerResponse.status}`
);

console.log(
  `Final: ${providerResponse.url}`
);

console.log(
  `Bytes: ${Buffer.byteLength(providerHtml)}`
);

if (!providerResponse.ok) {
  throw new Error(
    `Provider subsearch HTTP ${providerResponse.status}`
  );
}

/*
 * Parse provider table.
 */
const rows = [];

for (
  const tr of providerHtml.matchAll(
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
        x =>
          clean(x[1])
      )
      .filter(Boolean);

  if (
    cells.length
  ) {
    rows.push(
      cells
    );
  }
}

console.log('');
console.log('=== TABLE ROWS ===');

for (
  const row
  of rows
) {
  console.log(
    JSON.stringify(row)
  );
}

/*
 * Detect header and provider records.
 */
const headerIndex =
  rows.findIndex(
    row =>
      row.some(
        value =>
          /^Title$/i.test(value)
      ) &&
      row.some(
        value =>
          /^Address$/i.test(value)
      )
  );

let providerRows = [];

if (
  headerIndex >= 0
) {
  for (
    let i =
      headerIndex + 1;

    i < rows.length;
    i++
  ) {
    const row =
      rows[i];

    const joined =
      row.join(' ');

    if (
      /^Total:/i.test(
        row[0] ?? ''
      ) ||
      /Page size:/i.test(
        joined
      ) ||
      /Loading/i.test(
        joined
      )
    ) {
      break;
    }

    if (
      row.length >= 2
    ) {
      providerRows.push(
        row
      );
    }
  }
}

console.log('');
console.log('=== PROVIDERS ===');

console.log(
  `Provider rows: ${providerRows.length}`
);

for (
  const row
  of providerRows
) {
  console.log(
    JSON.stringify(row)
  );
}

/*
 * Extract displayed Total.
 */
const providerText =
  clean(
    providerHtml
      .replace(
        /<script\b[\s\S]*?<\/script>/gi,
        ' '
      )
      .replace(
        /<style\b[\s\S]*?<\/style>/gi,
        ' '
      )
  );

const totalMatch =
  providerText.match(
    /\bTotal:\s*(\d+)/i
  );

const displayedTotal =
  totalMatch
    ? Number(totalMatch[1])
    : null;

console.log('');
console.log('=== CARDINALITY ===');

console.log(
  `Displayed total: ${displayedTotal ?? 'UNKNOWN'}`
);

console.log(
  `Parsed providers:${providerRows.length}`
);

const aligned =
  displayedTotal !== null &&
  displayedTotal ===
    providerRows.length;

console.log(
  `Aligned:         ${aligned}`
);

const report = {
  version:
    'V5.133',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  targetCode:
    TARGET_CODE,

  targetName:
    TARGET_NAME,

  targetKey:
    target.key,

  targetDetailUrl:
    target.url,

  providerSubsearchUrl:
    providerUrl,

  displayedProviderTotal:
    displayedTotal,

  parsedProviderRows:
    providerRows.length,

  providers:
    providerRows,

  countAligned:
    aligned,

  requests: {
    listing:
      1,

    targetDetail:
      1,

    providerSubsearch:
      1,

    total:
      3
  },

  otherProgrammeRequests:
    0,

  pagination:
    false,

  programmeCollection:
    false,

  normalization:
    false,

  automaticApproval:
    false,

  status:
    aligned
      ? (
          providerRows.length > 1
            ? 'MULTI_PROVIDER_CONFIRMED'
            : 'SINGLE_PROVIDER_CONFIRMED'
        )
      : 'PROVIDER_CARDINALITY_NEEDS_REVIEW'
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
console.log(' V5.133 RESULT');
console.log('======================================');

console.log(
  `Target key:        ${target.key}`
);

console.log(
  `Provider total:    ${displayedTotal ?? 'UNKNOWN'}`
);

console.log(
  `Parsed providers:  ${providerRows.length}`
);

console.log(
  `Count aligned:     ${aligned}`
);

console.log(
  `Status:            ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 TARGET CODE 6213PX003 ONLY');
console.log('🔒 ONE TARGET DETAIL REQUEST');
console.log('🔒 ONE PROVIDER SUBSEARCH REQUEST');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO OTHER PROGRAMME DETAILS');
console.log('🔒 NO BULK COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
