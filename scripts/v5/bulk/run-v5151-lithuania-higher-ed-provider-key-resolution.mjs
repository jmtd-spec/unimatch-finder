import fs from 'node:fs';
import { chromium } from 'playwright';

const INPUT =
  'scripts/data/v5-compliance/v5146b-lithuania-higher-ed-provider-scope.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5151-lithuania-higher-ed-provider-key-resolution.json';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/EducationProviders/SitePages/Home.aspx';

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
console.log(' V5.151 LITHUANIA PROVIDER KEY RESOLUTION');
console.log('======================================');

const state =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const rawProviders =
  state?.higherEducation?.sample ?? [];

const providers =
  rawProviders.map(
    (row, index) => ({
      index:
        index + 1,

      title:
        clean(
          row.Title ??
          row.title
        ),

      legalEntityCode:
        clean(
          row[
            'Code of legal entity'
          ] ??
          row.legalEntityCode
        ),

      address:
        clean(
          row.Address ??
          row.address
        ),

      group:
        clean(
          row.Group ??
          row.group
        ),

      mainType:
        clean(
          row['Main type'] ??
          row.mainType
        )
    })
  );

console.log('');
console.log('=== SCOPE ===');
console.log(
  `Providers: ${providers.length}`
);

if (
  providers.length !== 52
) {
  throw new Error(
    `Expected 52 providers, got ${providers.length}`
  );
}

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

const resolved = [];
const pendingReview = [];
const failed = [];

let searches = 0;

try {
  for (
    let i = 0;
    i < providers.length;
    i++
  ) {
    const provider =
      providers[i];

    console.log('');
    console.log('--------------------------------------');
    console.log(
      `[${i + 1}/${providers.length}] ${provider.title}`
    );

    /*
     * Fresh listing state for each provider.
     *
     * This avoids carrying prior filter/result state between searches.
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
      failed.push({
        ...provider,

        reason:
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
     * Exact title input identified by V5.150.
     */
    const input =
      page.locator(
        '#InstitucijosPavadinimasEn_F_VF_C'
      );

    if (
      await input.count() !== 1 ||
      !await input.isVisible()
    ) {
      failed.push({
        ...provider,

        reason:
          'TITLE_INPUT_NOT_FOUND'
      });

      console.log(
        '❌ Title input not found'
      );

      continue;
    }

    await input.fill(
      provider.title
    );

    /*
     * Search button/control.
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
      failed.push({
        ...provider,

        reason:
          'SEARCH_CONTROL_NOT_FOUND'
      });

      console.log(
        '❌ Search control not found'
      );

      continue;
    }

    searches++;

    await searchControl.click();

    /*
     * Wait for result grid callback to settle.
     */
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

    /*
     * Extract provider links only.
     */
    const links =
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

    const providerLinks =
      [];

    for (
      const item
      of links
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
          ).toUpperCase() !==
          'INST'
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

        providerLinks.push({
          text:
            clean(
              item.text
            ),

          key,

          href:
            u.href,

          normalizedTitle:
            norm(
              item.text
            )
        });
      } catch {}
    }

    /*
     * De-duplicate identical title/key results.
     */
    const uniqueLinks =
      [
        ...new Map(
          providerLinks.map(
            item => [
              `${item.key}|${item.normalizedTitle}`,
              item
            ]
          )
        ).values()
      ];

    const targetNorm =
      norm(
        provider.title
      );

    const exact =
      uniqueLinks.filter(
        item =>
          item.normalizedTitle ===
          targetNorm
      );

    const exactKeys =
      [
        ...new Set(
          exact.map(
            item => item.key
          )
        )
      ];

    console.log(
      `Results: ${uniqueLinks.length}`
    );

    console.log(
      `Exact title matches: ${exact.length}`
    );

    console.log(
      `Exact keys: ${JSON.stringify(exactKeys)}`
    );

    if (
      exact.length === 1 &&
      exactKeys.length === 1
    ) {
      resolved.push({
        ...provider,

        aikosKey:
          exactKeys[0],

        matchedTitle:
          exact[0].text,

        providerUrl:
          exact[0].href,

        identityMethod:
          'EXACT_NORMALIZED_TITLE',

        status:
          'RESOLVED'
      });

      console.log(
        `✅ ${exactKeys[0]}`
      );
    } else {
      pendingReview.push({
        ...provider,

        resultCount:
          uniqueLinks.length,

        exactMatches:
          exact,

        exactKeys,

        results:
          uniqueLinks.slice(
            0,
            100
          ),

        reason:
          exact.length === 0
            ? 'NO_EXACT_TITLE_MATCH'
            : 'AMBIGUOUS_EXACT_TITLE_MATCH',

        status:
          'PENDING_REVIEW'
      });

      console.log(
        '⚠️ Pending review'
      );
    }
  }
} finally {
  await browser.close();
}

/*
 * Global identity audit.
 */
const keys =
  resolved.map(
    x => x.aikosKey
  );

const uniqueKeys =
  new Set(keys);

const duplicateKeyGroups =
  new Map();

for (
  const row
  of resolved
) {
  if (
    !duplicateKeyGroups.has(
      row.aikosKey
    )
  ) {
    duplicateKeyGroups.set(
      row.aikosKey,
      []
    );
  }

  duplicateKeyGroups
    .get(
      row.aikosKey
    )
    .push(
      row
    );
}

const duplicatedKeys =
  [
    ...duplicateKeyGroups.entries()
  ].filter(
    ([, rows]) =>
      rows.length > 1
  );

console.log('');
console.log('======================================');
console.log(' RESOLUTION SUMMARY');
console.log('======================================');

console.log(
  `Scope:          ${providers.length}`
);

console.log(
  `Searches:       ${searches}`
);

console.log(
  `Resolved:       ${resolved.length}`
);

console.log(
  `Pending review: ${pendingReview.length}`
);

console.log(
  `Failed:         ${failed.length}`
);

console.log(
  `Unique keys:    ${uniqueKeys.size}`
);

console.log(
  `Duplicate keys: ${duplicatedKeys.length}`
);

if (
  pendingReview.length
) {
  console.log('');
  console.log('=== PENDING REVIEW ===');

  for (
    const item
    of pendingReview
  ) {
    console.log('');
    console.log(
      JSON.stringify(
        {
          title:
            item.title,

          reason:
            item.reason,

          exactKeys:
            item.exactKeys,

          resultCount:
            item.resultCount
        },
        null,
        2
      )
    );
  }
}

if (
  failed.length
) {
  console.log('');
  console.log('=== FAILED ===');

  for (
    const item
    of failed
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
}

if (
  duplicatedKeys.length
) {
  console.log('');
  console.log('=== DUPLICATE KEY GROUPS ===');

  for (
    const [key, rows]
    of duplicatedKeys
  ) {
    console.log('');
    console.log(
      `KEY ${key}`
    );

    for (
      const row
      of rows
    ) {
      console.log(
        row.title
      );
    }
  }
}

const complete =
  resolved.length ===
    providers.length &&
  pendingReview.length === 0 &&
  failed.length === 0;

const identitiesUnique =
  uniqueKeys.size ===
    resolved.length;

let status =
  'HIGHER_ED_PROVIDER_KEYS_NEED_REVIEW';

if (
  complete &&
  identitiesUnique
) {
  status =
    'HIGHER_ED_PROVIDER_KEYS_RESOLVED';
} else if (
  resolved.length > 0
) {
  status =
    'HIGHER_ED_PROVIDER_KEYS_PARTIALLY_RESOLVED';
}

const report = {
  version:
    'V5.151',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS Education Providers browser search',

  identityRule:
    'EXACT_NORMALIZED_TITLE_ONLY',

  scope:
    providers.length,

  searches,

  resolvedCount:
    resolved.length,

  pendingReviewCount:
    pendingReview.length,

  failedCount:
    failed.length,

  uniqueKeys:
    uniqueKeys.size,

  duplicateKeyGroups:
    duplicatedKeys.map(
      ([key, rows]) => ({
        key,

        titles:
          rows.map(
            x => x.title
          )
      })
    ),

  complete,

  identitiesUnique,

  resolved,

  pendingReview,

  failed,

  requests: {
    listingLoads:
      searches,

    browserSearches:
      searches,

    providerDetails:
      0,

    programmeSubsearches:
      0,

    exports:
      0
  },

  paginationClicks:
    0,

  providerDetailClicks:
    0,

  programmeCollection:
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
console.log(' V5.151 RESULT');
console.log('======================================');

console.log(
  `Providers:       ${providers.length}`
);

console.log(
  `Resolved:        ${resolved.length}`
);

console.log(
  `Pending review:  ${pendingReview.length}`
);

console.log(
  `Failed:          ${failed.length}`
);

console.log(
  `Unique keys:     ${uniqueKeys.size}`
);

console.log(
  `Complete:        ${complete}`
);

console.log(
  `Identity unique: ${identitiesUnique}`
);

console.log(
  `Status:          ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 AIKOS PROVIDER SEARCH ONLY');
console.log('🔒 52 PRE-VERIFIED HIGHER-ED PROVIDERS MAX');
console.log('🔒 EXACT NORMALIZED TITLE ONLY');
console.log('🔒 ZERO HEURISTIC KEY SELECTION');
console.log('🔒 ZERO PAGINATION CLICKS');
console.log('🔒 ZERO PROVIDER DETAIL CLICKS');
console.log('🔒 ZERO PROGRAMME REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
