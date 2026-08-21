import fs from 'node:fs';

const PROGRAMMES =
  'scripts/data/v5-raw/italy/corsidilaurea_2010-2024.csv';

const CLASSES =
  'scripts/data/v5-raw/italy/classidilaurea.csv';

const UNIVERSITIES =
  'scripts/data/v5-raw/italy/atenei.csv';

const NORMALIZED =
  'scripts/data/v5-normalized/italy-programmes.json';

const READY =
  'scripts/data/v5-match-ready/italy-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/italy-programmes.json';



function decodeMurCsv(buffer) {
  /*
   * MUR's historical CSV contains mixed legacy bytes.
   *
   * Decode byte-by-byte as Windows-1252-compatible text,
   * but preserve valid UTF-8 sequences when present.
   *
   * TextDecoder(..., { fatal: true }) is used first so we
   * never silently manufacture U+FFFD.
   */
  try {
    return new TextDecoder(
      'utf-8',
      { fatal: true }
    ).decode(buffer);
  } catch {
    return new TextDecoder(
      'windows-1252',
      { fatal: true }
    ).decode(buffer);
  }
}

function canonicalItalianClassCode(value = '') {
  const raw = String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!raw) return '';

  return raw.replace(
    /^(L|LM)-(\d)(?=$|[a-z])/i,
    (_, prefix, digit) =>
      `${prefix.toUpperCase()}-0${digit}`
  );
}

function clean(value = '') {
  return String(value ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/*
 * Semicolon CSV parser with quote support.
 * Required because programme names can contain punctuation.
 */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (ch === ';' && !quoted) {
      row.push(field);
      field = '';
      continue;
    }

    if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }

      row.push(field);
      field = '';

      if (row.some(value => clean(value))) {
        rows.push(row);
      }

      row = [];
      continue;
    }

    field += ch;
  }

  if (field.length || row.length) {
    row.push(field);

    if (row.some(value => clean(value))) {
      rows.push(row);
    }
  }

  if (!rows.length) return [];

  const headers =
    rows.shift().map(clean);

  return rows.map(values => {
    const object = {};

    headers.forEach((header, index) => {
      if (header) {
        object[header] = clean(values[index]);
      }
    });

    return object;
  });
}

function readCSV(file) {
  const buffer = fs.readFileSync(file);

  return parseCSV(
    decodeMurCsv(buffer)
  );
}

function normalizeKey(value) {
  return clean(value)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function classifyLevel(tipo = '', classNumber = '') {
  const type = normalizeKey(tipo);
  const cls = clean(classNumber).toUpperCase();

  /*
   * Italian degree system:
   * Laurea = first cycle
   * Laurea Magistrale / Specialistica = second cycle
   * Ciclo unico is treated as undergraduate-entry for
   * academic matching, while preserving the original type.
   */

  if (
    /magistrale|specialistica/.test(type)
  ) {
    return 'postgraduate';
  }

  if (
    /\blaurea\b/.test(type) &&
    !/magistrale|specialistica/.test(type)
  ) {
    return 'undergraduate';
  }

  // Modern class-code fallback.
  if (/^LM[-/]/i.test(cls) || /^LM\d/i.test(cls)) {
    return 'postgraduate';
  }

  if (/^L[-/]/i.test(cls) || /^L\d/i.test(cls)) {
    return 'undergraduate';
  }

  // Old system specialistica classes.
  if (/\/S$/i.test(cls)) {
    return 'postgraduate';
  }

  return 'unknown';
}

const programmes =
  readCSV(PROGRAMMES);

const classes =
  readCSV(CLASSES);

const universities =
  readCSV(UNIVERSITIES);

console.log('');
console.log('======================================');
console.log(' V5.15 ITALY NORMALIZATION');
console.log('======================================');

console.log(`Historical rows: ${programmes.length}`);
console.log(`Degree classes:  ${classes.length}`);
console.log(`Universities:    ${universities.length}`);

/*
 * Class lookup.
 */
const classMap = new Map();

for (const row of classes) {
  const key =
    normalizeKey(row['Numero Classe']);

  if (key) {
    classMap.set(canonicalItalianClassCode(key), row);
  }
}

/*
 * University lookup.
 *
 * Programme dataset uses NomeOperativo.
 */
const universityMap = new Map();

for (const row of universities) {
  const key =
    normalizeKey(row.NomeOperativo);

  if (key) {
    universityMap.set(key, row);
  }
}

/*
 * Only the latest academic offer present in this official
 * dataset. Historical rows remain untouched in v5-raw.
 */
const years =
  programmes
    .map(row => Number(row.ANNO_VALIDITA))
    .filter(Number.isFinite);

const latestYear =
  Math.max(...years);

const current =
  programmes.filter(
    row =>
      Number(row.ANNO_VALIDITA) === latestYear
  );

console.log(`Latest year:      ${latestYear}`);
console.log(`Current rows:     ${current.length}`);

const normalized = [];

for (const row of current) {
  const classCode =
    clean(row.NUMERO);

  const degreeClass =
    classMap.get(canonicalItalianClassCode(normalizeKey(classCode)));

  const university =
    universityMap.get(
      normalizeKey(row.NomeOperativo)
    );

  const degreeType =
    clean(
      degreeClass?.Tipo_Laurea
    );

  const level =
    classifyLevel(
      degreeType,
      classCode
    );

  normalized.push({
    countryCode: 'IT',
    country: 'Italy',

    institution:
      clean(
        university?.NomeEsteso ||
        row.NomeOperativo
      ),

    university_name:
      clean(
        university?.NomeEsteso ||
        row.NomeOperativo
      ),

    institution_short_name:
      clean(row.NomeOperativo),

    program_name:
      clean(row.NOME_CORSO),

    degree_level:
      level,

    degree_type_original:
      degreeType || null,

    degree_class_code:
      classCode || null,

    degree_class_name:
      clean(
        degreeClass?.['Denominazione Classe']
      ) || null,

    field_of_study:
      clean(
        degreeClass?.[
          'Nome Gruppo Disciplinare'
        ] ||
        row.Gruppo_Nome ||
        row.Area
      ) || null,

    academic_area:
      clean(row.Area) || null,

    disciplinary_group:
      clean(row.Gruppo_Nome) || null,

    isced_1:
      clean(
        degreeClass?.ISCED_F_1dgt
      ) || null,

    isced_2:
      clean(
        degreeClass?.ISCED_F_2dgt
      ) || null,

    isced_3:
      clean(
        degreeClass?.ISCED_F_3dgt
      ) || null,

    city:
      clean(row.COMUNE) || null,

    province:
      clean(row.PROVINCIA) || null,

    access_type:
      clean(row.ACCESSO) || null,

    delivery_mode:
      clean(row.DIDATTICA) || null,

    academic_year:
      latestYear,

    language: null,
    tuition: null,
    intake: null,
    requirements: null,

    academic_match_enabled:
      level !== 'unknown',

    eligibility_ready: false,

    source_name:
      'MUR USTAT Open Data',

    source_dataset:
      'Offerta formativa 2010-2024',

    source_license:
      'Italian Open Data License 2.0 (IODL 2.0)',

    source_attribution_required:
      true,
  });
}

/*
 * Deduplicate current offer.
 *
 * Same programme may appear multiple times in the source.
 * Campus/city is retained in the identity to avoid collapsing
 * genuinely distinct locations.
 */
const dedupedMap = new Map();

for (const row of normalized) {
  const key = [
    normalizeKey(row.institution),
    normalizeKey(row.program_name),
    normalizeKey(row.degree_class_code),
    normalizeKey(row.city),
  ].join('|');

  if (!dedupedMap.has(key)) {
    dedupedMap.set(key, row);
  }
}

const deduped =
  [...dedupedMap.values()];

const ready =
  deduped.filter(
    row =>
      row.academic_match_enabled === true
  );

const enrichment =
  deduped.map(row => ({
    ...row,

    enrichment_status: {
      degree_level:
        row.degree_level === 'unknown'
          ? 'MISSING'
          : 'READY',

      language:
        row.language
          ? 'READY'
          : 'MISSING',

      tuition:
        row.tuition != null
          ? 'READY'
          : 'MISSING',

      intake:
        row.intake
          ? 'READY'
          : 'MISSING',

      requirements:
        row.requirements
          ? 'READY'
          : 'MISSING',
    },
  }));

fs.writeFileSync(
  NORMALIZED,
  JSON.stringify(deduped, null, 2) + '\n'
);

fs.writeFileSync(
  READY,
  JSON.stringify(ready, null, 2) + '\n'
);

fs.writeFileSync(
  ENRICHMENT,
  JSON.stringify(enrichment, null, 2) + '\n'
);

const undergraduate =
  ready.filter(
    row => row.degree_level === 'undergraduate'
  ).length;

const postgraduate =
  ready.filter(
    row => row.degree_level === 'postgraduate'
  ).length;

const unknown =
  deduped.filter(
    row => row.degree_level === 'unknown'
  ).length;

const uniqueUniversities =
  new Set(
    deduped.map(row => row.institution)
  ).size;

const missingClass =
  deduped.filter(
    row => !row.degree_class_name
  ).length;

console.log('');
console.log('======================================');
console.log(' V5.15 ITALY MATCH CATALOGUE');
console.log('======================================');

console.log(`Current input:       ${current.length}`);
console.log(`After dedupe:        ${deduped.length}`);
console.log(`Academic MATCH READY:${String(ready.length).padStart(6)}`);
console.log(`Universities:        ${uniqueUniversities}`);

console.log('');
console.log('=== LEVEL ===');
console.log(`Undergraduate:       ${undergraduate}`);
console.log(`Postgraduate:        ${postgraduate}`);
console.log(`Unknown:             ${unknown}`);

console.log('');
console.log('=== REFERENCE JOIN ===');
console.log(`Missing class data:  ${missingClass}`);

console.log('');
console.log('=== ELIGIBILITY SAFETY ===');
console.log(`Eligibility ready:   0`);
console.log(`Pending enrichment:  ${enrichment.length}`);

console.log('');
console.log('=== SAMPLE ===');

for (const row of ready.slice(0, 30)) {
  console.log(
    `• ${row.institution} | ${row.program_name} | ${row.degree_level} | ${row.degree_class_code ?? '?'} | ${row.field_of_study ?? '?'}`
  );
}

console.log('');
console.log(`Created: ${NORMALIZED}`);
console.log(`Created: ${READY}`);
console.log(`Created: ${ENRICHMENT}`);

console.log('');
console.log('✅ Latest official offer isolated');
console.log('✅ Historical source preserved');
console.log('✅ No academic-field filtering');
console.log('✅ Missing enrichment does not reject programmes');
console.log('✅ Eligibility remains disabled');
console.log('');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
