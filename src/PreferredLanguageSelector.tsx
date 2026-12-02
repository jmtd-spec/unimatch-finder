import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Languages } from 'lucide-react';
import {
  MAX_PREFERRED_STUDY_LANGUAGES,
  PREFERRED_STUDY_LANGUAGE_OPTIONS,
  PREFERRED_STUDY_LANGUAGES_EVENT,
  readPreferredStudyLanguages,
  type PreferredStudyLanguage,
  writePreferredStudyLanguages,
} from './preferredStudyLanguages';

type SelectorLocale = 'en' | 'fr';

const getCurrentLocale = (): SelectorLocale => {
  if (typeof document === 'undefined') return 'en';

  const frenchButton = document.querySelector<HTMLButtonElement>(
    'button[aria-label="Français"]',
  );

  return frenchButton?.getAttribute('aria-pressed') === 'true' ||
    frenchButton?.classList.contains('bg-white')
    ? 'fr'
    : 'en';
};

const ensurePortalHost = () => {
  if (typeof document === 'undefined') return null;

  return document.querySelector<HTMLElement>(
    '[data-preferred-language-selector-host]',
  );
};

export default function PreferredLanguageSelector() {
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const [locale, setLocale] = useState<SelectorLocale>(() => getCurrentLocale());
  const [selected, setSelected] = useState<PreferredStudyLanguage[]>(() =>
    readPreferredStudyLanguages(),
  );

  useEffect(() => {
    const syncHost = () => {
      const nextHost = ensurePortalHost();
      setPortalHost((current) => (current === nextHost ? current : nextHost));
    };

    syncHost();

    const observer = new MutationObserver(syncHost);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    const handleLanguageToggle = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const languageButton = target.closest(
        'button[aria-label="English"], button[aria-label="Français"]',
      );

      if (!languageButton) return;
      window.requestAnimationFrame(() => setLocale(getCurrentLocale()));
    };

    const handlePreferredLanguages = (event: Event) => {
      if (!(event instanceof CustomEvent) || !Array.isArray(event.detail)) return;
      setSelected(readPreferredStudyLanguages());
    };

    document.addEventListener('click', handleLanguageToggle, true);
    window.addEventListener(
      PREFERRED_STUDY_LANGUAGES_EVENT,
      handlePreferredLanguages,
    );

    return () => {
      observer.disconnect();
      document.removeEventListener('click', handleLanguageToggle, true);
      window.removeEventListener(
        PREFERRED_STUDY_LANGUAGES_EVENT,
        handlePreferredLanguages,
      );
    };
  }, []);

  const toggleLanguage = (language: PreferredStudyLanguage) => {
    let next: PreferredStudyLanguage[];

    if (language === 'Any') {
      next = ['Any'];
    } else if (selected.includes(language)) {
      const remaining = selected.filter((value) => value !== language && value !== 'Any');
      next = remaining.length ? remaining : ['Any'];
    } else {
      const currentSpecific = selected.filter((value) => value !== 'Any');
      if (currentSpecific.length >= MAX_PREFERRED_STUDY_LANGUAGES) return;
      next = [...currentSpecific, language];
    }

    setSelected(writePreferredStudyLanguages(next));
  };

  if (!portalHost) return null;

  const specificCount = selected.filter((value) => value !== 'Any').length;

  return createPortal(
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="flex items-start">
        <div className="flex min-w-0 items-start gap-2">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200">
            <Languages className="h-3.5 w-3.5" />
          </span>
          <div>
            <div className="text-xs font-semibold text-slate-700 sm:text-sm">
              {locale === 'fr'
                ? 'Langues d’enseignement préférées'
                : 'Preferred language(s) of instruction'}
            </div>
            <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
              {locale === 'fr'
                ? 'Choisissez jusqu’à 3 langues. Les résultats incluront les programmes enseignés dans au moins une langue choisie.'
                : 'Choose up to 3 languages. Results will be limited to programmes taught in at least one selected language.'}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-2">
        {PREFERRED_STUDY_LANGUAGE_OPTIONS.map((option) => {
          const checked = selected.includes(option.value);
          const maxReached =
            option.value !== 'Any' &&
            !checked &&
            specificCount >= MAX_PREFERRED_STUDY_LANGUAGES;

          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={checked}
              disabled={maxReached}
              onClick={() => toggleLanguage(option.value)}
              className={`flex min-h-9 min-w-0 items-center gap-1.5 rounded-lg border px-1.5 py-1.5 text-left text-[10px] font-semibold leading-tight transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 sm:px-2 sm:text-xs ${
                checked
                  ? 'border-emerald-500 bg-emerald-50 text-[#071c2f] shadow-sm ring-1 ring-emerald-200'
                  : maxReached
                    ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                    : 'border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:shadow-sm'
              }`}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                  checked
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 bg-white text-transparent'
                }`}
                aria-hidden="true"
              >
                ✓
              </span>
              <span className="min-w-0">{locale === 'fr' ? option.fr : option.en}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-1.5 text-[10px] font-medium text-slate-500">
        {selected.includes('Any')
          ? locale === 'fr'
            ? 'Aucun filtre de langue n’est appliqué.'
            : 'No language filter is applied.'
          : locale === 'fr'
            ? `${specificCount} langue${specificCount > 1 ? 's' : ''} sélectionnée${specificCount > 1 ? 's' : ''}.`
            : `${specificCount} language${specificCount > 1 ? 's' : ''} selected.`}
      </div>
    </div>,
    portalHost,
  );
}
