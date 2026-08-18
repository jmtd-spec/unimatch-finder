import fs from 'node:fs';

const registry = JSON.parse(
  fs.readFileSync(
    'scripts/data/europe-university-registry.json',
    'utf8'
  )
);

const PAGES_OUTPUT =
  'scripts/data/catalogue-v3-pages.json';

const PROGRAMS_OUTPUT =
  'scripts/data/catalogue-v3-program-candidates.json';

const FAILURES_OUTPUT =
  'scripts/data/catalogue-v3-failures.json';

const MAX_PAGES_PER_UNIVERSITY = 25;
const MAX_DEPTH = 2;
const REQUEST_TIMEOUT = 15000;
const DELAY_MS = 80;

// --------------------------------------------------
// SIGNALS
// --------------------------------------------------

const DISCOVERY_SIGNAL =
  /\b(program|programme|degree|study|studies|course|courses|bachelor|master|msc|bsc|ba|ma|llm|mba|engineering|management|science|law|admission|education|academic)\b/i;

const STRONG_PROGRAM_SIGNAL =
  /\b(engineering|computer|computing|informatics|software|data science|artificial intelligence|cyber|business|management|economics|finance|accounting|marketing|law|legal|architecture|construction|technology|mathematics|statistics|physics|chemistry|biology|biotechnology|environment|sustainability|international relations|political science|psychology|sociology|communication|logistics|supply chain|education|design|medicine|medical|pharmacy|health|agriculture)\b/i;

const DEGREE_SIGNAL =
  /\b(bachelor(?:'s)?|master(?:'s)?|bsc|msc|ba|ma|mba|llm|undergraduate|postgraduate)\b/i;

const BAD_EXACT =
  /^(home|contact|about|news|events?|apply|apply now|login|log in|menu|search|read more|learn more|more|next|previous|back|facebook|instagram|linkedin|youtube|privacy|cookies?|accessibility)$/i;

const BAD_CONTEXT =
  /\b(cookie|privacy policy|terms of use|news archive|press release|staff directory|vacancies|procurement|library|alumni|campus map|social media|open day|webinar|student life|accommodation|living costs?|scholarship news)\b/i;

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function clean(value = '') {
  return String(value)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&#8217;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ndash;|&#8211;/gi, '–')
    .replace(/&mdash;|&#8212;/gi, '—')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeUrl(value, base) {
  try {
    const url = new URL(value, base);

    if (!['http:', 'https:'].includes(url.protocol))
      return null;

    url.hash = '';

    // Remove common tracking parameters.
    for (const key of [...url.searchParams.keys()]) {
      if (
        /^utm_/i.test(key) ||
        ['fbclid', 'gclid'].includes(key.toLowerCase())
      ) {
        url.searchParams.delete(key);
      }
    }

    return url.href;
  } catch {
    return null;
  }
}

function hostname(value) {
  try {
    return new URL(value)
      .hostname
      .toLowerCase()
      .replace(/^www\./, '');
  } catch {
    return '';
  }
}

function sameDomain(value, officialDomain) {
  const host = hostname(value);

  const official = String(officialDomain || '')
    .toLowerCase()
    .replace(/^www\./, '');

  return (
    host === official ||
    host.endsWith(`.${official}`) ||
    official.endsWith(`.${host}`)
  );
}

function inferLevel(text = '') {
  const t = text.toLowerCase();

  const ug =
    /\bbachelor(?:'s)?\b|\bbsc\b|\bundergraduate\b/.test(t);

  const pg =
    /\bmaster(?:'s)?\b|\bmsc\b|\bmba\b|\bllm\b|\bpostgraduate\b/.test(t);

  // BA/MA are deliberately handled more carefully because
  // they can occur inside ordinary words.
  const ba =
    /(^|[\s,(])ba([\s,).]|$)/i.test(text);

  const ma =
    /(^|[\s,(])ma([\s,).]|$)/i.test(text);

  if ((ug || ba) && !(pg || ma))
    return 'undergraduate';

  if ((pg || ma) && !(ug || ba))
    return 'postgraduate';

  return null;
}

function extractTitle(html) {
  const match =
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

  return clean(match?.[1] || '');
}

function extractAnchors(html, baseUrl) {
  const anchors = [];

  const regex =
    /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while ((match = regex.exec(html))) {
    const url = normalizeUrl(match[1], baseUrl);
    const text = clean(match[2]);

    if (!url || !text)
      continue;

    anchors.push({ url, text });
  }

  return anchors;
}

function extractCandidateTexts(html) {
  const candidates = [];

  // Headings, cards/list-like blocks and anchors.
  const regex =
    /<(h1|h2|h3|h4|li|article|a)\b[^>]*>([\s\S]*?)<\/\1>/gi;

  let match;

  while ((match = regex.exec(html))) {
    const text = clean(match[2]);

    if (!text)
      continue;

    if (text.length < 4 || text.length > 180)
      continue;

    candidates.push(text);
  }

  return [...new Set(candidates)];
}

function looksLikeProgram(text) {
  if (!text)
    return false;

  if (BAD_EXACT.test(text))
    return false;

  if (BAD_CONTEXT.test(text))
    return false;

  const hasDegree = DEGREE_SIGNAL.test(text);
  const hasField = STRONG_PROGRAM_SIGNAL.test(text);

  return hasDegree || hasField;
}

function pagePriority(url, text = '') {
  const combined =
    `${url} ${text}`.toLowerCase();

  let score = 0;

  if (
    /program|programme|degree|study|studies|course/.test(combined)
  ) score += 6;

  if (
    /bachelor|master|undergraduate|postgraduate|msc|bsc/.test(combined)
  ) score += 7;

  if (STRONG_PROGRAM_SIGNAL.test(combined))
    score += 3;

  if (
    /admission|apply|tuition|scholarship/.test(combined)
  ) score += 1;

  if (BAD_CONTEXT.test(combined))
    score -= 10;

  return score;
}

async function fetchHtml(url) {
  const response = await fetch(url, {
    redirect: 'follow',
    headers: {
      'user-agent':
        'Mozilla/5.0 (compatible; UniMatchCatalogue/3.0)',
      accept:
        'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
  });

  if (!response.ok)
    throw new Error(`HTTP ${response.status}`);

  const type =
    response.headers.get('content-type') || '';

  if (!type.includes('text/html'))
    throw new Error(`Non-HTML ${type}`);

  return {
    html: await response.text(),
    finalUrl: response.url,
  };
}

// --------------------------------------------------
// CRAWL
// --------------------------------------------------

const pages = [];
const candidates = [];
const failures = [];

let reachedUniversities = 0;
let universitiesWithCandidates = 0;

for (let universityIndex = 0;
     universityIndex < registry.length;
     universityIndex++) {

  const university = registry[universityIndex];

  console.log(
    `\n[${universityIndex + 1}/${registry.length}] ` +
    `${university.countryCode} | ${university.institution}`
  );

  const visited = new Set();

  const queue = [{
    url: university.website,
    depth: 0,
    priority: 100,
    discoveredFrom: null,
  }];

  let universityReached = false;
  let universityCandidates = 0;

  while (
    queue.length &&
    visited.size < MAX_PAGES_PER_UNIVERSITY
  ) {
    queue.sort((a, b) => b.priority - a.priority);

    const current = queue.shift();

    const normalized =
      normalizeUrl(current.url, university.website);

    if (!normalized || visited.has(normalized))
      continue;

    visited.add(normalized);

    try {
      await sleep(DELAY_MS);

      const { html, finalUrl } =
        await fetchHtml(normalized);

      // Accept final redirected domain as long as it belongs
      // to the original official domain family.
      if (
        !sameDomain(finalUrl, university.officialDomain)
      ) {
        throw new Error(
          `Redirected outside official domain: ${finalUrl}`
        );
      }

      universityReached = true;

      const title = extractTitle(html);

      pages.push({
        institution: university.institution,
        countryCode: university.countryCode,
        officialDomain: university.officialDomain,
        url: finalUrl,
        title,
        depth: current.depth,
        discovered_from: current.discoveredFrom,
      });

      // ----------------------------------------------
      // Extract candidate programme names
      // ----------------------------------------------

      const texts =
        extractCandidateTexts(html);

      for (const text of texts) {
        if (!looksLikeProgram(text))
          continue;

        candidates.push({
          institution: university.institution,
          countryCode: university.countryCode,
          officialDomain: university.officialDomain,
          programCandidate: text,
          degree_level_hint:
            inferLevel(`${text} ${title} ${finalUrl}`),
          source_url: finalUrl,
          discovered_from:
            current.discoveredFrom || university.website,
          page_title: title,
        });

        universityCandidates++;
      }

      // ----------------------------------------------
      // Discover next pages
      // ----------------------------------------------

      if (current.depth >= MAX_DEPTH)
        continue;

      const anchors =
        extractAnchors(html, finalUrl);

      for (const anchor of anchors) {
        if (
          !sameDomain(
            anchor.url,
            university.officialDomain
          )
        ) continue;

        if (
          visited.has(anchor.url)
        ) continue;

        const combined =
          `${anchor.text} ${anchor.url}`;

        if (
          !DISCOVERY_SIGNAL.test(combined)
        ) continue;

        const priority =
          pagePriority(anchor.url, anchor.text);

        if (priority <= 0)
          continue;

        queue.push({
          url: anchor.url,
          depth: current.depth + 1,
          priority,
          discoveredFrom: finalUrl,
        });
      }

    } catch (error) {
      failures.push({
        institution: university.institution,
        countryCode: university.countryCode,
        url: normalized,
        depth: current.depth,
        error: error.message,
      });
    }
  }

  if (universityReached)
    reachedUniversities++;

  if (universityCandidates > 0)
    universitiesWithCandidates++;

  console.log(
    `  pages=${visited.size} ` +
    `candidates=${universityCandidates}`
  );
}

// --------------------------------------------------
// DEDUPLICATION
// --------------------------------------------------

const uniquePages = [
  ...new Map(
    pages.map(row => [
      `${row.institution}|${row.url}`.toLowerCase(),
      row,
    ])
  ).values(),
];

const uniqueCandidates = [
  ...new Map(
    candidates.map(row => [
      (
        `${row.institution}|` +
        `${row.programCandidate}|` +
        `${row.source_url}`
      ).toLowerCase(),
      row,
    ])
  ).values(),
];

// --------------------------------------------------
// OUTPUT
// --------------------------------------------------

fs.writeFileSync(
  PAGES_OUTPUT,
  JSON.stringify(uniquePages, null, 2) + '\n'
);

fs.writeFileSync(
  PROGRAMS_OUTPUT,
  JSON.stringify(uniqueCandidates, null, 2) + '\n'
);

fs.writeFileSync(
  FAILURES_OUTPUT,
  JSON.stringify(failures, null, 2) + '\n'
);

const institutionsWithCandidates =
  new Set(
    uniqueCandidates.map(x => x.institution)
  );

const byCountry = {};

for (const row of uniqueCandidates) {
  byCountry[row.countryCode] =
    (byCountry[row.countryCode] || 0) + 1;
}

console.log('\n========================================');
console.log(' CATALOGUE V3 CRAWL COMPLETE');
console.log('========================================');

console.log(
  `Universities attempted: ${registry.length}`
);

console.log(
  `Universities reached: ${reachedUniversities}`
);

console.log(
  `Universities with programme candidates: ` +
  `${institutionsWithCandidates.size}`
);

console.log(
  `Pages crawled: ${uniquePages.length}`
);

console.log(
  `Programme candidates: ${uniqueCandidates.length}`
);

console.log(
  `Failures: ${failures.length}`
);

console.log('\n=== CANDIDATES BY COUNTRY ===');

for (const [country, count] of
  Object.entries(byCountry).sort()) {
  console.log(`${country}: ${count}`);
}

console.log('\n=== UNIVERSITY COVERAGE ===');

const coverage = {};

for (const row of uniqueCandidates) {
  coverage[row.institution] =
    (coverage[row.institution] || 0) + 1;
}

for (const [institution, count] of
  Object.entries(coverage)
    .sort((a, b) => b[1] - a[1])) {

  console.log(
    `${institution}: ${count}`
  );
}

console.log('\nOutputs:');
console.log(`- ${PAGES_OUTPUT}`);
console.log(`- ${PROGRAMS_OUTPUT}`);
console.log(`- ${FAILURES_OUTPUT}`);

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
