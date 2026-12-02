import { supabase } from './lib/supabaseClient';
import type { CatalogueProgramRow } from './catalogueMapper';

export const fetchCataloguePrograms = async (
  targetCountryCodes: string[] = [],
): Promise<
  CatalogueProgramRow[]
> => {
  if (!supabase) {
    return [];
  }

  const countryCodes = [...new Set(
    targetCountryCodes
      .map((code) => code.trim().toUpperCase())
      .filter((code) => /^[A-Z]{2}$/.test(code) && code !== 'EU'),
  )];

  let query = supabase
    .from('catalogue_programmes')
    .select(`
      id,
      name,
      country_code,
      matching_level,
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
    .not('matching_level', 'is', null);

  if (countryCodes.length > 0) {
    query = query.in('country_code', countryCodes);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(
      `Failed to fetch catalogue programmes: ${error.message}`,
    );
  }

  return (data ?? []) as CatalogueProgramRow[];
};
