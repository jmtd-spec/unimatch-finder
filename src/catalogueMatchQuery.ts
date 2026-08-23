import { supabase } from './lib/supabaseClient';
import { getDesiredFieldOptions } from './fieldPathways';
import type {
  CatalogueProgramRow,
  DegreeLevel,
} from './catalogueMapper';

const desiredFieldAliases: Record<string, string[]> = {
  'data science': [
    'data science',
    'applied data science',
    'data analytics',
    'data engineering',
    'statistics and data science',
  ],

  'artificial intelligence': [
    'artificial intelligence',
    'ai engineering',
    'machine intelligence',
    'intelligent systems',
  ],

  'cybersecurity': [
    'cybersecurity',
    'cyber security',
    'information security',
    'network security',
    'security engineering',
  ],

  'software engineering': [
    'software engineering',
    'software development',
    'software systems engineering',
  ],

  'computer science': [
    'computer science',
    'computing science',
    'computer and information science',
  ],

  'business administration': [
    'business administration',
    'business management',
    'management and business administration',
  ],

  'finance': [
    'finance',
    'banking and finance',
    'financial management',
    'accounting and finance',
  ],

  'accounting': [
    'accounting',
    'accountancy',
    'accounting and finance',
  ],

  'public health': [
    'public health',
    'global public health',
    'community health',
    'population health',
  ],

  'international relations': [
    'international relations',
    'international affairs',
    'global affairs',
  ],
};

const normalizeDesiredFieldText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // PostgREST `.or()` uses commas/parentheses as syntax. Strip all
    // punctuation here so a user-facing academic label can never break the
    // filter expression. `%` and `_` are also removed so they cannot become
    // unintended LIKE wildcards.
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const buildAcademicOrFilter = (
  desiredFields: string[],
  fieldOfInterest: string,
) => {
  const pathwayFields = getDesiredFieldOptions(
    fieldOfInterest,
  ).map((option) => option.value);

  const searchFields = [
    ...desiredFields,
    fieldOfInterest,
    ...pathwayFields,
  ];

  const phrases = searchFields.flatMap((field) => {
    const normalized = normalizeDesiredFieldText(field);

    if (!normalized) {
      return [];
    }

    return [
      normalized,
      ...(desiredFieldAliases[normalized] ?? []),
    ];
  });

  const uniquePhrases = [...new Set(phrases)]
    .slice(0, 40);

  if (!uniquePhrases.length) {
    return null;
  }

  return uniquePhrases
    .flatMap((phrase) => [
      `name.ilike.%${phrase}%`,
      `matching_field_text.ilike.%${phrase}%`,
    ])
    .join(',');
};

export const fetchCatalogueMatchPool = async ({
  targetLevel,
  desiredFields,
  fieldOfInterest,
  limit = 1000,
}: {
  targetLevel: DegreeLevel;
  desiredFields: string[];
  fieldOfInterest: string;
  limit?: number;
}): Promise<CatalogueProgramRow[]> => {
  if (!supabase) {
    return [];
  }

  const academicFilter =
    buildAcademicOrFilter(
      desiredFields,
      fieldOfInterest,
    );

  let query = supabase
    .from('catalogue_programmes')
    .select(`
      id,
      name,
      country_code,
      matching_level,
      matching_field_text,
      field_of_study,
      study_language,
      source_url,
      primary_provider_id,
      country:catalogue_countries!catalogue_programmes_country_code_fkey(
        name
      ),
      provider:catalogue_providers!catalogue_programmes_primary_provider_id_fkey(
        name,
        city,
        website
      ),
      offerings:catalogue_offerings(
        location,
        study_language,
        tuition_numeric,
        tuition_raw,
        tuition_currency,
        application_deadline,
        source_url
      )
    `)
    .eq('matching_level', targetLevel)
    .not('name', 'is', null);

  if (academicFilter) {
    query = query.or(academicFilter);
  }

  const { data, error } = await query
    .limit(
      Math.min(
        Math.max(limit, 1),
        1000,
      ),
    );

  if (error) {
    throw new Error(
      `Failed to fetch catalogue match pool: ${error.message}`,
    );
  }

  return (data ?? []) as CatalogueProgramRow[];
};
