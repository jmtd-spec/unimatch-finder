import { readFile, writeFile } from 'node:fs/promises';

const seeds = JSON.parse(
  await readFile('scripts/data/discovery-seeds.json', 'utf8')
);

const registry = JSON.parse(
  await readFile('scripts/data/source-registry.json', 'utf8')
);

function validHttps(url) {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

function hostMatches(url, officialDomain) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    const domain = officialDomain.toLowerCase();

    return host === domain || host.endsWith(`.${domain}`);
  } catch {
    return false;
  }
}

const existingUrls = new Set(
  registry.map(x => x.url).filter(Boolean)
);

const queue = [];
const rejected = [];

for (const seed of seeds) {
  if (!validHttps(seed.discoveryUrl)) {
    rejected.push({
      ...seed,
      reason: 'invalid_https_url'
    });
    continue;
  }

  if (!hostMatches(seed.discoveryUrl, seed.officialDomain)) {
    rejected.push({
      ...seed,
      reason: 'not_official_domain'
    });
    continue;
  }

  queue.push({
    institution: seed.institution,
    countryCode: seed.countryCode,
    officialDomain: seed.officialDomain,
    discoveryUrl: seed.discoveryUrl,

    alreadyInSourceRegistry:
      existingUrls.has(seed.discoveryUrl),

    status: 'pending_discovery',

    // Discovery NEVER certifies academic facts.
    verified: false,
    promotable: false
  });
}

await writeFile(
  'scripts/data/discovery-queue.json',
  JSON.stringify(queue, null, 2) + '\n'
);

await writeFile(
  'scripts/data/discovery-rejected.json',
  JSON.stringify(rejected, null, 2) + '\n'
);

console.log('');
console.log('====================================');
console.log(' CATALOG DISCOVERY QUEUE');
console.log('====================================');
console.log(`Seeds:     ${seeds.length}`);
console.log(`Accepted:  ${queue.length}`);
console.log(`Rejected:  ${rejected.length}`);
console.log('');
console.log('No scraping performed.');
console.log('No Supabase data changed.');
console.log('No candidate promoted.');
console.log('');
console.log('✅ DISCOVERY QUEUE READY');
