import { useEffect, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';

const EU_COUNTRY_CODES = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR',
  'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK',
  'SI', 'ES', 'SE',
] as const;

const COUNTRY_OPTIONS = [
  { value: 'AT', en: 'Austria', fr: 'Autriche' },
  { value: 'BE', en: 'Belgium', fr: 'Belgique' },
  { value: 'BG', en: 'Bulgaria', fr: 'Bulgarie' },
  { value: 'HR', en: 'Croatia', fr: 'Croatie' },
  { value: 'CY', en: 'Cyprus', fr: 'Chypre' },
  { value: 'CZ', en: 'Czechia', fr: 'Tchéquie' },
  { value: 'DK', en: 'Denmark', fr: 'Danemark' },
  { value: 'EE', en: 'Estonia', fr: 'Estonie' },
  { value: 'FI', en: 'Finland', fr: 'Finlande' },
  { value: 'FR', en: 'France', fr: 'France' },
  { value: 'GB', en: 'United Kingdom', fr: 'Royaume-Uni' },
  { value: 'DE', en: 'Germany', fr: 'Allemagne' },
  { value: 'GR', en: 'Greece', fr: 'Grèce' },
  { value: 'HU', en: 'Hungary', fr: 'Hongrie' },
  { value: 'IE', en: 'Ireland', fr: 'Irlande' },
  { value: 'IT', en: 'Italy', fr: 'Italie' },
  { value: 'LV', en: 'Latvia', fr: 'Lettonie' },
  { value: 'LT', en: 'Lithuania', fr: 'Lituanie' },
  { value: 'LU', en: 'Luxembourg', fr: 'Luxembourg' },
  { value: 'MT', en: 'Malta', fr: 'Malte' },
  { value: 'NL', en: 'Netherlands', fr: 'Pays-Bas' },
  { value: 'PL', en: 'Poland', fr: 'Pologne' },
  { value: 'PT', en: 'Portugal', fr: 'Portugal' },
  { value: 'RO', en: 'Romania', fr: 'Roumanie' },
  { value: 'SK', en: 'Slovakia', fr: 'Slovaquie' },
  { value: 'SI', en: 'Slovenia', fr: 'Slovénie' },
  { value: 'ES', en: 'Spain', fr: 'Espagne' },
  { value: 'SE', en: 'Sweden', fr: 'Suède' },
  { value: 'CA', en: 'Canada', fr: 'Canada' },
  { value: 'US', en: 'United States', fr: 'États-Unis' },
] as const;

type CountryCode = (typeof COUNTRY_OPTIONS)[number]['value'];
export type StudyDestination = 'eu' | 'canada' | 'north-america' | 'all' | CountryCode;

type DestinationOption = {
  value: StudyDestination;
  en: string;
  fr: string;
  region?: boolean;
};

const REGION_OPTIONS: DestinationOption[] = [
  { value: 'eu', en: 'EUROPE', fr: 'EUROPE', region: true },
  {
    value: 'canada',
    en: 'Canada (all provinces and territories)',
    fr: 'Canada (toutes les provinces et tous les territoires)',
    region: true,
  },
  {
    value: 'north-america',
    en: 'North America (Canada & USA)',
    fr: 'Amérique du Nord (Canada & États-Unis)',
    region: true,
  },
  {
    value: 'all',
    en: 'EUROPE + NORTH AMERICA',
    fr: 'EUROPE + AMÉRIQUE DU NORD',
    region: true,
  },
];

const DESTINATION_OPTIONS: DestinationOption[] = [
  ...REGION_OPTIONS,
  ...COUNTRY_OPTIONS,
];

const COUNTRY_CODE_SET = new Set<string>(COUNTRY_OPTIONS.map(({ value }) => value));
const isCountryCode = (value: string): value is CountryCode =>
  COUNTRY_CODE_SET.has(value);
const isRegionDestination = (value: StudyDestination) =>
  REGION_OPTIONS.some((option) => option.value === value);

export const isStudyDestination = (
  value: unknown,
): value is StudyDestination =>
  typeof value === 'string' &&
  DESTINATION_OPTIONS.some((option) => option.value === value);

type DestinationSelectorProps = {
  locale: 'en' | 'fr';
  value: StudyDestination[];
  onChange: (value: StudyDestination[]) => void;
};

const DestinationSelector = ({ locale, value, onChange }: DestinationSelectorProps) => {
  const [selection, setSelection] = useState('');
  const [notice, setNotice] = useState('');
  const previousLocale = useRef(locale);

  useEffect(() => {
    if (previousLocale.current !== locale) {
      previousLocale.current = locale;
      setSelection('');
      setNotice('');
    }
  }, [locale]);

  const handleSelectionChange = (nextSelection: string) => {
    setSelection('');
    setNotice('');

    const matchingOption = DESTINATION_OPTIONS.find(
      (option) => option.value === nextSelection,
    );
    if (!matchingOption) return;

    if (matchingOption.region) {
      onChange([matchingOption.value]);
      return;
    }

    if (value.includes(matchingOption.value)) return;

    const selectedCountries = value.filter(
      (destination) => !isRegionDestination(destination),
    );
    if (selectedCountries.length >= 5) {
      setNotice(
        locale === 'fr'
          ? 'Vous pouvez sélectionner jusqu’à 5 pays.'
          : 'You can select up to 5 countries.',
      );
      return;
    }

    onChange([...selectedCountries, matchingOption.value]);
  };

  const selectedDestinations = value
    .map((destination) => DESTINATION_OPTIONS.find((option) => option.value === destination))
    .filter((option): option is DestinationOption => Boolean(option));
  const selectedRegion = value.find(isRegionDestination);
  const selectedCountryCount = value.filter(
    (destination) => !isRegionDestination(destination),
  ).length;

  const helperText = selectedRegion
    ? selectedRegion === 'eu'
      ? locale === 'fr'
        ? 'Les recommandations incluront les destinations européennes.'
        : 'Recommendations will include European destinations.'
      : selectedRegion === 'canada'
        ? locale === 'fr'
          ? 'Les recommandations incluront les destinations canadiennes.'
          : 'Recommendations will include destinations across Canada.'
        : selectedRegion === 'north-america'
          ? locale === 'fr'
            ? 'Les recommandations incluront les destinations au Canada et aux États-Unis.'
            : 'Recommendations will include destinations in Canada and the USA.'
          : locale === 'fr'
            ? 'Les recommandations incluront l’Europe et l’Amérique du Nord.'
            : 'Recommendations will include Europe and North America.'
    : selectedCountryCount
      ? locale === 'fr'
        ? `${selectedCountryCount}/5 pays sélectionnés. Ajoutez jusqu’à ${5 - selectedCountryCount} pays.`
        : `${selectedCountryCount}/5 countries selected. Add up to ${5 - selectedCountryCount} more.`
      : locale === 'fr'
        ? 'Choisissez jusqu’à 5 pays, ou sélectionnez une région.'
        : 'Choose up to 5 countries, or select a region.';

  return (
    <fieldset>
      <legend className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-700 sm:text-sm">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200">
          <MapPin className="h-3.5 w-3.5" />
        </span>
        {locale === 'fr' ? 'Destinations d’études préférées' : 'Preferred study destinations'}
      </legend>

      <select
        value={selection}
        onChange={(event) => handleSelectionChange(event.target.value)}
        aria-label={locale === 'fr' ? 'Choisir une région ou un pays' : 'Choose a region or country'}
        aria-invalid={value.length === 0}
        required={value.length === 0}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
      >
        <option value="">
          {locale === 'fr' ? 'Choisir une région ou un pays…' : 'Choose a region or country…'}
        </option>
        <optgroup label={locale === 'fr' ? 'Régions' : 'Regions'}>
          {REGION_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {locale === 'fr' ? option.fr : option.en}
            </option>
          ))}
        </optgroup>
        <optgroup label={locale === 'fr' ? 'Pays' : 'Countries'}>
          {COUNTRY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {locale === 'fr' ? option.fr : option.en}
            </option>
          ))}
        </optgroup>
      </select>

      {selectedDestinations.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2" aria-label={locale === 'fr' ? 'Destinations sélectionnées' : 'Selected destinations'}>
          {selectedDestinations.map((destination) => (
            <li key={destination.value}>
              <button
                type="button"
                onClick={() => onChange(value.filter((item) => item !== destination.value))}
                aria-label={locale === 'fr' ? `Retirer ${destination.fr}` : `Remove ${destination.en}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#d8e3dc] bg-[#f0f5f1] px-3 py-1.5 text-xs font-semibold text-[#285c4b] transition hover:bg-[#e3eee6]"
              >
                {locale === 'fr' ? destination.fr : destination.en}
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-1 text-[10px] text-slate-500">{helperText}</p>
      {notice && (
        <p className="mt-1 text-xs font-medium text-amber-700" role="status">
          {notice}
        </p>
      )}
    </fieldset>
  );
};

export const getTargetCountryCodes = (destinations: StudyDestination[]): string[] => {
  const normalized = new Set(
    destinations.map((destination) => String(destination).trim().toLocaleUpperCase()),
  );
  const codes = new Set<string>();

  if (
    normalized.has('ALL') ||
    normalized.has('EUROPE + CANADA') ||
    normalized.has('EUROPE AND CANADA') ||
    normalized.has('EUROPE + NORTH AMERICA') ||
    normalized.has('EUROPE + AMÉRIQUE DU NORD')
  ) {
    return [...EU_COUNTRY_CODES, 'GB', 'CA', 'US'];
  }

  if (normalized.has('EU') || normalized.has('EUROPE')) {
    EU_COUNTRY_CODES.forEach((code) => codes.add(code));
  }

  if (
    normalized.has('CANADA') ||
    normalized.has('NORTH AMERICA (CANADA)')
  ) {
    codes.add('CA');
  }

  if (
    normalized.has('NORTH-AMERICA') ||
    normalized.has('NORTH AMERICA') ||
    normalized.has('NORTH AMERICA (CANADA & USA)') ||
    normalized.has('AMÉRIQUE DU NORD (CANADA & ÉTATS-UNIS)')
  ) {
    codes.add('CA');
    codes.add('US');
  }

  normalized.forEach((code) => {
    if (isCountryCode(code)) codes.add(code);
  });

  return [...codes];
};

export default DestinationSelector;
