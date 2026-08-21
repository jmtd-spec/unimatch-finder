import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx';

const TARGET_CODE =
  '6213PX003';

const EXPECTED_KEY =
  '42480';

const OUTPUT =
  'scripts/data/v5-discovery/v5143-lithuania-browser-search-probe.json';

console.log('');
console.log('======================================');
console.log(' V5.143 LITHUANIA BROWSER SEARCH PROBE');
console.log('======================================');

/*
 * Safety gate: do not install anything automatically.
 */
let chromium;

try {
  ({ chromium } = require('playwright'));
} catch {
  console.log('');
  console.log('Playwright package: NOT AVAILABLE');
  console.log('Browser launched:   false');

  const report = {
    version: 'V5.143',
    countryCode: 'LT',
    country: 'Lithuania',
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
  console.log(' V5.143 RESULT');
  console.log('======================================');
  console.log('Status: PLAYWRIGHT_NOT_AVAILABLE');

  console.log('');
  console.log(`Created: ${OUTPUT}`);

  console.log('');
  console.log('🔒 NOTHING INSTALLED');
  console.log('🔒 ZERO SEARCH REQUESTS');
  console.log('🔒 ZERO PAGINATION');
  console.log('🔒 NO PROGRAMME COLLECTION');

  process.exit(0);
}

console.log('');
console.log('Playwright package: AVAILABLE');

const browser =
  await chromium.launch({
    headless: true
  });

let page;

try {
  const context =
    await browser.newContext({
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 ' +
        '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',

      locale: 'en-US'
    });

  page =
    await context.newPage();

  /*
   * Observe requests only for audit.
   * Do not trigger anything except the single intended search.
   */
  const network = [];

  page.on(
    'request',
    request => {
      network.push({
        method: request.method(),
        url: request.url(),
        resourceType: request.resourceType()
      });
    }
  );

  console.log('');
  console.log('=== STEP 1: OPEN OFFICIAL PAGE ===');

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

  console.log(
    `URL:  ${page.url()}`
  );

  /*
   * Wait for exact official filter.
   */
  const codeSelector =
    '#ProgramosValstybiniuKoduIstorija_F';

  await page.waitForSelector(
    codeSelector,
    {
      state: 'visible',
      timeout: 30000
    }
  );

  console.log('');
  console.log('=== FILTER ===');

  console.log(
    `National code field: FOUND`
  );

  await page.fill(
    codeSelector,
    TARGET_CODE
  );

  const entered =
    await page.inputValue(
      codeSelector
    );

  console.log(
    `Entered: ${entered}`
  );

  if (
    entered !== TARGET_CODE
  ) {
    throw new Error(
      'National-code field did not retain exact target'
    );
  }

  /*
   * Official Search button discovered in V5.140.
   */
  const searchSelector =
    '#Search';

  await page.waitForSelector(
    searchSelector,
    {
      state: 'visible',
      timeout: 30000
    }
  );

  /*
   * Baseline before search.
   */
  const beforeText =
    await page.locator(
      'body'
    ).innerText();

  const beforeTarget =
    beforeText.includes(
      TARGET_CODE
    );

  console.log('');
  console.log('=== BASELINE ===');
  console.log(
    `Target already visible: ${beforeTarget}`
  );

  console.log('');
  console.log('=== STEP 2: ONE UI SEARCH ===');

  /*
   * Exactly ONE click.
   */
  await page.click(
    searchSelector
  );

  /*
   * Wait for the grid to settle.
   *
   * Do not click pager or any result.
   */
  await page.waitForTimeout(
    4000
  );

  /*
   * Give callback panel extra time if still active.
   */
  try {
    await page.waitForFunction(
      () => {
        const loading =
          document.querySelector(
            '#SearchResult_LP'
          );

        if (!loading) {
          return true;
        }

        const style =
          window.getComputedStyle(
            loading
          );

        return (
          style.display === 'none' ||
          style.visibility === 'hidden'
        );
      },
      {
        timeout: 20000
      }
    );
  } catch {
    // Audit continues; result body will tell us whether it completed.
  }

  const html =
    await page.content();

  const text =
    await page.locator(
      'body'
    ).innerText();

  const codes =
    [
      ...html.matchAll(
        /\b\d{4}[A-Z]{2}\d{3}\b/g
      )
    ].map(
      x => x[0]
    );

  const keys =
    [
      ...html.matchAll(
        /ObjectFormResult\.aspx\?[^"'<>]*?\bkey=(\d+)/gi
      )
    ].map(
      x => x[1]
    );

  const uniqueCodes =
    [...new Set(codes)];

  const uniqueKeys =
    [...new Set(keys)];

  const targetPresent =
    uniqueCodes.includes(
      TARGET_CODE
    );

  const expectedKeyPresent =
    uniqueKeys.includes(
      EXPECTED_KEY
    );

  /*
   * Extract visible grid rows only.
   */
  const rows =
    await page.locator(
      'tr[id^="SearchResult_DXDataRow"]'
    ).allInnerTexts();

  console.log('');
  console.log('=== SEARCH RESULT ===');

  console.log(
    `Visible data rows: ${rows.length}`
  );

  console.log(
    `Unique codes:      ${uniqueCodes.length}`
  );

  console.log(
    `Unique keys:       ${uniqueKeys.length}`
  );

  console.log('');
  console.log('=== TARGET VERIFICATION ===');

  console.log(
    `6213PX003 present: ${targetPresent}`
  );

  console.log(
    `key=42480 present: ${expectedKeyPresent}`
  );

  console.log('');
  console.log('=== VISIBLE ROWS ===');

  for (
    const row
    of rows.slice(0, 20)
  ) {
    console.log(
      JSON.stringify(
        row.replace(/\s+/g, ' ').trim()
      )
    );
  }

  /*
   * Check whether browser received a 403 resource during click.
   * Request events alone do not expose response status, so inspect
   * response events for callback-like POSTs.
   */
  const callbackResponses = [];

  page.on(
    'response',
    async response => {
      const request =
        response.request();

      if (
        request.method() === 'POST'
      ) {
        callbackResponses.push({
          status:
            response.status(),

          url:
            response.url()
        });
      }
    }
  );

  const verified =
    targetPresent &&
    expectedKeyPresent;

  const status =
    verified
      ? 'BROWSER_NATIONAL_CODE_SEARCH_VERIFIED'
      : targetPresent
        ? 'BROWSER_SEARCH_CODE_FOUND_KEY_NEEDS_REVIEW'
        : 'BROWSER_SEARCH_NEEDS_REVIEW';

  const report = {
    version:
      'V5.143',

    generated_at:
      new Date().toISOString(),

    countryCode:
      'LT',

    country:
      'Lithuania',

    targetCode:
      TARGET_CODE,

    expectedKey:
      EXPECTED_KEY,

    playwrightAvailable:
      true,

    browserLaunched:
      true,

    page:
      PAGE,

    listingHttp:
      response?.status() ?? null,

    searchExecuted:
      true,

    searchClicks:
      1,

    visibleRows:
      rows.length,

    uniqueCodes:
      uniqueCodes.length,

    uniqueKeys:
      uniqueKeys.length,

    targetPresent,

    expectedKeyPresent,

    verified,

    sampleCodes:
      uniqueCodes.slice(
        0,
        20
      ),

    sampleKeys:
      uniqueKeys.slice(
        0,
        20
      ),

    sampleRows:
      rows.slice(
        0,
        20
      ),

    observedNetworkRequests:
      network.length,

    paginationClicks:
      0,

    detailClicks:
      0,

    providerClicks:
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
  console.log(' V5.143 RESULT');
  console.log('======================================');

  console.log(
    `Search clicks:    1`
  );

  console.log(
    `Visible rows:     ${rows.length}`
  );

  console.log(
    `Target code:      ${targetPresent}`
  );

  console.log(
    `Expected key:     ${expectedKeyPresent}`
  );

  console.log(
    `Status:           ${status}`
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
console.log('🔒 ONE OFFICIAL LISTING PAGE');
console.log('🔒 ONE SEARCH CLICK ONLY');
console.log('🔒 TARGET 6213PX003 ONLY');
console.log('🔒 ZERO PAGINATION CLICKS');
console.log('🔒 ZERO DETAIL CLICKS');
console.log('🔒 ZERO PROVIDER CLICKS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
