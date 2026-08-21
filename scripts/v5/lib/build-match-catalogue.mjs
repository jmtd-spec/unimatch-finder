import fs from 'node:fs';
import path from 'node:path';

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0;
  }

  return clean(value) !== '';
}

function normalizeStatus(value = '') {
  const status = clean(value).toLowerCase();

  if (
    [
      'active',
      'current',
      'open',
      'ongoing',
      'prowadzony',
      'prowadzone',
    ].includes(status)
  ) {
    return 'active';
  }

  if (
    [
      'inactive',
      'closed',
      'terminated',
      'liquidated',
      'archived',
      'nieprowadzony',
    ].includes(status)
  ) {
    return 'inactive';
  }

  return status || 'unknown';
}

function isAcademicUsable(row) {
  return Boolean(
    clean(row.program_name) &&
    clean(row.university_name) &&
    ['undergraduate', 'postgraduate'].includes(
      clean(row.degree_level)
    )
  );
}

function getMissingMetadata(row) {
  const missing = [];

  if (!hasValue(row.language)) {
    missing.push('language');
  }

  if (
    !hasValue(row.tuition) &&
    !hasValue(row.tuition_amount) &&
    !hasValue(row.tuition_fee)
  ) {
    missing.push('tuition');
  }

  if (
    !hasValue(row.intake) &&
    !hasValue(row.intake_dates) &&
    !hasValue(row.application_deadline)
  ) {
    missing.push('intake');
  }

  return missing;
}

function prepareProgramme(row, countryCode) {
  const missing = getMissingMetadata(row);

  return {
    ...row,

    country_code:
      clean(row.country_code) ||
      clean(row.countryCode) ||
      countryCode,

    programme_status:
      normalizeStatus(row.programme_status),

    academic_match_enabled: true,

    eligibility_match_enabled:
      missing.length === 0,

    eligibility_status:
      missing.length === 0
        ? 'ready'
        : 'pending_enrichment',

    enrichment_status:
      missing.length === 0
        ? 'complete'
        : 'partial',

    missing_metadata: missing,
  };
}

export function buildMatchCatalogue({
  input,
  readyOutput,
  enrichmentOutput,
  countryCode,
  countryName,
}) {
  if (!input) {
    throw new Error('input is required');
  }

  if (!readyOutput) {
    throw new Error('readyOutput is required');
  }

  if (!enrichmentOutput) {
    throw new Error(
      'enrichmentOutput is required'
    );
  }

  if (!countryCode) {
    throw new Error('countryCode is required');
  }

  const data = JSON.parse(
    fs.readFileSync(input, 'utf8')
  );

  const sourceRows = Array.isArray(data)
    ? data
    : Array.isArray(data.programmes)
      ? data.programmes
      : [];

  /*
   * IMPORTANT:
   * We do not reject programmes merely because
   * tuition/language/intake are unknown.
   *
   * Only records that cannot safely participate
   * in academic matching are excluded here.
   */
  const activeRows = sourceRows.filter(row => {
    const status =
      normalizeStatus(row.programme_status);

    return status === 'active';
  });

  const academicRows =
    activeRows.filter(isAcademicUsable);

  const excludedAcademic =
    activeRows.filter(
      row => !isAcademicUsable(row)
    );

  const prepared =
    academicRows.map(row =>
      prepareProgramme(row, countryCode)
    );

  /*
   * ALL academically valid programmes go into
   * match-ready.
   *
   * Missing commercial/admission metadata does
   * not remove them from academic discovery.
   */
  const matchReady = prepared;

  /*
   * Enrichment is a second view of programmes
   * that still need metadata.
   *
   * A programme can therefore exist in BOTH:
   *   match-ready
   *   enrichment
   *
   * This is intentional.
   */
  const enrichment =
    prepared.filter(
      row =>
        row.eligibility_status ===
        'pending_enrichment'
    );

  fs.mkdirSync(
    path.dirname(readyOutput),
    { recursive: true }
  );

  fs.mkdirSync(
    path.dirname(enrichmentOutput),
    { recursive: true }
  );

  fs.writeFileSync(
    readyOutput,
    JSON.stringify(
      {
        metadata: {
          country_code: countryCode,
          country: countryName,
          generated_at:
            new Date().toISOString(),
          normalized_input:
            sourceRows.length,
          active_programmes:
            activeRows.length,
          academic_match_ready:
            matchReady.length,
          pending_enrichment:
            enrichment.length,
          excluded_academic:
            excludedAcademic.length,
        },
        programmes: matchReady,
      },
      null,
      2
    )
  );

  fs.writeFileSync(
    enrichmentOutput,
    JSON.stringify(
      {
        metadata: {
          country_code: countryCode,
          country: countryName,
          generated_at:
            new Date().toISOString(),
          pending_enrichment:
            enrichment.length,
        },
        programmes: enrichment,
      },
      null,
      2
    )
  );

  const universities =
    new Set(
      matchReady
        .map(row =>
          clean(row.university_name)
        )
        .filter(Boolean)
    );

  const undergraduate =
    matchReady.filter(
      row =>
        row.degree_level ===
        'undergraduate'
    ).length;

  const postgraduate =
    matchReady.filter(
      row =>
        row.degree_level ===
        'postgraduate'
    ).length;

  const eligibilityReady =
    matchReady.filter(
      row =>
        row.eligibility_match_enabled ===
        true
    ).length;

  const unsafe =
    matchReady.filter(
      row =>
        row.eligibility_match_enabled ===
          true &&
        Array.isArray(
          row.missing_metadata
        ) &&
        row.missing_metadata.length > 0
    );

  console.log('');
  console.log(
    '======================================'
  );
  console.log(
    ` V5.7 ${countryCode} MATCH CATALOGUE`
  );
  console.log(
    '======================================'
  );

  console.log(
    `Normalized input:     ${sourceRows.length}`
  );
  console.log(
    `Active programmes:    ${activeRows.length}`
  );
  console.log(
    `Academic MATCH READY: ${matchReady.length}`
  );
  console.log(
    `Pending enrichment:   ${enrichment.length}`
  );
  console.log(
    `Eligibility ready:    ${eligibilityReady}`
  );
  console.log(
    `Universities:         ${universities.size}`
  );

  console.log('');
  console.log('=== LEVEL ===');
  console.log(
    `Undergraduate:        ${undergraduate}`
  );
  console.log(
    `Postgraduate:         ${postgraduate}`
  );

  console.log('');
  console.log('=== SAFETY ===');
  console.log(
    `Unsafe eligibility:   ${unsafe.length}`
  );
  console.log(
    `Academic exclusions:  ${excludedAcademic.length}`
  );

  if (unsafe.length > 0) {
    throw new Error(
      `${unsafe.length} incomplete programme(s) incorrectly marked eligibility-ready`
    );
  }

  console.log('');
  console.log(
    '✅ Academic programmes preserved'
  );
  console.log(
    '✅ Enrichment separated from academic matching'
  );
  console.log(
    '✅ Missing metadata never implies eligibility'
  );

  return {
    input: sourceRows.length,
    active: activeRows.length,
    matchReady: matchReady.length,
    enrichment: enrichment.length,
    eligibilityReady,
    universities: universities.size,
    undergraduate,
    postgraduate,
    excludedAcademic:
      excludedAcademic.length,
  };
}
