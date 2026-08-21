/**
 * UniMatch V5.18
 * COUNTRY-SCALE BULK ORCHESTRATOR
 *
 * PURPOSE
 * -------
 * Run the remaining countries through one controlled pipeline.
 *
 * IMPORTANT
 * ---------
 * - Poland / Italy can be frozen and skipped.
 * - One country failure NEVER stops the others.
 * - No Supabase writes.
 * - No App.tsx changes.
 * - No matching-engine changes.
 * - No source is collected unless explicitly approved.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  spawnSync,
} from 'node:child_process';

const ROOT =
  '/workspaces/unimatch-finder';

process.chdir(ROOT);

const CONFIG_FILE =
  'scripts/v5/bulk/country-config.mjs';

const REPORT_DIR =
  'scripts/data/v5-bulk';

const REPORT_FILE =
  path.join(
    REPORT_DIR,
    'country-run-report.json'
  );

fs.mkdirSync(
  REPORT_DIR,
  {
    recursive: true,
  }
);

/*
 * --------------------------------------------------
 * COUNTRY CONFIG
 * --------------------------------------------------
 */

const {
  default: countryConfigDefault,
  COUNTRIES,
  countries,
  getCountries,
} = await import(
  path.resolve(CONFIG_FILE)
);

/*
 * Accept several config export styles so we don't
 * unnecessarily couple the orchestrator to one shape.
 */

let configs = [];

if (Array.isArray(countryConfigDefault)) {
  configs = countryConfigDefault;
} else if (Array.isArray(COUNTRIES)) {
  configs = COUNTRIES;
} else if (Array.isArray(countries)) {
  configs = countries;
} else if (
  typeof getCountries === 'function'
) {
  configs = getCountries();
} else if (
  countryConfigDefault &&
  typeof countryConfigDefault === 'object'
) {
  configs =
    countryConfigDefault.countries ?? [];
}

if (!Array.isArray(configs)) {
  throw new Error(
    'Country config did not resolve to an array.'
  );
}

/*
 * --------------------------------------------------
 * HELPERS
 * --------------------------------------------------
 */

function clean(value = '') {
  return String(value ?? '')
    .trim();
}

function upper(value = '') {
  return clean(value)
    .toUpperCase();
}

function exists(file) {
  return Boolean(
    file &&
    fs.existsSync(file)
  );
}

function runNode(
  script,
  args = []
) {
  if (!exists(script)) {
    return {
      ok: false,
      status: null,
      reason:
        `SCRIPT_NOT_FOUND: ${script}`,
      stdout: '',
      stderr: '',
    };
  }

  const result =
    spawnSync(
      process.execPath,
      [
        script,
        ...args,
      ],
      {
        cwd: ROOT,
        encoding: 'utf8',

        /*
         * Critical:
         * child exit code does NOT terminate
         * this orchestrator.
         */
        shell: false,

        env: {
          ...process.env,

          /*
           * Explicit safety marker available
           * to child scripts if needed.
           */
          UNIMATCH_BULK_MODE: '1',
          UNIMATCH_NO_SUPABASE: '1',
        },
      }
    );

  return {
    ok:
      result.status === 0,

    status:
      result.status,

    signal:
      result.signal ?? null,

    stdout:
      result.stdout ?? '',

    stderr:
      result.stderr ?? '',

    reason:
      result.error
        ? result.error.message
        : null,
  };
}

function getCode(config) {
  return upper(
    config.countryCode ??
    config.country_code ??
    config.code
  );
}

function getCountry(config) {
  return clean(
    config.country ??
    config.name ??
    getCode(config)
  );
}

function isFrozen(config) {
  return (
    config.frozen === true ||
    upper(config.status) ===
      'FROZEN'
  );
}

function isEnabled(config) {
  /*
   * Explicit false always wins.
   */

  if (config.enabled === false) {
    return false;
  }

  /*
   * Missing enabled means eligible for
   * inspection by the orchestrator.
   */

  return true;
}

function isApproved(config) {
  return (
    config.approved === true ||
    config.humanApproved === true ||
    config.human_approved === true ||
    upper(config.status) ===
      'APPROVED' ||
    upper(config.status) ===
      'READY'
  );
}

function getCollector(config) {
  return (
    config.collector ??
    config.collectorScript ??
    config.collector_script ??
    null
  );
}

function getNormalizer(config) {
  return (
    config.normalizer ??
    config.normalizerScript ??
    config.normalizer_script ??
    null
  );
}

function getMatchReady(config) {
  return (
    config.matchReady ??
    config.match_ready ??
    config.matchReadyFile ??
    null
  );
}

function tail(text, lines = 20) {
  return String(text ?? '')
    .split(/\r?\n/)
    .filter(Boolean)
    .slice(-lines)
    .join('\n');
}

/*
 * --------------------------------------------------
 * EXECUTION
 * --------------------------------------------------
 */

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.18 COUNTRY-SCALE BULK ENGINE'
);
console.log(
  '======================================'
);

console.log(
  `Configured countries: ${configs.length}`
);

const results = [];

for (const config of configs) {
  const code =
    getCode(config);

  const country =
    getCountry(config);

  console.log('');
  console.log(
    '======================================'
  );
  console.log(
    ` ${code || '??'} | ${country}`
  );
  console.log(
    '======================================'
  );

  const result = {
    countryCode:
      code,

    country,

    started_at:
      new Date().toISOString(),

    status:
      null,

    collector:
      null,

    normalizer:
      null,

    quality:
      null,

    notes:
      [],
  };

  /*
   * --------------------------------
   * SAFETY: frozen countries
   * --------------------------------
   */

  if (isFrozen(config)) {
    result.status =
      'SKIPPED_FROZEN';

    result.notes.push(
      'Existing validated catalogue preserved.'
    );

    console.log(
      '🧊 FROZEN — skipped'
    );

    results.push(result);
    continue;
  }

  /*
   * --------------------------------
   * SAFETY: explicitly disabled
   * --------------------------------
   */

  if (!isEnabled(config)) {
    result.status =
      'SKIPPED_DISABLED';

    console.log(
      '⏭️ DISABLED — skipped'
    );

    results.push(result);
    continue;
  }

  /*
   * --------------------------------
   * SOURCE / COMPLIANCE STATE
   * --------------------------------
   *
   * Preserve the real reason why a country
   * cannot yet enter automated collection.
   */

  const pipelineState =
    upper(config.status);

  if (
    pipelineState ===
    'SOURCE_DISCOVERY_REQUIRED'
  ) {
    result.status =
      'SOURCE_DISCOVERY_REQUIRED';

    result.notes.push(
      'No approved official source has been identified yet.'
    );

    console.log(
      '🔎 SOURCE DISCOVERY REQUIRED'
    );

    results.push(result);
    continue;
  }

  if (
    pipelineState ===
    'COMPLIANCE_REVIEW_REQUIRED'
  ) {
    result.status =
      'COMPLIANCE_REVIEW_REQUIRED';

    result.notes.push(
      'Source exists but compliance review is incomplete.'
    );

    console.log(
      '⚖️ COMPLIANCE REVIEW REQUIRED'
    );

    results.push(result);
    continue;
  }

  if (
    pipelineState === 'BLOCKED'
  ) {
    result.status =
      'SOURCE_BLOCKED';

    result.notes.push(
      'Current source is blocked from automated collection.'
    );

    console.log(
      '⛔ SOURCE BLOCKED'
    );

    results.push(result);
    continue;
  }

  if (
    pipelineState ===
    'APPROVAL_REQUIRED'
  ) {
    result.status =
      'APPROVAL_REQUIRED';

    result.notes.push(
      'Source passed provisional compliance review but still requires explicit approval.'
    );

    console.log(
      '🔐 APPROVAL REQUIRED'
    );

    results.push(result);
    continue;
  }

  if (!isApproved(config)) {
    result.status =
      'APPROVAL_REQUIRED';

    result.notes.push(
      'Collection approval is missing.'
    );

    console.log(
      '🔐 APPROVAL REQUIRED'
    );

    results.push(result);
    continue;
  }

  /*
   * --------------------------------
   * COLLECT
   * --------------------------------
   */

  const collector =
    getCollector(config);

  if (collector) {
    console.log(
      `Collector: ${collector}`
    );

    const collection =
      runNode(collector);

    result.collector = {
      script:
        collector,

      status:
        collection.status,

      ok:
        collection.ok,

      stdout_tail:
        tail(collection.stdout),

      stderr_tail:
        tail(collection.stderr),
    };

    if (!collection.ok) {
      result.status =
        'COLLECTION_FAILED';

      console.log(
        `❌ Collection failed (${collection.status})`
      );

      /*
       * IMPORTANT:
       * Continue with next country.
       */
      results.push(result);
      continue;
    }

    console.log(
      '✅ Collection complete'
    );
  } else {
    result.notes.push(
      'No collector configured.'
    );

    console.log(
      '⚠️ No collector configured'
    );
  }

  /*
   * --------------------------------
   * NORMALIZE
   * --------------------------------
   */

  const normalizer =
    getNormalizer(config);

  if (!normalizer) {
    result.status =
      'NORMALIZER_REQUIRED';

    console.log(
      '⚠️ Normalizer required'
    );

    results.push(result);
    continue;
  }

  console.log(
    `Normalizer: ${normalizer}`
  );

  const normalization =
    runNode(normalizer);

  result.normalizer = {
    script:
      normalizer,

    status:
      normalization.status,

    ok:
      normalization.ok,

    stdout_tail:
      tail(normalization.stdout),

    stderr_tail:
      tail(normalization.stderr),
  };

  if (!normalization.ok) {
    result.status =
      'NORMALIZATION_FAILED';

    console.log(
      `❌ Normalization failed (${normalization.status})`
    );

    results.push(result);
    continue;
  }

  console.log(
    '✅ Normalization complete'
  );

  /*
   * --------------------------------
   * OUTPUT EXISTENCE
   * --------------------------------
   */

  const matchReady =
    getMatchReady(config);

  if (
    !matchReady ||
    !exists(matchReady)
  ) {
    result.status =
      'MATCH_READY_MISSING';

    result.notes.push(
      matchReady
        ? `Missing ${matchReady}`
        : 'No match-ready path configured.'
    );

    console.log(
      '❌ Match-ready catalogue missing'
    );

    results.push(result);
    continue;
  }

  /*
   * --------------------------------
   * QUALITY GATE
   * --------------------------------
   *
   * We import the audit function directly.
   * We DO NOT run run-quality-gates.mjs
   * because that script intentionally sets
   * exitCode=2 when any country fails.
   */

  try {
    const {
      auditCatalogue,
    } = await import(
      path.resolve(
        'scripts/v5/bulk/quality-gate.mjs'
      )
    );

    const quality =
      auditCatalogue(
        matchReady,
        {
          countryCode:
            code,

          country,
        }
      );

    result.quality =
      quality;

    if (
      quality.status === 'PASS'
    ) {
      result.status =
        'PASS';

      console.log(
        '✅ QUALITY GATE PASSED'
      );
    } else {
      result.status =
        'QUALITY_FAILED';

      console.log(
        '❌ QUALITY GATE FAILED'
      );

      console.log(
        quality.failures ??
        quality.reason ??
        'Unknown quality failure'
      );
    }
  } catch (error) {
    result.status =
      'QUALITY_GATE_ERROR';

    result.notes.push(
      error?.stack ??
      error?.message ??
      String(error)
    );

    console.log(
      '❌ Quality gate error'
    );

    console.log(
      error?.message ??
      String(error)
    );
  }

  result.finished_at =
    new Date().toISOString();

  results.push(result);
}

/*
 * --------------------------------------------------
 * SUMMARY
 * --------------------------------------------------
 */

const count =
  status =>
    results.filter(
      row =>
        row.status === status
    ).length;

const passed =
  count('PASS');

const frozen =
  count('SKIPPED_FROZEN');

const approvalRequired =
  count('APPROVAL_REQUIRED');

const discoveryRequired =
  count('SOURCE_DISCOVERY_REQUIRED');

const complianceReview =
  count('COMPLIANCE_REVIEW_REQUIRED');

const sourceBlocked =
  count('SOURCE_BLOCKED');

const failed =
  results.filter(
    row =>
      [
        'COLLECTION_FAILED',
        'NORMALIZATION_FAILED',
        'MATCH_READY_MISSING',
        'QUALITY_FAILED',
        'QUALITY_GATE_ERROR',
      ].includes(row.status)
  );

const report = {
  version:
    'V5.18',

  generated_at:
    new Date().toISOString(),

  countries_configured:
    configs.length,

  passed,

  frozen,

  approval_required:
    approvalRequired,

  source_discovery_required:
    discoveryRequired,

  compliance_review_required:
    complianceReview,

  source_blocked:
    sourceBlocked,

  failed:
    failed.length,

  results,
};

fs.writeFileSync(
  REPORT_FILE,
  JSON.stringify(
    report,
    null,
    2
  )
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.18 BULK SUMMARY'
);
console.log(
  '======================================'
);

console.log(
  `Countries configured: ${configs.length}`
);

console.log(
  `Passed:               ${passed}`
);

console.log(
  `Frozen:               ${frozen}`
);

console.log(
  `Source discovery:     ${discoveryRequired}`
);

console.log(
  `Compliance review:    ${complianceReview}`
);

console.log(
  `Approval required:    ${approvalRequired}`
);

console.log(
  `Source blocked:       ${sourceBlocked}`
);

console.log(
  `Failed:               ${failed.length}`
);

console.log('');
console.log(
  '=== COUNTRY STATUS ==='
);

for (const row of results) {
  console.log(
    `${String(row.countryCode).padEnd(3)} | ${String(row.status).padEnd(28)} | ${row.country}`
  );
}

console.log('');
console.log(
  `Created: ${REPORT_FILE}`
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' SAFETY'
);
console.log(
  '======================================'
);

console.log(
  '🔒 Frozen catalogues preserved'
);

console.log(
  '🔒 Unapproved countries not collected'
);

console.log(
  '🔒 Country failures do not stop bulk run'
);

console.log(
  '🔒 Supabase NOT TOUCHED'
);

console.log(
  '🔒 App.tsx NOT TOUCHED'
);

console.log(
  '🔒 Matching NOT TOUCHED'
);

/*
 * CRITICAL:
 *
 * DO NOT:
 *   process.exit(2)
 *
 * DO NOT:
 *   process.exitCode = 2
 *
 * The report contains failures.
 * The terminal stays alive.
 */
