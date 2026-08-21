import fs from 'node:fs';
import path from 'node:path';

const STATE =
  'scripts/data/v5-compliance/v549-slovenia-approved-source.json';

const OUTPUT =
  'scripts/data/v5-raw/slovenia/programmes-2025-2026.xlsx';

if (!fs.existsSync(STATE)) {
  throw new Error(
    'Slovenia approval state missing'
  );
}

const source =
  JSON.parse(
    fs.readFileSync(
      STATE,
      'utf8'
    )
  );

if (
  source.human_approved !== true ||
  source.endpoint_verified !== true ||
  source.collection_enabled !== true
) {
  throw new Error(
    'Slovenia not safely collection-ready'
  );
}

const URL =
  source.exact_resource;

console.log('');
console.log('======================================');
console.log(' V5.50 SLOVENIA OFFICIAL COLLECTOR');
console.log('======================================');

console.log(
  `URL: ${URL}`
);

console.log(
  'Human approved: true'
);

console.log(
  'Endpoint verified: true'
);

console.log(
  'Collection enabled: true'
);

const response =
  await fetch(
    URL,
    {
      redirect:
        'follow',

      headers: {
        'User-Agent':
          'UniMatch-Slovenia-approved-collector/1.0',

        Accept:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream',
      },
    }
  );

console.log('');
console.log(
  `HTTP: ${response.status}`
);

console.log(
  `Content-Type: ${
    response.headers.get(
      'content-type'
    ) ?? '?'
  }`
);

if (!response.ok) {
  throw new Error(
    `Slovenia HTTP ${response.status}`
  );
}

const buffer =
  Buffer.from(
    await response.arrayBuffer()
  );

const xlsxMagic =
  buffer.length >= 4 &&
  buffer[0] === 0x50 &&
  buffer[1] === 0x4b;

if (!xlsxMagic) {
  throw new Error(
    'Downloaded resource is not a valid XLSX/ZIP file'
  );
}

fs.mkdirSync(
  path.dirname(OUTPUT),
  {
    recursive:
      true,
  }
);

fs.writeFileSync(
  OUTPUT,
  buffer
);

console.log('');
console.log('======================================');
console.log(' COLLECTION COMPLETE');
console.log('======================================');

console.log(
  `Bytes:  ${buffer.length}`
);

console.log(
  `Output: ${OUTPUT}`
);

console.log('');
console.log('✅ Official Slovenia XLSX collected');
console.log('🔒 No other Slovenian URLs accessed');
console.log('🔒 PL/IT/NL frozen');
console.log('🔒 FR deferred');
console.log('🔒 HU untouched');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
