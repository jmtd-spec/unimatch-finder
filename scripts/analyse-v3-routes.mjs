import fs from 'node:fs';

const RAW =
  'scripts/data/catalogue-v3-program-candidates.json';

const FINAL =
  'scripts/data/catalogue-v3-final-programs.json';

const raw = JSON.parse(fs.readFileSync(RAW, 'utf8'));
const final = JSON.parse(fs.readFileSync(FINAL, 'utf8'));

function routeKey(url) {
  try {
    const u = new URL(url);

    const parts = u.pathname
      .split('/')
      .filter(Boolean)
      .slice(0, 3);

    return '/' + parts.join('/');
  } catch {
    return '/';
  }
}

function itemKey(row) {
  return [
    row.institution,
    row.programCandidate || row.program_name,
    row.source_url
  ]
    .join('|')
    .toLowerCase();
}

const finalKeys = new Set(
  final.map(itemKey)
);

const routes = new Map();

for (const row of raw) {
  const route = routeKey(row.source_url);
  const key = `${row.institution}|${route}`;

  if (!routes.has(key)) {
    routes.set(key, {
      institution: row.institution,
      countryCode: row.countryCode,
      route,
      raw: 0,
      accepted: 0,
      examples: []
    });
  }

  const x = routes.get(key);

  x.raw++;

  if (finalKeys.has(itemKey(row)))
    x.accepted++;

  if (x.examples.length < 5) {
    x.examples.push(
      row.programCandidate
    );
  }
}

const report = [...routes.values()]
  .map(x => ({
    ...x,
    acceptanceRate:
      x.raw
        ? Number(
            (x.accepted / x.raw * 100).toFixed(1)
          )
        : 0
  }))
  .sort((a,b) =>
    a.institution.localeCompare(b.institution) ||
    b.acceptanceRate - a.acceptanceRate ||
    b.raw - a.raw
  );

fs.writeFileSync(
  'scripts/data/catalogue-v3-route-analysis.json',
  JSON.stringify(report, null, 2) + '\n'
);

console.log('\n========================================');
console.log(' V3 ROUTE QUALITY ANALYSIS');
console.log('========================================');

const universities =
  [...new Set(report.map(x => x.institution))];

for (const university of universities) {
  console.log(`\n=== ${university} ===`);

  const rows = report
    .filter(x => x.institution === university)
    .filter(x => x.raw >= 3)
    .sort((a,b) =>
      b.acceptanceRate - a.acceptanceRate ||
      b.accepted - a.accepted
    )
    .slice(0, 12);

  for (const x of rows) {
    console.log(
      `${String(x.acceptanceRate).padStart(5)}% | ` +
      `accepted=${String(x.accepted).padStart(3)} | ` +
      `raw=${String(x.raw).padStart(4)} | ` +
      `${x.route}`
    );

    console.log(
      `       examples: ${x.examples.slice(0,3).join(' || ')}`
    );
  }
}

console.log('\n========================================');
console.log(' STRONG ROUTES');
console.log('========================================');

const strong = report
  .filter(x =>
    x.raw >= 4 &&
    x.accepted >= 2 &&
    x.acceptanceRate >= 20
  )
  .sort((a,b) =>
    b.accepted - a.accepted
  );

for (const x of strong) {
  console.log(
    `${x.countryCode} | ${x.institution} | ` +
    `${x.acceptanceRate}% | ` +
    `${x.accepted}/${x.raw} | ${x.route}`
  );
}

console.log('\n========================================');
console.log(' SUMMARY');
console.log('========================================');

console.log(`Universities analysed: ${universities.length}`);
console.log(`Route patterns: ${report.length}`);
console.log(`Strong route candidates: ${strong.length}`);

console.log(
  '\nOutput: scripts/data/catalogue-v3-route-analysis.json'
);

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
