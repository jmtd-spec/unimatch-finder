import fs from 'node:fs';

const REGISTRY =
  'scripts/data/catalogue-v5-1-source-registry.json';

const PRIORITY =
  'scripts/data/catalogue-v5-2-priority-sources.json';

const OUTPUT =
  'scripts/data/catalogue-v5-2-source-registry.json';

const registry = JSON.parse(
  fs.readFileSync(REGISTRY, 'utf8')
);

const priority = JSON.parse(
  fs.readFileSync(PRIORITY, 'utf8')
);

const byCountry = new Map(
  registry.map(row => [
    row.country_code,
    structuredClone(row),
  ])
);

for (const incoming of priority) {
  const target = byCountry.get(
    incoming.country_code
  );

  if (!target) {
    throw new Error(
      `Unknown country ${incoming.country_code}`
    );
  }

  const existingNames = new Set(
    target.sources.map(
      source => source.source_name
    )
  );

  for (const source of incoming.sources) {
    if (!existingNames.has(source.source_name)) {
      target.sources.push(source);
    }
  }

  target.summary = {
    sources_discovered: target.sources.length,
    allowed: target.sources.filter(
      x =>
        x.compliance_status ===
        'PROVISIONAL_ALLOWED'
    ).length,
    review_required: target.sources.filter(
      x =>
        x.compliance_status ===
        'REVIEW_REQUIRED'
    ).length,
    manual_only: target.sources.filter(
      x =>
        x.compliance_status ===
        'MANUAL_ONLY'
    ).length,
    blocked: target.sources.filter(
      x =>
        x.compliance_status ===
        'BLOCKED'
    ).length,
  };
}

const merged = registry.map(
  row => byCountry.get(row.country_code)
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(merged, null, 2) + '\n'
);

console.log('');
console.log('==========================================');
console.log(' V5.2B PRIORITY SOURCE MERGE');
console.log('==========================================');

for (const row of merged) {
  if (row.sources.length === 0) continue;

  console.log(
    `${row.country_code} | ${row.country} | ` +
    `${row.sources.length} source(s)`
  );

  for (const source of row.sources) {
    console.log(
      `  • ${source.source_name} | ` +
      `${source.compliance_status} | ` +
      `human=${source.human_approved}`
    );
  }
}

console.log('');
console.log(`Created: ${OUTPUT}`);
console.log('');
console.log('🔒 No network requests');
console.log('🔒 No Supabase writes');
console.log('🔒 No source is human-approved');
