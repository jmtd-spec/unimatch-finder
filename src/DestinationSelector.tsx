import React from 'react';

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
      <legend className="mb-2 block text-sm font-semibold text-slate-700">
        {locale === 'fr' ? 'Où souhaitez-vous étudier ?' : 'Where would you like to study?'}
      </legend>

      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((option) => {
          const checked = selected === option.value;
          return (
            <label
              key={option.value}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${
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
                className="h-4 w-4 border-slate-300 accent-emerald-600"
              />
              <span>{locale === 'fr' ? option.fr : option.en}</span>
            </label>
          );
        })}
      </div>

      <p className="mt-2 text-xs text-slate-500">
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
