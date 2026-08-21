import fs from 'node:fs';

const PAGE =
  'https://opintopolku.fi/konfo/en/haku?koulutustyyppi=amk%2Camk-alempi%2Camk-ylempi%2Ckandi%2Ckandi-ja-maisteri%2Cmaisteri%2Ctohtori%2Cyo&order=desc&size=20&sort=score';

const OUTPUT =
  'scripts/data/v5-discovery/v5162-finland-fast-discovery.json';

function uniq(a) {
  return [...new Set(a)];
}

console.log('');
console.log('======================================');
console.log(' V5.162 FINLAND FAST DISCOVERY');
console.log('======================================');

console.log('');
console.log('=== STEP 1: OFFICIAL STUDYINFO ===');

const r = await fetch(PAGE, {
  headers: {
    'User-Agent': 'Mozilla/5.0',
    'Accept': 'text/html'
  }
});

const html = await r.text();

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(
    `Studyinfo HTTP ${r.status}`
  );
}

const scriptUrls =
  uniq(
    [...html.matchAll(
      /<script[^>]+src=["']([^"']+)["']/gi
    )]
      .map(x => x[1])
      .map(x => {
        try {
          return new URL(
            x,
            r.url
          ).href;
        } catch {
          return null;
        }
      })
      .filter(Boolean)
  );

console.log('');
console.log('=== STATIC JS ===');
console.log(`Scripts: ${scriptUrls.length}`);

for (const x of scriptUrls) {
  console.log(x);
}

const sources = [
  {
    url: r.url,
    text: html,
    type: 'listing'
  }
];

let staticGets = 0;

for (const url of scriptUrls) {
  if (staticGets >= 12) break;

  try {
    const jr = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0',
        'Accept': '*/*'
      }
    });

    if (!jr.ok) continue;

    const text =
      await jr.text();

    staticGets++;

    console.log(
      `JS ${jr.status} | ${Buffer.byteLength(text)} | ${url}`
    );

    sources.push({
      url,
      text,
      type: 'javascript'
    });
  } catch {
    // Discovery only.
  }
}

const patterns = [
  /https?:\/\/[^"'`\s\\]+/gi,

  /\/(?:konfo|kouta|koulutus|hakukohde|oppilaitos|organisaatio|search|haku|api)[A-Za-z0-9_?&=./:%${}+-]*/gi,

  /[A-Za-z0-9_.-]*(?:koulutus|hakukohde|oppilaitos|organisaatio|kouta)[A-Za-z0-9_.?&=/${}:%+-]*/gi
];

const candidates = [];

for (const source of sources) {
  for (const pattern of patterns) {
    for (
      const match
      of source.text.matchAll(pattern)
    ) {
      const value =
        String(match[0] ?? '')
          .replace(/\\u002F/gi, '/')
          .replace(/\\\//g, '/')
          .trim();

      if (!value) continue;

      candidates.push({
        source:
          source.url,

        type:
          source.type,

        value
      });
    }
  }
}

const dedup = new Map();

for (const c of candidates) {
  const key = c.value;

  if (!dedup.has(key)) {
    dedup.set(
      key,
      c
    );
  }
}

const uniqueCandidates =
  [...dedup.values()];

function score(v) {
  const s =
    v.toLowerCase();

  let n = 0;

  if (s.includes('koulutus'))
    n += 8;

  if (s.includes('hakukohde'))
    n += 7;

  if (s.includes('kouta'))
    n += 7;

  if (s.includes('oppilaitos'))
    n += 6;

  if (s.includes('organisaatio'))
    n += 5;

  if (s.includes('/api'))
    n += 5;

  if (s.includes('search'))
    n += 4;

  if (s.includes('haku'))
    n += 2;

  if (s.includes('.js'))
    n -= 5;

  if (s.includes('.css'))
    n -= 5;

  if (s.includes('.svg'))
    n -= 5;

  return n;
}

const ranked =
  uniqueCandidates
    .map(x => ({
      ...x,
      score:
        score(x.value)
    }))
    .filter(
      x => x.score > 0
    )
    .sort(
      (a, b) =>
        b.score - a.score
    );

console.log('');
console.log('=== ENDPOINT SIGNALS ===');
console.log(
  `Candidates: ${ranked.length}`
);

for (
  const x
  of ranked.slice(0, 80)
) {
  console.log(
    `${String(x.score).padStart(2)} | ${x.value}`
  );
}

const strong =
  ranked.filter(
    x =>
      x.score >= 10
  );

const apiSignals =
  ranked.filter(
    x =>
      /koulutus|hakukohde|kouta/i
        .test(x.value)
  );

console.log('');
console.log('=== FAST-TRACK ASSESSMENT ===');

console.log(
  `Strong endpoints: ${strong.length}`
);

console.log(
  `Programme/API signals: ${apiSignals.length}`
);

let status =
  'FINLAND_FAST_TRACK_NEEDS_REVIEW';

if (
  strong.length > 0 &&
  apiSignals.length > 0
) {
  status =
    'FINLAND_FAST_TRACK_API_SIGNALS_FOUND';
}

const report = {
  version:
    'V5.162',

  generatedAt:
    new Date().toISOString(),

  countryCode:
    'FI',

  country:
    'Finland',

  officialSource:
    'Studyinfo / Opintopolku',

  page: {
    url:
      r.url,

    http:
      r.status,

    bytes:
      Buffer.byteLength(html)
  },

  staticJsGets:
    staticGets,

  endpointCandidates:
    ranked.slice(0, 200),

  strongEndpoints:
    strong,

  apiSignals:
    apiSignals.slice(0, 100),

  collectionExecuted:
    false,

  paginationExecuted:
    false,

  programmeDetailRequests:
    0,

  status
};

fs.mkdirSync(
  'scripts/data/v5-discovery',
  { recursive: true }
);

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
console.log(' V5.162 RESULT');
console.log('======================================');

console.log(
  `Static JS GETs:        ${staticGets}`
);

console.log(
  `Endpoint candidates:   ${ranked.length}`
);

console.log(
  `Strong endpoints:      ${strong.length}`
);

console.log(
  `Programme/API signals: ${apiSignals.length}`
);

console.log(
  `Status:                ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFICIAL STUDYINFO PAGE ONLY');
console.log('🔒 STATIC JS GETS ONLY');
console.log('🔒 ZERO API PROBES');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO PROGRAMME DETAILS');
console.log('🔒 ZERO PROGRAMME COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU/LT FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
