import fs from 'node:fs';

const SEARCH_RESULTS =
  'scripts/data/v5-discovery/v5156-lithuania-unmapped-provider-resolution.json';

const AUDIT =
  'scripts/data/v5-compliance/v5156b-lithuania-unmapped-resolution-audit.json';

const PROVIDERS =
  'scripts/data/v5-discovery/v5151-lithuania-higher-ed-provider-key-resolution.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5157-lithuania-targeted-programme-provider-resolution.json';

const BASE =
  'https://www.aikos.smm.lt';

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

function decode(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x2f;/gi, '/')
    .replace(/&#47;/gi, '/');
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

console.log('');
console.log('======================================');
console.log(' V5.157 LITHUANIA TARGETED DETAILS');
console.log('======================================');

const searchState =
  JSON.parse(
    fs.readFileSync(
      SEARCH_RESULTS,
      'utf8'
    )
  );

const audit =
  JSON.parse(
    fs.readFileSync(
      AUDIT,
      'utf8'
    )
  );

const providerState =
  JSON.parse(
    fs.readFileSync(
      PROVIDERS,
      'utf8'
    )
  );

const allRows =
  searchState.results ?? [];

const knownProviders =
  providerState.resolved ?? [];

if (allRows.length !== 11) {
  throw new Error(
    `Expected 11 V5.156 rows, got ${allRows.length}`
  );
}

if (knownProviders.length !== 52) {
  throw new Error(
    `Expected 52 known providers, got ${knownProviders.length}`
  );
}

/*
 * Only statuses identified by V5.156B as needing targeted detail.
 */
const TARGET_STATUSES = new Set([
  'KNOWN_PROVIDER_TITLE_SIGNAL_ONLY',
  'AMBIGUOUS_PROVIDER_SIGNALS',
  'NO_PROVIDER_SIGNAL'
]);

const targets =
  allRows.filter(
    row =>
      TARGET_STATUSES.has(
        row.status
      )
  );

console.log('');
console.log('=== TARGET SCOPE ===');

console.log(
  `All unresolved codes: ${allRows.length}`
);

console.log(
  `Targeted detail cases:${targets.length}`
);

for (const row of targets) {
  console.log(
    `${row.nationalCode} | ${row.status}`
  );
}

/*
 * Known provider lookup.
 */
const knownByTitle =
  new Map();

for (const provider of knownProviders) {
  knownByTitle.set(
    norm(provider.title),
    provider
  );
}

/*
 * Conservative programme-link preflight.
 *
 * Do NOT fetch unless exactly one unique PROG key exists.
 */
const preflight = [];

for (const row of targets) {
  const links =
    row.programmeLinks ?? [];

  const byKey =
    new Map();

  for (const link of links) {
    const key =
      String(
        link.programmeKey ?? ''
      ).trim();

    if (!key) {
      continue;
    }

    if (!byKey.has(key)) {
      byKey.set(
        key,
        link
      );
    }
  }

  const uniqueLinks =
    [...byKey.values()];

  preflight.push({
    nationalCode:
      row.nationalCode,

    programme:
      row.programme?.programme ??
      null,

    priorStatus:
      row.status,

    uniqueProgrammeKeys:
      [...byKey.keys()],

    uniqueProgrammeLinks:
      uniqueLinks
  });
}

console.log('');
console.log('=== PROGRAMME DETAIL PREFLIGHT ===');

for (const item of preflight) {
  console.log('');
  console.log(
    `${item.nationalCode} | keys=${item.uniqueProgrammeKeys.length}`
  );

  console.log(
    JSON.stringify(
      item.uniqueProgrammeKeys
    )
  );
}

const safeTargets =
  preflight.filter(
    x =>
      x.uniqueProgrammeKeys.length === 1
  );

const unsafeTargets =
  preflight.filter(
    x =>
      x.uniqueProgrammeKeys.length !== 1
  );

console.log('');
console.log('=== SAFETY GATE ===');

console.log(
  `Safe exact programme keys: ${safeTargets.length}`
);

console.log(
  `Skipped ambiguous/none:    ${unsafeTargets.length}`
);

const results = [];
let programmeDetailRequests = 0;
let providerSubsearchRequests = 0;

for (
  let i = 0;
  i < safeTargets.length;
  i++
) {
  const item =
    safeTargets[i];

  const programmeKey =
    item.uniqueProgrammeKeys[0];

  /*
   * Rebuild canonical programme detail URL from exact recovered key.
   */
  const detailUrl =
    `${BASE}/en/Study/_layouts/15/Asw.Aikos.RegisterSearch/` +
    `ObjectFormResult.aspx?o=PROG&f=ProgEn&key=${encodeURIComponent(programmeKey)}&pt=of`;

  console.log('');
  console.log('--------------------------------------');
  console.log(
    `[${i + 1}/${safeTargets.length}] ${item.nationalCode}`
  );

  console.log(
    `Programme key: ${programmeKey}`
  );

  console.log('');
  console.log('=== PROGRAMME DETAIL ===');

  let detailResponse;
  let detailHtml;

  try {
    detailResponse =
      await fetch(
        detailUrl,
        {
          redirect: 'follow',

          headers: {
            'User-Agent':
              'UniMatch-V5.157/1.0',

            Accept:
              'text/html,application/xhtml+xml'
          }
        }
      );

    programmeDetailRequests++;

    detailHtml =
      await detailResponse.text();

    console.log(
      `HTTP:  ${detailResponse.status}`
    );

    console.log(
      `Bytes: ${Buffer.byteLength(detailHtml)}`
    );

    if (!detailResponse.ok) {
      throw new Error(
        `Programme detail HTTP ${detailResponse.status}`
      );
    }
  } catch (error) {
    results.push({
      ...item,

      programmeKey,

      detailUrl,

      status:
        'PROGRAMME_DETAIL_FAILURE',

      error:
        String(
          error?.message ?? error
        )
    });

    continue;
  }

  /*
   * Verify code is actually present on detail page.
   */
  const codePresent =
    detailHtml.includes(
      item.nationalCode
    );

  console.log(
    `National code present: ${codePresent}`
  );

  if (!codePresent) {
    results.push({
      ...item,

      programmeKey,

      detailUrl,

      codePresent,

      status:
        'PROGRAMME_DETAIL_CODE_MISMATCH'
    });

    continue;
  }

  /*
   * Find provider subsearch:
   * o=PROG
   * key=current programme key
   * searchCode=InstProgPazEn
   */
  const subsearchSignals = [];

  for (
    const m
    of detailHtml.matchAll(
      /(?:href=["']([^"']*ObjectFormSubsearchResult\.aspx[^"']*)["']|([^\s"'<>]*ObjectFormSubsearchResult\.aspx[^\s"'<>]*))/gi
    )
  ) {
    const raw =
      decode(
        m[1] ??
        m[2] ??
        ''
      );

    if (!raw) {
      continue;
    }

    try {
      const u =
        new URL(
          raw,
          detailResponse.url
        );

      subsearchSignals.push({
        url:
          u.href,

        o:
          u.searchParams.get(
            'o'
          ),

        f:
          u.searchParams.get(
            'f'
          ),

        key:
          u.searchParams.get(
            'key'
          ),

        searchCode:
          u.searchParams.get(
            'searchCode'
          ) ??
          u.searchParams.get(
            'searchcode'
          ),

        ro:
          u.searchParams.get(
            'ro'
          ),

        ctx_of:
          u.searchParams.get(
            'ctx_of'
          ),

        pt:
          u.searchParams.get(
            'pt'
          )
      });
    } catch {}
  }

  const uniqueSignals =
    [
      ...new Map(
        subsearchSignals.map(
          x => [
            x.url,
            x
          ]
        )
      ).values()
    ];

  const providerCandidates =
    uniqueSignals.filter(
      x =>
        String(
          x.o ?? ''
        ).toUpperCase() ===
          'PROG' &&
        String(
          x.key ?? ''
        ) ===
          programmeKey &&
        String(
          x.searchCode ?? ''
        ).toLowerCase() ===
          'instprogpazen'
    );

  console.log(
    `Provider subsearch candidates: ${providerCandidates.length}`
  );

  if (
    providerCandidates.length !== 1
  ) {
    results.push({
      ...item,

      programmeKey,

      detailUrl,

      codePresent,

      subsearchCandidates:
        providerCandidates,

      status:
        'PROVIDER_SUBSEARCH_NEEDS_REVIEW'
    });

    continue;
  }

  /*
   * Exactly ONE provider subsearch GET.
   */
  const providerUrl =
    providerCandidates[0].url;

  console.log('');
  console.log('=== PROVIDER SUBSEARCH ===');

  let subResponse;
  let subHtml;

  try {
    subResponse =
      await fetch(
        providerUrl,
        {
          redirect:
            'follow',

          headers: {
            'User-Agent':
              'UniMatch-V5.157/1.0',

            Accept:
              'text/html,application/xhtml+xml',

            Referer:
              detailResponse.url
          }
        }
      );

    providerSubsearchRequests++;

    subHtml =
      await subResponse.text();

    console.log(
      `HTTP:  ${subResponse.status}`
    );

    console.log(
      `Bytes: ${Buffer.byteLength(subHtml)}`
    );

    if (!subResponse.ok) {
      throw new Error(
        `Provider subsearch HTTP ${subResponse.status}`
      );
    }
  } catch (error) {
    results.push({
      ...item,

      programmeKey,

      detailUrl,

      providerSubsearchUrl:
        providerUrl,

      status:
        'PROVIDER_SUBSEARCH_FAILURE',

      error:
        String(
          error?.message ?? error
        )
    });

    continue;
  }

  /*
   * Parse table rows.
   */
  const tableRows = [];

  for (
    const tr
    of subHtml.matchAll(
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
      tableRows.push(
        cells
      );
    }
  }

  /*
   * Provider rows are normally:
   * [Title, Address, Programme issued certificates]
   *
   * Exclude header, Total, Loading rows.
   */
  const providerRows =
    tableRows.filter(
      cells => {
        if (
          cells.length < 2
        ) {
          return false;
        }

        const first =
          clean(
            cells[0]
          );

        if (
          /^Title$/i.test(first) ||
          /^Total:/i.test(first) ||
          /^Loading/i.test(first)
        ) {
          return false;
        }

        return true;
      }
    );

  console.log(
    `Parsed provider rows: ${providerRows.length}`
  );

  /*
   * Match exact normalized provider titles against known 52.
   */
  const parsedProviders =
    providerRows.map(
      cells => {
        const title =
          clean(
            cells[0]
          );

        const address =
          clean(
            cells[1] ?? ''
          );

        const certificate =
          clean(
            cells[2] ?? ''
          );

        const known =
          knownByTitle.get(
            norm(title)
          ) ?? null;

        return {
          title,

          address,

          certificate,

          knownProvider:
            known
              ? {
                  aikosKey:
                    String(
                      known.aikosKey
                    ),

                  title:
                    known.title
                }
              : null
        };
      }
    );

  const knownMatches =
    parsedProviders.filter(
      x =>
        x.knownProvider
    );

  const outsideProviders =
    parsedProviders.filter(
      x =>
        !x.knownProvider
    );

  /*
   * Displayed total.
   */
  const totalMatch =
    clean(
      subHtml
    ).match(
      /\bTotal:\s*(\d+)/i
    );

  const displayedTotal =
    totalMatch
      ? Number(
          totalMatch[1]
        )
      : null;

  console.log(
    `Displayed provider total: ${displayedTotal ?? 'UNKNOWN'}`
  );

  console.log(
    `Known providers:          ${knownMatches.length}`
  );

  console.log(
    `Outside providers:        ${outsideProviders.length}`
  );

  let status =
    'TARGETED_PROVIDER_RESULT_NEEDS_REVIEW';

  if (
    parsedProviders.length > 0 &&
    outsideProviders.length === 0
  ) {
    status =
      'TARGETED_PROGRAMME_MATCHED_KNOWN_PROVIDER';
  } else if (
    parsedProviders.length > 0 &&
    knownMatches.length === 0
  ) {
    status =
      'TARGETED_PROGRAMME_PROVIDER_OUTSIDE_52';
  } else if (
    parsedProviders.length > 0 &&
    knownMatches.length > 0 &&
    outsideProviders.length > 0
  ) {
    status =
      'TARGETED_PROGRAMME_MIXED_PROVIDER_SCOPE';
  } else if (
    parsedProviders.length === 0
  ) {
    status =
      'TARGETED_PROGRAMME_NO_PROVIDER_ROWS';
  }

  results.push({
    ...item,

    programmeKey,

    detailUrl,

    codePresent,

    providerSubsearchUrl:
      providerUrl,

    displayedProviderTotal:
      displayedTotal,

    parsedProviders,

    knownProviderCount:
      knownMatches.length,

    outsideProviderCount:
      outsideProviders.length,

    status
  });
}

/*
 * Include skipped unsafe codes explicitly.
 */
for (
  const item
  of unsafeTargets
) {
  results.push({
    ...item,

    status:
      'PROGRAMME_KEY_NOT_DETERMINISTIC'
  });
}

/*
 * Summary.
 */
const statusCounts =
  new Map();

for (
  const row
  of results
) {
  statusCounts.set(
    row.status,
    (
      statusCounts.get(
        row.status
      ) ?? 0
    ) + 1
  );
}

console.log('');
console.log('======================================');
console.log(' TARGETED RESOLUTION SUMMARY');
console.log('======================================');

console.log(
  `Target cases:               ${targets.length}`
);

console.log(
  `Programme detail requests:  ${programmeDetailRequests}`
);

console.log(
  `Provider subsearch requests:${providerSubsearchRequests}`
);

for (
  const [status, count]
  of [...statusCounts.entries()]
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(3)} | ${status}`
  );
}

console.log('');
console.log('=== RESULT DETAILS ===');

for (
  const row
  of results
) {
  console.log('');
  console.log(
    JSON.stringify(
      {
        nationalCode:
          row.nationalCode,

        programme:
          row.programme,

        programmeKey:
          row.programmeKey ??
          null,

        displayedProviderTotal:
          row.displayedProviderTotal ??
          null,

        parsedProviders:
          row.parsedProviders ??
          [],

        status:
          row.status
      },
      null,
      2
    )
  );
}

const unresolvedAfter =
  results.filter(
    row =>
      ![
        'TARGETED_PROGRAMME_MATCHED_KNOWN_PROVIDER',
        'TARGETED_PROGRAMME_PROVIDER_OUTSIDE_52',
        'TARGETED_PROGRAMME_MIXED_PROVIDER_SCOPE'
      ].includes(
        row.status
      )
  );

const complete =
  unresolvedAfter.length === 0;

let finalStatus =
  'LITHUANIA_TARGETED_PROVIDER_RESOLUTION_NEEDS_REVIEW';

if (complete) {
  finalStatus =
    'LITHUANIA_TARGETED_PROVIDER_RESOLUTION_COMPLETE';
}

const report = {
  version:
    'V5.157',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  inputUnmappedCodes:
    11,

  targetedCases:
    targets.length,

  safeProgrammeDetails:
    safeTargets.length,

  skippedUnsafeProgrammeKeys:
    unsafeTargets.length,

  programmeDetailRequests,

  providerSubsearchRequests,

  results,

  statusCounts:
    Object.fromEntries(
      statusCounts
    ),

  unresolvedAfter:
    unresolvedAfter.map(
      x => x.nationalCode
    ),

  complete,

  requests: {
    programmeDetails:
      programmeDetailRequests,

    providerSubsearches:
      providerSubsearchRequests,

    pagination:
      0
  },

  collection:
    false,

  normalization:
    false,

  automaticApproval:
    false,

  status:
    finalStatus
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
console.log(' V5.157 RESULT');
console.log('======================================');

console.log(
  `Target cases:        ${targets.length}`
);

console.log(
  `Safe programme keys: ${safeTargets.length}`
);

console.log(
  `Skipped ambiguous:   ${unsafeTargets.length}`
);

console.log(
  `Programme details:   ${programmeDetailRequests}`
);

console.log(
  `Provider subsearches:${providerSubsearchRequests}`
);

console.log(
  `Unresolved after:    ${unresolvedAfter.length}`
);

console.log(
  `Complete:            ${complete}`
);

console.log(
  `Status:              ${finalStatus}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 V5.156B TARGETED CASES ONLY');
console.log('🔒 EXACTLY ONE PROG KEY REQUIRED');
console.log('🔒 MAX ONE PROGRAMME DETAIL PER SAFE CODE');
console.log('🔒 MAX ONE PROVIDER SUBSEARCH PER SAFE CODE');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO HEURISTIC PROGRAMME SELECTION');
console.log('🔒 NO BULK COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
