import fs from 'node:fs';
import { Buffer } from 'node:buffer';

const PROVIDER_INDEX =
  'scripts/data/v5-discovery/v5145-lithuania-education-providers-audit.json';

const HIGHER_ED =
  'scripts/data/v5-compliance/v5146b-lithuania-higher-ed-provider-scope.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5147-lithuania-one-provider-programmes-crosscheck.json';

const PROGRAMME_XLSX =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx?export=xlsx';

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

function norm(v = '') {
  return clean(v)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[„“”"'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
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
console.log(' V5.147 LITHUANIA ONE PROVIDER CROSSCHECK');
console.log('======================================');

/*
 * OFFLINE provider selection.
 */
const providerIndex =
  JSON.parse(
    fs.readFileSync(
      PROVIDER_INDEX,
      'utf8'
    )
  );

const higherEd =
  JSON.parse(
    fs.readFileSync(
      HIGHER_ED,
      'utf8'
    )
  );

const visibleProviders =
  providerIndex.providerDetailLinks ?? [];

const higherRows =
  higherEd?.higherEducation?.sample ?? [];

const higherByTitle =
  new Map();

for (const row of higherRows) {
  const title =
    clean(
      row.Title ??
      row.title ??
      ''
    );

  if (!title) {
    continue;
  }

  const key =
    norm(title);

  if (!higherByTitle.has(key)) {
    higherByTitle.set(
      key,
      []
    );
  }

  higherByTitle
    .get(key)
    .push(row);
}

const overlaps = [];

for (const provider of visibleProviders) {
  const title =
    clean(
      provider.text
    );

  if (!title) {
    continue;
  }

  const matches =
    higherByTitle.get(
      norm(title)
    ) ?? [];

  for (const row of matches) {
    overlaps.push({
      provider,
      higherEd:
        row
    });
  }
}

console.log('');
console.log('=== OFFLINE PROVIDER OVERLAP ===');

console.log(
  `Visible provider links: ${visibleProviders.length}`
);

console.log(
  `Higher-ed candidates:   ${higherRows.length}`
);

console.log(
  `Exact title overlaps:   ${overlaps.length}`
);

for (const item of overlaps) {
  console.log('');
  console.log(
    `• ${item.provider.text}`
  );

  console.log(
    `  key=${item.provider.key ?? '?'}`
  );

  console.log(
    `  ${item.provider.url}`
  );
}

/*
 * Safety gate.
 *
 * Do NOT choose ambiguously.
 */
if (overlaps.length < 1) {
  const report = {
    version:
      'V5.147',

    countryCode:
      'LT',

    country:
      'Lithuania',

    visibleProviders:
      visibleProviders.length,

    higherEdCandidates:
      higherRows.length,

    overlaps:
      0,

    requests:
      0,

    status:
      'NO_VISIBLE_HIGHER_ED_PROVIDER_OVERLAP'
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
  console.log(' V5.147 STOPPED SAFELY');
  console.log('======================================');

  console.log(
    'Network requests: 0'
  );

  console.log(
    `Status: ${report.status}`
  );

  console.log('');
  console.log(
    `Created: ${OUTPUT}`
  );

  process.exit(0);
}

/*
 * Deterministic selection:
 * sort exact overlaps alphabetically and take first.
 *
 * This is NOT a guess: all candidates are already verified
 * higher-ed rows and exact provider-title matches.
 */
overlaps.sort(
  (a, b) =>
    clean(
      a.provider.text
    ).localeCompare(
      clean(
        b.provider.text
      ),
      'en'
    )
);

const selected =
  overlaps[0];

console.log('');
console.log('=== SELECTED PROVIDER ===');

console.log(
  `Title: ${selected.provider.text}`
);

console.log(
  `Provider key: ${selected.provider.key ?? 'UNKNOWN'}`
);

console.log(
  `Provider URL: ${selected.provider.url}`
);

console.log(
  `Legal code: ${
    selected.higherEd['Code of legal entity'] ??
    selected.higherEd.legalEntityCode ??
    ''
  }`
);

/*
 * STEP 1 — ONE provider detail GET.
 */
console.log('');
console.log('=== STEP 1: PROVIDER DETAIL ===');

const detailResponse =
  await fetch(
    selected.provider.url,
    {
      redirect:
        'follow',

      headers: {
        'User-Agent':
          'UniMatch-V5.147/1.0',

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
    `Provider detail HTTP ${detailResponse.status}`
  );
}

/*
 * Locate exact "Programmes and certificates" subsearch.
 */
const programmeLinks = [];

for (
  const m
  of detailHtml.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )
) {
  const text =
    clean(
      m[2]
    );

  if (
    !/Programmes and certificates/i.test(
      text
    )
  ) {
    continue;
  }

  let url = null;

  try {
    url =
      new URL(
        decodeHref(
          m[1]
        ),
        detailResponse.url
      ).href;
  } catch {}

  if (url) {
    programmeLinks.push({
      text,
      url
    });
  }
}

console.log('');
console.log('=== PROGRAMMES SUBSEARCH LINK ===');

console.log(
  `Count: ${programmeLinks.length}`
);

for (const link of programmeLinks) {
  console.log(
    `${link.text} => ${link.url}`
  );
}

if (programmeLinks.length !== 1) {
  const report = {
    version:
      'V5.147',

    countryCode:
      'LT',

    country:
      'Lithuania',

    provider:
      selected,

    providerDetailRequests:
      1,

    programmeSubsearchRequests:
      0,

    programmeLinks,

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
  console.log(' V5.147 STOPPED SAFELY');
  console.log('======================================');

  console.log(
    `Status: ${report.status}`
  );

  process.exit(0);
}

/*
 * STEP 2 — ONE programme-subsearch GET.
 */
console.log('');
console.log('=== STEP 2: ONE PROGRAMME SUBSEARCH ===');

const subsearchResponse =
  await fetch(
    programmeLinks[0].url,
    {
      redirect:
        'follow',

      headers: {
        'User-Agent':
          'UniMatch-V5.147/1.0',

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
 * Parse table rows.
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
          clean(
            x[1]
          )
      )
      .filter(Boolean);

  if (cells.length) {
    rows.push(
      cells
    );
  }
}

console.log('');
console.log('=== SUBSEARCH TABLE ===');

console.log(
  `Physical rows: ${rows.length}`
);

for (
  const row
  of rows.slice(0, 40)
) {
  console.log(
    JSON.stringify(row)
  );
}

/*
 * Extract programme national codes.
 */
const subsearchCodes =
  [
    ...subsearchHtml.matchAll(
      /\b\d{4}[A-Z]{2}\d{3}\b/g
    )
  ].map(
    m => m[0]
  );

const uniqueSubsearchCodes =
  [...new Set(
    subsearchCodes
  )];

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
console.log('=== PROVIDER PROGRAMME SIGNALS ===');

console.log(
  `Displayed total:   ${displayedTotal ?? 'UNKNOWN'}`
);

console.log(
  `Code occurrences:  ${subsearchCodes.length}`
);

console.log(
  `Unique codes:      ${uniqueSubsearchCodes.length}`
);

console.log(
  `Codes: ${JSON.stringify(
    uniqueSubsearchCodes.slice(0, 100)
  )}`
);

/*
 * STEP 3 — ONE official programme XLSX GET,
 * parsed only enough to recover the national-code set.
 *
 * No XLSX is saved.
 */
console.log('');
console.log('=== STEP 3: OFFICIAL PROGRAMME XLSX CROSSCHECK ===');

const xlsxResponse =
  await fetch(
    PROGRAMME_XLSX,
    {
      redirect:
        'follow',

      headers: {
        'User-Agent':
          'UniMatch-V5.147/1.0',

        Accept:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      }
    }
  );

const xlsxBuffer =
  Buffer.from(
    await xlsxResponse.arrayBuffer()
  );

console.log(
  `HTTP:  ${xlsxResponse.status}`
);

console.log(
  `Bytes: ${xlsxBuffer.length}`
);

if (
  !xlsxResponse.ok ||
  xlsxBuffer[0] !== 0x50 ||
  xlsxBuffer[1] !== 0x4b
) {
  throw new Error(
    'Programme XLSX invalid'
  );
}

/*
 * Keep V5.147 dependency-free:
 *
 * Search XML strings directly inside XLSX is not reliable because
 * sheet data is ZIP-compressed. Use Python stdlib once, with XLSX
 * bytes written to a temporary file only.
 *
 * The file is deleted immediately after extraction.
 */
const tmp =
  `/tmp/v5147-lithuania-programmes-${process.pid}.xlsx`;

fs.writeFileSync(
  tmp,
  xlsxBuffer
);

const { spawnSync } =
  await import(
    'node:child_process'
  );

const py =
  spawnSync(
    'python3',
    [
      '-c',
      String.raw`
import sys, zipfile, re, xml.etree.ElementTree as ET

path=sys.argv[1]

NS={"m":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}

with zipfile.ZipFile(path) as z:
    shared=[]
    if "xl/sharedStrings.xml" in z.namelist():
        root=ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.findall("m:si", NS):
            shared.append("".join(
                n.text or ""
                for n in si.iter()
                if n.tag.endswith("}t")
            ))

    root=ET.fromstring(z.read("xl/worksheets/sheet0.xml"))

    for cell in root.findall(".//m:c", NS):
        typ=cell.attrib.get("t")
        node=cell.find("m:v", NS)

        if node is None:
            continue

        value=node.text or ""

        if typ=="s":
            try:
                value=shared[int(value)]
            except:
                pass

        if re.fullmatch(r"\d{4}[A-Z]{2}\d{3}", value.strip()):
            print(value.strip())
`,
      tmp
    ],
    {
      encoding:
        'utf8'
    }
  );

fs.unlinkSync(
  tmp
);

if (
  py.status !== 0
) {
  throw new Error(
    `Python XLSX parse failed: ${py.stderr}`
  );
}

const programmeCodes =
  py.stdout
    .split(/\r?\n/)
    .map(
      x => x.trim()
    )
    .filter(Boolean);

const officialCodeSet =
  new Set(
    programmeCodes
  );

const matches = [];
const missing = [];

for (
  const code
  of uniqueSubsearchCodes
) {
  if (
    officialCodeSet.has(code)
  ) {
    matches.push(code);
  } else {
    missing.push(code);
  }
}

const allCodesMatched =
  uniqueSubsearchCodes.length > 0 &&
  missing.length === 0;

console.log('');
console.log('=== CROSSCHECK ===');

console.log(
  `Official XLSX code occurrences: ${programmeCodes.length}`
);

console.log(
  `Official XLSX unique codes:      ${officialCodeSet.size}`
);

console.log(
  `Provider unique codes:           ${uniqueSubsearchCodes.length}`
);

console.log(
  `Matched codes:                   ${matches.length}`
);

console.log(
  `Missing from XLSX:               ${missing.length}`
);

console.log(
  `All provider codes matched:      ${allCodesMatched}`
);

if (missing.length) {
  console.log(
    `Missing: ${JSON.stringify(missing)}`
  );
}

/*
 * Is this subsearch complete, or only first page?
 */
const subsearchComplete =
  displayedTotal !== null &&
  displayedTotal ===
    uniqueSubsearchCodes.length;

console.log('');
console.log('=== SUBSEARCH COMPLETENESS ===');

console.log(
  `Displayed total: ${displayedTotal ?? 'UNKNOWN'}`
);

console.log(
  `Unique codes:    ${uniqueSubsearchCodes.length}`
);

console.log(
  `Complete page:   ${subsearchComplete}`
);

let status =
  'PROVIDER_PROGRAMME_CROSSCHECK_NEEDS_REVIEW';

if (
  allCodesMatched &&
  subsearchComplete
) {
  status =
    'PROVIDER_PROGRAMME_MAPPING_VERIFIED';
} else if (
  allCodesMatched
) {
  status =
    'PROVIDER_PROGRAMME_MAPPING_VERIFIED_PARTIAL_PAGE';
}

const report = {
  version:
    'V5.147',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  provider: {
    title:
      selected.provider.text,

    key:
      selected.provider.key,

    url:
      selected.provider.url,

    legalEntityCode:
      selected.higherEd[
        'Code of legal entity'
      ] ??
      selected.higherEd.legalEntityCode ??
      null
  },

  providerProgrammeSubsearch:
    programmeLinks[0].url,

  displayedProgrammeTotal:
    displayedTotal,

  uniqueProviderProgrammeCodes:
    uniqueSubsearchCodes.length,

  providerProgrammeCodes:
    uniqueSubsearchCodes,

  officialProgrammeXlsx: {
    codeOccurrences:
      programmeCodes.length,

    uniqueCodes:
      officialCodeSet.size
  },

  crosscheck: {
    matched:
      matches.length,

    missing:
      missing,

    allCodesMatched,

    subsearchComplete
  },

  requests: {
    providerDetail:
      1,

    programmeSubsearch:
      1,

    programmeXlsx:
      1,

    total:
      3
  },

  providerCollection:
    false,

  programmeCollection:
    false,

  pagination:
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
console.log(' V5.147 RESULT');
console.log('======================================');

console.log(
  `Provider:             ${selected.provider.text}`
);

console.log(
  `Provider programmes:  ${uniqueSubsearchCodes.length}`
);

console.log(
  `Displayed total:      ${displayedTotal ?? 'UNKNOWN'}`
);

console.log(
  `Matched to XLSX:      ${matches.length}`
);

console.log(
  `Missing from XLSX:    ${missing.length}`
);

console.log(
  `Subsearch complete:   ${subsearchComplete}`
);

console.log(
  `Status:               ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE VERIFIED HIGHER-ED PROVIDER ONLY');
console.log('🔒 ONE PROVIDER DETAIL GET');
console.log('🔒 ONE PROGRAMME SUBSEARCH GET');
console.log('🔒 ONE OFFICIAL PROGRAMME XLSX GET');
console.log('🔒 XLSX TEMP FILE DELETED');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO SECOND PROVIDER');
console.log('🔒 NO PROVIDER COLLECTION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
