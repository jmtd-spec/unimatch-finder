/**
 * UniMatch V5.90
 * CROATIA — OFFLINE NORMALIZATION
 *
 * SOURCE
 * ------
 * Official USP CSV collected in V5.88.
 *
 * IDENTITY
 * --------
 * Šifra zapisa is the canonical source-record identity.
 *
 * SAFETY
 * ------
 * - offline only
 * - raw CSV preserved
 * - no network
 * - no Supabase
 * - no App.tsx
 * - no matching changes
 */

import fs from 'node:fs';
import path from 'node:path';

const INPUT =
  'scripts/data/v5-raw/croatia/usp-study-programmes.csv';

const NORMALIZED =
  'scripts/data/v5-normalized/croatia-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/croatia-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/croatia-programmes.json';

for (const file of [
  NORMALIZED,
  MATCH_READY,
  ENRICHMENT
]) {
  fs.mkdirSync(
    path.dirname(file),
    { recursive: true }
  );
}

const raw =
  fs.readFileSync(INPUT, 'utf8')
    .replace(/^\uFEFF/, '');

function parseCsv(text, sep = ';') {
  const rows = [];

  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }

      continue;
    }

    if (ch === '"') {
      quoted = true;
      continue;
    }

    if (ch === sep) {
      row.push(field);
      field = '';
      continue;
    }

    if (ch === '\n') {
      row.push(
        field.replace(/\r$/, '')
      );

      rows.push(row);

      row = [];
      field = '';
      continue;
    }

    field += ch;
  }

  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

const parsed =
  parseCsv(raw)
    .filter(
      row =>
        row.some(
          value =>
            String(value).trim()
        )
    );

const headers =
  parsed[0].map(
    value =>
      String(value).trim()
  );

const dataRows =
  parsed.slice(1);

if (dataRows.length !== 1906) {
  throw new Error(
    `Expected 1906 Croatia rows, got ${dataRows.length}`
  );
}

/*
 * Duplicate header names exist:
 *
 * Vlasništvo
 * Vlasništvo
 *
 * Therefore use positional access for the official schema.
 */

function clean(value) {
  return String(
    value ?? ''
  ).trim();
}

function nullable(value) {
  const v = clean(value);
  return v || null;
}

function numberOrNull(value) {
  const v = clean(value);

  if (!v) {
    return null;
  }

  const n = Number(
    v.replace(',', '.')
  );

  return Number.isFinite(n)
    ? n
    : null;
}

function splitNumbered(value) {
  const v = clean(value);

  if (!v) {
    return [];
  }

  const numbered =
    v.split(
      /\s*\|\s*(?=\d+\)\s*)/
    )
      .map(
        x =>
          x.replace(
            /^\d+\)\s*/,
            ''
          ).trim()
      )
      .filter(Boolean);

  if (numbered.length > 1) {
    return numbered;
  }

  return [v];
}

function normalizeLevel(type) {
  switch (type) {
    case 'Sveučilišni prijediplomski studij':
    case 'Stručni prijediplomski studij':
    case 'Stručni kratki studij':
      return 'undergraduate';

    case 'Sveučilišni diplomski studij':
    case 'Sveučilišni specijalistički studij':
    case 'Doktorski studij':
    case 'Stručni diplomski studij':
    case 'Sveučilišni integrirani prijediplomski i diplomski studij':
      return 'postgraduate';

    default:
      return null;
  }
}

const normalized =
  dataRows.map(
    (row, index) => {
      if (row.length !== 39) {
        throw new Error(
          `Row ${index + 2}: expected 39 columns, got ${row.length}`
        );
      }

      const sourceRecordId =
        clean(row[0]);

      const registerCode =
        clean(row[1]);

      const name =
        clean(row[2]);

      const institution =
        clean(row[3]);

      const provider =
        clean(row[5]);

      const type =
        clean(row[8]);

      const level =
        normalizeLevel(type);

      return {
        countryCode: 'HR',
        country: 'Croatia',

        source: 'USP',
        sourceName:
          'Upisnik studijskih programa',

        sourceRecordId,
        registerCode,

        name,

        institution,
        provider,

        institutionOwnership:
          nullable(row[4]),

        providerOwnership:
          nullable(row[6]),

        partnerInstitutions:
          nullable(row[7]),

        programmeType:
          type,

        level,

        location:
          clean(row[9]),

        locations:
          splitNumbered(row[9]),

        scientificAreas:
          splitNumbered(row[10]),

        scientificFields:
          splitNumbered(row[11]),

        durationYears:
          numberOrNull(row[12]),

        ects:
          numberOrNull(row[13]),

        stem:
          clean(row[14]) === 'Da',

        stemScholarship:
          clean(row[15]) === 'Da',

        deliveryModes:
          splitNumbered(row[16]),

        languages:
          splitNumbered(row[17]),

        partialLanguages:
          splitNumbered(row[18]),

        studyStructure:
          nullable(row[19]),

        modules:
          nullable(row[20]),

        awardedTitles:
          nullable(row[21]),

        awardedTitleAbbreviation:
          nullable(row[22]),

        foet:
          nullable(row[23]),

        hkoLevel:
          nullable(row[24]),

        firstAcademicYear:
          nullable(row[25]),

        modificationAcademicYear:
          nullable(row[26]),

        terminationDate:
          nullable(row[27]),

        relatedProgrammes:
          nullable(row[28]),

        jointStudy:
          nullable(row[29]),

        accreditationDocument:
          nullable(row[30]),

        accreditationDecisionDate:
          nullable(row[31]),

        accreditationClass:
          nullable(row[32]),

        accreditationDecisionNumber:
          nullable(row[33]),

        permanentAccreditation:
          nullable(row[34]),

        accreditationValidUntil:
          nullable(row[35]),

        accreditationType:
          nullable(row[36]),

        accreditationResult:
          nullable(row[37]),

        accreditationOtherResult:
          nullable(row[38]),

        sourceIdentity:
          `HR:USP:${sourceRecordId}`
      };
    }
  );

/*
 * Quality gates
 */

const uniqueIdentity =
  new Set(
    normalized.map(
      row =>
        row.sourceIdentity
    )
  );

const duplicateIdentities =
  normalized.length -
  uniqueIdentity.size;

const missingNames =
  normalized.filter(
    row =>
      !row.name
  ).length;

const missingInstitutions =
  normalized.filter(
    row =>
      !row.institution
  ).length;

const missingProviders =
  normalized.filter(
    row =>
      !row.provider
  ).length;

const missingLevels =
  normalized.filter(
    row =>
      !row.level
  ).length;

const missingLanguages =
  normalized.filter(
    row =>
      !row.languages.length
  ).length;

const matchReady =
  normalized.filter(
    row =>
      row.name &&
      row.institution &&
      row.level
  );

const enrichment =
  normalized.filter(
    row =>
      !row.name ||
      !row.institution ||
      !row.level
  );

const levels = {};

for (const row of normalized) {
  levels[row.level ?? 'UNKNOWN'] =
    (levels[row.level ?? 'UNKNOWN'] ?? 0) + 1;
}

const types = {};

for (const row of normalized) {
  types[row.programmeType] =
    (types[row.programmeType] ?? 0) + 1;
}

fs.writeFileSync(
  NORMALIZED,
  JSON.stringify(
    normalized,
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  MATCH_READY,
  JSON.stringify(
    matchReady,
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  ENRICHMENT,
  JSON.stringify(
    enrichment,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.90 CROATIA NORMALIZATION');
console.log('======================================');

console.log(
  `Raw collected:        ${dataRows.length}`
);

console.log(
  `Normalized:           ${normalized.length}`
);

console.log(
  `Match ready:          ${matchReady.length}`
);

console.log(
  `Pending enrichment:   ${enrichment.length}`
);

console.log('');
console.log('=== LEVELS ===');

for (
  const [name, count]
  of Object.entries(levels)
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(5)} | ${name}`
  );
}

console.log('');
console.log('=== PROGRAMME TYPES ===');

for (
  const [name, count]
  of Object.entries(types)
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(5)} | ${name}`
  );
}

console.log('');
console.log('=== QUALITY GATE ===');

console.log(
  `Missing names:        ${missingNames}`
);

console.log(
  `Missing institutions: ${missingInstitutions}`
);

console.log(
  `Missing providers:    ${missingProviders}`
);

console.log(
  `Missing levels:       ${missingLevels}`
);

console.log(
  `Missing languages:    ${missingLanguages}`
);

console.log(
  `Duplicate identities: ${duplicateIdentities}`
);

console.log('');
console.log('=== OUTPUT ===');

console.log(NORMALIZED);
console.log(MATCH_READY);
console.log(ENRICHMENT);

const passed =
  normalized.length === 1906 &&
  matchReady.length === 1906 &&
  enrichment.length === 0 &&
  missingNames === 0 &&
  missingInstitutions === 0 &&
  missingLevels === 0 &&
  duplicateIdentities === 0;

console.log('');

if (!passed) {
  console.log(
    '❌ CROATIA STRUCTURAL QUALITY GATE FAILED'
  );

  process.exitCode = 1;
} else {
  console.log(
    '✅ CROATIA STRUCTURAL QUALITY GATE PASSED'
  );
}

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 USP RAW PRESERVED');
console.log('🔒 NO NETWORK');
console.log('🔒 PL/IT/NL/PT/BG FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
