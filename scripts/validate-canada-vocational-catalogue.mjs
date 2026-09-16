import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('data/canada');
const files = fs.readdirSync(dir).filter((name) => name.endsWith('.csv'));
const allowedVerification = new Set(['official_source_verified','authoritative_directory_verified','needs_international_verification']);
const directoryHosts = new Set(['www.quebecmetiersdavenir.com','quebecmetiersdavenir.com','www.admissionfp.com','admissionfp.com']);

function parseCsv(text) {
  const rows=[]; let row=[]; let field=''; let quoted=false;
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c==='"') { if (quoted && text[i+1]==='"') { field+='"'; i++; } else quoted=!quoted; }
    else if (c===',' && !quoted) { row.push(field); field=''; }
    else if ((c==='\n' || c==='\r') && !quoted) { if (c==='\r' && text[i+1]==='\n') i++; row.push(field); if (row.some(Boolean)) rows.push(row); row=[]; field=''; }
    else field+=c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const seen = new Map();
const errors=[];
let checked=0;
for (const file of files) {
  const rows=parseCsv(fs.readFileSync(path.join(dir,file),'utf8'));
  if (rows.length<2) continue;
  const header=rows[0];
  if (!header.includes('provider_name') || !header.includes('programme_name') || !header.includes('verification_status')) continue;
  const ix=Object.fromEntries(header.map((h,i)=>[h,i]));
  for (let n=1;n<rows.length;n++) {
    const r=rows[n]; checked++;
    const raw=(k)=>(r[ix[k]]??'');
    const get=(k)=>raw(k).trim();
    const label=`${file}:${n+1}`;
    const verification=get('verification_status');
    const internationalStatus=get('international_status');
    const notes=get('international_notes');
    const sourceUrl=get('source_url');

    if (get('country_code')!=='CA') errors.push(`${label} country_code must be CA`);
    if (!sourceUrl.startsWith('https://')) errors.push(`${label} source_url must use HTTPS`);
    if (!allowedVerification.has(verification)) errors.push(`${label} invalid verification_status: ${verification}`);
    if (/^Quebec metiers d'avenir$/i.test(get('provider_name'))) errors.push(`${label} directory name cannot be provider_name`);
    if (/RAC|reconnaissance des acquis/i.test(`${get('programme_name')} ${notes}`) && /International intake listed/i.test(internationalStatus)) errors.push(`${label} RAC cannot be treated as a normal international intake`);

    // Keep normalized fields deterministic for matching/imports.
    for (const fieldName of ['country_code','province','city','provider_name','programme_name','study_language','international_status','verification_status']) {
      if (ix[fieldName] !== undefined && raw(fieldName) !== get(fieldName)) errors.push(`${label} ${fieldName} has leading/trailing whitespace`);
    }

    // Directory evidence is not an official provider source.
    try {
      const host=new URL(sourceUrl).hostname.toLowerCase();
      if (directoryHosts.has(host) && verification==='official_source_verified') errors.push(`${label} directory source cannot be official_source_verified`);
    } catch {
      errors.push(`${label} source_url is not a valid URL`);
    }

    // Unverified international pathways must stay explicitly quarantined.
    if (/to verify|must be (?:verified|confirmed)|eligibility.*(?:verify|confirm)/i.test(`${internationalStatus} ${notes}`) && verification==='official_source_verified') {
      errors.push(`${label} uncertain international eligibility cannot be official_source_verified`);
    }
    if (/to verify/i.test(internationalStatus) && verification!=='needs_international_verification') {
      errors.push(`${label} international_status "to verify" requires needs_international_verification`);
    }
    if (verification==='needs_international_verification' && !/verify|confirm|check|uncertain|wait/i.test(`${internationalStatus} ${notes}`)) {
      errors.push(`${label} needs_international_verification must explain the unresolved eligibility`);
    }

    const key=`${get('provider_name')}|${get('programme_name')}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9|]+/g,' ');
    if (seen.has(key)) errors.push(`${label} duplicate provider/programme; first seen at ${seen.get(key)}`); else seen.set(key,label);
  }
}

if (errors.length) {
  console.error(`Canada catalogue quality gate failed with ${errors.length} issue(s):`);
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}
console.log(`Canada catalogue quality gate passed: ${checked} rows checked across ${files.length} CSV files.`);
console.log('PASS: directory evidence cannot masquerade as an official provider source');
console.log('PASS: unresolved international eligibility is quarantined for verification');
console.log('PASS: normalized matching/import fields contain no edge whitespace');
