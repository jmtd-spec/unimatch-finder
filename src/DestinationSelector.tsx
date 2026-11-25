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

const DestinationSelector = ({ locale, value, onChange }: DestinationSelectorProps) => {
  const selected = value[0];

  const options: Array<{ value: StudyDestination; en: string; fr: string }> = [
    { value: 'eu', en: 'European Union', fr: 'Union européenne' },
    { value: 'canada', en: 'Canada', fr: 'Canada' },
    {
      value: 'all',
      en: 'All available destinations',
      fr: 'Toutes les destinations disponibles',
    },
  ];

  return (
    <fieldset>
      <legend className="mb-1 block text-xs font-semibold text-slate-700">
        {locale === 'fr' ? 'Où souhaitez-vous étudier ?' : 'Where would you like to study?'}
      </legend>

      <div className="grid grid-cols-3 gap-1.5">
        {options.map((option) => {
          const checked = selected === option.value;
          return (
            <label
              key={option.value}
              className={`flex min-w-0 cursor-pointer items-start gap-1.5 rounded-lg border px-2 py-2 text-[10px] leading-tight transition sm:items-center sm:gap-2 sm:px-3 sm:text-xs ${
                checked
                  ? 'border-emerald-300 bg-emerald-50 font-semibold text-[#071c2f]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="study-destination"
                checked={checked}
                onChange={() => onChange([option.value])}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 border-slate-300 accent-emerald-600 sm:mt-0"
              />
              <span>{locale === 'fr' ? option.fr : option.en}</span>
            </label>
          );
        })}
      </div>

      <p className="mt-1 text-[10px] text-slate-500">
        {locale === 'fr'
          ? 'Votre choix sera utilisé pour filtrer vos recommandations universitaires.'
          : 'Your choice will be used to filter your university recommendations.'}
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
