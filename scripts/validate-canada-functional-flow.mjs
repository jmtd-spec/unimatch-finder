import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('src/App.tsx');
const selector = read('src/DestinationSelector.tsx');
const query = read('src/catalogueMatchQuery.ts');
const titles = read('src/resultsTitle.ts');
const secureMatch = read('supabase/functions/secure-match/index.ts');
const html = read('index.html');

// UI: destination is an explicit input, separate from qualification country.
assert.match(app, /<DestinationSelector[\s\S]*?value=\{studyDestinations\}[\s\S]*?onChange=\{setStudyDestinations\}/, 'App must render the destination selector');
assert.match(selector, /value: 'canada'/, 'Destination selector must expose Canada');
assert.match(selector, /value: 'eu'/, 'Destination selector must expose EU');
assert.match(selector, /value: 'all'/, 'Destination selector must expose all destinations');
assert.match(selector, /if \(destinations\.includes\('canada'\)\) return \['CA'\]/, 'Canada must map only to CA');
assert.match(selector, /if \(destinations\.includes\('all'\)\) return \[\.\.\.EU_COUNTRY_CODES, 'CA'\]/, 'All must include EU + CA');

// Request wiring: selected destination codes must reach secure-match.
assert.match(app, /const targetCountryCodes = useMemo\([\s\S]*?getTargetCountryCodes\(studyDestinations\)/, 'App must derive country codes from destination selection');
assert.match(app, /targetCountryCodes[,:]/, 'App must include targetCountryCodes in matching/report flow');
assert.match(secureMatch, /targetCountryCodes/, 'secure-match must accept destination country codes');
assert.match(secureMatch, /'CA'/, 'secure-match allowlist must include Canada');

// Catalogue query: country filtering is server/query-side, not cosmetic UI only.
assert.match(query, /\.in\('country_code', normalizedCountryCodes\)/, 'Catalogue query must filter by selected country codes');

// Results copy follows the selected destination.
assert.match(app, /getResultsTitle\(studyDestinations, locale\)/, 'Results heading must be destination-aware');
assert.match(titles, /Vos correspondances universitaires au Canada/, 'French Canada results title missing');
assert.match(titles, /Your Canadian university matches/, 'English Canada results title missing');
assert.match(titles, /Europe et au Canada/, 'French all-destinations title missing');

// Payment round-trip must preserve destination criteria.
assert.match(app, /studyDestinations,\s*targetCountryCodes,/, 'Pending paid report must persist destination criteria');
assert.match(app, /setStudyDestinations\(report\.studyDestinations/, 'Paid report restoration must restore destination selection');
assert.match(app, /targetCountryCodes: report\.targetCountryCodes \?\? \[\]/, 'Paid verification must resend stored destination codes');

// Public metadata must no longer describe an Europe-only product.
assert.match(html, /Europe and Canada/, 'Metadata must mention Europe and Canada');
assert.match(html, /Europe &amp; Canada/, 'Page title must mention Europe & Canada');

// Known remaining PDF wording must never silently regress unnoticed.
assert.doesNotMatch(app, /European university matches\./, 'PDF/report copy still contains Europe-only wording');
assert.doesNotMatch(app, /correspondances universitaires européennes\./, 'French PDF/report copy still contains Europe-only wording');

console.log('PASS: Canada functional flow is wired UI -> country codes -> matching -> results -> paid report restoration');
console.log('PASS: Europe/Canada public wording is consistent');
console.log('PASS: validation is static/offline and performs no Supabase write');
