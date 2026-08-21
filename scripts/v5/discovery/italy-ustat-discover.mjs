/**
 * V5.9 — Italy USTAT official dataset discovery
 *
 * PURPOSE:
 * Discover official downloadable dataset references exposed
 * by the MUR USTAT Open Data portal.
 *
 * This is NOT a university crawler.
 * This does NOT follow arbitrary university websites.
 * This does NOT write to Supabase.
 */

import fs from 'node:fs';
import path from 'node:path';

const PAGE =
  'https://ustat.mur.gov.it/opendata/';

const OUTPUT =
  'scripts/data/v5-discovery/italy-ustat-links.json';

console.log('');
console.log('======================================');
console.log(' V5.9 ITALY USTAT DATASET DISCOVERY');
console.log('======================================');
console.log(`Official page: ${PAGE}`);
console.log('');

const response = await fetch(PAGE, {
  headers: {
    'User-Agent':
      'UniMatch dataset-discovery/1.0',
    Accept: 'text/html',
  },
});

console.log(
  `HTTP: ${response.status} ${response.statusText}`
);

if (!response.ok) {
  throw new Error(
    `USTAT discovery page returned HTTP ${response.status}`
  );
}

const html = await response.text();

/*
 * We inspect links exposed directly by the official Open Data
 * catalogue page.
 *
 * No recursive crawl.
 */
const hrefRegex =
  /href\s*=\s*["']([^"']+)["']/gi;

const links = [];

let match;

while (
  (match = hrefRegex.exec(html)) !== null
) {
  let href = match[1]
    .replace(/&amp;/g, '&')
    .trim();

  if (!href) continue;

  try {
    const url =
      new URL(href, PAGE);

    /*
     * Keep only MUR/USTAT-related URLs.
     */
    if (
      !(
        url.hostname.endsWith('mur.gov.it') ||
        url.hostname.endsWith('ustat.mur.gov.it')
      )
    ) {
      continue;
    }

    links.push(url.href);
  } catch {
    // Ignore malformed HTML links.
  }
}

const unique =
  [...new Set(links)];

/*
 * Candidate data/download links.
 *
 * Broad on purpose: discovery must not assume one exact
 * filename before inspecting the official catalogue.
 */
const candidates =
  unique.filter(url =>
    /open|data|dataset|download|csv|zip|xlsx|xls|json|student|stud|corso|corsi|didatt|metadat/i.test(
      url
    )
  );

fs.mkdirSync(
  path.dirname(OUTPUT),
  { recursive: true }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      metadata: {
        country: 'Italy',
        country_code: 'IT',
        organization:
          "Ministero dell'Università e della Ricerca",
        source_page: PAGE,
        retrieved_at:
          new Date().toISOString(),
        discovery_only: true,
        recursive_crawl: false,
      },

      all_official_links: unique,
      candidate_dataset_links: candidates,
    },
    null,
    2
  )
);

console.log(
  `Official links found:   ${unique.length}`
);

console.log(
  `Dataset candidates:     ${candidates.length}`
);

console.log('');
console.log('=== CANDIDATES ===');

for (const url of candidates) {
  console.log(`• ${url}`);
}

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 No recursive crawl');
console.log('🔒 No university websites accessed');
console.log('🔒 No programme dataset downloaded');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
