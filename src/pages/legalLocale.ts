export type LegalLocale = 'en' | 'fr'

const STORAGE_KEY = 'university-match-locale'

export const getPreferredLegalLocale = (): LegalLocale => {
  if (typeof window === 'undefined') return 'en'

  const stored = window.sessionStorage.getItem(STORAGE_KEY)
  if (stored === 'fr' || stored === 'en') return stored

  return window.navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en'
}

export const rememberLegalLocale = (locale: LegalLocale) => {
  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem(STORAGE_KEY, locale)
  }
}

// The legal/support modules are imported when the app starts. This lightweight
// listener keeps the selected language available when the user opens a legal
// page, without changing the existing matching-form state or payment flow.
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target
      if (!(target instanceof Element)) return

      const languageButton = target.closest('button[aria-label]')
      const label = languageButton?.getAttribute('aria-label')

      if (label === 'Français') rememberLegalLocale('fr')
      if (label === 'English') rememberLegalLocale('en')
    },
    true,
  )
}
