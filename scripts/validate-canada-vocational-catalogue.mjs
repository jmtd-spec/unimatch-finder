import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('data/canada');
const files = fs.readdirSync(dir).filter((name) => name.endsWith('.csv'));
const allowedVerification = new Set(['official_source_verified','authoritative_directory_verified','needs_international_verification']);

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
    const get=(k)=>(r[ix[k]]??'').trim();
    const label=`${file}:${n+1}`;
    if (get('country_code')!=='CA') errors.push(`${label} country_code must be CA`);
    if (!get('source_url').startsWith('https://')) errors.push(`${label} source_url must use HTTPS`);
    if (!allowedVerification.has(get('verification_status'))) errors.push(`${label} invalid verification_status: ${get('verification_status')}`);
    if (/^Quebec metiers d'avenir$/i.test(get('provider_name'))) errors.push(`${label} directory name cannot be provider_name`);
    if (/RAC|reconnaissance des acquis/i.test(`${get('programme_name')} ${get('international_notes')}`) && /International intake listed/i.test(get('international_status'))) errors.push(`${label} RAC cannot be treated as a normal international intake`);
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
