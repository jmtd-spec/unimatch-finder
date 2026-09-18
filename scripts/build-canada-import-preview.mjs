import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('data/canada');
const out = path.resolve('tmp/canada-import-preview.json');
const allowedVerification = new Set(['official_source_verified', 'authoritative_directory_verified']);

function parseCsv(text) {
  const rows=[]; let row=[]; let field=''; let quoted=false;
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c==='"') { if (quoted && text[i+1]==='"') { field+='"'; i++; } else quoted=!quoted; }
    else if (c===',' && !quoted) { row.push(field); field=''; }
    else if ((c==='\n'||c==='\r') && !quoted) { if (c==='\r'&&text[i+1]==='\n') i++; row.push(field); if (row.some(Boolean)) rows.push(row); row=[]; field=''; }
    else field+=c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const files=fs.readdirSync(dir).filter((name)=>name.endsWith('.csv')).sort();
const toMatchingLevel=(level)=>{
  const normalized=level.trim().toLowerCase();
  if (['bachelor','undergraduate','professional undergraduate'].includes(normalized)) return 'undergraduate';
  if (['master','masters','postgraduate'].includes(normalized)) return 'postgraduate';
  return '';
};
const importable=[];
const quarantined=[];

const confirmedInternationalStatuses = new Set([
  'international pathway verified',
  'international applications open',
]);

const explicitInternationalEvidence=(status)=>{
  const normalized=status.trim().toLowerCase();
  return confirmedInternationalStatuses.has(normalized);
};

for (const file of files) {
  const rows=parseCsv(fs.readFileSync(path.join(dir,file),'utf8'));
  if (rows.length<2) continue;
  const header=rows[0];
  if (!header.includes('provider_name') || !header.includes('programme_name') || !header.includes('verification_status')) continue;
  const ix=Object.fromEntries(header.map((h,i)=>[h,i]));
  const get=(row,key)=>(row[ix[key]]??'').trim();
  const vocational=header.includes('credential');

  for (let n=1;n<rows.length;n++) {
    const row=rows[n];
    const verificationStatus=get(row,'verification_status');
    const internationalStatus=get(row,'international_status');
    const hasInternationalEvidence=explicitInternationalEvidence(internationalStatus);
    const record={
      source_file:file,
      source_row:n+1,
      country_code:get(row,'country_code'),
      province:get(row,'province'),
      city:get(row,'city'),
      provider_name:get(row,'provider_name'),
      programme_name:get(row,'programme_name'),
      programme_category:vocational?'vocational_training':'university',
      credential:vocational?get(row,'credential'):get(row,'degree'),
      study_level:vocational?'vocational':get(row,'study_level'),
      field_of_study:get(row,'field_of_study'),
      study_language:get(row,'study_language'),
      international_status:internationalStatus,
      international_notes:get(row,'international_notes'),
      international_eligibility_status:hasInternationalEvidence?'explicit_evidence':'applicant_level_check',
      source_url:get(row,'source_url'),
      verification_status:verificationStatus,
      catalogue_programme:{
        name:get(row,'programme_name'),
        country_code:get(row,'country_code'),
        matching_level:vocational?null:toMatchingLevel(get(row,'study_level')),
        matching_field_text:get(row,'field_of_study'),
        field_of_study:get(row,'field_of_study'),
        study_language:get(row,'study_language'),
        source_url:get(row,'source_url'),
      },
    };

    if (verificationStatus==='needs_international_verification') {
      quarantined.push({...record, international_eligibility_status:'unverified', import_eligible:false, confirmed_international_match:false, quarantine_reason:'international_eligibility_unverified'});
    } else if (allowedVerification.has(verificationStatus)) {
      importable.push({...record, import_eligible:true, confirmed_international_match:hasInternationalEvidence});
    } else {
      throw new Error(`${file}:${n+1} unsupported verification_status ${verificationStatus}`);
    }
  }
}

if (importable.some((r)=>r.verification_status==='needs_international_verification')) throw new Error('Quarantined row leaked into importable records');
if (quarantined.some((r)=>r.import_eligible || r.confirmed_international_match)) throw new Error('Quarantined row can become a confirmed international match');
if (importable.some((r)=>r.confirmed_international_match && r.international_eligibility_status!=='explicit_evidence')) throw new Error('International match confirmation requires explicit international evidence');
if (importable.some((r)=>!r.international_status && r.confirmed_international_match)) throw new Error('Missing international status cannot become a confirmed international match');
if (importable.some((r)=>r.country_code!=='CA') || quarantined.some((r)=>r.country_code!=='CA')) throw new Error('Non-Canada row found');
if (importable.filter((r)=>r.programme_category==='university').some((r)=>r.catalogue_programme.country_code!=='CA' || !r.catalogue_programme.name || !r.catalogue_programme.matching_level || !r.catalogue_programme.matching_field_text || !r.catalogue_programme.source_url)) throw new Error('Importable Canada university row is not ready for catalogue_programmes mapping');

const payload={generated_by:'offline-preview-no-supabase-write',importable_count:importable.length,quarantined_count:quarantined.length,importable,quarantined};
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify(payload,null,2)+'\n');
console.log(`PASS: ${importable.length} Canada rows are import-eligible; ${quarantined.length} quarantined.`);
console.log(`PASS: ${importable.filter((r)=>r.confirmed_international_match).length} importable rows have explicit international evidence; catalogue verification alone never confirms international eligibility.`);
console.log('PASS: needs_international_verification cannot become a confirmed international match.');
console.log(`PASS: offline preview written to ${path.relative(process.cwd(),out)}; no Supabase connection or write used.`);
