export type DegreeLevel = 'undergraduate' | 'postgraduate';

export type LanguageRequirement =
  | 'English'
  | 'French'
  | 'English/French'
  | 'Other'
  | 'Any'
  | 'Unknown';

export type CatalogueOfferingRow = {
  location?: string | null;
  study_language?: unknown;
  tuition_numeric?: number | null;
  tuition_raw?: string | null;
  tuition_currency?: string | null;
  application_deadline?: string | null;
  source_url?: string | null;
};

export type CatalogueProgramRow = {
  id: string;
  name: string | null;
  country_code: string;
  matching_level: DegreeLevel | null;
  field_of_study: unknown;
  study_language: unknown;
  source_url: string | null;
  primary_provider_id: string | null;
  required_subjects?: unknown;
  prerequisite_status?: unknown;
  prerequisite_source?: string | null;
  prerequisite_rules?: unknown;

  country?: {
    name?: string | null;
  } | null;

  provider?: {
    name?: string | null;
    city?: string | null;
    website?: string | null;
  } | null;

  offerings?: CatalogueOfferingRow[] | null;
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
  requiredSubjects: string[];
  prerequisiteStatus: 'verified' | 'unverified';
  prerequisiteSource: string | null;
  prerequisiteRules?: unknown;
  tuition: string;
  deadline: string;
  documents: string[];
  embassy: string;
  applicationLink: string | null;
  universityWebsite: string | null;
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

  if (!text) return 'Unknown';

  const lower = text.toLowerCase();

  const english =
    lower.includes('english') ||
    lower === 'en';

  const french =
    lower.includes('french') ||
    lower === 'fr';

  if (english && french) return 'English/French';
  if (english) return 'English';
  if (french) return 'French';

  return 'Other';
};

const hasTuition = (
  offering: CatalogueOfferingRow,
) =>
  scalarText(offering.tuition_raw) != null ||
  offering.tuition_numeric != null;

const offeringCompletenessScore = (
  offering: CatalogueOfferingRow,
) => {
  let score = 0;

  if (hasTuition(offering)) score += 8;
  if (scalarText(offering.location)) score += 4;
  if (scalarText(offering.source_url)) score += 3;
  if (scalarText(offering.application_deadline)) score += 2;
  if (scalarText(offering.study_language)) score += 1;

  return score;
};

const selectBestOffering = (
  offerings: CatalogueOfferingRow[] | null | undefined,
): CatalogueOfferingRow | null => {
  if (!offerings?.length) {
    return null;
  }

  return [...offerings].sort(
    (a, b) =>
      offeringCompletenessScore(b) -
      offeringCompletenessScore(a),
  )[0] ?? null;
};

const firstOfferingValue = <T>(
  offerings: CatalogueOfferingRow[] | null | undefined,
  getter: (offering: CatalogueOfferingRow) => T | null,
): T | null => {
  for (const offering of offerings ?? []) {
    const value = getter(offering);

    if (value != null) {
      return value;
    }
  }

  return null;
};

const formatOfferingTuition = (
  offering: CatalogueOfferingRow | null,
): string | null => {
  if (!offering) return null;

  const raw = scalarText(offering.tuition_raw);

  if (raw) return raw;

  if (offering.tuition_numeric == null) {
    return null;
  }

  return `${
    offering.tuition_currency ?? 'EUR'
  } ${Number(
    offering.tuition_numeric,
  ).toLocaleString()}`;
};

export const mapCatalogueProgram = (
  row: CatalogueProgramRow,
): CatalogueUniversityRecord | null => {
  if (!row.matching_level) {
    return null;
  }

  const offerings = row.offerings ?? [];
  const bestOffering =
    selectBestOffering(offerings);

  const name = scalarText(row.name);

  if (!name) {
    return null;
  }

  const city =
    scalarText(bestOffering?.location) ??
    firstOfferingValue(
      offerings,
      (offering) =>
        scalarText(offering.location),
    ) ??
    scalarText(row.provider?.city) ??
    'Location not published';

  const fieldArea =
    scalarText(row.field_of_study) ??
    '';

  const languageRequirement =
    toLanguageRequirement(
      row.study_language ??
      bestOffering?.study_language ??
      firstOfferingValue(
        offerings,
        (offering) =>
          offering.study_language == null
            ? null
            : offering.study_language,
      ),
    );

  const tuition =
    formatOfferingTuition(
      hasTuition(bestOffering ?? {})
        ? bestOffering
        : (
            offerings.find(hasTuition) ??
            null
          ),
    ) ??
    'Not published';

  const deadline =
    scalarText(
      bestOffering?.application_deadline,
    ) ??
    firstOfferingValue(
      offerings,
      (offering) =>
        scalarText(
          offering.application_deadline,
        ),
    ) ??
    'Check official programme page';

  const applicationLink =
    scalarText(bestOffering?.source_url) ??
    firstOfferingValue(
      offerings,
      (offering) =>
        scalarText(offering.source_url),
    ) ??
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
    requiredSubjects: scalarText(row.required_subjects)
      ?.split(/[;,/]/)
      .map((subject) => subject.trim())
      .filter(Boolean) ?? [],
    prerequisiteStatus:
      scalarText(row.prerequisite_status)?.toLowerCase() === 'verified'
        ? 'verified'
        : 'unverified',
    prerequisiteSource: scalarText(row.prerequisite_source),
    prerequisiteRules: row.prerequisite_rules ?? null,
    tuition,
    deadline,
    documents: [],
    embassy:
      'Verify current consular guidance with the destination country',
    applicationLink,
    universityWebsite:
      scalarText(row.provider?.website),
  };
};
