import fs from 'node:fs';

function text(value) {
  return String(value ?? '').trim();
}

function identity(row) {
  return [
    row.institution ??
      row.university_name ??
      row.university,

    row.program_name ??
      row.programme_name ??
      row.name,

    row.degree_level,

    row.city,

    row.degree_class_code ??
      row.field_of_study,
  ]
    .map(value =>
      text(value)
        .normalize('NFKC')
        .toLowerCase()
    )
    .join('|');
}

function containsReplacementCharacter(value) {
  if (typeof value === 'string') {
    return value.includes('\uFFFD');
  }

  if (Array.isArray(value)) {
    return value.some(
      containsReplacementCharacter
    );
  }

  if (
    value &&
    typeof value === 'object'
  ) {
    return Object.values(value).some(
      containsReplacementCharacter
    );
  }

  return false;
}

function getInstitution(row) {
  return text(
    row.institution ??
    row.university_name ??
    row.university
  );
}

function getProgramme(row) {
  return text(
    row.program_name ??
    row.programme_name ??
    row.name
  );
}

export function auditCatalogue(
  file,
  {
    countryCode = 'UNKNOWN',
    country = 'Unknown',
  } = {}
) {
  if (!fs.existsSync(file)) {
    return {
      countryCode,
      country,
      file,
      status: 'FAIL',
      reason: 'MATCH_READY_FILE_MISSING',
      programmes: 0,
    };
  }

  const parsed = JSON.parse(
    fs.readFileSync(file, 'utf8')
  );

  /*
   * Support:
   *   [...]
   *   { programmes: [...] }
   *   { records: [...] }
   */
  const rows =
    Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.programmes)
        ? parsed.programmes
        : Array.isArray(parsed.records)
          ? parsed.records
          : null;

  if (!rows) {
    return {
      countryCode,
      country,
      file,
      status: 'FAIL',
      reason: 'UNSUPPORTED_MATCH_READY_SCHEMA',
      programmes: 0,
    };
  }

  const missingProgramme =
    rows.filter(
      row => !getProgramme(row)
    );

  const missingInstitution =
    rows.filter(
      row => !getInstitution(row)
    );

  const missingLevel =
    rows.filter(
      row => !text(row.degree_level)
    );

  const encodingProblems =
    rows.filter(
      containsReplacementCharacter
    );

  const unsafeEligibility =
    rows.filter(row =>
      row.eligibility_ready === true &&
      (
        !row.language ||
        !row.tuition ||
        !row.intake ||
        !row.requirements
      )
    );

  const counts = new Map();

  for (const row of rows) {
    const key = identity(row);

    counts.set(
      key,
      (counts.get(key) ?? 0) + 1
    );
  }

  const duplicateGroups =
    [...counts.entries()]
      .filter(([, count]) => count > 1);

  const extraDuplicateRows =
    duplicateGroups.reduce(
      (sum, [, count]) =>
        sum + count - 1,
      0
    );

  const institutions =
    new Set(
      rows
        .map(getInstitution)
        .filter(Boolean)
    );

  const undergraduate =
    rows.filter(
      row =>
        row.degree_level ===
        'undergraduate'
    ).length;

  const postgraduate =
    rows.filter(
      row =>
        row.degree_level ===
        'postgraduate'
    ).length;

  const academicDisabled =
    rows.filter(
      row =>
        row.academic_match_enabled ===
        false
    ).length;

  const failures = [];

  if (missingProgramme.length) {
    failures.push(
      'MISSING_PROGRAMME_NAME'
    );
  }

  if (missingInstitution.length) {
    failures.push(
      'MISSING_INSTITUTION'
    );
  }

  if (missingLevel.length) {
    failures.push(
      'MISSING_DEGREE_LEVEL'
    );
  }

  if (encodingProblems.length) {
    failures.push(
      'ENCODING_PROBLEM'
    );
  }

  if (duplicateGroups.length) {
    failures.push(
      'DUPLICATE_IDENTITY'
    );
  }

  if (unsafeEligibility.length) {
    failures.push(
      'UNSAFE_ELIGIBILITY'
    );
  }

  return {
    countryCode,
    country,
    file,

    status:
      failures.length === 0
        ? 'PASS'
        : 'FAIL',

    failures,

    programmes: rows.length,
    universities: institutions.size,

    undergraduate,
    postgraduate,

    missingProgrammeNames:
      missingProgramme.length,

    missingInstitutions:
      missingInstitution.length,

    missingDegreeLevels:
      missingLevel.length,

    encodingProblems:
      encodingProblems.length,

    duplicateGroups:
      duplicateGroups.length,

    extraDuplicateRows,

    unsafeEligibility:
      unsafeEligibility.length,

    academicMatchDisabled:
      academicDisabled,
  };
}
