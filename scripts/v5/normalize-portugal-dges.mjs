import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/portugal/dges-active-courses.json';

const NORMALIZED =
  'scripts/data/v5-normalized/portugal-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/portugal-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/portugal-programmes.json';

const data =
  JSON.parse(
    fs.readFileSync(INPUT, 'utf8')
  );

const raw =
  data.programmes ?? [];

function clean(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(value = '') {
  return String(value)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detectDegreeType(row) {
  const text =
    clean(row.raw_text_preview);

  const cells =
    Array.isArray(row.list_cells)
      ? row.list_cells
      : [];

  const programmeName =
    clean(cells[1]);

  /*
   * IMPORTANT
   * ---------
   * Do NOT search the whole DGES page for degree words.
   *
   * The navigation contains every possible course type:
   * Licenciatura, Mestrado, Doutoramento, etc.
   *
   * We identify the type only in the immediate context
   * following the exact programme name.
   */
  if (programmeName) {
    const escaped =
      escapeRegex(programmeName);

    const pattern =
      new RegExp(
        escaped +
        '\\s*-\\s*' +
        '(' +
        'Curso técnico superior profissional' +
        '|Mestrado Integrado' +
        '|Pós-Licenciatura[^-*]{0,120}' +
        '|Doutoramento' +
        '|Licenciatura' +
        '|Mestrado' +
        ')' +
        '(?:\\s*-|\\s|$)',
        'i'
      );

    const match =
      text.match(pattern);

    if (match?.[1]) {
      const found =
        clean(match[1]);

      if (
        /^Curso técnico superior profissional$/i
          .test(found)
      ) {
        return 'Curso técnico superior profissional';
      }

      if (
        /^Mestrado Integrado$/i
          .test(found)
      ) {
        return 'Mestrado Integrado';
      }

      if (
        /^Pós-Licenciatura/i
          .test(found)
      ) {
        return 'Pós-Licenciatura';
      }

      if (
        /^Doutoramento$/i
          .test(found)
      ) {
        return 'Doutoramento';
      }

      if (
        /^Licenciatura$/i
          .test(found)
      ) {
        return 'Licenciatura';
      }

      if (
        /^Mestrado$/i
          .test(found)
      ) {
        return 'Mestrado';
      }
    }
  }

  /*
   * The V5.66 collector already extracted a degree type.
   * Use it only as fallback.
   */
  const fallback =
    clean(row.degree_type);

  const allowed = new Set([
    'Curso técnico superior profissional',
    'Licenciatura',
    'Mestrado',
    'Mestrado Integrado',
    'Doutoramento',
    'Pós-Licenciatura',
  ]);

  return allowed.has(fallback)
    ? fallback
    : null;
}

function degreeLevel(type) {
  switch (type) {
    case 'Licenciatura':
    case 'Curso técnico superior profissional':
      return 'undergraduate';

    case 'Mestrado':
    case 'Mestrado Integrado':
    case 'Doutoramento':
    case 'Pós-Licenciatura':
      return 'postgraduate';

    default:
      return null;
  }
}

const normalized = [];

for (const row of raw) {
  const cells =
    Array.isArray(row.list_cells)
      ? row.list_cells
      : [];

  if (cells.length !== 5) {
    continue;
  }

  const programmeName =
    clean(cells[1]);

  const institution =
    clean(cells[4]);

  const status =
    clean(cells[3]);

  const ects =
    Number(cells[2]);

  const type =
    detectDegreeType(row);

  normalized.push({
    country_code:
      'PT',

    country:
      'Portugal',

    source:
      'DGES SIMGES',

    source_id:
      clean(row.id),

    registration_code:
      clean(cells[0]),

    programme_name:
      programmeName,

    institution,

    ects:
      Number.isFinite(ects)
        ? ects
        : null,

    status,

    degree_type_original:
      type,

    degree_level:
      degreeLevel(type),

    locality:
      clean(row.locality) || null,

    degree_or_diploma:
      clean(row.degree_or_diploma) || null,

    source_url:
      clean(row.url),

    academic_match_enabled:
      true,

    eligibility_enabled:
      false,
  });
}

/*
 * ID dedupe.
 */
const byId =
  new Map();

for (const row of normalized) {
  if (!byId.has(row.source_id)) {
    byId.set(
      row.source_id,
      row
    );
  }
}

const deduped =
  [...byId.values()];

/*
 * Match-ready requires a known academic level.
 * Unknowns go to enrichment rather than being guessed.
 */
const matchReady =
  deduped.filter(
    row =>
      row.programme_name &&
      row.institution &&
      row.degree_level
  );

const enrichment =
  deduped.map(row => ({
    source_id:
      row.source_id,

    registration_code:
      row.registration_code,

    programme_name:
      row.programme_name,

    institution:
      row.institution,

    degree_type_original:
      row.degree_type_original,

    degree_level:
      row.degree_level,

    locality:
      row.locality,

    locality_missing:
      !row.locality,

    degree_level_missing:
      !row.degree_level,

    eligibility_enabled:
      false,
  }));

fs.writeFileSync(
  NORMALIZED,
  JSON.stringify(
    deduped,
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

/*
 * Quality audit.
 */

const missingNames =
  matchReady.filter(
    row =>
      !row.programme_name
  ).length;

const missingInstitutions =
  matchReady.filter(
    row =>
      !row.institution
  ).length;

const missingLevels =
  matchReady.filter(
    row =>
      !row.degree_level
  ).length;

const unsafeEligibility =
  matchReady.filter(
    row =>
      row.eligibility_enabled === true
  ).length;

const ids =
  matchReady.map(
    row =>
      row.source_id
  );

const duplicateIds =
  ids.length -
  new Set(ids).size;

const identity =
  new Map();

for (const row of matchReady) {
  const key =
    [
      row.registration_code,
      row.programme_name,
      row.institution,
    ]
      .map(value =>
        clean(value)
          .toLowerCase()
      )
      .join('|');

  identity.set(
    key,
    (identity.get(key) ?? 0) + 1
  );
}

const duplicateIdentityGroups =
  [...identity.values()]
    .filter(
      count =>
        count > 1
    ).length;

const degreeCounts = {};

for (const row of deduped) {
  const key =
    row.degree_type_original ??
    '(unknown)';

  degreeCounts[key] =
    (degreeCounts[key] ?? 0) + 1;
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.69 PORTUGAL NORMALIZATION'
);
console.log(
  '======================================'
);

console.log(
  `Raw collected:        ${raw.length}`
);

console.log(
  `Normalized:           ${deduped.length}`
);

console.log(
  `Match ready:          ${matchReady.length}`
);

console.log(
  `Pending level:        ${
    deduped.length -
    matchReady.length
  }`
);

console.log('');
console.log(
  '=== DEGREE TYPES ==='
);

for (
  const [type, count]
  of Object.entries(
    degreeCounts
  ).sort(
    (a, b) =>
      b[1] - a[1]
  )
) {
  console.log(
    `${String(count).padStart(5)} | ${type}`
  );
}

console.log('');
console.log(
  '=== QUALITY GATE ==='
);

console.log(
  `Missing names:        ${missingNames}`
);

console.log(
  `Missing institutions: ${missingInstitutions}`
);

console.log(
  `Missing levels:       ${missingLevels}`
);

console.log(
  `Duplicate IDs:        ${duplicateIds}`
);

console.log(
  `Duplicate identities: ${duplicateIdentityGroups}`
);

console.log(
  `Unsafe eligibility:   ${unsafeEligibility}`
);

console.log('');
console.log(
  '=== OUTPUT ==='
);

console.log(
  NORMALIZED
);

console.log(
  MATCH_READY
);

console.log(
  ENRICHMENT
);

const pass =
  missingNames === 0 &&
  missingInstitutions === 0 &&
  missingLevels === 0 &&
  duplicateIds === 0 &&
  duplicateIdentityGroups === 0 &&
  unsafeEligibility === 0;

console.log('');
console.log(
  pass
    ? '✅ PORTUGAL QUALITY GATE PASSED'
    : '⚠️ PORTUGAL QUALITY REVIEW REQUIRED'
);

console.log('');
console.log(
  '🔒 OFFLINE ONLY'
);
console.log(
  '🔒 DGES RAW FILE PRESERVED'
);
console.log(
  '🔒 NO NETWORK'
);
console.log(
  '🔒 NO SUPABASE'
);
console.log(
  '🔒 App.tsx NOT TOUCHED'
);
console.log(
  '🔒 Matching engine NOT MODIFIED'
);
