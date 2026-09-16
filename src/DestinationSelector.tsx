import React from 'react';

export type StudyDestination = 'EUROPE' | 'CA';

type DestinationSelectorProps = {
  locale: 'en' | 'fr';
  value: StudyDestination[];
  onChange: (value: StudyDestination[]) => void;
};

const OPTIONS: Array<{ value: StudyDestination; en: string; fr: string }> = [
  { value: 'EUROPE', en: 'Europe', fr: 'Europe' },
  { value: 'CA', en: 'Canada', fr: 'Canada' },
];

export const DestinationSelector = ({
  locale,
  value,
  onChange,
}: DestinationSelectorProps) => {
  const toggle = (destination: StudyDestination) => {
    onChange(
      value.includes(destination)
        ? value.filter((item) => item !== destination)
        : [...value, destination],
    );
  };

  const allSelected = OPTIONS.every((option) => value.includes(option.value));

  return (
    <fieldset>
      <legend className="mb-2 block text-sm font-semibold text-slate-700">
        {locale === 'fr' ? 'Où souhaitez-vous étudier ?' : 'Where would you like to study?'}
      </legend>

      <div className="grid gap-2 sm:grid-cols-3">
        {OPTIONS.map((option) => {
          const checked = value.includes(option.value);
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
                type="checkbox"
                checked={checked}
                onChange={() => toggle(option.value)}
                className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
              />
              <span>{locale === 'fr' ? option.fr : option.en}</span>
            </label>
          );
        })}

        <label
          className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${
            allSelected
              ? 'border-emerald-300 bg-emerald-50 font-semibold text-[#071c2f]'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => onChange(allSelected ? [] : OPTIONS.map((option) => option.value))}
            className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
          />
          <span>
            {locale === 'fr'
              ? 'Toutes les destinations disponibles'
              : 'All available destinations'}
          </span>
        </label>
      </div>

      <p className="mt-2 text-xs text-slate-500">
        {locale === 'fr'
          ? 'Vous pouvez sélectionner plusieurs destinations. Ce choix sera utilisé pour filtrer vos recommandations.'
          : 'You can select more than one destination. Your selection will be used to filter your recommendations.'}
      </p>
    </fieldset>
  );
};

export const destinationSelectionToCountryCodes = (
  destinations: StudyDestination[],
): string[] => {
  const codes = new Set<string>();

  if (destinations.includes('EUROPE')) {
    [
      'AT', 'BE', 'BG', 'CH', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR',
      'HR', 'HU', 'IS', 'IT', 'LI', 'LT', 'LU', 'LV', 'MT', 'NL', 'NO', 'PL',
      'PT', 'RO', 'SE', 'SI', 'SK',
    ].forEach((code) => codes.add(code));
  }

  if (destinations.includes('CA')) codes.add('CA');

  return [...codes];
};
