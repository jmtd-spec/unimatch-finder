import fs from 'node:fs';

const PROVIDER_KEY =
  '88603090113';

const EXPECTED_PROVIDER =
  'Kaunas University of Technology';

const EXPECTED_PROGRAMME_CODE =
  '6213PX003';

const PROVIDER_URL =
  `https://www.aikos.smm.lt/en/Study/_layouts/15/Asw.Aikos.RegisterSearch/ObjectFormResult.aspx?o=INST&f=InstEn&key=${PROVIDER_KEY}&pt=of`;

const OUTPUT =
  'scripts/data/v5-discovery/v5147d-lithuania-ktu-programmes-probe.json';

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
console.log(' V5.147D LITHUANIA KTU PROGRAMMES');
console.log('======================================');

console.log('');
console.log('=== TARGET PROVIDER ===');

console.log(
  `Provider: ${EXPECTED_PROVIDER}`
);

console.log(
  `AIKOS key: ${PROVIDER_KEY}`
);

console.log(
  `URL: ${PROVIDER_URL}`
);

/*
 * STEP 1 — exactly one provider detail GET.
 */
console.log('');
console.log('=== STEP 1: PROVIDER DETAIL ===');

const detailResponse =
  await fetch(
    PROVIDER_URL,
    {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch-V5.147D/1.0',

        Accept:
          'text/html,application/xhtml+xml'
      }
    }
  );

const detailHtml =
  await detailResponse.text();

console.log(
  `HTTP:  ${detailResponse.status}`
);

console.log(
  `Final: ${detailResponse.url}`
);

console.log(
  `Bytes: ${Buffer.byteLength(detailHtml)}`
);

if (!detailResponse.ok) {
  throw new Error(
    `Provider HTTP ${detailResponse.status}`
  );
}

const detailText =
  clean(
    detailHtml
      .replace(
        /<script\b[\s\S]*?<\/script>/gi,
        ' '
      )
      .replace(
        /<style\b[\s\S]*?<\/style>/gi,
        ' '
      )
  );

const providerVerified =
  detailText.includes(
    EXPECTED_PROVIDER
  );

console.log('');
console.log('=== PROVIDER VERIFICATION ===');

console.log(
  `Name present: ${providerVerified}`
);

if (!providerVerified) {
  throw new Error(
    'Provider identity not verified'
  );
}

/*
 * Find exact Programmes and certificates subsearch.
 */
const programmeLinks = [];

for (
  const m
  of detailHtml.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const text =
    clean(m[2]);

  if (
    !/Programmes and certificates/i.test(
      text
    )
  ) {
    continue;
  }

  try {
    programmeLinks.push({
      text,

      url:
        new URL(
          decodeHref(m[1]),
          detailResponse.url
        ).href
    });
  } catch {}
}

console.log('');
console.log('=== PROGRAMMES SUBSEARCH LINK ===');

console.log(
  `Count: ${programmeLinks.length}`
);

for (
  const link
  of programmeLinks
) {
  console.log(
    `${link.text} => ${link.url}`
  );
}

if (
  programmeLinks.length !== 1
) {
  const report = {
    version:
      'V5.147D',

    countryCode:
      'LT',

    country:
      'Lithuania',

    providerKey:
      PROVIDER_KEY,

    providerVerified,

    programmeLinks,

    requests: {
      providerDetail:
        1,

      programmeSubsearch:
        0
    },

    status:
      'PROGRAMME_SUBSEARCH_LINK_NEEDS_REVIEW'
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
  console.log(' V5.147D STOPPED SAFELY');
  console.log('======================================');

  console.log(
    `Status: ${report.status}`
  );

  process.exit(0);
}

/*
 * STEP 2 — exactly one programme subsearch GET.
 */
console.log('');
console.log('=== STEP 2: PROGRAMME SUBSEARCH ===');

const subsearchResponse =
  await fetch(
    programmeLinks[0].url,
    {
      redirect:
        'follow',

      headers: {
        'User-Agent':
          'UniMatch-V5.147D/1.0',

        Accept:
          'text/html,application/xhtml+xml',

        Referer:
          detailResponse.url
      }
    }
  );

const subsearchHtml =
  await subsearchResponse.text();

console.log(
  `HTTP:  ${subsearchResponse.status}`
);

console.log(
  `Final: ${subsearchResponse.url}`
);

console.log(
  `Bytes: ${Buffer.byteLength(subsearchHtml)}`
);

if (!subsearchResponse.ok) {
  throw new Error(
    `Programme subsearch HTTP ${subsearchResponse.status}`
  );
}

/*
 * Table rows.
 */
const rows = [];

for (
  const tr
  of subsearchHtml.matchAll(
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

  if (cells.length) {
    rows.push(cells);
  }
}

console.log('');
console.log('=== TABLE ROWS ===');

console.log(
  `Physical rows: ${rows.length}`
);

for (
  const row
  of rows.slice(0, 30)
) {
  console.log(
    JSON.stringify(row)
  );
}

/*
 * Programme national codes.
 */
const codes =
  [
    ...subsearchHtml.matchAll(
      /\b\d{4}[A-Z]{2}\d{3}\b/g
    )
  ].map(
    m => m[0]
  );

const uniqueCodes =
  [...new Set(codes)];

const expectedPresent =
  uniqueCodes.includes(
    EXPECTED_PROGRAMME_CODE
  );

/*
 * AIKOS programme detail keys.
 */
const programmeKeys =
  [];

for (
  const m
  of subsearchHtml.matchAll(
    /ObjectFormResult\.aspx\?([^"'<>]+)/gi
  )
) {
  const query =
    decodeHref(
      m[1]
    );

  try {
    const u =
      new URL(
        `https://www.aikos.smm.lt/x?${query}`
      );

    if (
      u.searchParams.get('o')?.toUpperCase() !==
      'PROG'
    ) {
      continue;
    }

    const key =
      u.searchParams.get(
        'key'
      );

    if (key) {
      programmeKeys.push(
        key
      );
    }
  } catch {}
}

const uniqueProgrammeKeys =
  [...new Set(
    programmeKeys
  )];

/*
 * Total shown by subsearch.
 */
const totalMatch =
  clean(
    subsearchHtml
  ).match(
    /\bTotal:\s*(\d+)/i
  );

const displayedTotal =
  totalMatch
    ? Number(
        totalMatch[1]
      )
    : null;

console.log('');
console.log('=== PROGRAMME SIGNALS ===');

console.log(
  `Displayed total:      ${displayedTotal ?? 'UNKNOWN'}`
);

console.log(
  `Code occurrences:     ${codes.length}`
);

console.log(
  `Unique codes:         ${uniqueCodes.length}`
);

console.log(
  `Programme key occ.:   ${programmeKeys.length}`
);

console.log(
  `Unique programme keys:${uniqueProgrammeKeys.length}`
);

console.log(
  `6213PX003 present:    ${expectedPresent}`
);

console.log('');
console.log('=== CODE SAMPLE ===');

console.log(
  JSON.stringify(
    uniqueCodes.slice(0, 100)
  )
);

console.log('');
console.log('=== PROGRAMME KEY SAMPLE ===');

console.log(
  JSON.stringify(
    uniqueProgrammeKeys.slice(0, 100)
  )
);

/*
 * Check for XLSX export on provider subsearch.
 */
const exportCalls =
  [
    ...subsearchHtml.matchAll(
      /Asw\.ExportResults\s*\(\s*(['"])(.*?)\1\s*\)/gi
    )
  ].map(
    m => m[2]
  );

const xlsxExport =
  exportCalls.includes(
    'xlsx'
  );

console.log('');
console.log('=== SUBSEARCH EXPORT ===');

console.log(
  `XLSX signal: ${xlsxExport}`
);

const completeWithoutPagination =
  displayedTotal !== null &&
  uniqueCodes.length ===
    displayedTotal;

let status =
  'PROVIDER_PROGRAMME_SUBSEARCH_NEEDS_REVIEW';

if (
  expectedPresent &&
  xlsxExport
) {
  status =
    'PROVIDER_PROGRAMME_SUBSEARCH_AND_XLSX_VERIFIED';
} else if (
  expectedPresent
) {
  status =
    'PROVIDER_PROGRAMME_SUBSEARCH_VERIFIED';
}

const report = {
  version:
    'V5.147D',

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
      PROVIDER_KEY,

    verified:
      providerVerified
  },

  expectedProgrammeCode:
    EXPECTED_PROGRAMME_CODE,

  programmeSubsearch:
    programmeLinks[0].url,

  displayedTotal,

  codeOccurrences:
    codes.length,

  uniqueCodes:
    uniqueCodes.length,

  programmeCodes:
    uniqueCodes,

  programmeKeyOccurrences:
    programmeKeys.length,

  uniqueProgrammeKeys:
    uniqueProgrammeKeys.length,

  programmeKeys:
    uniqueProgrammeKeys,

  expectedProgrammePresent:
    expectedPresent,

  xlsxExportSignal:
    xlsxExport,

  completeWithoutPagination,

  requests: {
    providerDetail:
      1,

    programmeSubsearch:
      1,

    total:
      2
  },

  pagination:
    false,

  programmeCollection:
    false,

  providerCollection:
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
console.log(' V5.147D RESULT');
console.log('======================================');

console.log(
  `Provider verified:    ${providerVerified}`
);

console.log(
  `Displayed programmes: ${displayedTotal ?? 'UNKNOWN'}`
);

console.log(
  `Unique codes:         ${uniqueCodes.length}`
);

console.log(
  `Unique programme keys:${uniqueProgrammeKeys.length}`
);

console.log(
  `6213PX003 present:    ${expectedPresent}`
);

console.log(
  `XLSX export:          ${xlsxExport}`
);

console.log(
  `Status:               ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE KNOWN HIGHER-ED PROVIDER');
console.log('🔒 PROVIDER KEY 88603090113 ONLY');
console.log('🔒 ONE PROVIDER DETAIL GET');
console.log('🔒 ONE PROGRAMME SUBSEARCH GET');
console.log('🔒 NO XLSX DOWNLOAD');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO SECOND PROVIDER');
console.log('🔒 NO COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
