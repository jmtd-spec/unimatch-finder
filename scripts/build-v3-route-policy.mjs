import fs from 'node:fs';

const INPUT =
  'scripts/data/catalogue-v3-route-analysis.json';

const OUTPUT =
  'scripts/data/catalogue-v3-route-policy.json';

const rows = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

// Routes manifestement non destinées à représenter
// directement un catalogue/programme académique.
const BLOCK =
  /\/(news|newsroom|event|events|article|artykul|research|researching|teaching|admission|admissions|applying-and-enrolling|application|apply-to|campaign|sustainability-and-responsibility|institute-for-advanced-studies|masterweek)(\/|$)/i;

// Signaux structurels particulièrement intéressants.
const TRUST =
  /\/(study-options|study-programmes|study-programs|programmes|programs|available-programmes|masters\/in-english|masters\/alphabetical|bachelors\/alphabet|education\/master|education\/bachelor|laurea-programmes|laurea-magistrale-programmes|lauree-magistrali-internazionali|lauree-triennali-internazionali|corsi-laurea-lingua-inglese|offerta-formativa\/master|catalogue-[^/]+\/master|catalogue-[^/]+\/licence|bsc-and-msc-programmes-in-english|english\/master-programmes|english\/bachelor-programmes|kierunek\/first-cycle|kierunek\/second-cycle|first-cycle-bsc-programmes|studii\/programe-de-studii\/master|study\/master|study\/bachelor)(\/|$)/i;

function classify(row) {
  const route = row.route || '';

  if (BLOCK.test(route))
    return 'blocked';

  if (TRUST.test(route))
    return 'trusted';

  // Individual programme pages can be extremely useful,
  // even when their URL does not contain "programmes".
  if (
    /^\/p\/[a-z0-9-]+$/i.test(route) &&
    !/faculty|admission|apply/i.test(route)
  ) {
    return 'trusted';
  }

  // Strong statistical signal, but not enough to publish
  // automatically: human/structural review bucket.
  if (
    row.raw >= 4 &&
    row.accepted >= 2 &&
    row.acceptanceRate >= 20
  ) {
    return 'review';
  }

  return 'neutral';
}

const policy = rows.map(row => ({
  institution: row.institution,
  countryCode: row.countryCode,
  route: row.route,
  raw: row.raw,
  accepted: row.accepted,
  acceptanceRate: row.acceptanceRate,
  policy: classify(row),
}));

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(policy, null, 2) + '\n'
);

const counts = {};

for (const row of policy) {
  counts[row.policy] =
    (counts[row.policy] || 0) + 1;
}

console.log('\n========================================');
console.log(' V3 ROUTE POLICY');
console.log('========================================');

for (const [k,v] of Object.entries(counts))
  console.log(`${k}: ${v}`);

console.log('\n=== TRUSTED ROUTES ===');

for (const row of policy.filter(x => x.policy === 'trusted')) {
  console.log(
    `${row.countryCode} | ${row.institution} | ${row.route}`
  );
}

console.log('\n=== REVIEW STRONG ROUTES ===');

for (const row of policy.filter(x =>
  x.policy === 'review' &&
  x.accepted >= 2
)) {
  console.log(
    `${row.countryCode} | ${row.institution} | ` +
    `${row.acceptanceRate}% | ${row.route}`
  );
}

console.log('\n=== BLOCKED STRONG ROUTES ===');

for (const row of policy.filter(x =>
  x.policy === 'blocked' &&
  x.accepted >= 2
)) {
  console.log(
    `${row.countryCode} | ${row.institution} | ` +
    `${row.acceptanceRate}% | ${row.route}`
  );
}

console.log(
  '\nOutput: scripts/data/catalogue-v3-route-policy.json'
);

console.log('\n✅ READ ONLY');
console.log('✅ NOTHING WRITTEN TO SUPABASE');
