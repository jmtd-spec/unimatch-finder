import { readFile, writeFile } from 'node:fs/promises';

const queue = JSON.parse(
  await readFile('scripts/data/discovery-queue.json', 'utf8')
);

const MAX_LINKS_PER_UNIVERSITY = 80;
const DELAY_MS = 1200;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function cleanUrl(raw, base) {
  try {
    const url = new URL(raw, base);

    url.hash = '';

    for (const key of [...url.searchParams.keys()]) {
      if (
        /^utm_/i.test(key) ||
        ['fbclid', 'gclid'].includes(key.toLowerCase())
      ) {
        url.searchParams.delete(key);
      }
    }

    return url.toString();
  } catch {
    return null;
  }
}

function sameOfficialDomain(url, domain) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    const official = domain.toLowerCase();

    return host === official || host.endsWith(`.${official}`);
  } catch {
    return false;
  }
}

function htmlDecode(text = '') {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ');
}

function stripTags(text = '') {
  return htmlDecode(
    text.replace(/<[^>]*>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyLink(url, anchorText = '') {
  const haystack =
    `${url} ${anchorText}`.toLowerCase();

  let score = 0;
  const reasons = [];

  const strong = [
    ['bachelor', 5],
    ['master', 5],
    ['programme', 4],
    ['program', 4],
    ['degree', 4],
    ['study programme', 5],
    ['study program', 5],
    ['undergraduate', 4],
    ['graduate', 3],
  ];

  for (const [term, points] of strong) {
    if (haystack.includes(term)) {
      score += points;
      reasons.push(term);
    }
  }

  const useful = [
    ['admission', 2],
    ['apply', 2],
    ['international', 1],
    ['english', 2],
    ['tuition', 2],
    ['fees', 1],
    ['requirements', 2],
  ];

  for (const [term, points] of useful) {
    if (haystack.includes(term)) {
      score += points;
      reasons.push(term);
    }
  }

  const reject = [
    '/news',
    '/event',
    '/events',
    '/research',
    '/staff',
    '/contact',
    '/privacy',
    '/cookie',
    '/login',
    '/press',
    '.pdf',
    '.jpg',
    '.png',
  ];

  if (reject.some(item => haystack.includes(item))) {
    score -= 10;
  }

  return {
    score,
    reasons: [...new Set(reasons)],
  };
}

async function fetchPage(url) {
  const response = await fetch(url, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'StudyGoEuropeProgramDiscovery/1.0 (studygo.europe@gmail.com)',
      Accept: 'text/html,application/xhtml+xml',
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return {
    html: await response.text(),
    finalUrl: response.url,
  };
}

function extractLinks(html, baseUrl) {
  const links = [];

  const regex =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match;

  while ((match = regex.exec(html)) !== null) {
    const url = cleanUrl(match[1], baseUrl);

    if (!url) continue;

    links.push({
      url,
      anchorText: stripTags(match[2]).slice(0, 300),
    });
  }

  return links;
}

const discovered = [];
const failures = [];

for (const seed of queue) {
  console.log(`\n→ ${seed.institution}`);
  console.log(`  ${seed.discoveryUrl}`);

  try {
    const { html, finalUrl } =
      await fetchPage(seed.discoveryUrl);

    const candidates = extractLinks(html, finalUrl)
      .filter(link =>
        sameOfficialDomain(
          link.url,
          seed.officialDomain
        )
      )
      .map(link => ({
        ...link,
        ...classifyLink(
          link.url,
          link.anchorText
        ),
      }))
      .filter(link => link.score >= 4);

    const unique = new Map();

    for (const candidate of candidates) {
      const existing = unique.get(candidate.url);

      if (
        !existing ||
        candidate.score > existing.score
      ) {
        unique.set(candidate.url, candidate);
      }
    }

    const ranked = [...unique.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_LINKS_PER_UNIVERSITY);

    for (const item of ranked) {
      discovered.push({
        institution: seed.institution,
        countryCode: seed.countryCode,
        officialDomain: seed.officialDomain,

        discoveredUrl: item.url,
        anchorText: item.anchorText || null,

        discoveryScore: item.score,
        discoveryReasons: item.reasons,

        sourceTypeCandidate: 'program_or_admissions',

        status: 'discovered_unverified',
        verified: false,
        promotable: false,

        discoveredFrom:
          seed.discoveryUrl,
      });
    }

    console.log(
      `  ✓ ${ranked.length} candidate links`
    );
  } catch (error) {
    failures.push({
      institution: seed.institution,
      url: seed.discoveryUrl,
      error: String(error.message || error),
    });

    console.log(
      `  ✗ ${error.message || error}`
    );
  }

  await sleep(DELAY_MS);
}

// Final dedupe
const finalMap = new Map();

for (const item of discovered) {
  const key = `${item.institution}::${item.discoveredUrl}`;

  if (!finalMap.has(key)) {
    finalMap.set(key, item);
  }
}

const final = [...finalMap.values()];

await writeFile(
  'scripts/data/discovered-program-sources.json',
  JSON.stringify(final, null, 2) + '\n'
);

await writeFile(
  'scripts/data/discovery-failures.json',
  JSON.stringify(failures, null, 2) + '\n'
);

console.log('');
console.log('========================================');
console.log(' OFFICIAL PROGRAM DISCOVERY COMPLETE');
console.log('========================================');
console.log(`Universities: ${queue.length}`);
console.log(`Candidates:   ${final.length}`);
console.log(`Failures:     ${failures.length}`);
console.log('');
console.log('No Supabase rows changed.');
console.log('Nothing was verified.');
console.log('Nothing was promoted.');
