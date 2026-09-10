import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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

  return frenchButton?.classList.contains('bg-white') ? 'fr' : 'en';
};

const ensurePortalHost = () => {
  if (typeof document === 'undefined') return null;

  const existing = document.querySelector<HTMLElement>(
    '[data-preferred-language-selector-host]',
  );

  if (existing?.isConnected) return existing;

  const submitButton = document.querySelector<HTMLButtonElement>(
    '#match-form button[type="submit"]',
  );

  if (!submitButton?.parentElement) return null;

  const host = document.createElement('div');
  host.dataset.preferredLanguageSelectorHost = 'true';
  submitButton.parentElement.insertBefore(host, submitButton);
  return host;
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
    <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-slate-700">
            {locale === 'fr'
              ? 'Langue(s) d’enseignement souhaitée(s)'
              : 'Preferred language(s) of instruction'}
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {locale === 'fr'
              ? 'Choisissez jusqu’à 3 langues. Les résultats seront limités aux programmes enseignés dans au moins une langue sélectionnée.'
              : 'Choose up to 3 languages. Results will be limited to programmes taught in at least one selected language.'}
          </p>
        </div>

        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-500">
          {locale === 'fr' ? 'Max. 3' : 'Max 3'}
        </span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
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
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition ${
                checked
                  ? 'border-emerald-300 bg-emerald-50 text-[#071c2f]'
                  : maxReached
                    ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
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
              <span>{locale === 'fr' ? option.fr : option.en}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 text-xs font-medium text-slate-500">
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
