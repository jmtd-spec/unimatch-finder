import fs from 'node:fs';
import assert from 'node:assert/strict';

const EU = new Set([
  'AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE',
]);

const csvPath = new URL('../data/canada/programmes-pilot.csv', import.meta.url);
const text = fs.readFileSync(csvPath, 'utf8').trim();

function parseCsv(input) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  row.push(field); rows.push(row);
  const [headers, ...data] = rows;
  return data.filter((r) => r.some(Boolean)).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
}

const programmes = parseCsv(text);
assert.ok(programmes.length > 0, 'Canada fixture must contain programmes');
assert.ok(programmes.every((p) => p.country_code === 'CA'), 'Every Canada fixture row must use country_code=CA');
assert.ok(programmes.every((p) => p.verification_status === 'official_source_verified'), 'Every fixture row must be verified');
assert.ok(programmes.every((p) => /^https:\/\//.test(p.source_url)), 'Every fixture row must have an HTTPS source URL');

const filter = (codes) => programmes.filter((p) => codes.includes(p.country_code));
const canada = filter(['CA']);
const eu = filter([...EU]);
const all = filter([...EU, 'CA']);

assert.equal(canada.length, programmes.length, 'Canada selection must include all CA fixtures');
assert.equal(eu.length, 0, 'EU selection must exclude CA fixtures');
assert.equal(all.length, programmes.length, 'All destinations must include CA fixtures');

console.log(`PASS: ${programmes.length} verified Canadian programmes loaded from fixture`);
console.log(`PASS: Canada=${canada.length}, EU=${eu.length}, All=${all.length}`);
console.log('PASS: no Supabase connection or write is used by this validation');
