import fs from 'node:fs';

const BASE =
  'https://opintopolku.fi';

const PAGE =
  'https://opintopolku.fi/konfo/en/haku?koulutustyyppi=amk%2Camk-alempi%2Camk-ylempi%2Ckandi%2Ckandi-ja-maisteri%2Cmaisteri%2Ctohtori%2Cyo&order=desc&size=20&sort=score';

const OUTPUT =
  'scripts/data/v5-discovery/v5163-finland-api-probe.json';

console.log('');
console.log('======================================');
console.log(' V5.163 FINLAND API PROBE');
console.log('======================================');

const u =
  new URL(
    '/konfo-backend/search',
    BASE
  );

u.searchParams.set(
  'koulutustyyppi',
  'amk,amk-alempi,amk-ylempi,kandi,kandi-ja-maisteri,maisteri,tohtori,yo'
);

u.searchParams.set(
  'order',
  'desc'
);

u.searchParams.set(
  'size',
  '5'
);

u.searchParams.set(
  'sort',
  'score'
);

console.log('');
console.log('=== REQUEST ===');
console.log(u.href);

const r =
  await fetch(
    u,
    {
      headers: {
        'User-Agent':
          'UniMatch-V5.163/1.0',

        Accept:
          'application/json',

        Referer:
          PAGE
      }
    }
  );

const text =
  await r.text();

console.log('');
console.log('=== RESPONSE ===');

console.log(`HTTP:  ${r.status}`);
console.log(
  `Type:  ${r.headers.get('content-type') ?? ''}`
);
console.log(
  `Bytes: ${Buffer.byteLength(text)}`
);

let json = null;

try {
  json =
    JSON.parse(text);
} catch {}

console.log(
  `JSON:  ${json !== null}`
);

if (!r.ok || json === null) {
  const report = {
    version: 'V5.163',
    countryCode: 'FI',
    country: 'Finland',
    url: u.href,
    http: r.status,
    contentType:
      r.headers.get(
        'content-type'
      ),
    bytes:
      Buffer.byteLength(text),
    json: false,
    preview:
      text.slice(0, 2000),
    status:
      'FINLAND_SEARCH_API_PROBE_FAILED'
  };

  fs.mkdirSync(
    'scripts/data/v5-discovery',
    { recursive: true }
  );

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
  console.log(' V5.163 RESULT');
  console.log('======================================');
  console.log(
    'Status: FINLAND_SEARCH_API_PROBE_FAILED'
  );

  process.exit(0);
}

const candidateArrays = [];

function walk(
  value,
  path = '$',
  depth = 0
) {
  if (
    depth > 4 ||
    value == null
  ) {
    return;
  }

  if (Array.isArray(value)) {
    candidateArrays.push({
      path,
      length:
        value.length,
      sample:
        value.slice(0, 3)
    });

    return;
  }

  if (
    typeof value === 'object'
  ) {
    for (
      const [key, child]
      of Object.entries(value)
    ) {
      walk(
        child,
        `${path}.${key}`,
        depth + 1
      );
    }
  }
}

walk(json);

console.log('');
console.log('=== TOP-LEVEL KEYS ===');

console.log(
  JSON.stringify(
    Object.keys(json)
  )
);

console.log('');
console.log('=== ARRAY CANDIDATES ===');

for (
  const item
  of candidateArrays
    .sort(
      (a, b) =>
        b.length -
        a.length
    )
    .slice(0, 20)
) {
  console.log('');
  console.log(
    `${item.path} | length=${item.length}`
  );

  console.log(
    JSON.stringify(
      item.sample,
      null,
      2
    ).slice(
      0,
      6000
    )
  );
}

const signals = [];

function scan(
  value,
  path = '$',
  depth = 0
) {
  if (
    depth > 6 ||
    value == null
  ) {
    return;
  }

  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    const p =
      path.toLowerCase();

    if (
      /total|count|oid|nimi|name|koulutus|oppilaitos|organisaatio|tarjoaja|jarjestaja/.test(
        p
      )
    ) {
      signals.push({
        path,
        value
      });
    }

    return;
  }

  if (Array.isArray(value)) {
    for (
      let i = 0;
      i < Math.min(
        value.length,
        5
      );
      i++
    ) {
      scan(
        value[i],
        `${path}[${i}]`,
        depth + 1
      );
    }

    return;
  }

  if (
    typeof value === 'object'
  ) {
    for (
      const [key, child]
      of Object.entries(value)
    ) {
      scan(
        child,
        `${path}.${key}`,
        depth + 1
      );
    }
  }
}

scan(json);

const serialized =
  JSON.stringify(json);

const hasTotal =
  /"total|"count|"maara|"määrä/i
    .test(serialized);

const hasProgrammeIdentity =
  /koulutusOid|koulutusoid|"oid"/i
    .test(serialized);

const hasProgrammeName =
  /"nimi"|"name"/i
    .test(serialized);

const hasProviderSignal =
  /oppilaitos|organisaatio|jarjestaja|järjestäjä|tarjoaja/i
    .test(serialized);

let status =
  'FINLAND_SEARCH_API_NEEDS_REVIEW';

if (
  hasProgrammeIdentity &&
  hasProgrammeName
) {
  status =
    'FINLAND_SEARCH_API_VIABLE';
}

const report = {
  version:
    'V5.163',

  generatedAt:
    new Date().toISOString(),

  countryCode:
    'FI',

  country:
    'Finland',

  url:
    u.href,

  http:
    r.status,

  bytes:
    Buffer.byteLength(text),

  topLevelKeys:
    Object.keys(json),

  arrayCandidates:
    candidateArrays
      .sort(
        (a, b) =>
          b.length -
          a.length
      )
      .slice(0, 30),

  signals:
    signals.slice(0, 300),

  viability: {
    hasTotal,
    hasProgrammeIdentity,
    hasProgrammeName,
    hasProviderSignal
  },

  requests:
    1,

  pagination:
    false,

  programmeDetails:
    0,

  collection:
    false,

  normalization:
    false,

  approval:
    false,

  status
};

fs.mkdirSync(
  'scripts/data/v5-discovery',
  { recursive: true }
);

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
console.log(' V5.163 RESULT');
console.log('======================================');

console.log(
  `Has total:              ${hasTotal}`
);
console.log(
  `Has programme identity: ${hasProgrammeIdentity}`
);
console.log(
  `Has programme name:     ${hasProgrammeName}`
);
console.log(
  `Has provider signal:    ${hasProviderSignal}`
);
console.log(
  `Status:                 ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE OFFICIAL SEARCH API GET');
console.log('🔒 SIZE=5 ONLY');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO PROGRAMME DETAILS');
console.log('🔒 ZERO COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU/LT FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
