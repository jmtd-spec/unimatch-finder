import fs from 'node:fs';

const FILE =
  'scripts/v5/normalize-italy-mur.mjs';

if (!fs.existsSync(FILE)) {
  throw new Error(`Missing ${FILE}`);
}

const backup =
  `${FILE}.pre-v516-backup`;

if (!fs.existsSync(backup)) {
  fs.copyFileSync(FILE, backup);
}

let source =
  fs.readFileSync(FILE, 'utf8');

/*
 * V5.16 — Italian degree-class canonicalization
 *
 * Programme catalogue may expose:
 *   L-1   LM-2   LM-4cu
 *
 * Reference catalogue may expose:
 *   L-01  LM-02  LM-04cu
 *
 * Normalize ONLY the simple numeric component.
 * Preserve legitimate special codes such as:
 *   LM-85 bis
 *   L-P01
 *   LM/SNT1
 *   L/DS
 *   LM-Data
 */
const helper = `
function canonicalItalianClassCode(value = '') {
  const raw = String(value ?? '')
    .replace(/\\u00a0/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();

  if (!raw) return '';

  return raw.replace(
    /^(L|LM)-(\\d)(?=$|[a-z])/i,
    (_, prefix, digit) =>
      \`\${prefix.toUpperCase()}-0\${digit}\`
  );
}
`;

if (
  !source.includes(
    'function canonicalItalianClassCode'
  )
) {
  const cleanPosition =
    source.indexOf('function clean(');

  if (cleanPosition < 0) {
    throw new Error(
      'Could not locate clean() in normalizer'
    );
  }

  source =
    source.slice(0, cleanPosition) +
    helper +
    '\n' +
    source.slice(cleanPosition);
}

/*
 * Patch common class-map creation patterns.
 *
 * We deliberately do NOT blindly replace every variable.
 */
source = source.replace(
  /classMap\.set\(\s*clean\(([^)]+)\)\s*,/g,
  'classMap.set(canonicalItalianClassCode(clean($1)),'
);

source = source.replace(
  /classesMap\.set\(\s*clean\(([^)]+)\)\s*,/g,
  'classesMap.set(canonicalItalianClassCode(clean($1)),'
);

source = source.replace(
  /degreeClasses\.set\(\s*clean\(([^)]+)\)\s*,/g,
  'degreeClasses.set(canonicalItalianClassCode(clean($1)),'
);

/*
 * Patch lookup side when obvious map.get(clean(...)) pattern exists.
 */
source = source.replace(
  /(classMap|classesMap|degreeClasses)\.get\(\s*clean\(([^)]+)\)\s*\)/g,
  '$1.get(canonicalItalianClassCode(clean($2)))'
);

fs.writeFileSync(
  FILE,
  source,
  'utf8'
);

console.log('');
console.log('======================================');
console.log(' V5.16A ITALY NORMALIZER PATCH');
console.log('======================================');
console.log(`Patched: ${FILE}`);
console.log(`Backup:  ${backup}`);
console.log('');
console.log('Canonical examples:');
console.log('  L-1    -> L-01');
console.log('  L-8    -> L-08');
console.log('  LM-2   -> LM-02');
console.log('  LM-4cu -> LM-04cu');
console.log('  L-18   -> L-18');
console.log('  L-P01  -> L-P01');
console.log('  LM/SNT1 -> LM/SNT1');
