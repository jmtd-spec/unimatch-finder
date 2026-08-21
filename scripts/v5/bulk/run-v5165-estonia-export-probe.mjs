import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v5164-estonia-ehis-fast-discovery.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5165-estonia-export-probe.json';

console.log('');
console.log('======================================');
console.log(' V5.165 ESTONIA EXPORT PROBE');
console.log('======================================');

const discovery =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const signals =
  discovery.exportSignals ?? [];

console.log('');
console.log('=== DISCOVERED EXPORT SIGNALS ===');

console.log(
  `Count: ${signals.length}`
);

for (const signal of signals) {
  console.log(signal);
}

if (!signals.length) {
  throw new Error(
    'No export/API signal found in V5.164'
  );
}

/*
 * Resolve first signal against the official EHIS source.
 */
let target =
  signals[0];

const bases = [
  'https://enda.ehis.ee',
  'https://www.ehis.ee'
];

let url = null;

try {
  url =
    new URL(
      target
    ).href;
} catch {
  for (const base of bases) {
    try {
      url =
        new URL(
          target,
          base
        ).href;

      break;
    } catch {}
  }
}

if (!url) {
  throw new Error(
    `Could not resolve export signal: ${target}`
  );
}

console.log('');
console.log('=== TARGET ===');

console.log(url);

const r =
  await fetch(
    url,
    {
      redirect:
        'follow',

      headers: {
        'User-Agent':
          'UniMatch-V5.165/1.0',

        Accept:
          'application/json,text/csv,application/xml,text/xml,text/plain,*/*;q=0.5',

        Referer:
          'https://enda.ehis.ee/avalik/avalik/oppekava/OppekavaOtsi.faces'
      }
    }
  );

const buffer =
  Buffer.from(
    await r.arrayBuffer()
  );

const text =
  buffer
    .toString(
      'utf8'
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
  `Type:        ${type}`
);

console.log(
  `Disposition: ${disposition}`
);

console.log(
  `Bytes:       ${buffer.length}`
);

const trimmed =
  text.trim();

let json = null;

try {
  json =
    JSON.parse(
      trimmed
    );
} catch {}

const looksJson =
  json !== null;

const looksXml =
  /^<\?xml\b/i.test(
    trimmed
  ) ||
  (
    /^</.test(trimmed) &&
    !/<html\b/i.test(trimmed)
  );

const looksHtml =
  /<html\b|<!doctype html/i.test(
    trimmed
  );

const lines =
  trimmed
    ? trimmed.split(/\r?\n/)
    : [];

const commaLines =
  lines.filter(
    line =>
      line.includes(',')
  ).length;

const semicolonLines =
  lines.filter(
    line =>
      line.includes(';')
  ).length;

const tabLines =
  lines.filter(
    line =>
      line.includes('\t')
  ).length;

const looksCsv =
  !looksHtml &&
  !looksJson &&
  !looksXml &&
  lines.length > 1 &&
  (
    commaLines >= 2 ||
    semicolonLines >= 2 ||
    tabLines >= 2
  );

console.log('');
console.log('=== FORMAT DETECTION ===');

console.log(
  `JSON: ${looksJson}`
);

console.log(
  `CSV:  ${looksCsv}`
);

console.log(
  `XML:  ${looksXml}`
);

console.log(
  `HTML: ${looksHtml}`
);

if (looksJson) {
  console.log('');
  console.log('=== JSON STRUCTURE ===');

  console.log(
    `Top level: ${
      Array.isArray(json)
        ? 'array'
        : typeof json
    }`
  );

  if (
    json &&
    typeof json === 'object' &&
    !Array.isArray(json)
  ) {
    console.log(
      `Keys: ${JSON.stringify(Object.keys(json))}`
    );
  }

  if (Array.isArray(json)) {
    console.log(
      `Rows: ${json.length}`
    );

    console.log('');
    console.log('=== SAMPLE ===');

    console.log(
      JSON.stringify(
        json.slice(0, 3),
        null,
        2
      ).slice(
        0,
        8000
      )
    );
  }
}

if (looksCsv) {
  console.log('');
  console.log('=== CSV PREVIEW ===');

  for (
    const line
    of lines.slice(0, 8)
  ) {
    console.log(line);
  }
}

if (looksXml) {
  console.log('');
  console.log('=== XML PREVIEW ===');

  console.log(
    trimmed.slice(
      0,
      5000
    )
  );
}

if (
  !looksJson &&
  !looksCsv &&
  !looksXml
) {
  console.log('');
  console.log('=== RESPONSE PREVIEW ===');

  console.log(
    trimmed.slice(
      0,
      5000
    )
  );
}

/*
 * Basic curriculum-field signals.
 */
const lower =
  trimmed.toLowerCase();

const hasProgrammeSignal =
  /oppekava|curriculum|programme|program/.test(
    lower
  );

const hasInstitutionSignal =
  /kool|asutus|school|institution|university/.test(
    lower
  );

const hasCodeSignal =
  /kood|code/.test(
    lower
  );

const hasNameSignal =
  /nimetus|name|title/.test(
    lower
  );

const hasLevelSignal =
  /tase|aste|level|eqf/.test(
    lower
  );

console.log('');
console.log('=== DATA SIGNALS ===');

console.log(
  `Programme:   ${hasProgrammeSignal}`
);

console.log(
  `Institution: ${hasInstitutionSignal}`
);

console.log(
  `Code:        ${hasCodeSignal}`
);

console.log(
  `Name:        ${hasNameSignal}`
);

console.log(
  `Level:       ${hasLevelSignal}`
);

const structured =
  looksJson ||
  looksCsv ||
  looksXml;

let status =
  'ESTONIA_EXPORT_NEEDS_REVIEW';

if (
  r.ok &&
  structured &&
  hasProgrammeSignal &&
  hasInstitutionSignal
) {
  status =
    'ESTONIA_FAST_TRACK_EXPORT_VIABLE';
} else if (
  r.ok &&
  structured
) {
  status =
    'ESTONIA_STRUCTURED_EXPORT_FOUND';
} else if (
  looksHtml
) {
  status =
    'ESTONIA_EXPORT_SIGNAL_IS_HTML';
}

const report = {
  version:
    'V5.165',

  generatedAt:
    new Date().toISOString(),

  countryCode:
    'EE',

  country:
    'Estonia',

  signal:
    target,

  url:
    r.url,

  http:
    r.status,

  contentType:
    type,

  disposition,

  bytes:
    buffer.length,

  format: {
    json:
      looksJson,

    csv:
      looksCsv,

    xml:
      looksXml,

    html:
      looksHtml
  },

  signals: {
    programme:
      hasProgrammeSignal,

    institution:
      hasInstitutionSignal,

    code:
      hasCodeSignal,

    name:
      hasNameSignal,

    level:
      hasLevelSignal
  },

  requests:
    1,

  collection:
    false,

  pagination:
    false,

  normalization:
    false,

  approval:
    false,

  status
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
console.log(' V5.165 RESULT');
console.log('======================================');

console.log(
  `HTTP:        ${r.status}`
);

console.log(
  `Structured:  ${structured}`
);

console.log(
  `Programme:   ${hasProgrammeSignal}`
);

console.log(
  `Institution: ${hasInstitutionSignal}`
);

console.log(
  `Code:        ${hasCodeSignal}`
);

console.log(
  `Level:       ${hasLevelSignal}`
);

console.log(
  `Status:      ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE DISCOVERED EHIS EXPORT/API GET ONLY');
console.log('🔒 ZERO SEARCH EXECUTION');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO PROGRAMME DETAILS');
console.log('🔒 ZERO COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU/LT FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
