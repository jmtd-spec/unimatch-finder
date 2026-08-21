import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v5137-lithuania-gotopage-map.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5138-lithuania-grid-callback-serialization.json';

console.log('');
console.log('======================================');
console.log(' V5.138 LITHUANIA GRID CALLBACK MAP');
console.log('======================================');

const data =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const blobs = [];

function walk(value, path = '$') {
  if (typeof value === 'string') {
    blobs.push({
      path,
      text: value
    });
    return;
  }

  if (Array.isArray(value)) {
    value.forEach(
      (v, i) =>
        walk(v, `${path}[${i}]`)
    );
    return;
  }

  if (
    value &&
    typeof value === 'object'
  ) {
    for (
      const [k, v]
      of Object.entries(value)
    ) {
      walk(
        v,
        `${path}.${k}`
      );
    }
  }
}

walk(data);

console.log(
  `String blobs: ${blobs.length}`
);

const TERMS = [
  'gridCallBack',
  'CommandId',
  'GotoPage',
  'PerformCallback',
  'PrepareCallback',
  'CreateCallback',
  'callbackArg',
  'Serialize'
];

const contexts = [];

for (const blob of blobs) {
  const lower =
    blob.text.toLowerCase();

  for (const term of TERMS) {
    const needle =
      term.toLowerCase();

    let pos = 0;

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
        path: blob.path,
        context:
          blob.text.slice(
            Math.max(0, idx - 3000),
            Math.min(
              blob.text.length,
              idx + needle.length + 5000
            )
          )
      });

      pos =
        idx + needle.length;

      if (
        contexts.filter(
          x =>
            x.term === term &&
            x.path === blob.path
        ).length >= 20
      ) {
        break;
      }
    }
  }
}

console.log('');
console.log('=== CONTEXTS ===');

for (
  const item
  of contexts
) {
  console.log('');
  console.log(
    `--- ${item.term} | ${item.path} ---`
  );

  console.log(
    item.context.slice(0, 10000)
  );
}

/*
 * Search specifically for function bodies.
 */
const joined =
  blobs
    .map(x => x.text)
    .join('\n\n');

const patterns = [
  {
    name: 'gridCallBack',
    regex:
      /gridCallBack\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,12000}?\}/gi
  },
  {
    name: 'gridCallBack-assignment',
    regex:
      /gridCallBack\s*=\s*function\s*\([^)]*\)\s*\{[\s\S]{0,12000}?\}/gi
  },
  {
    name: 'GotoPage',
    regex:
      /GotoPage\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,4000}?\}/gi
  },
  {
    name: 'PrepareCallback',
    regex:
      /PrepareCallback\w*\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,12000}?\}/gi
  },
  {
    name: 'CreateCallback',
    regex:
      /CreateCallback\w*\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,12000}?\}/gi
  }
];

const functions = [];

for (
  const { name, regex }
  of patterns
) {
  for (
    const m
    of joined.matchAll(regex)
  ) {
    functions.push({
      name,
      body:
        m[0].slice(
          0,
          15000
        )
    });
  }
}

console.log('');
console.log('=== FUNCTION BODIES ===');
console.log(
  `Count: ${functions.length}`
);

for (
  const fn
  of functions
) {
  console.log('');
  console.log(
    `--- ${fn.name} ---`
  );
  console.log(fn.body);
}

/*
 * CommandId definitions / assignments.
 */
const commandSignals = [];

const commandRegexes = [
  /CommandId\s*=\s*\{[^}]{0,10000}\}/gi,
  /CommandId\s*:\s*\{[^}]{0,10000}\}/gi,
  /CommandId\.GotoPage\s*=\s*[^;]+/gi,
  /GotoPage\s*:\s*["']?[^,}"']+["']?/gi
];

for (
  const regex
  of commandRegexes
) {
  for (
    const m
    of joined.matchAll(regex)
  ) {
    commandSignals.push(
      m[0]
    );
  }
}

const uniqueCommandSignals =
  [...new Set(commandSignals)];

console.log('');
console.log('=== COMMAND ID SIGNALS ===');

if (
  !uniqueCommandSignals.length
) {
  console.log('NONE');
}

for (
  const signal
  of uniqueCommandSignals
) {
  console.log('');
  console.log(signal);
}

/*
 * Look for literal serialization fragments around callbacks.
 */
const serializationSignals = [];

const serialRegexes = [
  /join\s*\(\s*["'][^"']*["']\s*\)/gi,
  /callbackArg[^;]{0,1000}/gi,
  /command[^;]{0,3000}join[^;]{0,3000}/gi,
  /PerformCallback\s*\([^)]{0,3000}\)/gi,
  /CreateCallback\s*\([^)]{0,3000}\)/gi
];

for (
  const regex
  of serialRegexes
) {
  for (
    const m
    of joined.matchAll(regex)
  ) {
    serializationSignals.push(
      m[0]
    );
  }
}

const uniqueSerialization =
  [...new Set(
    serializationSignals
  )];

console.log('');
console.log(
  '=== SERIALIZATION SIGNALS ==='
);

if (
  !uniqueSerialization.length
) {
  console.log('NONE');
}

for (
  const signal
  of uniqueSerialization.slice(0, 100)
) {
  console.log('');
  console.log(signal);
}

const gotoPageFunctionFound =
  functions.some(
    x =>
      x.name === 'GotoPage'
  );

const gridCallbackFound =
  functions.some(
    x =>
      x.name.startsWith(
        'gridCallBack'
      )
  );

const commandIdFound =
  uniqueCommandSignals.length > 0;

const serializationFound =
  uniqueSerialization.length > 0;

let status =
  'GRID_CALLBACK_SERIALIZATION_NEEDS_REVIEW';

if (
  gotoPageFunctionFound &&
  gridCallbackFound &&
  commandIdFound &&
  serializationFound
) {
  status =
    'GRID_CALLBACK_SERIALIZATION_FOUND';
} else if (
  gridCallbackFound ||
  commandIdFound ||
  serializationFound
) {
  status =
    'GRID_CALLBACK_PARTIAL_SERIALIZATION_FOUND';
}

const report = {
  version:
    'V5.138',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    INPUT,

  networkRequests:
    0,

  contexts:
    contexts.map(
      x => ({
        term:
          x.term,
        path:
          x.path,
        context:
          x.context.slice(
            0,
            15000
          )
      })
    ),

  functions,

  commandSignals:
    uniqueCommandSignals,

  serializationSignals:
    uniqueSerialization,

  gotoPageFunctionFound,

  gridCallbackFound,

  commandIdFound,

  serializationFound,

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
console.log(' V5.138 RESULT');
console.log('======================================');

console.log(
  `GotoPage function:   ${gotoPageFunctionFound}`
);

console.log(
  `gridCallBack:        ${gridCallbackFound}`
);

console.log(
  `CommandId signals:   ${uniqueCommandSignals.length}`
);

console.log(
  `Serialization sigs:  ${uniqueSerialization.length}`
);

console.log(
  `Status:              ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 ZERO CALLBACK REQUESTS');
console.log('🔒 ZERO DETAIL REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
