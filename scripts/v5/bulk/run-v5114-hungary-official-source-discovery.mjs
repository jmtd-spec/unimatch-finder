import fs from 'node:fs';

const OUTPUT =
  'scripts/data/v5-discovery/v5114-hungary-official-source-discovery.json';

const SOURCES = [
  {
    label: 'Felvi — official higher education admissions portal',
    url: 'https://www.felvi.hu/'
  },
  {
    label: 'Felvi — programmes / study search',
    url: 'https://www.felvi.hu/felveteli/szakok_kepzesek'
  },
  {
    label: 'Hungarian government — FIR information',
    url: 'https://www.magyarorszag.hu/szuf_ugyleiras?_n=felsooktatasi_informacios_rendszer&id=723070e1-4eba-46c9-86d3-80939f3df726'
  }
];

function absolute(base, href) {
  try {
    return new URL(href, base).href;
  } catch {
    return null;
  }
}

function extractLinks(html, base) {
  const out = [];

  const re =
    /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let m;

  while ((m = re.exec(html))) {
    const url =
      absolute(base, m[1]);

    if (!url) continue;

    const text =
      m[2]
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    out.push({
      text,
      url
    });
  }

  return out;
}

function technicalSignals(html) {
  const signals = new Set();

  const patterns = [
    /https?:\/\/[^"' <>()]+/gi,
    /\/[^"' <>()]*(?:api|ajax|search|kereso|keres|kepzes|szak)[^"' <>()]*/gi,
    /(?:fetch|ajax|\$\.get|\$\.post)\s*\([^)]{0,300}/gi
  ];

  for (const pattern of patterns) {
    for (const match of html.matchAll(pattern)) {
      const value =
        String(match[0])
          .replace(/&amp;/g, '&')
          .trim();

      if (value.length <= 500) {
        signals.add(value);
      }
    }
  }

  return [...signals].slice(0, 100);
}

const report = {
  version: 'V5.114',
  countryCode: 'HU',
  country: 'Hungary',
  mode: 'BOUNDED_OFFICIAL_SOURCE_DISCOVERY',
  checked_at: new Date().toISOString(),
  sources: []
};

console.log('');
console.log('======================================');
console.log(' V5.114 HUNGARY OFFICIAL SOURCE');
console.log('======================================');

for (const source of SOURCES) {
  console.log('');
  console.log(`=== ${source.label.toUpperCase()} ===`);
  console.log(`URL: ${source.url}`);

  try {
    const res =
      await fetch(
        source.url,
        {
          redirect: 'follow',
          headers: {
            'User-Agent':
              'Mozilla/5.0 UniMatch-V5-Official-Source-Verification'
          }
        }
      );

    const type =
      res.headers.get('content-type') || '';

    const html =
      await res.text();

    const links =
      extractLinks(
        html,
        res.url
      );

    const programmeLinks =
      links.filter(x =>
        /szak|képzés|kepzes|felvétel|felvetel|programme|program|study/i
          .test(`${x.text} ${x.url}`)
      );

    const signals =
      technicalSignals(html);

    console.log(`HTTP:  ${res.status}`);
    console.log(`Final: ${res.url}`);
    console.log(`Type:  ${type}`);
    console.log(`Bytes: ${Buffer.byteLength(html)}`);

    console.log('');
    console.log('=== PROGRAMME-LIKE LINKS ===');
    console.log(`Count: ${programmeLinks.length}`);

    for (const x of programmeLinks.slice(0, 30)) {
      console.log('');
      console.log(`• ${x.text || '(no text)'}`);
      console.log(`  ${x.url}`);
    }

    console.log('');
    console.log('=== TECHNICAL SIGNALS ===');

    for (const signal of signals.slice(0, 40)) {
      console.log(signal);
    }

    report.sources.push({
      label: source.label,
      requested_url: source.url,
      http: res.status,
      final_url: res.url,
      content_type: type,
      bytes: Buffer.byteLength(html),
      programme_links: programmeLinks.slice(0, 100),
      technical_signals: signals
    });

  } catch (error) {
    console.log(`ERROR: ${error.message}`);

    report.sources.push({
      label: source.label,
      requested_url: source.url,
      error: error.message
    });
  }
}

const reachable =
  report.sources.filter(
    x => x.http >= 200 && x.http < 400
  ).length;

const programmeSignals =
  report.sources.reduce(
    (n, x) =>
      n +
      (x.programme_links?.length || 0),
    0
  );

report.reachable_sources =
  reachable;

report.programme_signals =
  programmeSignals;

report.status =
  reachable > 0
    ? 'OFFICIAL_SOURCE_REACHABLE'
    : 'SOURCE_REVIEW_REQUIRED';

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(report, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.114 RESULT');
console.log('======================================');

console.log(
  `Reachable official sources: ${reachable}`
);

console.log(
  `Programme-like links:       ${programmeSignals}`
);

console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 DISCOVERY ONLY');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO RECURSIVE CRAWL');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
