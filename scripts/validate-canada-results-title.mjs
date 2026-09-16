import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/resultsTitle.ts', import.meta.url), 'utf8');

const expected = [
  "destination === 'canada'",
  "destination === 'all'",
  'Vos correspondances universitaires au Canada',
  'Your Canadian university matches',
  'Vos correspondances universitaires en Europe et au Canada',
  'Your university matches in Europe and Canada',
  'Vos correspondances universitaires européennes',
  'Your European university matches',
];

for (const value of expected) {
  assert.ok(source.includes(value), `Missing results-title rule: ${value}`);
}

console.log('Canada results-title validation passed.');
