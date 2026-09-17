import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/resultsTitle.ts', import.meta.url), 'utf8');
const appSource = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');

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

assert.ok(
  appSource.includes("import { getResultsTitle } from './resultsTitle';"),
  'App.tsx must import getResultsTitle',
);
assert.ok(
  appSource.includes('getResultsTitle(studyDestinations, locale)'),
  'App.tsx must render the destination-aware results title',
);
assert.ok(
  !appSource.includes('const schengenScored = scored.filter'),
  'App.tsx local fallback must not reintroduce the Schengen-only shortlist',
);
assert.ok(
  appSource.includes('const broaderMatches = desiredFields.length > 0'),
  'App.tsx local fallback must suppress broader matches for explicit desired fields',
);

console.log('Canada results-title and App integration validation passed.');
