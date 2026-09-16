import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(
  new URL('../supabase/migrations/006_student_profile_target_country_codes.sql', import.meta.url),
  'utf8',
);

assert.match(
  migration,
  /add column if not exists target_country_codes text\[\] not null default '\{\}'::text\[\]/i,
  'Migration must add target_country_codes as a non-null text array with an empty default.',
);

assert.ok(
  migration.includes("'CA'"),
  'Migration must allow Canada (CA).',
);

const eu27 = [
  'AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE',
];
for (const code of eu27) {
  assert.ok(migration.includes(`'${code}'`), `Migration must allow EU destination ${code}.`);
}

assert.ok(
  !/alter\s+column\s+target_countries|drop\s+column\s+(?:if\s+exists\s+)?target_countries/i.test(migration),
  'Legacy target_countries must remain untouched.',
);

assert.match(
  migration,
  /target_country_codes\s*<@\s*array\[/i,
  'Migration must constrain destination codes to the supported ISO allowlist.',
);

console.log('Canada profile migration validation passed.');
