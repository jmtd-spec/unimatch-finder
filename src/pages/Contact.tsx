import { useState } from 'react'
import { getPreferredLegalLocale, rememberLegalLocale, type LegalLocale } from './legalLocale'

const contactEmail = 'contact@universitymatch.eu'
const supportEmail = 'support@universitymatch.eu'

export default function Contact() {
  const [locale, setLocale] = useState<LegalLocale>(getPreferredLegalLocale)
  const isFr = locale === 'fr'

  const changeLocale = (nextLocale: LegalLocale) => {
    rememberLegalLocale(nextLocale)
    setLocale(nextLocale)
  }

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-8 text-slate-800 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <a href="/" className="inline-flex items-center rounded-full border border-[#c89b3c]/35 bg-white px-4 py-2 text-sm font-bold text-[#071c2f] shadow-sm transition hover:-translate-y-0.5 hover:border-[#c89b3c]/70 hover:shadow-md">
            ← {isFr ? 'Retour à l’accueil' : 'Back to home'}
          </a>
          <div className="flex items-center gap-1 rounded-full border border-[#c89b3c]/30 bg-white p-1 shadow-sm" aria-label={isFr ? 'Choisir la langue' : 'Choose language'}>
            <button type="button" onClick={() => changeLocale('en')} className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${locale === 'en' ? 'bg-[#071c2f] text-white' : 'text-slate-500 hover:text-[#071c2f]'}`}>EN</button>
            <button type="button" onClick={() => changeLocale('fr')} className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${locale === 'fr' ? 'bg-[#071c2f] text-white' : 'text-slate-500 hover:text-[#071c2f]'}`}>FR</button>
          </div>
        </div>

        <header className="mb-8 text-center">
          <img src="/university-match-logo.png" alt="University Match" className="mx-auto h-24 w-24 object-contain" />
          <h1 className="mt-4 text-4xl font-black text-[#071c2f]">Contact</h1>
          <div className="mx-auto mt-4 h-px w-20 bg-slate-300" />
        </header>

        <section className="rounded-3xl border border-[#c89b3c]/25 bg-white p-8 text-center shadow-[0_20px_50px_rgba(7,28,47,0.08)] sm:p-10">
          <p className="text-xl font-bold text-[#071c2f]">{isFr ? 'Digimatch est là pour vous aider.' : 'Digimatch is here to help.'}</p>
          <p className="mx-auto mt-3 max-w-xl leading-7 text-slate-600">
            {isFr
              ? 'Pour toute demande générale, contactez-nous directement. Pour toute question relative à votre rapport University Match, votre compte ou nos services, veuillez utiliser notre adresse d’assistance.'
              : 'For general inquiries, contact us directly. For questions about your University Match report, your account, or our service, please use our support address.'}
          </p>

          <div className="mx-auto mt-8 grid max-w-2xl gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5">
              <div className="text-xs font-bold uppercase tracking-[0.18em] text-[#a9781e]">{isFr ? 'Contact général' : 'General contact'}</div>
              <a href={`mailto:${contactEmail}`} className="mt-2 inline-block text-base font-semibold text-[#071c2f] underline decoration-[#c89b3c] underline-offset-4">
                {contactEmail}
              </a>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5">
              <div className="text-xs font-bold uppercase tracking-[0.18em] text-[#a9781e]">{isFr ? 'Assistance' : 'Support'}</div>
              <a href={`mailto:${supportEmail}`} className="mt-2 inline-block text-base font-semibold text-[#071c2f] underline decoration-[#c89b3c] underline-offset-4">
                {supportEmail}
              </a>
            </div>
          </div>

          <p className="mt-6 text-sm text-slate-500">{isFr ? 'Nous nous efforçons de vous répondre sous 24 à 48 heures ouvrées.' : 'We aim to respond within 1–2 business days.'}</p>
        </section>
      </div>
    </main>
  )
}
