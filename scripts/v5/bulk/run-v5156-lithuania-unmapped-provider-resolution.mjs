import fs from 'node:fs';
import { chromium } from 'playwright';

const INPUT =
  'scripts/data/v5-compliance/v5155-lithuania-unmapped-programmes-audit.json';

const PROVIDERS =
  'scripts/data/v5-discovery/v5151-lithuania-higher-ed-provider-key-resolution.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5156-lithuania-unmapped-provider-resolution.json';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

function clean(v = '') {
  return String(v)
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

console.log('');
console.log('======================================');
console.log(' V5.156 LITHUANIA 11 UNMAPPED PROVIDERS');
console.log('======================================');

const audit =
  JSON.parse(
    fs.readFileSync(
      INPUT,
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

const missingCodes =
  audit?.reconciliation?.missingCodes ?? [];

const missingRows =
  audit?.unmapped?.rows ?? [];

if (
  missingCodes.length !== 11
) {
  throw new Error(
    `Expected 11 missing codes, got ${missingCodes.length}`
  );
}

const knownProviders =
  providerState.resolved ?? [];

if (
  knownProviders.length !== 52
) {
  throw new Error(
    `Expected 52 resolved providers, got ${knownProviders.length}`
  );
}

const knownByTitle =
  new Map();

const knownByKey =
  new Map();

for (
  const provider
  of knownProviders
) {
  knownByTitle.set(
    norm(
      provider.title
    ),
    provider
  );

  knownByKey.set(
    String(
      provider.aikosKey
    ),
    provider
  );
}

const metadataByCode =
  new Map(
    missingRows.map(
      row => [
        row.nationalCode,
        row
      ]
    )
  );

console.log('');
console.log('=== SCOPE ===');

console.log(
  `Missing codes:   ${missingCodes.length}`
);

console.log(
  `Known providers: ${knownProviders.length}`
);

const browser =
  await chromium.launch({
    headless: true
  });

const context =
  await browser.newContext({
    locale: 'en-US'
  });

const page =
  await context.newPage();

const results = [];

let searches = 0;

try {
  for (
    let index = 0;
    index < missingCodes.length;
    index++
  ) {
    const code =
      missingCodes[index];

    const programme =
      metadataByCode.get(
        code
      ) ?? null;

    console.log('');
    console.log('--------------------------------------');
    console.log(
      `[${index + 1}/11] ${code}`
    );

    if (programme) {
      console.log(
        `Programme: ${programme.programme}`
      );
    }

    /*
     * Fresh page state each time.
     */
    const response =
      await page.goto(
        PAGE,
        {
          waitUntil:
            'domcontentloaded',

          timeout:
            60000
        }
      );

    if (
      !response ||
      !response.ok()
    ) {
      results.push({
        nationalCode:
          code,

        programme,

        status:
          'LISTING_HTTP_FAILURE',

        http:
          response?.status() ?? null
      });

      console.log(
        `❌ Listing HTTP ${response?.status() ?? 'UNKNOWN'}`
      );

      continue;
    }

    /*
     * National code input discovered previously.
     */
    const codeInput =
      page.locator(
        '#ProgramosValstybiniuKoduIstorija_F'
      );

    if (
      await codeInput.count() !== 1 ||
      !await codeInput.isVisible()
    ) {
      results.push({
        nationalCode:
          code,

        programme,

        status:
          'CODE_INPUT_NOT_FOUND'
      });

      console.log(
        '❌ National code input not found'
      );

      continue;
    }

    await codeInput.fill(
      code
    );

    /*
     * Find search control.
     */
    const searchCandidates = [
      page.getByRole(
        'button',
        {
          name:
            /^search$/i
        }
      ),

      page.locator(
        'input[type="submit"][value*="Search" i]'
      ),

      page.locator(
        'input[type="button"][value*="Search" i]'
      ),

      page.locator(
        'a'
      ).filter({
        hasText:
          /^Search$/i
      })
    ];

    let searchControl =
      null;

    for (
      const candidate
      of searchCandidates
    ) {
      try {
        if (
          await candidate.count() &&
          await candidate.first().isVisible()
        ) {
          searchControl =
            candidate.first();

          break;
        }
      } catch {}
    }

    if (!searchControl) {
      results.push({
        nationalCode:
          code,

        programme,

        status:
          'SEARCH_CONTROL_NOT_FOUND'
      });

      console.log(
        '❌ Search control not found'
      );

      continue;
    }

    searches++;

    await searchControl.click();

    await page.waitForTimeout(
      1500
    );

    try {
      await page.waitForFunction(
        () => {
          const lp =
            document.querySelector(
              '#SearchResult_LP'
            );

          if (!lp) {
            return true;
          }

          const style =
            getComputedStyle(lp);

          return (
            style.display === 'none' ||
            style.visibility === 'hidden'
          );
        },
        {
          timeout:
            20000
        }
      );
    } catch {}

    const html =
      await page.content();

    /*
     * Visible result rows.
     */
    const rows =
      await page.locator(
        'tr[id^="SearchResult_DXDataRow"]'
      ).evaluateAll(
        els =>
          els.map(
            tr => ({
              text:
                (
                  tr.innerText ||
                  tr.textContent ||
                  ''
                )
                  .replace(/\s+/g, ' ')
                  .trim(),

              html:
                tr.innerHTML
            })
          )
      );

    /*
     * Programme result links.
     */
    const programmeLinks =
      await page.locator(
        'a[href*="ObjectFormResult.aspx"]'
      ).evaluateAll(
        els =>
          els.map(
            a => ({
              text:
                (
                  a.innerText ||
                  a.textContent ||
                  ''
                )
                  .replace(/\s+/g, ' ')
                  .trim(),

              href:
                a.href
            })
          )
      );

    const parsedProgrammeLinks = [];

    for (
      const item
      of programmeLinks
    ) {
      try {
        const u =
          new URL(
            item.href
          );

        if (
          String(
            u.searchParams.get(
              'o'
            ) ?? ''
          ).toUpperCase() !== 'PROG'
        ) {
          continue;
        }

        parsedProgrammeLinks.push({
          text:
            clean(
              item.text
            ),

          href:
            u.href,

          programmeKey:
            u.searchParams.get(
              'key'
            )
        });
      } catch {}
    }

    /*
     * Institution/provider signals exposed in current result HTML.
     */
    const providerSignals = [];

    for (
      const m
      of html.matchAll(
        /ObjectFormResult\.aspx\?([^"'<>]+)/gi
      )
    ) {
      try {
        const raw =
          m[1]
            .replace(/&amp;/gi, '&');

        const u =
          new URL(
            `https://www.aikos.smm.lt/x?${raw}`
          );

        if (
          String(
            u.searchParams.get(
              'o'
            ) ?? ''
          ).toUpperCase() !== 'INST'
        ) {
          continue;
        }

        const key =
          u.searchParams.get(
            'key'
          );

        if (!key) {
          continue;
        }

        providerSignals.push({
          key,

          f:
            u.searchParams.get(
              'f'
            )
        });
      } catch {}
    }

    const uniqueProviderKeys =
      [
        ...new Set(
          providerSignals.map(
            x => x.key
          )
        )
      ];

    /*
     * Try to recover provider titles from visible text.
     * We compare against the 52 verified titles.
     */
    const visibleText =
      rows
        .map(
          r => r.text
        )
        .join(' | ');

    const knownTitleMatches = [];

    for (
      const known
      of knownProviders
    ) {
      const target =
        clean(
          known.title
        );

      if (
        target &&
        visibleText
          .toLowerCase()
          .includes(
            target.toLowerCase()
          )
      ) {
        knownTitleMatches.push({
          title:
            known.title,

          aikosKey:
            String(
              known.aikosKey
            )
        });
      }
    }

    const uniqueKnownTitleMatches =
      [
        ...new Map(
          knownTitleMatches.map(
            item => [
              item.aikosKey,
              item
            ]
          )
        ).values()
      ];

    /*
     * Cross provider keys with known 52.
     */
    const knownKeyMatches =
      uniqueProviderKeys
        .filter(
          key =>
            knownByKey.has(
              key
            )
        )
        .map(
          key => ({
            aikosKey:
              key,

            title:
              knownByKey.get(
                key
              ).title
          })
        );

    const outsideKeys =
      uniqueProviderKeys.filter(
        key =>
          !knownByKey.has(
            key
          )
      );

    /*
     * Conservative classification.
     */
    let status =
      'NO_PROVIDER_SIGNAL';

    if (
      uniqueProviderKeys.length === 1 &&
      knownKeyMatches.length === 1
    ) {
      status =
        'MATCHED_KNOWN_PROVIDER';
    } else if (
      uniqueProviderKeys.length === 1 &&
      outsideKeys.length === 1
    ) {
      status =
        'PROVIDER_OUTSIDE_52';
    } else if (
      uniqueProviderKeys.length > 1
    ) {
      status =
        'AMBIGUOUS_PROVIDER_SIGNALS';
    } else if (
      uniqueKnownTitleMatches.length === 1
    ) {
      status =
        'KNOWN_PROVIDER_TITLE_SIGNAL_ONLY';
    } else if (
      rows.length === 0
    ) {
      status =
        'NO_RESULT_ROWS';
    }

    const record = {
      nationalCode:
        code,

      programme,

      visibleRows:
        rows.map(
          r => r.text
        ),

      programmeLinks:
        parsedProgrammeLinks,

      providerKeys:
        uniqueProviderKeys,

      knownProviderKeyMatches:
        knownKeyMatches,

      outsideProviderKeys:
        outsideKeys,

      knownProviderTitleMatches:
        uniqueKnownTitleMatches,

      status
    };

    results.push(
      record
    );

    console.log(
      `Visible rows:      ${rows.length}`
    );

    console.log(
      `Programme links:   ${parsedProgrammeLinks.length}`
    );

    console.log(
      `Provider keys:     ${JSON.stringify(uniqueProviderKeys)}`
    );

    console.log(
      `Known key matches: ${knownKeyMatches.length}`
    );

    console.log(
      `Outside keys:      ${outsideKeys.length}`
    );

    console.log(
      `Status:            ${status}`
    );
  }
} finally {
  await browser.close();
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
console.log(' RESOLUTION SUMMARY');
console.log('======================================');

console.log(
  `Scope:    ${missingCodes.length}`
);

console.log(
  `Searches: ${searches}`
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
          row.programme?.programme ?? null,

        providerKeys:
          row.providerKeys ?? [],

        knownProviderKeyMatches:
          row.knownProviderKeyMatches ?? [],

        outsideProviderKeys:
          row.outsideProviderKeys ?? [],

        status:
          row.status
      },
      null,
      2
    )
  );
}

const fullyExplained =
  results.every(
    row =>
      [
        'MATCHED_KNOWN_PROVIDER',
        'PROVIDER_OUTSIDE_52'
      ].includes(
        row.status
      )
  );

let finalStatus =
  'LITHUANIA_11_UNMAPPED_PROVIDER_RESOLUTION_NEEDS_REVIEW';

if (
  fullyExplained
) {
  finalStatus =
    'LITHUANIA_11_UNMAPPED_PROVIDERS_EXPLAINED';
}

const report = {
  version:
    'V5.156',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  scope:
    missingCodes.length,

  searches,

  knownProviderScope:
    knownProviders.length,

  results,

  statusCounts:
    Object.fromEntries(
      statusCounts
    ),

  fullyExplained,

  requests: {
    listingLoads:
      searches,

    browserSearches:
      searches,

    programmeDetails:
      0,

    providerDetails:
      0,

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
console.log(' V5.156 RESULT');
console.log('======================================');

console.log(
  `Codes:            ${missingCodes.length}`
);

console.log(
  `Searches:         ${searches}`
);

console.log(
  `Fully explained:  ${fullyExplained}`
);

console.log(
  `Status:           ${finalStatus}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 11 KNOWN UNMAPPED CODES MAX');
console.log('🔒 ONE BROWSER SEARCH PER CODE');
console.log('🔒 ZERO PAGINATION CLICKS');
console.log('🔒 ZERO PROGRAMME DETAIL CLICKS');
console.log('🔒 ZERO PROVIDER DETAIL CLICKS');
console.log('🔒 NO COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
