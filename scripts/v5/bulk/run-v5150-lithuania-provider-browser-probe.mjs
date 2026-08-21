import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/EducationProviders/SitePages/Home.aspx';

const TARGET =
  'Kaunas University of Technology';

const EXPECTED_KEY =
  '88603090113';

const OUTPUT =
  'scripts/data/v5-discovery/v5150-lithuania-provider-browser-probe.json';

console.log('');
console.log('======================================');
console.log(' V5.150 LITHUANIA PROVIDER BROWSER PROBE');
console.log('======================================');

let chromium;

try {
  ({ chromium } = require('playwright'));
} catch {
  console.log('');
  console.log('Playwright package: NOT AVAILABLE');

  const report = {
    version: 'V5.150',
    countryCode: 'LT',
    country: 'Lithuania',
    targetProvider: TARGET,
    expectedKey: EXPECTED_KEY,
    playwrightAvailable: false,
    browserLaunched: false,
    searchExecuted: false,
    status: 'PLAYWRIGHT_NOT_AVAILABLE'
  };

  fs.writeFileSync(
    OUTPUT,
    JSON.stringify(report, null, 2) + '\n'
  );

  console.log('');
  console.log('======================================');
  console.log(' V5.150 RESULT');
  console.log('======================================');
  console.log('Status: PLAYWRIGHT_NOT_AVAILABLE');
  console.log('');
  console.log(`Created: ${OUTPUT}`);

  process.exit(0);
}

console.log('');
console.log('Playwright package: AVAILABLE');

const browser =
  await chromium.launch({
    headless: true
  });

try {
  const context =
    await browser.newContext({
      locale: 'en-US'
    });

  const page =
    await context.newPage();

  console.log('');
  console.log('=== STEP 1: OPEN PROVIDER SEARCH ===');

  const response =
    await page.goto(
      PAGE,
      {
        waitUntil: 'domcontentloaded',
        timeout: 60000
      }
    );

  console.log(
    `HTTP: ${response?.status() ?? 'UNKNOWN'}`
  );

  /*
   * Discover provider/title input dynamically.
   */
  const inputs =
    await page.locator(
      'input'
    ).evaluateAll(
      els =>
        els.map(
          el => ({
            id: el.id || '',
            name: el.name || '',
            type: el.type || '',
            value: el.value || ''
          })
        )
    );

  const candidates =
    inputs.filter(
      x =>
        /title|name|pavad|instit|provider|teikej/i.test(
          `${x.id} ${x.name}`
        )
    );

  console.log('');
  console.log('=== INPUT CANDIDATES ===');

  for (
    const item
    of candidates
  ) {
    console.log(
      JSON.stringify(item)
    );
  }

  /*
   * Prefer a visible text input.
   */
  let targetInput = null;

  for (
    const item
    of candidates
  ) {
    if (
      item.type &&
      !['text', 'search'].includes(
        item.type.toLowerCase()
      )
    ) {
      continue;
    }

    const selector =
      item.id
        ? `input[id=${JSON.stringify(item.id)}]`
        : item.name
          ? `input[name=${JSON.stringify(item.name)}]`
          : null;

    if (!selector) {
      continue;
    }

    try {
      const locator =
        page.locator(selector);

      if (
        await locator.count() &&
        await locator.first().isVisible()
      ) {
        targetInput =
          locator.first();

        break;
      }
    } catch {}
  }

  if (!targetInput) {
    const report = {
      version: 'V5.150',
      countryCode: 'LT',
      country: 'Lithuania',
      targetProvider: TARGET,
      expectedKey: EXPECTED_KEY,
      playwrightAvailable: true,
      browserLaunched: true,
      providerInputFound: false,
      searchExecuted: false,
      status: 'PROVIDER_INPUT_NEEDS_REVIEW'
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
    console.log(' V5.150 STOPPED SAFELY');
    console.log('======================================');
    console.log('Status: PROVIDER_INPUT_NEEDS_REVIEW');

    process.exit(0);
  }

  await targetInput.fill(
    TARGET
  );

  console.log('');
  console.log('=== TARGET ENTERED ===');

  console.log(
    await targetInput.inputValue()
  );

  /*
   * Find visible Search control.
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

  let searchControl = null;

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
    const report = {
      version: 'V5.150',
      countryCode: 'LT',
      country: 'Lithuania',
      targetProvider: TARGET,
      expectedKey: EXPECTED_KEY,
      providerInputFound: true,
      searchExecuted: false,
      status: 'SEARCH_CONTROL_NEEDS_REVIEW'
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
    console.log(' V5.150 STOPPED SAFELY');
    console.log('======================================');
    console.log('Status: SEARCH_CONTROL_NEEDS_REVIEW');

    process.exit(0);
  }

  console.log('');
  console.log('=== STEP 2: ONE SEARCH ===');

  await searchControl.click();

  await page.waitForTimeout(
    4000
  );

  /*
   * Wait for DevExpress loading panel if present.
   */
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

        const s =
          getComputedStyle(lp);

        return (
          s.display === 'none' ||
          s.visibility === 'hidden'
        );
      },
      {
        timeout: 20000
      }
    );
  } catch {}

  const html =
    await page.content();

  const links =
    await page.locator(
      'a[href*="ObjectFormResult.aspx"]'
    ).evaluateAll(
      els =>
        els.map(
          a => ({
            text:
              (a.innerText || '')
                .replace(/\s+/g, ' ')
                .trim(),

            href:
              a.href
          })
        )
    );

  const providerLinks =
    links.filter(
      item =>
        /[?&]o=INST(?:&|$)/i.test(
          item.href
        )
    );

  const exactMatches =
    providerLinks.filter(
      item =>
        item.text
          .toLowerCase()
          .includes(
            TARGET.toLowerCase()
          )
    );

  const recoveredKeys =
    [];

  for (
    const item
    of exactMatches
  ) {
    try {
      const u =
        new URL(
          item.href
        );

      const key =
        u.searchParams.get(
          'key'
        );

      if (key) {
        recoveredKeys.push(
          key
        );
      }
    } catch {}
  }

  const uniqueKeys =
    [...new Set(
      recoveredKeys
    )];

  const expectedKeyPresent =
    uniqueKeys.includes(
      EXPECTED_KEY
    );

  console.log('');
  console.log('=== RESULTS ===');

  console.log(
    `Provider links: ${providerLinks.length}`
  );

  console.log(
    `Exact matches:  ${exactMatches.length}`
  );

  console.log(
    `Recovered keys: ${JSON.stringify(uniqueKeys)}`
  );

  console.log(
    `Expected key present: ${expectedKeyPresent}`
  );

  let status =
    'PROVIDER_BROWSER_SEARCH_NEEDS_REVIEW';

  if (
    expectedKeyPresent
  ) {
    status =
      'PROVIDER_BROWSER_KEY_VERIFIED';
  } else if (
    uniqueKeys.length === 1
  ) {
    status =
      'PROVIDER_BROWSER_SINGLE_KEY_FOUND';
  }

  const report = {
    version:
      'V5.150',

    generated_at:
      new Date().toISOString(),

    countryCode:
      'LT',

    country:
      'Lithuania',

    targetProvider:
      TARGET,

    expectedKey:
      EXPECTED_KEY,

    playwrightAvailable:
      true,

    browserLaunched:
      true,

    providerInputFound:
      true,

    searchExecuted:
      true,

    searchClicks:
      1,

    providerLinks:
      providerLinks.slice(
        0,
        50
      ),

    exactMatches,

    recoveredKeys:
      uniqueKeys,

    expectedKeyPresent,

    paginationClicks:
      0,

    providerDetailClicks:
      0,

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
  console.log(' V5.150 RESULT');
  console.log('======================================');

  console.log(
    `Recovered keys: ${JSON.stringify(uniqueKeys)}`
  );

  console.log(
    `Expected key:   ${expectedKeyPresent}`
  );

  console.log(
    `Status:         ${status}`
  );

  console.log('');
  console.log(
    `Created: ${OUTPUT}`
  );
} finally {
  await browser.close();
}

console.log('');
console.log('🔒 ONE BROWSER SESSION');
console.log('🔒 ONE PROVIDER SEARCH');
console.log('🔒 TARGET KTU ONLY');
console.log('🔒 ZERO PAGINATION CLICKS');
console.log('🔒 ZERO PROVIDER DETAIL CLICKS');
console.log('🔒 NO COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
