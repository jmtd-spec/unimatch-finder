import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/lithuania/aikos-study-programmes.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5160b-lithuania-metadata-conflict-audit.json';

function clean(v = '') {
  return String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.160B LITHUANIA METADATA CONFLICTS');
console.log('======================================');

const raw =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const rows =
  raw.programmes ?? [];

const byCode =
  new Map();

for (const row of rows) {
  const code =
    clean(
      row.nationalCode
    );

  if (!byCode.has(code)) {
    byCode.set(
      code,
      []
    );
  }

  byCode.get(code).push(
    row
  );
}

const conflicts = [];

for (
  const [code, codeRows]
  of byCode
) {
  const names =
    [...new Set(
      codeRows
        .map(
          x => clean(x.name)
        )
        .filter(Boolean)
    )];

  const groups =
    [...new Set(
      codeRows
        .map(
          x =>
            clean(
              x.groupOfStudyField
            )
        )
        .filter(Boolean)
    )];

  const fields =
    [...new Set(
      codeRows
        .map(
          x =>
            clean(
              x.fieldOfStudies
            )
        )
        .filter(Boolean)
    )];

  const qualifications =
    [...new Set(
      codeRows
        .map(
          x =>
            clean(
              x.qualificationGranted
            )
        )
        .filter(Boolean)
    )];

  const conflictTypes = [];

  if (names.length > 1) {
    conflictTypes.push(
      'PROGRAMME_NAME'
    );
  }

  if (groups.length > 1) {
    conflictTypes.push(
      'GROUP_OF_STUDY_FIELD'
    );
  }

  if (fields.length > 1) {
    conflictTypes.push(
      'FIELD_OF_STUDIES'
    );
  }

  if (qualifications.length > 1) {
    conflictTypes.push(
      'QUALIFICATION_GRANTED'
    );
  }

  if (!conflictTypes.length) {
    continue;
  }

  conflicts.push({
    nationalCode:
      code,

    conflictTypes,

    sourceRowCount:
      codeRows.length,

    names,

    groups,

    fields,

    qualifications,

    rows:
      codeRows.map(
        row => ({
          sourceRow:
            row.sourceRow,

          name:
            clean(
              row.name
            ),

          groupOfStudyField:
            clean(
              row.groupOfStudyField
            ),

          fieldOfStudies:
            clean(
              row.fieldOfStudies
            ),

          qualificationGranted:
            clean(
              row.qualificationGranted
            ),

          providerCount:
            row.providerCount,

          enrichmentStatus:
            row.enrichmentStatus
        })
      )
  });
}

console.log('');
console.log('=== CONFLICT COUNT ===');

console.log(
  `Codes with conflicts: ${conflicts.length}`
);

const typeCounts =
  new Map();

for (const item of conflicts) {
  for (
    const type
    of item.conflictTypes
  ) {
    typeCounts.set(
      type,
      (
        typeCounts.get(type) ??
        0
      ) + 1
    );
  }
}

console.log('');
console.log('=== CONFLICT TYPES ===');

for (
  const [type, count]
  of [...typeCounts.entries()]
    .sort(
      (a, b) =>
        b[1] - a[1]
    )
) {
  console.log(
    `${String(count).padStart(3)} | ${type}`
  );
}

console.log('');
console.log('=== CONFLICT DETAILS ===');

for (const item of conflicts) {
  console.log('');
  console.log('--------------------------------------');
  console.log(
    `${item.nationalCode} | ${item.conflictTypes.join(', ')}`
  );

  console.log(
    `Source rows: ${item.sourceRowCount}`
  );

  console.log(
    `Names: ${JSON.stringify(item.names)}`
  );

  console.log(
    `Groups: ${JSON.stringify(item.groups)}`
  );

  console.log(
    `Fields: ${JSON.stringify(item.fields)}`
  );

  console.log(
    `Qualifications: ${JSON.stringify(item.qualifications)}`
  );

  for (const row of item.rows) {
    console.log(
      JSON.stringify(row)
    );
  }
}

/*
 * Classify safe-vs-unsafe normalization.
 *
 * Safe:
 * - exactly one programme name
 * - exactly one group
 * - exactly one field
 * - only qualification differs
 *
 * Unsafe:
 * - programme name differs
 * - group differs
 * - field differs
 */
const safeQualificationOnly =
  conflicts.filter(
    item =>
      item.names.length === 1 &&
      item.groups.length <= 1 &&
      item.fields.length <= 1 &&
      item.qualifications.length > 1
  );

const nameConflicts =
  conflicts.filter(
    item =>
      item.names.length > 1
  );

const groupConflicts =
  conflicts.filter(
    item =>
      item.groups.length > 1
  );

const fieldConflicts =
  conflicts.filter(
    item =>
      item.fields.length > 1
  );

const structuralConflicts =
  conflicts.filter(
    item =>
      item.names.length > 1 ||
      item.groups.length > 1 ||
      item.fields.length > 1
  );

console.log('');
console.log('=== CLASSIFICATION ===');

console.log(
  `Qualification-only:    ${safeQualificationOnly.length}`
);

console.log(
  `Name conflicts:        ${nameConflicts.length}`
);

console.log(
  `Group conflicts:       ${groupConflicts.length}`
);

console.log(
  `Field conflicts:       ${fieldConflicts.length}`
);

console.log(
  `Structural conflicts:  ${structuralConflicts.length}`
);

let status =
  'LITHUANIA_METADATA_CONFLICTS_NEED_REVIEW';

if (
  structuralConflicts.length === 0
) {
  status =
    'LITHUANIA_METADATA_CONFLICTS_QUALIFICATION_ONLY';
}

const report = {
  version:
    'V5.160B',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  inputRows:
    rows.length,

  uniqueCodes:
    byCode.size,

  conflictCodes:
    conflicts.length,

  typeCounts:
    Object.fromEntries(
      typeCounts
    ),

  qualificationOnlyCodes:
    safeQualificationOnly.map(
      x => x.nationalCode
    ),

  nameConflictCodes:
    nameConflicts.map(
      x => x.nationalCode
    ),

  groupConflictCodes:
    groupConflicts.map(
      x => x.nationalCode
    ),

  fieldConflictCodes:
    fieldConflicts.map(
      x => x.nationalCode
    ),

  structuralConflictCodes:
    structuralConflicts.map(
      x => x.nationalCode
    ),

  conflicts,

  networkRequests:
    0,

  normalizationWrites:
    0,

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
console.log(' V5.160B RESULT');
console.log('======================================');

console.log(
  `Conflict codes:        ${conflicts.length}`
);

console.log(
  `Qualification-only:    ${safeQualificationOnly.length}`
);

console.log(
  `Structural conflicts:  ${structuralConflicts.length}`
);

console.log(
  `Name conflicts:        ${nameConflicts.length}`
);

console.log(
  `Group conflicts:       ${groupConflicts.length}`
);

console.log(
  `Field conflicts:       ${fieldConflicts.length}`
);

console.log(
  `Status:                ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 ZERO NETWORK REQUESTS');
console.log('🔒 AUDIT ONLY');
console.log('🔒 NO NORMALIZATION WRITES');
console.log('🔒 NO PROVIDER CHANGES');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
