export type DegreeLevel = 'undergraduate' | 'postgraduate';

export type LanguageRequirement =
  | 'English'
  | 'French'
  | 'English/French'
  | 'Other'
  | 'Any'
  | 'Unknown';

export type CatalogueProgramRow = {
  id: string;
  name: string | null;
  country_code: string;
  matching_level: DegreeLevel | null;
  field_of_study: unknown;
  study_language: unknown;
  source_url: string | null;
  primary_provider_id: string | null;

  country?: {
    name?: string | null;
  } | null;

  provider?: {
    name?: string | null;
    city?: string | null;
  } | null;

  offerings?: Array<{
    location?: string | null;
    study_language?: unknown;
    tuition_numeric?: number | null;
    tuition_raw?: string | null;
    tuition_currency?: string | null;
    application_deadline?: string | null;
    source_url?: string | null;
  }> | null;
};

export type CatalogueUniversityRecord = {
  sourceId: string;
  name: string;
  countryCode: string;
  country: string;
  city: string;
  degreeLevel: DegreeLevel;
  languageRequirement: LanguageRequirement;
  fieldArea: string;
  requiredGrade: number | null;
  tuition: string;
  deadline: string;
  documents: string[];
  embassy: string;
  applicationLink: string | null;
};

const scalarText = (value: unknown): string | null => {
  if (value == null) return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }

  if (Array.isArray(value)) {
    const values = value
      .map((item) => scalarText(item))
      .filter((item): item is string => Boolean(item));

    return values.length ? values.join(' / ') : null;
  }

  return String(value);
};

const toLanguageRequirement = (
  value: unknown,
): LanguageRequirement => {
  const text = scalarText(value);

  // Missing source language is unknown, not proof that
  // every candidate language is accepted.
  if (!text) return 'Unknown';

  const lower = text.toLowerCase();

  const english = lower.includes('english');
  const french = lower.includes('french');

  if (english && french) return 'English/French';
  if (english) return 'English';
  if (french) return 'French';

  return 'Other';
};

export const mapCatalogueProgram = (
  row: CatalogueProgramRow,
): CatalogueUniversityRecord | null => {
  if (!row.matching_level) {
    return null;
  }

  const offering = row.offerings?.[0] ?? null;

  const name = scalarText(row.name);

  if (!name) {
    return null;
  }

  const city =
    scalarText(offering?.location) ??
    scalarText(row.provider?.city) ??
    'Location not published';

  const fieldArea =
    scalarText(row.field_of_study) ??
    '';

  const languageRequirement =
    toLanguageRequirement(
      row.study_language ??
      offering?.study_language,
    );

  const tuitionRaw =
    scalarText(offering?.tuition_raw);

  const tuition =
    tuitionRaw ??
    (
      offering?.tuition_numeric != null
        ? `${
            offering.tuition_currency ?? 'EUR'
          } ${Number(
            offering.tuition_numeric,
          ).toLocaleString()}`
        : 'Not published'
    );

  const deadline =
    scalarText(offering?.application_deadline) ??
    'Check official programme page';

  const applicationLink =
    scalarText(offering?.source_url) ??
    scalarText(row.source_url);

  return {
    sourceId: row.id,
    name,
    countryCode: row.country_code,
    country:
      scalarText(row.country?.name) ??
      row.country_code,
    city,
    degreeLevel: row.matching_level,
    languageRequirement,
    fieldArea,
    requiredGrade: null,
    tuition,
    deadline,
    documents: [],
    embassy:
      'Verify current consular guidance with the destination country',
    applicationLink,
  };
};
