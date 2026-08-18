import fs from 'node:fs';

const existingFile = 'scripts/data/catalogue-v2-sources.json';
const outputFile = 'scripts/data/europe-university-registry.json';

/*
 * UniMatch European Registry V1
 *
 * Purpose:
 * - establish a broad institution layer BEFORE programme crawling
 * - prevent the catalogue from being limited to 20–30 hand-picked universities
 * - give Eastern/Central Europe strong representation
 *
 * This script is intentionally READ ONLY with respect to Supabase.
 */

const existing = fs.existsSync(existingFile)
  ? JSON.parse(fs.readFileSync(existingFile, 'utf8'))
  : [];

const TARGETS = {
  HU: [
    ['University of Debrecen', 'https://www.edu.unideb.hu/'],
    ['University of Pécs', 'https://international.pte.hu/'],
    ['University of Szeged', 'https://u-szeged.hu/english'],
    ['Budapest University of Technology and Economics', 'https://www.bme.hu/en'],
    ['Eötvös Loránd University', 'https://www.elte.hu/en'],
    ['Corvinus University of Budapest', 'https://www.uni-corvinus.hu/'],
    ['Óbuda University', 'https://uni-obuda.hu/'],
    ['Hungarian University of Agriculture and Life Sciences', 'https://en.uni-mate.hu/'],
  ],

  PL: [
    ['University of Warsaw', 'https://www.uw.edu.pl/'],
    ['Warsaw University of Technology', 'https://www.pw.edu.pl/'],
    ['AGH University of Krakow', 'https://www.agh.edu.pl/en'],
    ['Wroclaw University of Science and Technology', 'https://pwr.edu.pl/en/'],
    ['Poznan University of Technology', 'https://put.poznan.pl/en'],
    ['Jagiellonian University', 'https://en.uj.edu.pl/'],
    ['Gdansk University of Technology', 'https://pg.edu.pl/en'],
    ['Lodz University of Technology', 'https://p.lodz.pl/en'],
    ['University of Wroclaw', 'https://uwr.edu.pl/en/'],
    ['University of Gdansk', 'https://en.ug.edu.pl/'],
  ],

  RO: [
    ['University of Bucharest', 'https://unibuc.ro/?lang=en'],
    ['POLITEHNICA Bucharest', 'https://upb.ro/en/'],
    ['West University of Timisoara', 'https://www.uvt.ro/en/'],
    ['Technical University of Cluj-Napoca', 'https://www.utcluj.ro/en/'],
    ['Gheorghe Asachi Technical University of Iasi', 'https://www.tuiasi.ro/'],
    ['Babes-Bolyai University', 'https://www.ubbcluj.ro/en/'],
    ['Bucharest University of Economic Studies', 'https://www.ase.ro/'],
    ['Transilvania University of Brasov', 'https://www.unitbv.ro/en/'],
  ],

  BG: [
    ['Sofia University St. Kliment Ohridski', 'https://www.uni-sofia.bg/index.php/eng'],
    ['Technical University of Sofia', 'https://tu-sofia.bg/'],
    ['University of National and World Economy', 'https://www.unwe.bg/en/'],
    ['New Bulgarian University', 'https://www.nbu.bg/en'],
    ['Medical University of Sofia', 'https://mu-sofia.bg/en/'],
    ['University of Architecture Civil Engineering and Geodesy', 'https://uacg.bg/'],
  ],

  FI: [
    ['Aalto University', 'https://www.aalto.fi/en'],
    ['University of Helsinki', 'https://www.helsinki.fi/en'],
    ['Tampere University', 'https://www.tuni.fi/en'],
    ['University of Turku', 'https://www.utu.fi/en'],
    ['University of Oulu', 'https://www.oulu.fi/en'],
    ['LUT University', 'https://www.lut.fi/en'],
  ],

  NL: [
    ['University of Groningen', 'https://www.rug.nl/'],
    ['Vrije Universiteit Amsterdam', 'https://vu.nl/en'],
    ['Erasmus University Rotterdam', 'https://www.eur.nl/en'],
    ['Delft University of Technology', 'https://www.tudelft.nl/en/'],
    ['University of Twente', 'https://www.utwente.nl/en/'],
    ['Maastricht University', 'https://www.maastrichtuniversity.nl/'],
    ['Radboud University', 'https://www.ru.nl/en'],
    ['Tilburg University', 'https://www.tilburguniversity.edu/'],
  ],

  DE: [
    ['Technical University of Munich', 'https://www.tum.de/en/'],
    ['RWTH Aachen University', 'https://www.rwth-aachen.de/'],
    ['Technical University of Berlin', 'https://www.tu.berlin/en/'],
    ['University of Hamburg', 'https://www.uni-hamburg.de/en.html'],
    ['University of Cologne', 'https://www.uni-koeln.de/en/'],
  ],

  FR: [
    ['Université Paris-Saclay', 'https://www.universite-paris-saclay.fr/en'],
    ['Université de Strasbourg', 'https://www.unistra.fr/'],
    ['Université de Lille', 'https://www.univ-lille.fr/'],
    ['Université Grenoble Alpes', 'https://www.univ-grenoble-alpes.fr/'],
    ['Université de Bordeaux', 'https://www.u-bordeaux.fr/'],
  ],

  IT: [
    ['Sapienza University of Rome', 'https://www.uniroma1.it/en/'],
    ['University of Bologna', 'https://www.unibo.it/en'],
    ['University of Padua', 'https://www.unipd.it/en/'],
    ['Politecnico di Milano', 'https://www.polimi.it/en'],
    ['University of Turin', 'https://en.unito.it/'],
  ],

  ES: [
    ['University of Barcelona', 'https://www.ub.edu/'],
    ['Autonomous University of Barcelona', 'https://www.uab.cat/'],
    ['Polytechnic University of Madrid', 'https://www.upm.es/internacional'],
    ['University of Valencia', 'https://www.uv.es/'],
  ],
};

function normalizeDomain(url) {
  try {
    return new URL(url)
      .hostname
      .toLowerCase()
      .replace(/^www\./, '');
  } catch {
    return null;
  }
}

const registry = [];

for (const [countryCode, institutions] of Object.entries(TARGETS)) {
  for (const [institution, website] of institutions) {
    registry.push({
      institution,
      countryCode,
      website,
      officialDomain: normalizeDomain(website),
      status: 'seed',
      crawl_status: 'pending',
    });
  }
}

/*
 * Preserve institutions already discovered in V2 that are not
 * represented above.
 */
for (const row of existing) {
  if (!row.institution || !row.countryCode || !row.url)
    continue;

  const exists = registry.some(
    x =>
      x.institution.toLowerCase() ===
      row.institution.toLowerCase()
  );

  if (exists)
    continue;

  registry.push({
    institution: row.institution,
    countryCode: row.countryCode,
    website: row.url,
    officialDomain:
      row.officialDomain || normalizeDomain(row.url),
    status: 'existing-v2',
    crawl_status: 'pending',
  });
}

const unique = [
  ...new Map(
    registry.map(row => [
      `${row.countryCode}|${row.institution}`.toLowerCase(),
      row,
    ])
  ).values(),
];

const byCountry = {};

for (const row of unique) {
  byCountry[row.countryCode] =
    (byCountry[row.countryCode] || 0) + 1;
}

const easternCodes =
  new Set(['HU', 'PL', 'RO', 'BG']);

const easternCount =
  unique.filter(x => easternCodes.has(x.countryCode)).length;

fs.writeFileSync(
  outputFile,
  JSON.stringify(unique, null, 2) + '\n'
);

console.log('\n========================================');
console.log(' EUROPE UNIVERSITY REGISTRY');
console.log('========================================');

console.log(`Universities: ${unique.length}`);
console.log(`Countries: ${Object.keys(byCountry).length}`);
console.log(`HU/PL/RO/BG: ${easternCount}`);

console.log('\n=== BY COUNTRY ===');

for (const [country, count] of
  Object.entries(byCountry).sort()) {
  console.log(`${country}: ${count}`);
}

console.log('\n=== VALID DOMAINS ===');

console.log(
  unique.filter(x => x.officialDomain).length +
  '/' +
  unique.length
);

console.log(
  `\nOutput: ${outputFile}`
);

console.log('\n✅ REGISTRY ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
