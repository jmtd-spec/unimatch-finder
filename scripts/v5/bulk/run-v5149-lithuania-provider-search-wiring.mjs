import fs from 'node:fs';

const PAGE =
  'https://www.aikos.smm.lt/en/StudyProgramm/EducationProviders/SitePages/Home.aspx';

const OUTPUT =
  'scripts/data/v5-discovery/v5149-lithuania-provider-search-wiring.json';

function decode(v = '') {
  return String(v)
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x2f;/gi, '/')
    .replace(/&#47;/gi, '/');
}

function clean(v = '') {
  return decode(
    String(v)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function attr(tag, name) {
  return (
    tag.match(
      new RegExp(
        `\\b${name}\\s*=\\s*(["'])([\\s\\S]*?)\\1`,
        'i'
      )
    )?.[2] ?? null
  );
}

console.log('');
console.log('======================================');
console.log(' V5.149 LITHUANIA PROVIDER SEARCH WIRING');
console.log('======================================');

const r =
  await fetch(
    PAGE,
    {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch-V5.149/1.0',

        Accept:
          'text/html,application/xhtml+xml'
      }
    }
  );

const html =
  await r.text();

console.log('');
console.log('=== PAGE ===');

console.log(`HTTP:  ${r.status}`);
console.log(`Final: ${r.url}`);
console.log(`Bytes: ${Buffer.byteLength(html)}`);

if (!r.ok) {
  throw new Error(
    `Provider page HTTP ${r.status}`
  );
}

/*
 * All form controls.
 */
const controls = [];

for (
  const m
  of html.matchAll(
    /<(input|select|textarea)\b[^>]*>/gi
  )
) {
  const tag =
    m[0];

  controls.push({
    element:
      m[1].toLowerCase(),

    id:
      decode(
        attr(tag, 'id') ?? ''
      ),

    name:
      decode(
        attr(tag, 'name') ?? ''
      ),

    type:
      decode(
        attr(tag, 'type') ?? ''
      ),

    value:
      decode(
        attr(tag, 'value') ?? ''
      )
  });
}

console.log('');
console.log('=== FORM CONTROLS ===');

console.log(
  `Count: ${controls.length}`
);

for (
  const control
  of controls
) {
  console.log(
    JSON.stringify(
      control
    )
  );
}

/*
 * Search plausible title/name/provider fields.
 */
const providerFields =
  controls.filter(
    x =>
      /title|name|pavad|instit|provider|teikej/i
        .test(
          `${x.id} ${x.name}`
        )
  );

console.log('');
console.log('=== PROVIDER/TITLE FIELD CANDIDATES ===');

console.log(
  `Count: ${providerFields.length}`
);

for (
  const field
  of providerFields
) {
  console.log('');
  console.log(
    JSON.stringify(
      field,
      null,
      2
    )
  );
}

/*
 * Buttons/anchors that trigger Search.
 */
const searchControls = [];

for (
  const m
  of html.matchAll(
    /<(?:a|input|button)\b[^>]*>/gi
  )
) {
  const tag =
    m[0];

  const text =
    clean(tag);

  const onclick =
    decode(
      attr(
        tag,
        'onclick'
      ) ?? ''
    );

  const id =
    decode(
      attr(
        tag,
        'id'
      ) ?? ''
    );

  const value =
    decode(
      attr(
        tag,
        'value'
      ) ?? ''
    );

  if (
    /search/i.test(
      `${text} ${onclick} ${id} ${value}`
    )
  ) {
    searchControls.push({
      tag:
        clean(tag),

      id,

      value,

      onclick
    });
  }
}

console.log('');
console.log('=== SEARCH CONTROLS ===');

console.log(
  `Count: ${searchControls.length}`
);

for (
  const item
  of searchControls
) {
  console.log('');
  console.log(
    JSON.stringify(
      item,
      null,
      2
    )
  );
}

/*
 * Search wiring contexts.
 */
const TERMS = [
  'PerformCallback',
  'ResultsCBP',
  'FilterCBP',
  'FilterParameters',
  'FilterFieldsRegister',
  'search',
  'SearchResult'
];

const contexts = [];

for (
  const term
  of TERMS
) {
  const lower =
    html.toLowerCase();

  const needle =
    term.toLowerCase();

  let pos = 0;
  let count = 0;

  while (true) {
    const idx =
      lower.indexOf(
        needle,
        pos
      );

    if (idx < 0) {
      break;
    }

    contexts.push({
      term,

      context:
        html.slice(
          Math.max(
            0,
            idx - 2500
          ),
          Math.min(
            html.length,
            idx + needle.length + 5000
          )
        )
    });

    pos =
      idx + needle.length;

    count++;

    if (count >= 15) {
      break;
    }
  }
}

console.log('');
console.log('=== SEARCH WIRING CONTEXTS ===');

for (
  const item
  of contexts
) {
  console.log('');
  console.log(
    `--- ${item.term} ---`
  );

  console.log(
    item.context
      .replace(/\s+/g, ' ')
      .slice(0, 12000)
  );
}

/*
 * ASP.NET callback IDs.
 */
const callbacks = [];

for (
  const m
  of html.matchAll(
    /WebForm_DoCallback\s*\(\s*["']([^"']+)["']/gi
  )
) {
  callbacks.push(
    decode(
      m[1]
    )
  );
}

const uniqueCallbacks =
  [...new Set(
    callbacks
  )];

console.log('');
console.log('=== CALLBACK IDS ===');

console.log(
  `Count: ${uniqueCallbacks.length}`
);

for (
  const id
  of uniqueCallbacks
) {
  console.log(id);
}

/*
 * Search-specific callbacks.
 */
const searchCallbackContexts =
  contexts.filter(
    x =>
      /PerformCallback|ResultsCBP|FilterCBP|search/i
        .test(
          x.context
        )
  );

const titleFieldFound =
  providerFields.length > 0;

const searchWiringFound =
  searchControls.length > 0 ||
  searchCallbackContexts.length > 0;

let status =
  'PROVIDER_SEARCH_WIRING_NEEDS_REVIEW';

if (
  titleFieldFound &&
  searchWiringFound
) {
  status =
    'PROVIDER_SEARCH_WIRING_FOUND';
}

const report = {
  version:
    'V5.149',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  page:
    PAGE,

  http:
    r.status,

  controls,

  providerFields,

  searchControls,

  callbackIds:
    uniqueCallbacks,

  searchWiringContexts:
    searchCallbackContexts.map(
      x => ({
        term:
          x.term,

        context:
          x.context
            .replace(/\s+/g, ' ')
            .slice(0, 12000)
      })
    ),

  titleFieldFound,

  searchWiringFound,

  requests: {
    providerListing:
      1
  },

  searchRequests:
    0,

  callbackRequests:
    0,

  paginationRequests:
    0,

  providerDetails:
    0,

  collection:
    false,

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
console.log(' V5.149 RESULT');
console.log('======================================');

console.log(
  `Provider fields:      ${providerFields.length}`
);

console.log(
  `Search controls:      ${searchControls.length}`
);

console.log(
  `Callback IDs:         ${uniqueCallbacks.length}`
);

console.log(
  `Title field found:    ${titleFieldFound}`
);

console.log(
  `Search wiring found:  ${searchWiringFound}`
);

console.log(
  `Status:               ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE EDUCATION-PROVIDERS PAGE GET');
console.log('🔒 SEARCH NOT EXECUTED');
console.log('🔒 ZERO CALLBACK REQUESTS');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 ZERO PROVIDER DETAILS');
console.log('🔒 NO COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
