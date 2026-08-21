import fs from 'node:fs';

const PROGRAMMES =
  'scripts/data/v5-raw/italy/corsidilaurea_2010-2024.csv';

const CLASSES =
  'scripts/data/v5-raw/italy/classidilaurea.csv';

/*
 * Read bytes first.
 * We must determine encoding before rebuilding the catalogue.
 */
const programmeBuffer = fs.readFileSync(PROGRAMMES);
const classBuffer = fs.readFileSync(CLASSES);

function countReplacement(text) {
  return (text.match(/\uFFFD/g) || []).length;
}

function decodeReport(buffer, name) {
  const utf8 = buffer.toString('utf8');
  const latin1 = buffer.toString('latin1');

  console.log('');
  console.log(`=== ENCODING: ${name} ===`);
  console.log(
    `UTF-8 replacement chars: ${countReplacement(utf8)}`
  );

  /*
   * Latin-1 cannot generate U+FFFD from arbitrary bytes.
   * We display representative lines to determine whether
   * the MUR files are Windows-1252 / ISO-8859-1 compatible.
   */
  const interestingUtf8 =
    utf8.split(/\r?\n/)
      .filter(x => x.includes('\uFFFD'))
      .slice(0, 5);

  console.log('');
  console.log('UTF-8 problematic sample:');

  for (const line of interestingUtf8) {
    console.log(line.slice(0, 500));
  }

  console.log('');
  console.log('Same byte ranges decoded latin1:');

  /*
   * Search common Italian byte sequences directly in
   * latin1 representation.
   */
  const interestingLatin =
    latin1.split(/\r?\n/)
      .filter(x =>
        /attivit|antichit|societ|civilt|disabilit/i.test(x)
      )
      .slice(0, 5);

  for (const line of interestingLatin) {
    console.log(line.slice(0, 500));
  }
}

decodeReport(programmeBuffer, 'PROGRAMMES');
decodeReport(classBuffer, 'CLASSES');


/*
 * Simple semicolon parser sufficient for diagnostic headers/codes.
 * We only inspect fields before rebuilding the production normalizer.
 */
function parseSemicolonLine(line) {
  const out = [];
  let current = '';
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const c = line[i];

    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (c === ';' && !quoted) {
      out.push(current);
      current = '';
    } else {
      current += c;
    }
  }

  out.push(current);
  return out;
}

function clean(v = '') {
  return String(v ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const classText = classBuffer.toString('latin1');

const lines =
  classText
    .split(/\r?\n/)
    .filter(Boolean);

const header =
  parseSemicolonLine(lines[0]).map(clean);

console.log('');
console.log('======================================');
console.log(' DEGREE CLASS SOURCE DIAGNOSTIC');
console.log('======================================');

console.log('Header:');
console.log(header);

const codeIndex =
  header.findIndex(x =>
    x.toLowerCase() === 'numero classe'
  );

const typeIndex =
  header.findIndex(x =>
    x.toLowerCase() === 'tipo_laurea'
  );

const nameIndex =
  header.findIndex(x =>
    x.toLowerCase() === 'denominazione classe'
  );

if (codeIndex < 0) {
  throw new Error(
    'Numero Classe column not found'
  );
}

const rows =
  lines.slice(1)
    .map(parseSemicolonLine);

const codes = new Map();

for (const row of rows) {
  const code = clean(row[codeIndex]);

  if (!code) continue;

  if (!codes.has(code)) {
    codes.set(code, {
      count: 0,
      type: clean(row[typeIndex]),
      name: clean(row[nameIndex]),
    });
  }

  codes.get(code).count++;
}

console.log('');
console.log(`Unique class codes: ${codes.size}`);

const wanted = [
  'L-1',
  'L-2',
  'L-3',
  'L-4',
  'L-5',
  'L-6',
  'L-7',
  'L-8',
  'L-9',
  'LM-1',
  'LM-2',
  'LM-3',
  'LM-4',
  'LM-4cu',
  'LM-5',
  'LM-6',
  'LM-7',
  'LM-8',
  'LM-9',
];

console.log('');
console.log('=== EXACT LOOKUPS ===');

for (const code of wanted) {
  console.log(
    `${code.padEnd(7)} =>`,
    codes.get(code) ?? 'NOT FOUND'
  );
}

console.log('');
console.log('=== CODES CONTAINING L- / LM- ===');

for (const [code, info] of codes) {
  if (/^(L|LM)[\s\-]/i.test(code)) {
    console.log(
      `${JSON.stringify(code)} | ${info.type} | ${info.name}`
    );
  }
}

console.log('');
console.log('=== POSSIBLE MODERN CLASS CODES ===');

for (const [code, info] of codes) {
  if (
    /L|LM/i.test(code) &&
    (
      /beni|ingegner|informat|econom|medic|scienz/i.test(
        info.name
      )
    )
  ) {
    console.log(
      `${JSON.stringify(code)} | ${info.type} | ${info.name}`
    );
  }
}

console.log('');
console.log('🔒 Diagnostic only');
console.log('🔒 Source files NOT MODIFIED');
console.log('🔒 Normalized catalogue NOT MODIFIED');
console.log('🔒 Network NOT USED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
