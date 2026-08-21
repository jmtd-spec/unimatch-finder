import fs from 'node:fs';

const EXPORT_URL =
  'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx?export=xlsx';

const OUTPUT =
  'scripts/data/v5-discovery/v5127-lithuania-xlsx-export-probe.json';

console.log('');
console.log('======================================');
console.log(' V5.127 LITHUANIA XLSX EXPORT PROBE');
console.log('======================================');

console.log(`URL: ${EXPORT_URL}`);

const r =
  await fetch(EXPORT_URL, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.127/1.0',
      Accept:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream,*/*;q=0.5',
      Referer:
        'https://www.aikos.smm.lt/en/StudyProgramm/Study-Programmes/SitePages/Home.aspx'
    }
  });

const buffer =
  Buffer.from(
    await r.arrayBuffer()
  );

const type =
  r.headers.get(
    'content-type'
  ) ?? '';

const disposition =
  r.headers.get(
    'content-disposition'
  ) ?? '';

console.log('');
console.log('=== RESPONSE ===');

console.log(
  `HTTP:        ${r.status}`
);

console.log(
  `Final:       ${r.url}`
);

console.log(
  `Type:        ${type || 'NONE'}`
);

console.log(
  `Disposition: ${disposition || 'NONE'}`
);

console.log(
  `Bytes:       ${buffer.length}`
);

/*
 * XLSX files are ZIP containers.
 * ZIP magic normally starts with PK.
 */
const firstBytes =
  buffer
    .subarray(0, 16)
    .toString('hex');

const pkMagic =
  buffer.length >= 4 &&
  buffer[0] === 0x50 &&
  buffer[1] === 0x4b;

const dispositionXlsx =
  /\.xlsx\b/i.test(
    disposition
  );

const typeXlsx =
  /spreadsheetml|excel|octet-stream/i
    .test(type);

const looksHtml =
  buffer
    .subarray(
      0,
      Math.min(
        buffer.length,
        500
      )
    )
    .toString('utf8')
    .toLowerCase()
    .includes('<html');

const looksXlsx =
  r.ok &&
  pkMagic &&
  !looksHtml &&
  (
    dispositionXlsx ||
    typeXlsx
  );

console.log('');
console.log('=== DETECTION ===');

console.log(
  `ZIP PK magic:       ${pkMagic}`
);

console.log(
  `Disposition XLSX:   ${dispositionXlsx}`
);

console.log(
  `Content-Type XLSX:  ${typeXlsx}`
);

console.log(
  `HTML-like:          ${looksHtml}`
);

console.log(
  `Looks XLSX:         ${looksXlsx}`
);

console.log('');
console.log('=== FIRST BYTES ===');

console.log(
  firstBytes
);

/*
 * Do not save the XLSX body in this verification step.
 */
const report = {
  version:
    'V5.127',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS Study Programmes',

  export_url:
    EXPORT_URL,

  method:
    'GET',

  http_status:
    r.status,

  final_url:
    r.url,

  content_type:
    type,

  content_disposition:
    disposition,

  bytes:
    buffer.length,

  zip_pk_magic:
    pkMagic,

  disposition_xlsx:
    dispositionXlsx,

  content_type_xlsx:
    typeXlsx,

  html_like:
    looksHtml,

  looks_xlsx:
    looksXlsx,

  xlsx_saved:
    false,

  xlsx_parsed:
    false,

  programme_collection:
    false,

  pagination:
    false,

  automatic_approval:
    false,

  status:
    looksXlsx
      ? 'OFFICIAL_XLSX_EXPORT_VERIFIED'
      : 'XLSX_EXPORT_NEEDS_REVIEW'
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.127 RESULT');
console.log('======================================');

console.log(
  `Export HTTP: ${r.status}`
);

console.log(
  `Looks XLSX:   ${looksXlsx}`
);

console.log(
  `Bytes:        ${buffer.length}`
);

console.log(
  `Status:       ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE EXPORT GET ONLY');
console.log('🔒 XLSX RESPONSE NOT SAVED');
console.log('🔒 XLSX NOT PARSED');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
