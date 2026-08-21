import fs from 'node:fs';

const BASE =
  'scripts/data/v5-raw/lithuania/aikos-provider-programme-mappings.json';

const TARGETED =
  'scripts/data/v5-discovery/v5157-lithuania-targeted-programme-provider-resolution.json';

const UNRESOLVED =
  'scripts/data/v5-compliance/v5157b-lithuania-unresolved-five-audit.json';

const REGISTRY =
  'scripts/data/v5-compliance/v5155-lithuania-unmapped-programmes-audit.json';

const OUTPUT =
  'scripts/data/v5-compliance/v5158-lithuania-final-provider-reconciliation.json';

function clean(v = '') {
  return String(v)
    .replace(/\s+/g, ' ')
    .trim();
}

console.log('');
console.log('======================================');
console.log(' V5.158 LITHUANIA FINAL RECONCILIATION');
console.log('======================================');

const base =
  JSON.parse(
    fs.readFileSync(
      BASE,
      'utf8'
    )
  );

const targeted =
  JSON.parse(
    fs.readFileSync(
      TARGETED,
      'utf8'
    )
  );

const unresolvedState =
  JSON.parse(
    fs.readFileSync(
      UNRESOLVED,
      'utf8'
    )
  );

const registry =
  JSON.parse(
    fs.readFileSync(
      REGISTRY,
      'utf8'
    )
  );

if (base.complete !== true) {
  throw new Error(
    'V5.153 collection incomplete'
  );
}

if (
  registry.qualityPass !== true ||
  registry.reconciliation?.missingCodeCount !== 11
) {
  throw new Error(
    'V5.155 reconciliation gate failed'
  );
}

if (
  unresolvedState.unresolvedCount !== 5
) {
  throw new Error(
    'Expected exactly 5 unresolved programmes'
  );
}

/*
 * Existing code → provider offerings from V5.153.
 */
const offerings =
  new Map();

const providerByCode =
  new Map();

for (
  const block
  of base.providers ?? []
) {
  const provider =
    block.provider ?? {};

  for (
    const row
    of block.rows ?? []
  ) {
    for (
      const code
      of row.nationalCodes ?? []
    ) {
      const identity =
        `${code}|${provider.aikosKey}`;

      if (!offerings.has(identity)) {
        offerings.set(
          identity,
          {
            nationalCode:
              code,

            programme:
              clean(
                row.values?.[1] ?? ''
              ),

            provider: {
              title:
                provider.title,

              aikosKey:
                String(
                  provider.aikosKey
                ),

              legalEntityCode:
                provider.legalEntityCode ?? '',

              address:
                provider.address ?? ''
            },

            source:
              'V5.153_INSTPROGLISTEN_XLSX'
          }
        );
      }

      if (!providerByCode.has(code)) {
        providerByCode.set(
          code,
          new Map()
        );
      }

      providerByCode
        .get(code)
        .set(
          String(
            provider.aikosKey
          ),
          offerings.get(identity)
        );
    }
  }
}

const baseCodes =
  new Set(
    providerByCode.keys()
  );

console.log('');
console.log('=== V5.153 BASELINE ===');

console.log(
  `Mapped codes:     ${baseCodes.size}`
);

console.log(
  `Offerings:        ${offerings.size}`
);

/*
 * Integrate only provider rows actually returned
 * by V5.157 programme-provider subsearches.
 *
 * No inference from names beyond what V5.157 already parsed.
 */
const targetedResolved = [];
const targetedUnresolved = [];

const acceptableStatuses =
  new Set([
    'TARGETED_PROGRAMME_MATCHED_KNOWN_PROVIDER',
    'TARGETED_PROGRAMME_PROVIDER_OUTSIDE_52',
    'TARGETED_PROGRAMME_MIXED_PROVIDER_SCOPE'
  ]);

for (
  const result
  of targeted.results ?? []
) {
  const code =
    result.nationalCode;

  if (
    !acceptableStatuses.has(
      result.status
    )
  ) {
    targetedUnresolved.push(
      result
    );

    continue;
  }

  const providers =
    result.parsedProviders ?? [];

  if (!providers.length) {
    targetedUnresolved.push(
      result
    );

    continue;
  }

  const added = [];

  for (
    const providerRow
    of providers
  ) {
    /*
     * Known provider has canonical AIKOS key.
     *
     * Outside-52 provider rows may have no key because
     * the programme subsearch table exposes title/address
     * rather than an INST link. Preserve them with a
     * deterministic source identity; do NOT invent key.
     */
    const known =
      providerRow.knownProvider ??
      null;

    const providerIdentity =
      known?.aikosKey
        ? `AIKOS:${known.aikosKey}`
        : `TITLE_ADDRESS:${clean(providerRow.title)}|${clean(providerRow.address)}`;

    const identity =
      `${code}|${providerIdentity}`;

    const offering = {
      nationalCode:
        code,

      programme:
        result.programme ??
        '',

      provider: {
        title:
          clean(
            providerRow.title
          ),

        aikosKey:
          known?.aikosKey
            ? String(
                known.aikosKey
              )
            : null,

        address:
          clean(
            providerRow.address
          ),

        certificate:
          clean(
            providerRow.certificate
          ),

        knownHigherEdProvider:
          Boolean(known)
      },

      source:
        'V5.157_PROGRAMME_PROVIDER_SUBSEARCH'
    };

    offerings.set(
      identity,
      offering
    );

    added.push(
      offering
    );
  }

  if (added.length) {
    targetedResolved.push({
      nationalCode:
        code,

      programme:
        result.programme,

      status:
        result.status,

      providers:
        added
    });
  }
}

/*
 * Five genuine empty provider subsearches.
 */
const expectedPending =
  new Set(
    unresolvedState.buckets
      ?.noProviderRows ??
    []
  );

const pending = [];

for (
  const result
  of targeted.results ?? []
) {
  if (
    !expectedPending.has(
      result.nationalCode
    )
  ) {
    continue;
  }

  pending.push({
    nationalCode:
      result.nationalCode,

    programme:
      result.programme,

    programmeKey:
      result.programmeKey,

    reason:
      'AIKOS_PROVIDER_SUBSEARCH_EMPTY',

    evidence: {
      programmeDetailVerified:
        result.codePresent === true,

      providerSubsearchRequested:
        Boolean(
          result.providerSubsearchUrl
        ),

      displayedProviderTotal:
        result.displayedProviderTotal ??
        null,

      parsedProviders:
        result.parsedProviders?.length ??
        0
    },

    status:
      'PENDING_ENRICHMENT'
  });
}

const newlyResolvedCodes =
  new Set(
    targetedResolved.map(
      x => x.nationalCode
    )
  );

const finalResolvedCodes =
  new Set([
    ...baseCodes,
    ...newlyResolvedCodes
  ]);

const registryUnique =
  registry.registry?.uniqueCodes ??
  1407;

const remaining =
  registryUnique -
  finalResolvedCodes.size;

console.log('');
console.log('=== TARGETED RESOLUTION ===');

console.log(
  `Resolved codes:     ${targetedResolved.length}`
);

console.log(
  `Unresolved records: ${targetedUnresolved.length}`
);

for (
  const row
  of targetedResolved
) {
  console.log('');
  console.log(
    `${row.nationalCode} | ${row.providers.length} provider(s)`
  );

  for (
    const provider
    of row.providers
  ) {
    console.log(
      `  - ${provider.provider.title}`
    );
  }
}

console.log('');
console.log('=== PENDING ENRICHMENT ===');

console.log(
  `Count: ${pending.length}`
);

for (
  const row
  of pending
) {
  console.log(
    `${row.nationalCode} | ${row.programme} | ${row.reason}`
  );
}

console.log('');
console.log('=== FINAL COVERAGE ===');

const coverage =
  registryUnique
    ? (
        finalResolvedCodes.size /
        registryUnique *
        100
      )
    : 0;

console.log(
  `Registry unique codes: ${registryUnique}`
);

console.log(
  `Resolved codes:        ${finalResolvedCodes.size}`
);

console.log(
  `Pending codes:         ${pending.length}`
);

console.log(
  `Unexplained remainder: ${remaining}`
);

console.log(
  `Coverage:              ${coverage.toFixed(2)}%`
);

/*
 * Hard quality gates.
 */
const expectedResolved =
  1402;

const qualityPass =
  baseCodes.size === 1396 &&
  targetedResolved.length === 6 &&
  finalResolvedCodes.size ===
    expectedResolved &&
  pending.length === 5 &&
  remaining === 5 &&
  pending.every(
    row =>
      row.reason ===
      'AIKOS_PROVIDER_SUBSEARCH_EMPTY'
  );

let status =
  'LITHUANIA_FINAL_PROVIDER_RECONCILIATION_NEEDS_REVIEW';

if (qualityPass) {
  status =
    'LITHUANIA_PROVIDER_RECONCILIATION_COMPLETE_WITH_5_PENDING';
}

const report = {
  version:
    'V5.158',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'LT',

  country:
    'Lithuania',

  registry: {
    programmeRows:
      registry.registry?.rows ??
      1439,

    uniqueCodes:
      registryUnique
  },

  baseline: {
    mappedCodes:
      baseCodes.size,

    offerings:
      base.programmeSourceRows ??
      null
  },

  targetedResolution: {
    resolvedCodes:
      targetedResolved.length,

    resolved:
      targetedResolved,

    unresolvedRecords:
      targetedUnresolved.map(
        x => ({
          nationalCode:
            x.nationalCode,

          status:
            x.status
        })
      )
  },

  final: {
    resolvedCodes:
      finalResolvedCodes.size,

    pendingCodes:
      pending.length,

    coveragePercent:
      coverage,

    pending
  },

  offeringCount:
    offerings.size,

  qualityPass,

  networkRequests:
    0,

  normalization:
    false,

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
console.log(' V5.158 RESULT');
console.log('======================================');

console.log(
  `Baseline resolved:     ${baseCodes.size}`
);

console.log(
  `Targeted resolved:     ${targetedResolved.length}`
);

console.log(
  `Final resolved codes:  ${finalResolvedCodes.size}`
);

console.log(
  `Pending enrichment:    ${pending.length}`
);

console.log(
  `Coverage:              ${coverage.toFixed(2)}%`
);

console.log(
  `Quality pass:          ${qualityPass}`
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
console.log('🔒 V5.153 RAW PRESERVED');
console.log('🔒 V5.157 EVIDENCE PRESERVED');
console.log('🔒 5 EMPTY AIKOS PROVIDER SUBSEARCHES PRESERVED');
console.log('🔒 NO PROVIDER INVENTED');
console.log('🔒 NO NORMALIZATION');
console.log('🔒 NO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
