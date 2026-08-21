import fs from 'node:fs';

const URL =
  'https://www.aikos.smm.lt/en/Study/_layouts/15/Asw.Aikos.RegisterSearch/ObjectFormSubsearchResult.aspx?o=PROG&f=ProgEn&key=42480&searchCode=InstProgPazEn&ro=11854&pt=osr';

const EXPECTED_PROVIDER =
  'Kaunas University of Technology';

const OUTPUT =
  'scripts/data/v5-discovery/v5147c-lithuania-provider-key-from-subsearch.json';

function clean(v = '') {
  return String(v)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.147C PROVIDER KEY FROM SUBSEARCH');
console.log('======================================');

console.log('');
console.log('=== REQUEST ===');
console.log(URL);

const r =
  await fetch(URL, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.147C/1.0',

      Accept:
        'text/html,application/xhtml+xml',

      Referer:
        'https://www.aikos.smm.lt/en/Study/_layouts/15/Asw.Aikos.RegisterSearch/ObjectFormResult.aspx?o=PROG&f=ProgEn&key=42480&pt=of'
    }
  });

const html =
  await r.text();

console.log('');
console.log('=== RESPONSE ===');

console.log(
  `HTTP:  ${r.status}`
);

console.log(
  `Final: ${r.url}`
);

console.log(
  `Bytes: ${Buffer.byteLength(html)}`
);

if (!r.ok) {
  throw new Error(
    `Subsearch HTTP ${r.status}`
  );
}

/*
 * Provider existence verification.
 */
const text =
  clean(
    html
      .replace(
        /<script\b[\s\S]*?<\/script>/gi,
        ' '
      )
      .replace(
        /<style\b[\s\S]*?<\/style>/gi,
        ' '
      )
  );

const providerPresent =
  text.includes(
    EXPECTED_PROVIDER
  );

console.log('');
console.log('=== PROVIDER VERIFICATION ===');

console.log(
  `Expected provider: ${EXPECTED_PROVIDER}`
);

console.log(
  `Present:           ${providerPresent}`
);

/*
 * Raw context around provider name.
 */
const providerContexts = [];

let pos = 0;

while (true) {
  const idx =
    html.indexOf(
      EXPECTED_PROVIDER,
      pos
    );

  if (idx < 0) {
    break;
  }

  providerContexts.push(
    html.slice(
      Math.max(
        0,
        idx - 3500
      ),
      Math.min(
        html.length,
        idx + EXPECTED_PROVIDER.length + 6000
      )
    )
  );

  pos =
    idx + EXPECTED_PROVIDER.length;

  if (
    providerContexts.length >= 10
  ) {
    break;
  }
}

console.log('');
console.log('=== PROVIDER RAW CONTEXT ===');

for (
  const context
  of providerContexts
) {
  console.log('');
  console.log(
    context
      .replace(/\s+/g, ' ')
      .slice(0, 12000)
  );
}

/*
 * Look for any ObjectFormResult link even if anchor parser
 * previously missed it.
 */
const objectSignals = [];

for (
  const m
  of html.matchAll(
    /ObjectForm(?:Subsearch)?Result\.aspx[^"'<>\\\s]*/gi
  )
) {
  objectSignals.push(
    m[0]
      .replace(/&amp;/gi, '&')
  );
}

console.log('');
console.log('=== OBJECTFORM SIGNALS ===');

const uniqueObjectSignals =
  [...new Set(objectSignals)];

console.log(
  `Count: ${uniqueObjectSignals.length}`
);

for (
  const value
  of uniqueObjectSignals.slice(0, 100)
) {
  console.log(value);
}

/*
 * DevExpress often keeps row keys in:
 *
 * keys = [...]
 * keyValues
 * DXKVInput
 * cpKeys
 * KeyFieldName
 */
const KEY_TERMS = [
  'DXKVInput',
  'keyValues',
  'KeyFieldName',
  'keys',
  'cpKeys',
  'visibleKey',
  'GetRowKey',
  'rowKey'
];

const keyContexts = [];

console.log('');
console.log('=== DEVEXPRESS KEY CONTEXTS ===');

for (
  const term
  of KEY_TERMS
) {
  const lower =
    html.toLowerCase();

  const needle =
    term.toLowerCase();

  let p = 0;
  let hits = 0;

  while (true) {
    const idx =
      lower.indexOf(
        needle,
        p
      );

    if (idx < 0) {
      break;
    }

    const context =
      html.slice(
        Math.max(
          0,
          idx - 1800
        ),
        Math.min(
          html.length,
          idx + needle.length + 4000
        )
      );

    keyContexts.push({
      term,
      context
    });

    console.log('');
    console.log(
      `--- ${term} ---`
    );

    console.log(
      context
        .replace(/\s+/g, ' ')
        .slice(0, 9000)
    );

    hits++;
    p =
      idx + needle.length;

    if (hits >= 10) {
      break;
    }
  }
}

/*
 * Numeric tokens in provider-specific HTML context.
 *
 * We do NOT declare any one of these a provider key yet.
 */
const providerNumbers =
  new Set();

for (
  const context
  of providerContexts
) {
  for (
    const m
    of context.matchAll(
      /\b\d{5,20}\b/g
    )
  ) {
    providerNumbers.add(
      m[0]
    );
  }
}

console.log('');
console.log('=== PROVIDER-CONTEXT NUMBERS ===');

for (
  const value
  of [...providerNumbers]
) {
  console.log(value);
}

/*
 * Explicit JS array/object signals near row-key structures.
 */
const arraySignals = [];

for (
  const re
  of [
    /(?:keys|keyValues|cpKeys)\s*[:=]\s*\[[^\]]{0,5000}\]/gi,
    /DXKVInput[^;]{0,5000}/gi,
    /KeyFieldName[^;]{0,3000}/gi,
    /GetRowKey[^;]{0,3000}/gi
  ]
) {
  for (
    const m
    of html.matchAll(re)
  ) {
    arraySignals.push(
      m[0]
    );
  }
}

const uniqueArraySignals =
  [...new Set(arraySignals)];

console.log('');
console.log('=== ROW KEY SIGNALS ===');

if (!uniqueArraySignals.length) {
  console.log('NONE');
}

for (
  const signal
  of uniqueArraySignals.slice(0, 100)
) {
  console.log('');
  console.log(
    signal
      .replace(/\s+/g, ' ')
      .slice(0, 10000)
  );
}

/*
 * Search specifically for INST-like object references.
 */
const institutionSignals = [];

for (
  const re
  of [
    /[?&]o=INST[^"'<>]{0,1000}/gi,
    /[?&]f=InstEn[^"'<>]{0,1000}/gi,
    /ObjectFormResult\.aspx[^"'<>]{0,1500}key=\d+/gi,
    /key=\d+[^"'<>]{0,1500}(?:INST|InstEn)/gi
  ]
) {
  for (
    const m
    of html.matchAll(re)
  ) {
    institutionSignals.push(
      m[0]
        .replace(/&amp;/gi, '&')
    );
  }
}

const uniqueInstitutionSignals =
  [...new Set(
    institutionSignals
  )];

console.log('');
console.log('=== INSTITUTION OBJECT SIGNALS ===');

if (
  !uniqueInstitutionSignals.length
) {
  console.log('NONE');
}

for (
  const signal
  of uniqueInstitutionSignals
) {
  console.log(signal);
}

/*
 * Candidate extraction.
 *
 * Only accept an explicit key tied to an INST/InstEn
 * ObjectFormResult signal. Never guess from arbitrary numbers.
 */
const explicitKeys =
  new Set();

for (
  const signal
  of uniqueInstitutionSignals
) {
  const match =
    signal.match(
      /(?:\?|&)key=(\d+)/i
    );

  if (match) {
    explicitKeys.add(
      match[1]
    );
  }
}

console.log('');
console.log('=== EXPLICIT PROVIDER KEY CANDIDATES ===');

console.log(
  `Count: ${explicitKeys.size}`
);

for (
  const key
  of explicitKeys
) {
  console.log(key);
}

let status =
  'PROVIDER_KEY_NOT_EXPLICITLY_EXPOSED';

if (
  explicitKeys.size === 1
) {
  status =
    'PROVIDER_KEY_EXPLICITLY_RECOVERED';
} else if (
  explicitKeys.size > 1
) {
  status =
    'MULTIPLE_PROVIDER_KEYS_NEED_REVIEW';
} else if (
  uniqueArraySignals.length > 0
) {
  status =
    'PROVIDER_ROW_KEY_SIGNAL_FOUND_NEEDS_DECODE';
}

const report = {
  version:
    'V5.147C',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  programme: {
    key:
      '42480',

    nationalCode:
      '6213PX003',

    name:
      'Design for Sustainable Future'
  },

  expectedProvider:
    EXPECTED_PROVIDER,

  providerPresent,

  objectSignals:
    uniqueObjectSignals,

  providerContextNumbers:
    [...providerNumbers],

  rowKeySignals:
    uniqueArraySignals,

  institutionObjectSignals:
    uniqueInstitutionSignals,

  explicitProviderKeys:
    [...explicitKeys],

  requests: {
    providerSubsearch:
      1
  },

  programmeCollection:
    false,

  providerCollection:
    false,

  pagination:
    false,

  detailRequests:
    0,

  normalization:
    false,

  automaticApproval:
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
console.log(' V5.147C RESULT');
console.log('======================================');

console.log(
  `Provider present:      ${providerPresent}`
);

console.log(
  `Row-key signals:       ${uniqueArraySignals.length}`
);

console.log(
  `Institution signals:   ${uniqueInstitutionSignals.length}`
);

console.log(
  `Explicit provider keys:${explicitKeys.size}`
);

console.log(
  `Status:                ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE KNOWN PROGRAMME PROVIDER-SUBSEARCH GET');
console.log('🔒 PROGRAMME KEY 42480 ONLY');
console.log('🔒 NO PROVIDER DETAIL REQUEST');
console.log('🔒 NO PAGINATION');
console.log('🔒 NO SECOND PROGRAMME');
console.log('🔒 NO COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
