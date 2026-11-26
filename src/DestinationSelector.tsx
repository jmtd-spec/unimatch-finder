import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';

export type StudyDestination = 'eu' | 'canada' | 'all';

type DestinationSelectorProps = {
  locale: 'en' | 'fr';
  value: StudyDestination[];
  onChange: (value: StudyDestination[]) => void;
};

const EU_COUNTRY_CODES = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR',
  'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK',
  'SI', 'ES', 'SE',
];

const DESTINATION_OPTIONS: Array<{ value: StudyDestination; en: string; fr: string }> = [
  { value: 'eu', en: 'EUROPE', fr: 'EUROPE' },
  {
    value: 'canada',
    en: 'North America (Canada)',
    fr: 'Amérique du Nord (Canada)',
  },
  {
    value: 'all',
    en: 'EUROPE + CANADA',
    fr: 'EUROPE + CANADA',
  },
];

const DestinationSelector = ({ locale, value, onChange }: DestinationSelectorProps) => {
  const selected = value[0];
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const previousLocale = useRef(locale);

  useEffect(() => {
    const localeChanged = previousLocale.current !== locale;
    previousLocale.current = locale;
    if (editing && !localeChanged && !selected) return;

    const selectedOption = DESTINATION_OPTIONS.find((option) => option.value === selected);
    setQuery(selectedOption ? (locale === 'fr' ? selectedOption.fr : selectedOption.en) : '');
    setEditing(false);
  }, [editing, locale, selected]);

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    setEditing(true);

    const normalizedQuery = nextQuery.trim().toLocaleLowerCase();
    const matchingOption = DESTINATION_OPTIONS.find((option) =>
      [option.en, option.fr].some(
        (label) => label.toLocaleLowerCase() === normalizedQuery,
      ),
    );

    if (matchingOption) {
      onChange([matchingOption.value]);
      setQuery(locale === 'fr' ? matchingOption.fr : matchingOption.en);
      setEditing(false);
    } else {
      onChange([]);
    }
  };

  return (
    <fieldset>
      <legend className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-700 sm:text-sm">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200">
          <MapPin className="h-3.5 w-3.5" />
        </span>
        {locale === 'fr' ? 'Destination d’études préférée' : 'Preferred study destination'}
      </legend>

      <input
        type="search"
        list={`study-destinations-${locale}`}
        value={query}
        onChange={(event) => handleQueryChange(event.target.value)}
        placeholder={locale === 'fr' ? 'Rechercher une destination…' : 'Search destinations…'}
        aria-label={locale === 'fr' ? 'Rechercher une destination d’études' : 'Search study destinations'}
        aria-invalid={!selected}
        required
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
      />
      <datalist id={`study-destinations-${locale}`}>
        {DESTINATION_OPTIONS.map((option) => (
          <option
            key={option.value}
            value={locale === 'fr' ? option.fr : option.en}
          />
        ))}
      </datalist>

      <p className="mt-1 text-[10px] text-slate-500">
        {selected
          ? locale === 'fr'
            ? selected === 'all'
              ? 'Les recommandations incluront EUROPE et Amérique du Nord (Canada).'
              : selected === 'eu'
                ? 'Les recommandations seront limitées à EUROPE.'
                : 'Les recommandations seront limitées à l’Amérique du Nord (Canada).'
            : selected === 'all'
              ? 'Recommendations will include EUROPE and North America (Canada).'
              : selected === 'eu'
                ? 'Recommendations will be limited to EUROPE.'
                : 'Recommendations will be limited to North America (Canada).'
          : locale === 'fr'
            ? 'Choisissez EUROPE, Amérique du Nord (Canada) ou EUROPE + CANADA.'
            : 'Choose EUROPE, North America (Canada), or EUROPE + CANADA.'}
      </p>
    </fieldset>
  );
};

export const getTargetCountryCodes = (destinations: StudyDestination[]): string[] => {
  if (destinations.includes('all')) return [...EU_COUNTRY_CODES, 'CA'];
  if (destinations.includes('canada')) return ['CA'];
  if (destinations.includes('eu')) return [...EU_COUNTRY_CODES];
  return [];
};

export default DestinationSelector;
