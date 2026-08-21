import {
  auditSourceRegistry,
} from './source-registry-loader.mjs';

const audit =
  auditSourceRegistry();

console.log('');
console.log('==========================================');
console.log(' V5.3B SOURCE REGISTRY AUDIT');
console.log('==========================================');

console.log(
  `Countries:          ${audit.countries}`
);

console.log(
  `Sources discovered: ${audit.sources.length}`
);

console.log(
  `Eligible sources:   ${audit.eligible.length}`
);

console.log(
  `Blocked sources:    ${audit.blocked.length}`
);

console.log('');
console.log('=== BY COUNTRY ===');

for (
  const [code, row] of
  Object.entries(audit.byCountry)
) {
  if (
    row.discovered === 0 &&
    row.eligible === 0 &&
    row.blocked === 0
  ) {
    continue;
  }

  console.log(
    `${code} | ${row.country} | ` +
    `sources ${row.discovered} | ` +
    `eligible ${row.eligible} | ` +
    `blocked ${row.blocked}`
  );
}

console.log('');
console.log('=== ELIGIBLE SOURCES ===');

if (audit.eligible.length === 0) {
  console.log(
    'None — expected until sources are reviewed and human-approved.'
  );
} else {
  for (const source of audit.eligible) {
    console.log(
      `✅ ${source.country_code} | ${source.source_name}`
    );
  }
}

console.log('');
console.log('=== BLOCKED SOURCES ===');

if (audit.blocked.length === 0) {
  console.log('None');
} else {
  for (const source of audit.blocked) {
    console.log(
      `⛔ ${source.country_code} | ` +
      `${source.source_name ?? 'UNKNOWN'} | ` +
      `${source.collector_reason}`
    );
  }
}

console.log('');
console.log('🔒 NO NETWORK REQUESTS');
console.log('🔒 Supabase untouched');
console.log('🔒 App untouched');
console.log('🔒 Matching untouched');
