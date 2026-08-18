import fs from 'node:fs';

const sources = JSON.parse(
  fs.readFileSync(
    'scripts/data/catalogue-v2-sources.json',
    'utf8'
  )
);

const output =
  'scripts/data/catalogue-v2-discovered.json';

const results = [];
const failures = [];

const BAD_TEXT =
  /^(home|apply|apply now|how to apply|admission|admissions|contact|about|news|events|read more|learn more|more information|study|students?|international students?|faq|frequently asked questions|tuition|tuition fees|scholarships?|open day|master open day|bachelor open day|skip to content|details|postgraduate|undergraduate|bachelors?|masters?|programmes?|programs?|study programmes?|study programs?)$/i;

const BAD_CONTEXT =
  /\b(open day|living expenses|health insurance|student city|student life|scholarship|tuition fee|how to apply|application procedure|admission requirements|frequently asked|news|event|webinar)\b/i;

const GOOD_PROGRAM =
  /\b(engineering|computer|computing|informatics|data|artificial intelligence|cyber|business|management|economics|finance|accounting|law|legal|architecture|construction|project management|technology|science|mathematics|physics|chemistry|biology|biotechnology|environment|sustainability|international relations|political science|psychology|sociology|communication|marketing|logistics|supply chain|education|design|arts?|medicine|medical|pharmacy|health)\b/i;

function clean(value = '') {
  return String(value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&#8217;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function absoluteUrl(href, base) {
  try {
    const url = new URL(href, base);

    if (!['http:', 'https:'].includes(url.protocol))
      return null;

    url.hash = '';

    return url.href;
  } catch {
    return null;
  }
}

function sameOfficialDomain(url, domain) {
  try {
    const host = new URL(url).hostname
      .toLowerCase()
      .replace(/^www\./, '');

    const official = domain
      .toLowerCase()
      .replace(/^www\./, '');

    return (
      host === official ||
      host.endsWith(`.${official}`)
    );
  } catch {
    return false;
  }
}

function inferLevel(text) {
  const t = text.toLowerCase();

  const undergraduate =
    /\bbachelor(?:'s)?\b|\bbsc\b|\bba\b|\bundergraduate\b/.test(t);

  const postgraduate =
    /\bmaster(?:'s)?\b|\bmsc\b|\bma\b|\bmba\b|\bllm\b|\bpostgraduate\b/.test(t);

  if (undergraduate && !postgraduate)
    return 'undergraduate';

  if (postgraduate && !undergraduate)
    return 'postgraduate';

  return null;
}

for (const source of sources) {
  console.log(
    `\n→ ${source.countryCode} | ${source.institution}`
  );

  try {
    const response = await fetch(source.url, {
      redirect: 'follow',
      headers: {
        'user-agent':
          'Mozilla/5.0 UniMatchCatalogue/2.0',
        accept:
          'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status}`
      );
    }

    const html = await response.text();

    const titleMatch =
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

    const pageTitle =
      clean(titleMatch?.[1] || '');

    const anchorRegex =
      /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

    let match;
    let accepted = 0;

    while ((match = anchorRegex.exec(html))) {
      const href = match[1];
      const text = clean(match[2]);

      if (!text || text.length < 4)
        continue;

      if (text.length > 140)
        continue;

      if (BAD_TEXT.test(text))
        continue;

      if (BAD_CONTEXT.test(text))
        continue;

      const url =
        absoluteUrl(href, response.url);

      if (!url)
        continue;

      const domain =
        source.officialDomain ||
        new URL(source.url).hostname
          .replace(/^www\./, '');

      if (!sameOfficialDomain(url, domain))
        continue;

      const combined =
        `${text} ${url}`;

      const level =
        inferLevel(combined);

      const programmeSignal =
        GOOD_PROGRAM.test(combined) ||
        /programme|program|degree|study/i.test(url);

      if (!programmeSignal)
        continue;

      results.push({
        institution: source.institution,
        countryCode: source.countryCode,
        officialDomain: domain,
        programCandidate: text,
        degree_level_hint: level,
        source_url: url,
        discovered_from: source.url,
        catalogue_page_title: pageTitle,
      });

      accepted++;
    }

    console.log(
      `  ✓ ${accepted} candidate links`
    );
  } catch (error) {
    console.log(
      `  ❌ ${error.message}`
    );

    failures.push({
      ...source,
      error: error.message,
    });
  }
}

const unique = [
  ...new Map(
    results.map(row => [
      `${row.institution}|${row.programCandidate}|${row.source_url}`
        .toLowerCase(),
      row,
    ])
  ).values(),
];

fs.writeFileSync(
  output,
  JSON.stringify(unique, null, 2) + '\n'
);

fs.writeFileSync(
  'scripts/data/catalogue-v2-discovery-failures.json',
  JSON.stringify(failures, null, 2) + '\n'
);

const institutions =
  new Set(unique.map(x => x.institution));

const byCountry = {};

for (const row of unique) {
  byCountry[row.countryCode] =
    (byCountry[row.countryCode] || 0) + 1;
}

console.log('\n========================================');
console.log(' CATALOGUE V2 DISCOVERY COMPLETE');
console.log('========================================');

console.log(`Candidates: ${unique.length}`);
console.log(
  `Institutions represented: ${institutions.size}`
);
console.log(`Failures: ${failures.length}`);

console.log('\n=== CANDIDATES BY COUNTRY ===');

for (const [country, count] of
  Object.entries(byCountry).sort()) {
  console.log(`${country}: ${count}`);
}

console.log('\n=== SAMPLE ===');

for (const row of unique.slice(0, 40)) {
  console.log(
    `${row.countryCode} | ` +
    `${row.degree_level_hint || 'unknown'} | ` +
    `${row.institution} | ` +
    `${row.programCandidate}`
  );
}

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
