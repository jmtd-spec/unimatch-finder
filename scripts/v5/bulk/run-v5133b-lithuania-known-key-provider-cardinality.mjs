import fs from 'node:fs';

const TARGET_KEY =
  42480;

const TARGET_CODE =
  '6213PX003';

const TARGET_NAME =
  'Design for Sustainable Future';

const DETAIL =
  `https://www.aikos.smm.lt/en/Study/_layouts/15/Asw.Aikos.RegisterSearch/ObjectFormResult.aspx?o=PROG&f=ProgEn&key=${TARGET_KEY}&pt=of`;

const OUTPUT =
  'scripts/data/v5-discovery/v5133b-lithuania-known-key-provider-cardinality.json';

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
console.log(' V5.133B LITHUANIA KNOWN-KEY PROVIDER');
console.log('======================================');

console.log('');
console.log('=== TARGET ===');
console.log(`Code: ${TARGET_CODE}`);
console.log(`Name: ${TARGET_NAME}`);
console.log(`Key:  ${TARGET_KEY}`);
console.log(`URL:  ${DETAIL}`);

/*
 * ONE target detail request.
 */
console.log('');
console.log('=== STEP 1: TARGET DETAIL ===');

const detailResponse =
  await fetch(DETAIL, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.133B/1.0',
      Accept:
        'text/html,application/xhtml+xml'
    }
  });

const detailHtml =
  await detailResponse.text();

console.log(`HTTP:  ${detailResponse.status}`);
console.log(`Final: ${detailResponse.url}`);
console.log(
  `Type:  ${detailResponse.headers.get('content-type') ?? '?'}`
);
console.log(
  `Bytes: ${Buffer.byteLength(detailHtml)}`
);

if (!detailResponse.ok) {
  throw new Error(
    `Target detail HTTP ${detailResponse.status}`
  );
}

/*
 * Verify target identity from page text.
 */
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

const codePresent =
  detailText.includes(
    TARGET_CODE
  );

const namePresent =
  detailText
    .toLowerCase()
    .includes(
      TARGET_NAME.toLowerCase()
    );

console.log('');
console.log('=== TARGET VERIFICATION ===');

console.log(
  `National code present: ${codePresent}`
);

console.log(
  `Programme name present:${namePresent}`
);

/*
 * Useful metadata from this target.
 */
const cycleMatch =
  detailText.match(
    /Cycle of studies\s+([^<]{1,100}?)(?=\s+(?:Qualification degree features|Diploma|Required minimum|Assesment|Lithuania qualification level|Europe qualification level|History of national codes))/i
  );

const languageMatch =
  detailText.match(
    /Language of instruction\s+([A-Za-zÀ-ž -]+?)(?=\s+Qualification degree)/i
  );

console.log('');
console.log('=== TARGET METADATA SIGNALS ===');

console.log(
  `Cycle:    ${cycleMatch?.[1]?.trim() ?? 'UNKNOWN'}`
);

console.log(
  `Language: ${languageMatch?.[1]?.trim() ?? 'UNKNOWN'}`
);

/*
 * Extract exact provider subsearch link.
 */
const providerLinks = [];

for (
  const m of detailHtml.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const text =
    clean(m[2]);

  if (
    !/Institutions providing this programme/i.test(
      text
    )
  ) {
    continue;
  }

  try {
    providerLinks.push({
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
  !codePresent ||
  !namePresent ||
  providerLinks.length !== 1
) {
  const report = {
    version:
      'V5.133B',

    countryCode:
      'LT',

    country:
      'Lithuania',

    targetKey:
      TARGET_KEY,

    targetCode:
      TARGET_CODE,

    targetName:
      TARGET_NAME,

    targetVerified:
      codePresent &&
      namePresent,

    providerLinks,

    detailRequests:
      1,

    providerRequests:
      0,

    status:
      'TARGET_OR_PROVIDER_LINK_NEEDS_REVIEW'
  };

  fs.mkdirSync(
    'scripts/data/v5-discovery',
    { recursive: true }
  );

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
  console.log(' V5.133B RESULT');
  console.log('======================================');

  console.log(
    `Target verified: ${report.targetVerified}`
  );

  console.log(
    `Provider links:  ${providerLinks.length}`
  );

  console.log(
    `Status:          ${report.status}`
  );

  process.exit(0);
}

/*
 * ONE provider subsearch request.
 */
const providerUrl =
  providerLinks[0].url;

console.log('');
console.log('=== STEP 2: ONE PROVIDER SUBSEARCH ===');

const providerResponse =
  await fetch(
    providerUrl,
    {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch-V5.133B/1.0',

        Accept:
          'text/html,application/xhtml+xml',

        Referer:
          detailResponse.url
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
 * Parse table rows.
 */
const rows = [];

for (
  const tr
  of providerHtml.matchAll(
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
 * Provider rows are rows after:
 *
 * Title | Address | Programme issued certificates
 *
 * and before Total/Page size.
 */
const headerIndex =
  rows.findIndex(
    row =>
      row.some(
        x =>
          /^Title$/i.test(x)
      ) &&
      row.some(
        x =>
          /^Address$/i.test(x)
      )
  );

const providerRows = [];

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
        {
          institution:
            row[0] ?? null,

          address:
            row[1] ?? null,

          issuedCertificates:
            row[2] ?? null
        }
      );
    }
  }
}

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
    ? Number(
        totalMatch[1]
      )
    : null;

const aligned =
  displayedTotal !== null &&
  displayedTotal ===
    providerRows.length;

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
    JSON.stringify(
      row,
      null,
      2
    )
  );
}

console.log('');
console.log('=== CARDINALITY ===');

console.log(
  `Displayed total: ${displayedTotal ?? 'UNKNOWN'}`
);

console.log(
  `Parsed providers:${providerRows.length}`
);

console.log(
  `Count aligned:   ${aligned}`
);

const status =
  aligned
    ? (
        providerRows.length > 1
          ? 'MULTI_PROVIDER_CONFIRMED'
          : 'SINGLE_PROVIDER_CONFIRMED'
      )
    : 'PROVIDER_CARDINALITY_NEEDS_REVIEW';

const report = {
  version:
    'V5.133B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  target: {
    key:
      TARGET_KEY,

    nationalCode:
      TARGET_CODE,

    name:
      TARGET_NAME,

    detailUrl:
      detailResponse.url,

    verified:
      codePresent &&
      namePresent,

    cycle:
      cycleMatch?.[1]?.trim() ?? null,

    language:
      languageMatch?.[1]?.trim() ?? null
  },

  providerSubsearchUrl:
    providerUrl,

  displayedProviderTotal:
    displayedTotal,

  providerRows:
    providerRows.length,

  providers:
    providerRows,

  countAligned:
    aligned,

  requests: {
    targetDetail:
      1,

    providerSubsearch:
      1,

    total:
      2
  },

  pagination:
    false,

  otherProgrammeRequests:
    0,

  bulkCollection:
    false,

  normalization:
    false,

  automaticApproval:
    false,

  status
};

fs.mkdirSync(
  'scripts/data/v5-discovery',
  { recursive: true }
);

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
console.log(' V5.133B RESULT');
console.log('======================================');

console.log(
  `Target verified:   ${report.target.verified}`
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
  `Status:            ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 KNOWN AIKOS KEY 42480 ONLY');
console.log('🔒 ONE TARGET DETAIL REQUEST');
console.log('🔒 ONE PROVIDER SUBSEARCH REQUEST');
console.log('🔒 NO LISTING PAGINATION');
console.log('🔒 NO OTHER PROGRAMME DETAILS');
console.log('🔒 NO BULK COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
