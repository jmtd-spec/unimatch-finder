import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/v5138b-lithuania-gridcallback-direct-map.json';

const OUTPUT =
  'scripts/data/v5-discovery/v5138c-lithuania-exact-grid-chain.json';

console.log('');
console.log('======================================');
console.log(' V5.138C LITHUANIA EXACT GRID CHAIN');
console.log('======================================');

const data =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const texts = [];

function walk(v) {
  if (typeof v === 'string') {
    texts.push(v);
  } else if (Array.isArray(v)) {
    for (const x of v) walk(x);
  } else if (v && typeof v === 'object') {
    for (const x of Object.values(v)) walk(x);
  }
}

walk(data);

const source =
  texts.join('\n\n');

/*
 * Extract exact GotoPage implementation.
 */
const gotoMatches = [
  ...source.matchAll(
    /GotoPage\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,3000}?\}/gi
  )
].map(m => m[0]);

console.log('');
console.log('=== GOTOPAGE FUNCTION ===');

if (!gotoMatches.length) {
  console.log('NONE');
}

for (const value of [...new Set(gotoMatches)]) {
  console.log('');
  console.log(value);
}

/*
 * Extract exact gridCallBack implementation.
 */
const gridMatches = [
  ...source.matchAll(
    /gridCallBack\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,12000}?\}(?=,\s*\w+\s*:|\}\s*;)/gi
  )
].map(m => m[0]);

console.log('');
console.log('=== GRIDCALLBACK FUNCTION ===');

if (!gridMatches.length) {
  console.log('NONE');
}

for (const value of [...new Set(gridMatches)]) {
  console.log('');
  console.log(value);
}

/*
 * Find CommandId definitions and GotoPage command value.
 */
const commandBlocks = [];

for (
  const re of [
    /CommandId\s*=\s*\{[\s\S]{0,10000}?\}/gi,
    /CommandId\s*:\s*\{[\s\S]{0,10000}?\}/gi
  ]
) {
  for (const m of source.matchAll(re)) {
    commandBlocks.push(m[0]);
  }
}

console.log('');
console.log('=== COMMAND ID BLOCKS ===');

for (const value of [...new Set(commandBlocks)]) {
  console.log('');
  console.log(value);
}

const gotoCommandSignals = [];

for (
  const re of [
    /CommandId\.GotoPage\s*=\s*([^;]+)/gi,
    /GotoPage\s*:\s*([^,}\n]+)/gi
  ]
) {
  for (const m of source.matchAll(re)) {
    gotoCommandSignals.push(
      m[0]
    );
  }
}

console.log('');
console.log('=== GOTOPAGE COMMAND SIGNALS ===');

if (!gotoCommandSignals.length) {
  console.log('NONE');
}

for (
  const value
  of [...new Set(gotoCommandSignals)]
) {
  console.log(value);
}

/*
 * Extract callback preparation / serialization functions.
 */
const serialFunctions = [];

for (
  const re of [
    /PrepareCallback\w*\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,12000}?\}(?=,\s*\w+\s*:|\}\s*;)/gi,
    /CreateCallback\w*\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,12000}?\}(?=,\s*\w+\s*:|\}\s*;)/gi,
    /PerformCallback\s*:\s*function\s*\([^)]*\)\s*\{[\s\S]{0,12000}?\}(?=,\s*\w+\s*:|\}\s*;)/gi
  ]
) {
  for (const m of source.matchAll(re)) {
    serialFunctions.push(
      m[0]
    );
  }
}

console.log('');
console.log('=== SERIALIZATION FUNCTIONS ===');

if (!serialFunctions.length) {
  console.log('NONE');
}

for (
  const value
  of [...new Set(serialFunctions)]
) {
  console.log('');
  console.log(value);
}

/*
 * Short chain-specific contexts.
 */
const chainContexts = [];

for (
  const needle of [
    'this.gridCallBack([this.CommandId.GotoPage',
    'gridCallBack',
    'CommandId.GotoPage',
    'PerformCallback',
    'CreateCallback'
  ]
) {
  let pos = 0;

  while (true) {
    const idx =
      source.indexOf(
        needle,
        pos
      );

    if (idx < 0) break;

    chainContexts.push(
      source.slice(
        Math.max(0, idx - 1000),
        Math.min(
          source.length,
          idx + 5000
        )
      )
    );

    pos =
      idx + needle.length;

    if (chainContexts.length >= 50) {
      break;
    }
  }
}

console.log('');
console.log('=== EXACT CHAIN CONTEXTS ===');

for (
  const value
  of [...new Set(chainContexts)].slice(0, 20)
) {
  console.log('');
  console.log(value);
}

const report = {
  version:
    'V5.138C',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  networkRequests:
    0,

  gotoPageFunctions:
    [...new Set(gotoMatches)],

  gridCallBackFunctions:
    [...new Set(gridMatches)],

  commandIdBlocks:
    [...new Set(commandBlocks)],

  gotoPageCommandSignals:
    [...new Set(gotoCommandSignals)],

  serializationFunctions:
    [...new Set(serialFunctions)],

  exactChainContexts:
    [...new Set(chainContexts)],

  status:
    gotoMatches.length &&
    gridMatches.length &&
    gotoCommandSignals.length
      ? 'EXACT_GRID_CALLBACK_CHAIN_EXTRACTED'
      : 'GRID_CHAIN_NEEDS_FINAL_REVIEW'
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
console.log(' V5.138C RESULT');
console.log('======================================');

console.log(
  `GotoPage functions:    ${[...new Set(gotoMatches)].length}`
);

console.log(
  `gridCallBack functions:${[...new Set(gridMatches)].length}`
);

console.log(
  `Command signals:       ${[...new Set(gotoCommandSignals)].length}`
);

console.log(
  `Serialization funcs:   ${[...new Set(serialFunctions)].length}`
);

console.log(
  `Status:                ${
    gotoMatches.length &&
    gridMatches.length &&
    gotoCommandSignals.length
      ? 'EXACT_GRID_CALLBACK_CHAIN_EXTRACTED'
      : 'GRID_CHAIN_NEEDS_FINAL_REVIEW'
  }`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 ZERO CALLBACK REQUESTS');
console.log('🔒 ZERO PAGINATION REQUESTS');
console.log('🔒 NO PROGRAMME COLLECTION');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
