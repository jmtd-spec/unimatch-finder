/**
 * UniMatch V5.32
 * NETHERLANDS DUO NORMALIZER
 *
 * INPUT
 * -----
 * Official DUO RIO HO Opleidingsoverzicht API collection.
 *
 * POLICY
 * ------
 * - preserve legitimate academic programmes
 * - no academic-field targeting
 * - no tuition/language/intake requirement
 * - historical ended programmes excluded from current catalogue
 * - unknown degree level goes to enrichment, not silently guessed
 * - no Supabase
 * - no App.tsx
 * - no matching-engine modification
 */

import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/netherlands/duo-ho-opleidingen.json';

const NORMALIZED =
  'scripts/data/v5-normalized/netherlands-programmes.json';

const READY =
  'scripts/data/v5-match-ready/netherlands-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/netherlands-programmes.json';

const TODAY =
  '2026-08-19';

function clean(value = '') {
  if (
    value === null ||
    value === undefined
  ) {
    return '';
  }

  return String(value)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function nullable(value) {
  const result =
    clean(value);

  return result || null;
}

function normalizeDate(value) {
  const text =
    clean(value);

  if (!text) {
    return null;
  }

  const match =
    text.match(
      /^(\d{4}-\d{2}-\d{2})/
    );

  return (
    match?.[1] ??
    null
  );
}

function isExpired(date) {
  return Boolean(
    date &&
    date < TODAY
  );
}

function getInstitution(row) {
  return (
    nullable(
      row.ONDERWIJSAANBIEDER_NAAM
    ) ||
    nullable(
      row.PENVOERDER
    ) ||
    nullable(
      row.ONDERWIJSBESTUUR_NAAM
    )
  );
}

function getProgrammeName(row) {
  return (
    nullable(
      row.EIGENNAAM
    ) ||
    nullable(
      row.NAAM_LANG
    ) ||
    nullable(
      row.INTERNATIONALE_NAAM
    )
  );
}

function normalizeDegreeLevel(row) {
  const grade =
    clean(row.GRAAD)
      .toUpperCase();

  const level =
    clean(row.NIVEAU)
      .toUpperCase();

  const combined =
    `${grade} ${level}`;

  if (
    /\bMASTER\b/.test(combined) ||
    /(?:^|[-_\s])MA(?:$|[-_\s])/.test(
      combined
    )
  ) {
    return 'postgraduate';
  }

  if (
    /\bBACHELOR\b/.test(combined) ||
    /(?:^|[-_\s])BA(?:$|[-_\s])/.test(
      combined
    ) ||
    /\bASSOCIATE\b/.test(combined) ||
    /ASSOCIATE DEGREE/.test(
      combined
    ) ||
    /\bAD\b/.test(combined)
  ) {
    return 'undergraduate';
  }

  return null;
}

function educationSector(row) {
  const level =
    clean(row.NIVEAU)
      .toUpperCase();

  if (
    level.startsWith('WO')
  ) {
    return 'research_university';
  }

  if (
    level.startsWith('HBO')
  ) {
    return 'university_of_applied_sciences';
  }

  return null;
}

function programmeCode(row) {
  return (
    nullable(
      row.ERKENDEOPLEIDINGSCODE
    ) ||
    nullable(
      row.OPLEIDINGSEENHEIDCODE
    ) ||
    nullable(
      row.AANGEBODEN_OPLEIDINGCODE
    )
  );
}

function currentProgramme(row) {
  const programmeEnd =
    normalizeDate(
      row.EINDDATUM
    );

  const offeredEnd =
    normalizeDate(
      row.AANGEBODEN_OPLEIDING_EINDDATUM
    );

  /*
   * Only explicit historical end dates reject a row.
   *
   * Missing offering dates do NOT reject it.
   */
  if (
    isExpired(programmeEnd)
  ) {
    return false;
  }

  if (
    offeredEnd &&
    isExpired(offeredEnd)
  ) {
    return false;
  }

  return true;
}

function stableIdentity(row) {
  return [
    clean(row.institution)
      .toLowerCase(),

    clean(row.program_name)
      .toLowerCase(),

    clean(row.degree_level)
      .toLowerCase(),

    clean(row.programme_code)
      .toLowerCase(),

    clean(row.city)
      .toLowerCase(),

    clean(row.delivery_mode)
      .toLowerCase(),
  ].join('|');
}

const raw =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const input =
  raw.programmes ?? [];

if (!Array.isArray(input)) {
  throw new Error(
    'Expected programmes array'
  );
}

const typeCounts =
  new Map();

const levelCounts =
  new Map();

for (const row of input) {
  const type =
    clean(row.SOORT) ||
    'UNKNOWN';

  const level =
    clean(row.NIVEAU) ||
    'UNKNOWN';

  typeCounts.set(
    type,
    (typeCounts.get(type) ?? 0) + 1
  );

  levelCounts.set(
    level,
    (levelCounts.get(level) ?? 0) + 1
  );
}

/*
 * ---------------------------------------------------------
 * NORMALIZATION
 * ---------------------------------------------------------
 */

const normalized = [];

let expired = 0;
let missingName = 0;
let missingInstitution = 0;

for (const row of input) {
  if (!currentProgramme(row)) {
    expired++;
    continue;
  }

  const institution =
    getInstitution(row);

  const programName =
    getProgrammeName(row);

  if (!programName) {
    missingName++;
    continue;
  }

  if (!institution) {
    missingInstitution++;
    continue;
  }

  const degreeLevel =
    normalizeDegreeLevel(row);

  const record = {
    countryCode:
      'NL',

    country:
      'Netherlands',

    institution,

    university_name:
      institution,

    institution_short_name:
      nullable(
        row.ONDERWIJSAANBIEDER_NAAM
      ),

    program_name:
      programName,

    international_program_name:
      nullable(
        row.INTERNATIONALE_NAAM
      ),

    degree_level:
      degreeLevel,

    degree_type_original:
      nullable(
        row.NIVEAU
      ),

    degree_award:
      nullable(
        row.GRAAD
      ),

    programme_code:
      programmeCode(row),

    recognised_programme_code:
      nullable(
        row.ERKENDEOPLEIDINGSCODE
      ),

    programme_unit_code:
      nullable(
        row.OPLEIDINGSEENHEIDCODE
      ),

    offered_programme_code:
      nullable(
        row.AANGEBODEN_OPLEIDINGCODE
      ),

    education_sector:
      educationSector(row),

    accreditor:
      nullable(
        row.ERKENNER
      ),

    eqf:
      nullable(
        row.EQF
      ),

    nlqf:
      nullable(
        row.NLQF
      ),

    isced:
      nullable(
        row.ISCED
      ),

    study_load:
      row.STUDIELAST ??
      null,

    study_load_unit:
      row.STUDIELAST != null
        ? 'ECTS'
        : null,

    city:
      nullable(
        row.ONDERWIJSLOCATIEPLAATS
      ),

    address:
      nullable(
        row.ONDERWIJSLOCATIESTRAAT
      ),

    language:
      nullable(
        row.VOERTAAL
      ),

    delivery_mode:
      nullable(
        row.VORM
      ),

    website:
      nullable(
        row.WEBSITE
      ),

    programme_start_date:
      normalizeDate(
        row.BEGINDATUM
      ),

    programme_end_date:
      normalizeDate(
        row.EINDDATUM
      ),

    offering_start_date:
      normalizeDate(
        row.AANGEBODEN_OPLEIDING_BEGINDATUM
      ),

    offering_end_date:
      normalizeDate(
        row.AANGEBODEN_OPLEIDING_EINDDATUM
      ),

    first_intake_date:
      normalizeDate(
        row.EERSTE_INSTROOMDATUM
      ),

    last_intake_date:
      normalizeDate(
        row.LAATSTE_INSTROOMDATUM
      ),

    description:
      nullable(
        row.OMSCHRIJVING
      ),

    collaborating_with:
      nullable(
        row.SAMENWERKEND_MET
      ),

    foreign_partner:
      nullable(
        row.BUITENLANDSEPARTNER
      ),

    deficiencies:
      nullable(
        row.DEFICIENTIE
      ),

    work_requirements:
      nullable(
        row.EISEN_WERKZAAMHEDEN
      ),

    study_choice_check:
      nullable(
        row.STUDIEKEUZECHECK
      ),

    accelerated_track:
      nullable(
        row.VERSNELD_TRAJECT
      ),

    academic_match_enabled:
      Boolean(
        degreeLevel
      ),

    eligibility_ready:
      false,

    tuition:
      null,

    intake:
      nullable(
        row.EERSTE_INSTROOMDATUM
      ),

    requirements:
      nullable(
        row.EISEN_WERKZAAMHEDEN
      ),

    source_name:
      'DUO RIO HO Opleidingsoverzicht',

    source_dataset:
      'HO Opleidingsoverzicht',

    source_license:
      'Creative Commons Attribution',

    source_attribution_required:
      true,

    source_record_id:
      row._id ??
      null,
  };

  normalized.push(
    record
  );
}

/*
 * ---------------------------------------------------------
 * DEDUPE
 * ---------------------------------------------------------
 */

const dedupeMap =
  new Map();

for (const row of normalized) {
  const key =
    stableIdentity(row);

  if (!dedupeMap.has(key)) {
    dedupeMap.set(
      key,
      row
    );
    continue;
  }

  /*
   * Prefer the richer record rather than deleting arbitrarily.
   */
  const existing =
    dedupeMap.get(key);

  const richness =
    value =>
      Object.values(value)
        .filter(
          item =>
            item !== null &&
            item !== '' &&
            item !== false
        )
        .length;

  if (
    richness(row) >
    richness(existing)
  ) {
    dedupeMap.set(
      key,
      row
    );
  }
}

const deduped =
  [...dedupeMap.values()];

/*
 * Academic matching:
 * known Bachelor/Master/Associate levels.
 *
 * Enrichment:
 * every current legitimate programme that still lacks
 * one or more eligibility fields, plus unknown levels.
 */
const ready =
  deduped.filter(
    row =>
      row.academic_match_enabled ===
      true
  );

const enrichment =
  deduped.filter(row =>
    !row.degree_level ||
    !row.language ||
    !row.tuition ||
    !row.intake ||
    !row.requirements
  );

fs.writeFileSync(
  NORMALIZED,
  JSON.stringify(
    deduped,
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  READY,
  JSON.stringify(
    ready,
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
 * ---------------------------------------------------------
 * AUDIT
 * ---------------------------------------------------------
 */

const institutions =
  new Set(
    ready.map(
      row =>
        row.institution
    )
  );

const undergraduate =
  ready.filter(
    row =>
      row.degree_level ===
      'undergraduate'
  ).length;

const postgraduate =
  ready.filter(
    row =>
      row.degree_level ===
      'postgraduate'
  ).length;

const unknown =
  deduped.filter(
    row =>
      !row.degree_level
  ).length;

const duplicateRows =
  normalized.length -
  deduped.length;

const languageKnown =
  deduped.filter(
    row =>
      row.language
  ).length;

const cityKnown =
  deduped.filter(
    row =>
      row.city
  ).length;

const websiteKnown =
  deduped.filter(
    row =>
      row.website
  ).length;

const iscedKnown =
  deduped.filter(
    row =>
      row.isced
  ).length;

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.32 NETHERLANDS NORMALIZATION'
);
console.log(
  '======================================'
);

console.log(
  `Raw records:           ${input.length}`
);

console.log(
  `Expired rows removed:  ${expired}`
);

console.log(
  `Missing names:         ${missingName}`
);

console.log(
  `Missing institutions:  ${missingInstitution}`
);

console.log(
  `Normalized current:    ${normalized.length}`
);

console.log(
  `Duplicate rows merged: ${duplicateRows}`
);

console.log(
  `After dedupe:          ${deduped.length}`
);

console.log('');
console.log(
  '=== ACADEMIC CATALOGUE ==='
);

console.log(
  `MATCH READY:            ${ready.length}`
);

console.log(
  `Universities/providers: ${institutions.size}`
);

console.log(
  `Undergraduate:          ${undergraduate}`
);

console.log(
  `Postgraduate:           ${postgraduate}`
);

console.log(
  `Unknown level:          ${unknown}`
);

console.log('');
console.log(
  '=== METADATA COVERAGE ==='
);

console.log(
  `Language known:         ${languageKnown}`
);

console.log(
  `City known:             ${cityKnown}`
);

console.log(
  `Website known:          ${websiteKnown}`
);

console.log(
  `ISCED known:            ${iscedKnown}`
);

console.log(
  `Pending enrichment:     ${enrichment.length}`
);

console.log('');
console.log(
  '=== RAW SOORT ==='
);

for (
  const [key, value]
  of [...typeCounts.entries()]
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(value).padStart(6)} | ${key}`
  );
}

console.log('');
console.log(
  '=== RAW NIVEAU ==='
);

for (
  const [key, value]
  of [...levelCounts.entries()]
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(value).padStart(6)} | ${key}`
  );
}

console.log('');
console.log(
  '=== SAMPLE ==='
);

for (
  const row
  of ready.slice(0, 25)
) {
  console.log(
    `• ${row.institution} | ${row.program_name} | ${row.degree_level} | ${row.degree_type_original ?? '?'} | ${row.city ?? '?'}`
  );
}

console.log('');
console.log(
  `Created: ${NORMALIZED}`
);

console.log(
  `Created: ${READY}`
);

console.log(
  `Created: ${ENRICHMENT}`
);

console.log('');
console.log(
  '✅ Legitimate current programmes preserved'
);

console.log(
  '✅ Degree-level uncertainty isolated'
);

console.log(
  '✅ Missing enrichment does not reject academic programme'
);

console.log(
  '✅ Eligibility remains disabled'
);

console.log('');
console.log(
  '🔒 Raw DUO data untouched'
);

console.log(
  '🔒 France untouched'
);

console.log(
  '🔒 PL/IT frozen'
);

console.log(
  '🔒 Supabase untouched'
);

console.log(
  '🔒 App.tsx untouched'
);

console.log(
  '🔒 Matching untouched'
);
