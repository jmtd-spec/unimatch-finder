import fs from 'node:fs';

const NORMALIZED =
  'scripts/data/v5-normalized/lithuania-programmes.json';

const MATCH_READY =
  'scripts/data/v5-match-ready/lithuania-programmes.json';

const ENRICHMENT =
  'scripts/data/v5-enrichment/lithuania-programmes.json';

const REPORT =
  'scripts/data/v5-bulk/v5160-lithuania-normalization-report.json';

const FREEZE_REPORT =
  'scripts/data/v5-bulk/v5161-lithuania-freeze-report.json';

const FROZEN_COUNTRIES =
  'scripts/data/v5-bulk/frozen-countries.json';

console.log('');
console.log('======================================');
console.log(' V5.161 LITHUANIA FREEZE');
console.log('======================================');

function read(path) {
  if (!fs.existsSync(path)) {
    throw new Error(
      `Missing required file: ${path}`
    );
  }

  return JSON.parse(
    fs.readFileSync(
      path,
      'utf8'
    )
  );
}

const normalized =
  read(NORMALIZED);

const matchReady =
  read(MATCH_READY);

const enrichment =
  read(ENRICHMENT);

const report =
  read(REPORT);

if (
  report.qualityPass !== true ||
  report.status !==
    'LITHUANIA_NORMALIZATION_READY_FOR_APPROVAL'
) {
  throw new Error(
    'V5.160 quality gate not passed'
  );
}

const normalizedCount =
  normalized.programmeCount ??
  normalized.programmes?.length ??
  0;

const resolvedCount =
  normalized.resolvedProgrammes ??
  0;

const pendingCount =
  enrichment.pendingCount ??
  enrichment.pending?.length ??
  0;

const offeringCount =
  matchReady.offeringCount ??
  matchReady.offerings?.length ??
  0;

const coveredCodes =
  matchReady.programmeCodes ??
  new Set(
    (matchReady.offerings ?? [])
      .map(
        x => x.nationalCode
      )
  ).size;

const multidisciplinary =
  report.quality
    ?.multidisciplinaryProgrammes ??
  0;

const duplicateOfferings =
  report.quality
    ?.duplicateOfferingIds ??
  0;

const metadataConflicts =
  report.quality
    ?.metadataConflicts ??
  0;

const missingProgrammeNames =
  report.quality
    ?.missingProgrammeNames ??
  0;

const resolvedWithoutProvider =
  report.quality
    ?.resolvedWithoutProvider ??
  0;

const matchReadyMissingInstitution =
  report.quality
    ?.matchReadyMissingInstitution ??
  0;

const matchReadyMissingProgramme =
  report.quality
    ?.matchReadyMissingProgramme ??
  0;

console.log('');
console.log('=== DATASET ===');

console.log(
  `Normalized programmes: ${normalizedCount}`
);

console.log(
  `Resolved programmes:   ${resolvedCount}`
);

console.log(
  `Match-ready offerings: ${offeringCount}`
);

console.log(
  `Covered codes:         ${coveredCodes}`
);

console.log(
  `Pending enrichment:    ${pendingCount}`
);

console.log(
  `Multidisciplinary:     ${multidisciplinary}`
);

console.log('');
console.log('=== QUALITY ===');

console.log(
  `Duplicate offerings:   ${duplicateOfferings}`
);

console.log(
  `Metadata conflicts:    ${metadataConflicts}`
);

console.log(
  `Missing names:         ${missingProgrammeNames}`
);

console.log(
  `Resolved w/o provider: ${resolvedWithoutProvider}`
);

console.log(
  `Missing institution:   ${matchReadyMissingInstitution}`
);

console.log(
  `Missing programme:     ${matchReadyMissingProgramme}`
);

const qualityPass =
  normalizedCount === 1407 &&
  resolvedCount === 1402 &&
  pendingCount === 5 &&
  offeringCount === 1595 &&
  coveredCodes === 1402 &&
  multidisciplinary === 24 &&
  duplicateOfferings === 0 &&
  metadataConflicts === 0 &&
  missingProgrammeNames === 0 &&
  resolvedWithoutProvider === 0 &&
  matchReadyMissingInstitution === 0 &&
  matchReadyMissingProgramme === 0;

if (!qualityPass) {
  console.log('');
  console.log('❌ LITHUANIA FREEZE BLOCKED');

  throw new Error(
    'Lithuania freeze quality gate failed'
  );
}

const freezeReport = {
  version:
    'V5.161',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  status:
    'FROZEN',

  normalizedProgrammes:
    normalizedCount,

  resolvedProgrammes:
    resolvedCount,

  matchReadyOfferings:
    offeringCount,

  coveredProgrammeCodes:
    coveredCodes,

  pendingEnrichment:
    pendingCount,

  multidisciplinaryProgrammes:
    multidisciplinary,

  quality: {
    duplicateOfferings,
    metadataConflicts,
    missingProgrammeNames,
    resolvedWithoutProvider,
    matchReadyMissingInstitution,
    matchReadyMissingProgramme
  },

  sources: {
    normalized:
      NORMALIZED,

    matchReady:
      MATCH_READY,

    enrichment:
      ENRICHMENT,

    normalizationReport:
      REPORT
  },

  safeguards: {
    networkRequests:
      0,

    supabaseWrites:
      0,

    appTsxWrites:
      0,

    matchingWrites:
      0
  }
};

fs.writeFileSync(
  FREEZE_REPORT,
  JSON.stringify(
    freezeReport,
    null,
    2
  ) + '\n'
);

let frozen = [];

if (
  fs.existsSync(
    FROZEN_COUNTRIES
  )
) {
  frozen =
    JSON.parse(
      fs.readFileSync(
        FROZEN_COUNTRIES,
        'utf8'
      )
    );
}

if (!Array.isArray(frozen)) {
  throw new Error(
    'frozen-countries.json is not an array'
  );
}

const entry = {
  countryCode:
    'LT',

  country:
    'Lithuania',

  status:
    'FROZEN',

  matchReady:
    MATCH_READY,

  programmes:
    normalizedCount,

  offerings:
    offeringCount,

  pendingEnrichment:
    pendingCount
};

const existingIndex =
  frozen.findIndex(
    x =>
      x.countryCode ===
      'LT'
  );

if (
  existingIndex >= 0
) {
  frozen[
    existingIndex
  ] = entry;
} else {
  frozen.push(
    entry
  );
}

fs.writeFileSync(
  FROZEN_COUNTRIES,
  JSON.stringify(
    frozen,
    null,
    2
  ) + '\n'
);

console.log('');
console.log('✅ LITHUANIA QUALITY GATE PASSED');
console.log('✅ LITHUANIA FROZEN');

console.log('');
console.log(
  `Created: ${FREEZE_REPORT}`
);

console.log(
  `Updated: ${FROZEN_COUNTRIES}`
);

console.log('');
console.log('======================================');
console.log(' V5.161 RESULT');
console.log('======================================');

console.log(
  `Normalized programmes: ${normalizedCount}`
);

console.log(
  `Resolved programmes:   ${resolvedCount}`
);

console.log(
  `Match-ready offerings: ${offeringCount}`
);

console.log(
  `Pending enrichment:    ${pendingCount}`
);

console.log(
  `Multidisciplinary:     ${multidisciplinary}`
);

console.log(
  `Quality pass:          ${qualityPass}`
);

console.log(
  `Status:                LITHUANIA_FROZEN`
);

console.log('');
console.log('🔒 OFFLINE ONLY');
console.log('🔒 LT FROZEN');
console.log('🔒 5 PENDING ENRICHMENT PRESERVED');
console.log('🔒 24 MULTIDISCIPLINARY PROGRAMMES PRESERVED');
console.log('🔒 STUDY LEVEL NOT INFERRED');
console.log('🔒 STUDY LANGUAGE NOT INFERRED');
console.log('🔒 NO PROVIDER INVENTED');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU REMAIN FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');

console.log('');
console.log('=== FROZEN COUNTRIES ===');

console.log(
  JSON.stringify(
    frozen,
    null,
    2
  )
);
