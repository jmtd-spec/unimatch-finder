import { useEffect, useState } from 'react';
import { getPreferredLegalLocale } from '../pages/legalLocale';

const CONSENT_STORAGE_KEY = 'um_cookie_consent_v1';

export type CookieConsentChoice = 'accepted' | 'rejected';

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [isFr, setIsFr] = useState(false);

  useEffect(() => {
    setIsFr(getPreferredLegalLocale() === 'fr');
    try {
      const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (saved !== 'accepted' && saved !== 'rejected') {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, []);

  const handleChoice = (choice: CookieConsentChoice) => {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
      window.dispatchEvent(new CustomEvent('um:cookie-consent', { detail: choice }));
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <aside
      id="cookie-consent"
      role="dialog"
      aria-live="polite"
      aria-label={isFr ? 'Préférences de cookies' : 'Cookie preferences'}
      className="cookie-banner fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 px-4 py-4 shadow-[0_-8px_24px_rgba(7,28,47,0.08)] backdrop-blur sm:px-6"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm leading-relaxed text-slate-700">
          <p className="font-semibold text-[#071c2f]">
            {isFr ? 'Gestion des cookies et de la confidentialité' : 'Cookies & privacy preferences'}
          </p>
          <p className="mt-1">
            {isFr
              ? 'Nous utilisons des cookies essentiels au fonctionnement du site et, uniquement avec votre accord, des cookies de mesure d’audience. '
              : 'We use strictly necessary cookies to operate this site and, only with your consent, optional analytics cookies. '}
            <a
              href="/privacy-policy"
              className="font-medium text-[#173f34] underline underline-offset-2 hover:text-[#071c2f]"
            >
              {isFr ? 'Politique de confidentialité' : 'Privacy Policy'}
            </a>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleChoice('rejected')}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#071c2f] transition hover:bg-slate-100"
          >
            {isFr ? 'Refuser tout' : 'Reject non-essential'}
          </button>
          <button
            type="button"
            onClick={() => handleChoice('accepted')}
            className="rounded-lg bg-[#173f34] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#225746]"
          >
            {isFr ? 'Accepter tout' : 'Accept all'}
          </button>
        </div>
      </div>
    </aside>
  );
}
