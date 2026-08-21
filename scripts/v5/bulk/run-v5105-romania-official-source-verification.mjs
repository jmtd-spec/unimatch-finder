/**
 * UniMatch V5.105
 * ROMANIA — OFFICIAL SOURCE VERIFICATION
 *
 * VERIFY ONLY.
 * NO COLLECTION.
 */

import fs from 'node:fs';

const SOURCES = [
  {
    level: 'undergraduate',
    url: 'https://www.edu.ro/studii-licenta'
  },
  {
    level: 'master',
    url: 'https://www.edu.ro/studii-masterat'
  }
];

const output = [];

console.log('');
console.log('======================================');
console.log(' V5.105 ROMANIA OFFICIAL SOURCE');
console.log('======================================');

for (const source of SOURCES) {
  console.log('');
  console.log(`=== ${source.level.toUpperCase()} ===`);
  console.log(`URL: ${source.url}`);

  const res = await fetch(source.url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 UniMatch/5.105'
    }
  });

  const text = await res.text();

  console.log(`HTTP:  ${res.status}`);
  console.log(`Final: ${res.url}`);
  console.log(`Type:  ${res.headers.get('content-type')}`);
  console.log(`Bytes: ${Buffer.byteLength(text)}`);

  const links = [
    ...text.matchAll(
      /href=["']([^"']+\.(?:pdf|xlsx?|csv)(?:\?[^"']*)?)["']/gi
    )
  ].map(m => new URL(m[1], res.url).href);

  const relevant = [...new Set(links)].filter(url =>
    /2026|2027|licen|master|program|nomenclator|191/i.test(url)
  );

  console.log('');
  console.log('=== CANDIDATE OFFICIAL FILES ===');

  if (!relevant.length) {
    console.log('NONE');
  } else {
    for (const url of relevant) console.log(url);
  }

  output.push({
    level: source.level,
    requestedUrl: source.url,
    finalUrl: res.url,
    http: res.status,
    contentType: res.headers.get('content-type'),
    candidateFiles: relevant
  });
}

const state = {
  version: 'V5.105',
  countryCode: 'RO',
  country: 'Romania',
  sourceAuthority: 'Romanian Ministry of Education and Research',
  checkedAt: new Date().toISOString(),
  sources: output,
  status:
    output.every(x => x.http === 200)
      ? 'OFFICIAL_SOURCE_REACHABLE'
      : 'SOURCE_REVIEW_REQUIRED'
};

const OUTPUT =
  'scripts/data/v5-discovery/v5105-romania-official-source-verification.json';

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(state, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.105 RESULT');
console.log('======================================');
console.log(`Status: ${state.status}`);
console.log(`Created: ${OUTPUT}`);
console.log('');
console.log('🔒 VERIFICATION ONLY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
