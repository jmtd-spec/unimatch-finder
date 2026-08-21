import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-raw/lithuania/aikos-study-programmes.json';

const BUILD_REPORT =
  'scripts/data/v5-bulk/v5159-lithuania-dataset-build-report.json';

const NORMALIZED =
  'scripts/data/v5-normalized/lithuania-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/lithuania-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/lithuania-programmes.json';

const REPORT =
  'scripts/data/v5-bulk/v5160-lithuania-normalization-report.json';

function clean(v = '') {
  return String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function norm(v = '') {
  return clean(v)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[„“”"'`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.160 LITHUANIA NORMALIZATION');
console.log('======================================');

const raw =
  JSON.parse(
    fs.readFileSync(
      INPUT,
      'utf8'
    )
  );

const buildReport =
  JSON.parse(
    fs.readFileSync(
      BUILD_REPORT,
      'utf8'
    )
  );

if (
  buildReport.qualityPass !== true ||
  buildReport.status !==
    'LITHUANIA_CANONICAL_DATASET_BUILT'
) {
  throw new Error(
    'V5.159 quality gate not passed'
  );
}

const rows =
  raw.programmes ?? [];

if (rows.length !== 1439) {
  throw new Error(
    `Expected 1439 canonical rows, got ${rows.length}`
  );
}

console.log('');
console.log('=== INPUT ===');

console.log(
  `Canonical rows: ${rows.length}`
);

/*
 * Group registry rows by national programme code.
 *
 * The official XLSX contains 1439 rows but only 1407
 * unique national codes. We preserve all source-row
 * references while producing one normalized programme
 * identity per national code.
 */
const byCode =
  new Map();

for (const row of rows) {
  const code =
    clean(
      row.nationalCode
    );

  if (!code) {
    throw new Error(
      `Missing national code at source row ${row.sourceRow}`
    );
  }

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

console.log(
  `Unique national codes: ${byCode.size}`
);

if (byCode.size !== 1407) {
  throw new Error(
    `Expected 1407 unique codes, got ${byCode.size}`
  );
}

/*
 * Build normalized programme-level records.
 */
const normalized = [];

const programmeConflicts = [];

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

  const isMultidisciplinary =
    groups.length > 1 ||
    fields.length > 1;

  if (
    names.length !== 1
  ) {
    programmeConflicts.push({
      nationalCode:
        code,

      names,

      groups,

      fields,

      sourceRows:
        codeRows.map(
          x => x.sourceRow
        )
    });
  }

  /*
   * Merge providers by stable provider identity.
   */
  const providers =
    new Map();

  for (const row of codeRows) {
    for (
      const provider
      of row.providers ?? []
    ) {
      const aikosKey =
        provider.aikosKey
          ? String(
              provider.aikosKey
            )
          : null;

      const identity =
        aikosKey
          ? `AIKOS:${aikosKey}`
          : (
              'TITLE_ADDRESS:' +
              `${norm(provider.name)}|` +
              `${norm(provider.address)}`
            );

      if (!providers.has(identity)) {
        providers.set(
          identity,
          {
            providerIdentity:
              identity,

            name:
              clean(
                provider.name
              ),

            aikosKey,

            legalEntityCode:
              clean(
                provider.legalEntityCode
              ) || null,

            address:
              clean(
                provider.address
              ) || null,

            certificate:
              clean(
                provider.certificate
              ) || null,

            source:
              clean(
                provider.source
              )
          }
        );
      }
    }
  }

  const statuses =
    new Set(
      codeRows.map(
        x =>
          x.enrichmentStatus
      )
    );

  const providerList =
    [...providers.values()]
      .sort(
        (a, b) =>
          a.name.localeCompare(
            b.name,
            'en'
          )
      );

  let enrichmentStatus =
    'RESOLVED';

  let enrichmentReason =
    null;

  if (
    providerList.length === 0
  ) {
    enrichmentStatus =
      'PENDING_ENRICHMENT';

    enrichmentReason =
      'AIKOS_PROVIDER_SUBSEARCH_EMPTY';
  }

  if (
    statuses.has(
      'UNEXPECTED_UNMAPPED'
    )
  ) {
    enrichmentStatus =
      'UNEXPECTED_UNMAPPED';

    enrichmentReason =
      'NO_PROVIDER_EVIDENCE';
  }

  normalized.push({
    countryCode:
      'LT',

    country:
      'Lithuania',

    source:
      'AIKOS',

    sourceRegistry:
      'AIKOS Study Programmes',

    nationalCode:
      code,

    programmeName:
      names[0] ?? '',

    groupOfStudyFields:
      groups,

    fieldsOfStudies:
      fields,

    groupOfStudyField:
      groups.length === 1
        ? groups[0]
        : null,

    fieldOfStudies:
      fields.length === 1
        ? fields[0]
        : null,

    isMultidisciplinary,

    qualificationGranted:
      qualifications.length === 1
        ? qualifications[0]
        : (
            qualifications.length > 1
              ? qualifications
              : ''
          ),

    /*
     * AIKOS global XLSX does not establish these.
     * Do not infer them from the national code.
     */
    studyLevel:
      null,

    studyLanguage:
      null,

    studyLevelSource:
      'NOT_AVAILABLE_IN_APPROVED_GLOBAL_SOURCE',

    studyLanguageSource:
      'NOT_AVAILABLE_IN_APPROVED_GLOBAL_SOURCE',

    providers:
      providerList,

    providerCount:
      providerList.length,

    enrichmentStatus,

    enrichmentReason,

    sourceRows:
      codeRows.map(
        x => x.sourceRow
      ),

    sourceRowCount:
      codeRows.length,

    sourceFields:
      codeRows.map(
        x => x.sourceFields
      )
  });
}

normalized.sort(
  (a, b) =>
    a.nationalCode.localeCompare(
      b.nationalCode
    )
);

console.log('');
console.log('=== NORMALIZED PROGRAMMES ===');

console.log(
  `Programmes: ${normalized.length}`
);

console.log(
  `Metadata conflicts: ${programmeConflicts.length}`
);

/*
 * Build offering-level match-ready records.
 *
 * Identity:
 *   national programme code × provider identity
 *
 * A programme offered by 2 providers becomes 2 match-ready
 * offerings. Source duplication in the 1439 registry rows
 * does NOT create duplicate offerings.
 */
const matchReady = [];

const offeringIds =
  new Set();

for (const programme of normalized) {
  if (
    programme.enrichmentStatus !==
      'RESOLVED'
  ) {
    continue;
  }

  for (
    const provider
    of programme.providers
  ) {
    const sourceIdentity =
      `${programme.nationalCode}|${provider.providerIdentity}`;

    if (
      offeringIds.has(
        sourceIdentity
      )
    ) {
      throw new Error(
        `Duplicate offering identity: ${sourceIdentity}`
      );
    }

    offeringIds.add(
      sourceIdentity
    );

    matchReady.push({
      countryCode:
        'LT',

      country:
        'Lithuania',

      source:
        'AIKOS',

      sourceId:
        sourceIdentity,

      nationalCode:
        programme.nationalCode,

      programmeName:
        programme.programmeName,

      institutionName:
        provider.name,

      institutionAikosKey:
        provider.aikosKey,

      institutionLegalEntityCode:
        provider.legalEntityCode,

      institutionAddress:
        provider.address,

      groupOfStudyFields:
        programme.groupOfStudyFields,

      fieldsOfStudies:
        programme.fieldsOfStudies,

      groupOfStudyField:
        programme.groupOfStudyField,

      fieldOfStudies:
        programme.fieldOfStudies,

      isMultidisciplinary:
        programme.isMultidisciplinary,

      qualificationGranted:
        programme.qualificationGranted,

      studyLevel:
        null,

      studyLanguage:
        null,

      enrichmentStatus:
        'MATCH_READY',

      providerSource:
        provider.source,

      sourceRows:
        programme.sourceRows
    });
  }
}

matchReady.sort(
  (a, b) => {
    const c =
      a.nationalCode.localeCompare(
        b.nationalCode
      );

    if (c !== 0) {
      return c;
    }

    return a.institutionName.localeCompare(
      b.institutionName,
      'en'
    );
  }
);

/*
 * Pending enrichment file.
 */
const pending =
  normalized
    .filter(
      p =>
        p.enrichmentStatus ===
        'PENDING_ENRICHMENT'
    )
    .map(
      p => ({
        countryCode:
          p.countryCode,

        country:
          p.country,

        nationalCode:
          p.nationalCode,

        programmeName:
          p.programmeName,

        groupOfStudyFields:
          p.groupOfStudyFields,

        fieldsOfStudies:
          p.fieldsOfStudies,

        groupOfStudyField:
          p.groupOfStudyField,

        fieldOfStudies:
          p.fieldOfStudies,

        isMultidisciplinary:
          p.isMultidisciplinary,

        qualificationGranted:
          p.qualificationGranted,

        reason:
          p.enrichmentReason,

        providerCount:
          0,

        sourceRows:
          p.sourceRows,

        status:
          'PENDING_ENRICHMENT'
      })
    );

console.log('');
console.log('=== MATCH READY ===');

console.log(
  `Offerings: ${matchReady.length}`
);

console.log(
  `Unique offering IDs: ${offeringIds.size}`
);

console.log('');
console.log('=== PENDING ENRICHMENT ===');

console.log(
  `Pending: ${pending.length}`
);

for (const row of pending) {
  console.log(
    `${row.nationalCode} | ${row.programmeName}`
  );
}

/*
 * Quality audit.
 */
const normalizedCodes =
  new Set(
    normalized.map(
      x => x.nationalCode
    )
  );

const resolvedProgrammes =
  normalized.filter(
    x =>
      x.enrichmentStatus ===
      'RESOLVED'
  );

const pendingProgrammes =
  normalized.filter(
    x =>
      x.enrichmentStatus ===
      'PENDING_ENRICHMENT'
  );

const unexpectedProgrammes =
  normalized.filter(
    x =>
      x.enrichmentStatus ===
      'UNEXPECTED_UNMAPPED'
  );

const missingProgrammeNames =
  normalized.filter(
    x =>
      !clean(
        x.programmeName
      )
  );

const resolvedWithoutProvider =
  resolvedProgrammes.filter(
    x =>
      x.providers.length === 0
  );

const matchReadyMissingInstitution =
  matchReady.filter(
    x =>
      !clean(
        x.institutionName
      )
  );

const matchReadyMissingProgramme =
  matchReady.filter(
    x =>
      !clean(
        x.programmeName
      )
  );

const matchReadyDuplicateIds =
  matchReady.length -
  new Set(
    matchReady.map(
      x => x.sourceId
    )
  ).size;

/*
 * Provider cardinality at programme-code level.
 */
const providerCardinality =
  new Map();

for (const p of normalized) {
  const count =
    p.providerCount;

  providerCardinality.set(
    count,
    (
      providerCardinality.get(
        count
      ) ?? 0
    ) + 1
  );
}

console.log('');
console.log('=== PROVIDER CARDINALITY ===');

for (
  const [count, programmeCount]
  of [...providerCardinality.entries()]
    .sort(
      (a, b) =>
        a[0] - b[0]
    )
) {
  console.log(
    `${String(programmeCount).padStart(4)} programmes | ${count} provider(s)`
  );
}

console.log('');
console.log('=== QUALITY GATE ===');

console.log(
  `Normalized programmes:       ${normalized.length}`
);

console.log(
  `Unique national codes:       ${normalizedCodes.size}`
);

console.log(
  `Resolved programmes:         ${resolvedProgrammes.length}`
);

console.log(
  `Pending programmes:          ${pendingProgrammes.length}`
);

console.log(
  `Unexpected programmes:       ${unexpectedProgrammes.length}`
);

console.log(
  `Match-ready offerings:       ${matchReady.length}`
);

console.log(
  `Duplicate offering IDs:      ${matchReadyDuplicateIds}`
);

console.log(
  `Missing programme names:     ${missingProgrammeNames.length}`
);

console.log(
  `Resolved without provider:   ${resolvedWithoutProvider.length}`
);

console.log(
  `Match-ready missing provider:${matchReadyMissingInstitution.length}`
);

console.log(
  `Match-ready missing name:    ${matchReadyMissingProgramme.length}`
);

console.log(
  `Metadata conflicts:          ${programmeConflicts.length}`
);

console.log(
  `Multidisciplinary programmes:${
    normalized.filter(
      x =>
        x.isMultidisciplinary === true
    ).length
  }`
);

/*
 * We deliberately do NOT fail because level/language are null.
 * They are not established by the approved global source.
 */
const multidisciplinaryProgrammes =
  normalized.filter(
    x =>
      x.isMultidisciplinary === true
  );

const qualityPass =
  normalized.length === 1407 &&
  normalizedCodes.size === 1407 &&
  resolvedProgrammes.length === 1402 &&
  pendingProgrammes.length === 5 &&
  unexpectedProgrammes.length === 0 &&
  pending.length === 5 &&
  matchReady.length > 0 &&
  matchReadyDuplicateIds === 0 &&
  missingProgrammeNames.length === 0 &&
  resolvedWithoutProvider.length === 0 &&
  matchReadyMissingInstitution.length === 0 &&
  matchReadyMissingProgramme.length === 0 &&
  programmeConflicts.length === 0 &&
  multidisciplinaryProgrammes.length === 24;

const status =
  qualityPass
    ? 'LITHUANIA_NORMALIZATION_READY_FOR_APPROVAL'
    : 'LITHUANIA_NORMALIZATION_NEEDS_REVIEW';

const normalizedOutput = {
  version:
    'V5.160',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS',

  identityLevel:
    'NATIONAL_PROGRAMME_CODE',

  programmeCount:
    normalized.length,

  resolvedProgrammes:
    resolvedProgrammes.length,

  pendingEnrichment:
    pendingProgrammes.length,

  programmes:
    normalized
};

const matchReadyOutput = {
  version:
    'V5.160',

  generated_at:
    normalizedOutput.generated_at,

  countryCode:
    'LT',

  country:
    'Lithuania',

  source:
    'AIKOS',

  identityLevel:
    'PROGRAMME_CODE_X_PROVIDER',

  offeringCount:
    matchReady.length,

  programmeCodes:
    new Set(
      matchReady.map(
        x => x.nationalCode
      )
    ).size,

  offerings:
    matchReady
};

const enrichmentOutput = {
  version:
    'V5.160',

  generated_at:
    normalizedOutput.generated_at,

  countryCode:
    'LT',

  country:
    'Lithuania',

  pendingCount:
    pending.length,

  pending
};

const report = {
  version:
    'V5.160',

  generated_at:
    normalizedOutput.generated_at,

  countryCode:
    'LT',

  country:
    'Lithuania',

  input: {
    canonicalRows:
      rows.length,

    canonicalUniqueCodes:
      byCode.size
  },

  normalized: {
    programmes:
      normalized.length,

    resolved:
      resolvedProgrammes.length,

    pendingEnrichment:
      pendingProgrammes.length,

    unexpected:
      unexpectedProgrammes.length
  },

  matchReady: {
    offerings:
      matchReady.length,

    uniqueOfferingIds:
      offeringIds.size,

    coveredProgrammeCodes:
      new Set(
        matchReady.map(
          x => x.nationalCode
        )
      ).size
  },

  quality: {
    missingProgrammeNames:
      missingProgrammeNames.length,

    resolvedWithoutProvider:
      resolvedWithoutProvider.length,

    matchReadyMissingInstitution:
      matchReadyMissingInstitution.length,

    matchReadyMissingProgramme:
      matchReadyMissingProgramme.length,

    duplicateOfferingIds:
      matchReadyDuplicateIds,

    metadataConflicts:
      programmeConflicts.length,

    multidisciplinaryProgrammes:
      multidisciplinaryProgrammes.length
  },

  providerCardinality:
    Object.fromEntries(
      [...providerCardinality.entries()]
        .sort(
          (a, b) =>
            a[0] - b[0]
        )
    ),

  /*
   * Explicitly document absence rather than infer.
   */
  unavailableFields: {
    studyLevel: {
      count:
        normalized.length,

      policy:
        'NOT_INFERRED',

      reason:
        'Not established by approved AIKOS global XLSX'
    },

    studyLanguage: {
      count:
        normalized.length,

      policy:
        'NOT_INFERRED',

      reason:
        'Not established by approved AIKOS global XLSX'
    }
  },

  qualityPass,

  networkRequests:
    0,

  supabaseWrites:
    0,

  appWrites:
    0,

  matchingWrites:
    0,

  automaticApproval:
    false,

  status
};

fs.writeFileSync(
  NORMALIZED,
  JSON.stringify(
    normalizedOutput,
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  MATCH_READY,
  JSON.stringify(
    matchReadyOutput,
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  ENRICHMENT,
  JSON.stringify(
    enrichmentOutput,
    null,
    2
  ) + '\n'
);

fs.writeFileSync(
  REPORT,
  JSON.stringify(
    report,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.160 RESULT');
console.log('======================================');

console.log(
  `Normalized programmes: ${normalized.length}`
);

console.log(
  `Resolved programmes:   ${resolvedProgrammes.length}`
);

console.log(
  `Match-ready offerings: ${matchReady.length}`
);

console.log(
  `Pending enrichment:    ${pending.length}`
);

console.log(
  `Duplicate offerings:   ${matchReadyDuplicateIds}`
);

console.log(
  `Metadata conflicts:    ${programmeConflicts.length}`
);

console.log(
  `Multidisciplinary:     ${multidisciplinaryProgrammes.length}`
);

console.log(
  `Quality pass:          ${qualityPass}`
);

console.log(
  `Status:                ${status}`
);

console.log('');
console.log(
  `Created: ${NORMALIZED}`
);

console.log(
  `Created: ${MATCH_READY}`
);

console.log(
  `Created: ${ENRICHMENT}`
);

console.log(
  `Created: ${REPORT}`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 1407 NATIONAL PROGRAMME IDENTITIES');
console.log('🔒 PROGRAMME × PROVIDER OFFERINGS PRESERVED');
console.log('🔒 MULTI-PROVIDER PROGRAMMES NOT COLLAPSED');
console.log('🔒 5 PENDING ENRICHMENT PROGRAMMES PRESERVED');
console.log('🔒 STUDY LEVEL NOT INFERRED');
console.log('🔒 STUDY LANGUAGE NOT INFERRED');
console.log('🔒 NO PROVIDER INVENTED');
console.log('🔒 NO NETWORK');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
console.log('🔒 NO AUTOMATIC APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
