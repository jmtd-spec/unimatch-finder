import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const read=(p)=>fs.readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const selector=read('src/DestinationSelector.tsx');
const query=read('src/catalogueMatchQuery.ts');
const secureMatch=read('supabase/functions/secure-match/index.ts');
const canadaPreviewFallback=read('src/lib/canadaPreviewFallback.ts');

// Exercise the offline import adapter first. It must not need Supabase.
execFileSync(process.execPath,['scripts/build-canada-import-preview.mjs'],{stdio:'inherit'});
const preview=JSON.parse(fs.readFileSync(new URL('../tmp/canada-import-preview.json',import.meta.url),'utf8'));

assert.equal(preview.generated_by,'offline-preview-no-supabase-write');
assert.ok(preview.importable_count>0,'Release candidate needs importable Canada rows');
assert.ok(preview.quarantined_count>0,'Release candidate should retain unresolved rows in quarantine');
assert.equal(preview.importable.length,preview.importable_count);
assert.equal(preview.quarantined.length,preview.quarantined_count);
assert.ok(preview.importable.every((r)=>r.country_code==='CA'));
assert.ok(preview.quarantined.every((r)=>r.country_code==='CA'));
assert.ok(preview.quarantined.every((r)=>r.import_eligible===false && r.confirmed_international_match===false));
assert.ok(preview.importable.every((r)=>r.verification_status!=='needs_international_verification'));

// Catalogue/source verification is not the same as international eligibility.
assert.ok(preview.importable.every((r)=>!r.confirmed_international_match || r.international_eligibility_status==='explicit_evidence'),'Confirmed international matches require explicit international evidence');
assert.ok(preview.importable.every((r)=>Boolean(r.international_status) || r.confirmed_international_match===false),'Rows without an international status cannot be confirmed international matches');
assert.ok(preview.importable.some((r)=>r.import_eligible===true && r.confirmed_international_match===false),'Verified catalogue rows may remain applicant-level international checks');

const university=preview.importable.filter((r)=>r.programme_category==='university');
const vocational=preview.importable.filter((r)=>r.programme_category==='vocational_training');
assert.ok(university.length>0,'University catalogue must remain represented');
assert.ok(vocational.length>0,'Vocational catalogue must remain represented');
assert.ok(university.every((r)=>r.study_level!=='vocational'),'University records cannot masquerade as vocational');
assert.ok(vocational.every((r)=>r.study_level==='vocational'),'Vocational records must remain explicitly vocational');


// Branch preview regression gate: the primary field must stay authoritative.
// This prevents stale desiredFields from expanding Biology into Business/Computing
// and prevents the old fixed-result-count behaviour from returning.
assert.match(canadaPreviewFallback,/const primaryField = normalise\(profile\.fieldOfInterest \?\? ''\)/);
assert.match(canadaPreviewFallback,/const primaryFamilies = detectFamilies\(primaryField\)/);
assert.doesNotMatch(canadaPreviewFallback,/eligible\.slice\(0,\s*8\)/);
assert.match(canadaPreviewFallback,/const ranked = eligible\.map\(/);
assert.match(canadaPreviewFallback,/fieldArea: 'Biology'/);
assert.match(canadaPreviewFallback,/fieldArea: 'Psychology'/);
assert.match(canadaPreviewFallback,/fieldArea: 'Political Science'/);

// Destination contract: EU, Canada and all destinations stay distinct end-to-end.
assert.match(selector,/if \(destinations\.includes\('canada'\)\) return \['CA'\]/);
assert.match(selector,/if \(destinations\.includes\('all'\)\) return \[\.\.\.EU_COUNTRY_CODES, 'CA'\]/);
assert.match(selector,/if \(destinations\.includes\('eu'\)\) return \[\.\.\.EU_COUNTRY_CODES\]/);
assert.match(query,/\.in\('country_code', normalizedCountryCodes\)/);
assert.match(secureMatch,/targetCountryCodes/);
assert.match(secureMatch,/'CA'/);

console.log(`PASS: release candidate contains ${university.length} importable university and ${vocational.length} importable vocational records.`);
console.log(`PASS: ${preview.importable.filter((r)=>r.confirmed_international_match).length} importable records have explicit international evidence; source verification alone cannot confirm eligibility.`);
console.log(`PASS: ${preview.quarantined_count} unresolved records remain unable to become confirmed international matches.`);
console.log('PASS: EU / Canada / all destination filtering contract is wired through catalogue matching.');
console.log('PASS: Canada preview matching keeps the primary field authoritative and has no fixed 8-result cap.');
console.log('PASS: Canada release E2E gate is offline and performs no production write.');
