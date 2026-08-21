import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/bulgaria/nacid-specialities.json';

const NORMALIZED =
  'scripts/data/v5-normalized/bulgaria-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/bulgaria-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/bulgaria-programmes.json';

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

function degreeLevel(row) {
  const alias =
    clean(
      row.educationalQualification?.alias
    ).toLowerCase();

  const name =
    clean(
      row.educationalQualification?.nameAlt ??
      row.educationalQualification?.name
    ).toLowerCase();

  if (
    alias === 'bachelor' ||
    /\bbachelor\b/.test(name)
  ) {
    return 'undergraduate';
  }

  if (
    alias === 'master' ||
    alias === 'masterhigh' ||
    /\bmaster\b/.test(name)
  ) {
    return 'postgraduate';
  }

  /*
   * Do not guess doctorate/other levels unless
   * the source explicitly labels them.
   */
  if (
    alias.includes('doctor') ||
    /\bdoctoral\b|\bphd\b/.test(name)
  ) {
    return 'postgraduate';
  }

  return null;
}

function preferredName(row) {
  return (
    clean(row.nameAlt) ||
    clean(row.name) ||
    null
  );
}

function preferredInstitution(row) {
  return (
    clean(
      row.parentOrganization?.nameAlt
    ) ||
    clean(
      row.parentOrganization?.name
    ) ||
    clean(
      row.organization?.nameAlt
    ) ||
    clean(
      row.organization?.name
    ) ||
    null
  );
}

const normalized =
  raw.map(row => {
    const identity =
      [
        row.specialityId,
        row.organizationLotId
      ]
        .map(v =>
          String(v ?? '').trim()
        )
        .join(':');

    const languages =
      (row.organizationSpecialityLanguages ?? [])
        .map(x =>
          clean(
            x.nameAlt ??
            x.name
          )
        )
        .filter(Boolean);

    return {
      source_country:
        'BG',

      source_name:
        'NACID Register of Higher Education Institutions',

      source_method:
        'OFFICIAL_API',

      source_identity:
        identity,

      speciality_id:
        row.specialityId ?? null,

      organization_lot_id:
        row.organizationLotId ?? null,

      programme_name:
        preferredName(row),

      programme_name_local:
        clean(row.name) || null,

      programme_name_en:
        clean(row.nameAlt) || null,

      institution:
        preferredInstitution(row),

      institution_local:
        clean(
          row.parentOrganization?.name
        ) || null,

      institution_en:
        clean(
          row.parentOrganization?.nameAlt
        ) || null,

      faculty:
        clean(
          row.organization?.nameAlt ??
          row.organization?.name
        ) || null,

      faculty_local:
        clean(
          row.organization?.name
        ) || null,

      faculty_en:
        clean(
          row.organization?.nameAlt
        ) || null,

      degree_type:
        clean(
          row.educationalQualification?.nameAlt ??
          row.educationalQualification?.name
        ) || null,

      degree_alias:
        clean(
          row.educationalQualification?.alias
        ) || null,

      degree_level:
        degreeLevel(row),

      duration_years:
        row.duration ?? null,

      educational_form_id:
        row.educationalFormId ?? null,

      research_area_id:
        row.researchAreaId ?? null,

      languages,

      is_regulated:
        row.isRegulated === true,

      is_joint:
        row.isJointSpeciality === true,

      raw_commit_id:
        row.commitId ?? null,

      match_eligible:
        Boolean(
          preferredName(row) &&
          preferredInstitution(row) &&
          degreeLevel(row)
        )
    };
  });

const matchReady =
  normalized.filter(row =>
    row.match_eligible === true
  );

const enrichment =
  normalized.filter(row =>
    row.match_eligible !== true
  );

const identities =
  normalized.map(
    row => row.source_identity
  );

const duplicateIdentities =
  identities.length -
  new Set(identities).size;

const missingNames =
  normalized.filter(
    row =>
      !row.programme_name
  ).length;

const missingInstitutions =
  normalized.filter(
    row =>
      !row.institution
  ).length;

const missingLevels =
  normalized.filter(
    row =>
      !row.degree_level
  ).length;

const degreeTypes = {};

for (const row of normalized) {
  const key =
    row.degree_type ??
    '(missing)';

  degreeTypes[key] =
    (degreeTypes[key] ?? 0) + 1;
}

console.log('');
console.log('======================================');
console.log(' V5.80 BULGARIA NORMALIZATION');
console.log('======================================');

console.log(
  `Raw collected:        ${raw.length}`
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
console.log('=== DEGREE TYPES ===');

for (
  const [name, count]
  of Object.entries(degreeTypes)
    .sort((a, b) =>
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
  `Missing levels:       ${missingLevels}`
);

console.log(
  `Duplicate identities: ${duplicateIdentities}`
);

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
console.log('=== OUTPUT ===');

console.log(NORMALIZED);
console.log(MATCH_READY);
console.log(ENRICHMENT);

if (
  missingNames === 0 &&
  missingInstitutions === 0 &&
  duplicateIdentities === 0
) {
  console.log('');
  console.log('✅ BULGARIA STRUCTURAL QUALITY GATE PASSED');
} else {
  console.log('');
  console.log('❌ BULGARIA QUALITY GATE FAILED');
}

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 NACID RAW PRESERVED');
console.log('🔒 NO NETWORK');
console.log('🔒 PL/IT/NL/PT FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
