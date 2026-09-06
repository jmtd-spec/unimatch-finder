import { useState } from 'react'
import { getPreferredLegalLocale, rememberLegalLocale, type LegalLocale } from './legalLocale'

const supportEmail = 'support@universitymatch.eu'

export default function AITransparency() {
  const [locale, setLocale] = useState<LegalLocale>(getPreferredLegalLocale)
  const isFr = locale === 'fr'

  const changeLocale = (nextLocale: LegalLocale) => {
    rememberLegalLocale(nextLocale)
    setLocale(nextLocale)
  }

  return (
    <main className="min-h-screen bg-[#f6f3ea] px-6 py-8 text-slate-800 sm:py-12">
      <div className="mx-auto max-w-4xl">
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
          <h1 className="mt-4 text-4xl font-black text-[#071c2f]">{isFr ? 'Transparence sur l’IA' : 'AI Transparency'}</h1>
          <p className="mt-2 text-sm text-slate-500">{isFr ? 'Dernière mise à jour : septembre 2026' : 'Last updated: September 2026'}</p>
          <div className="mx-auto mt-4 h-px w-20 bg-[#c89b3c]" />
        </header>

        <article className="rounded-3xl border border-[#c89b3c]/25 bg-white p-8 shadow-[0_20px_50px_rgba(7,28,47,0.08)] sm:p-10">
          <p className="text-lg leading-8 text-slate-600">
            {isFr
              ? 'University Match est un produit exploité par Digital Academy Intelligence. Le service utilise des analyses automatisées et peut utiliser l’intelligence artificielle pour faciliter la découverte personnalisée d’universités. Nous souhaitons que les utilisateurs comprennent clairement comment cette technologie contribue à University Match.'
              : 'University Match is a product operated by Digital Academy Intelligence. The service uses automated analysis and may use artificial intelligence to support personalised university discovery. We want users to understand clearly how this technology contributes to University Match.'}
          </p>
          <div className="mt-8 space-y-7 text-sm leading-7 text-slate-700">
            <section><h2 className="text-xl font-bold text-[#071c2f]">1. {isFr ? 'Ce que fait la technologie' : 'What the technology does'}</h2><p>{isFr ? 'Le service analyse les informations que vous fournissez, telles que votre parcours académique, vos diplômes ou notes, le niveau d’études visé, vos domaines d’études et d’autres préférences, puis compare les éléments pertinents de ce profil avec les informations de notre catalogue d’universités et de programmes.' : 'The service analyses information you provide, such as academic background, qualifications or grades, target degree level, fields of study, and other preferences, and compares relevant aspects of that profile with information in our university and programme catalogue.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">2. {isFr ? 'Ce que vous pouvez recevoir' : 'What you may receive'}</h2><p>{isFr ? 'Les systèmes automatisés peuvent contribuer aux recommandations universitaires, aux scores de correspondance, à l’ordre des résultats, aux explications et aux conseils personnalisés. Ces résultats sont conçus pour vous aider dans vos recherches ; ils ne constituent pas des décisions prises par une université.' : 'Automated systems may contribute to university recommendations, match scores, ordering of results, explanations, and personalised guidance. These outputs are designed to help you research options; they are not decisions made by a university.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">3. {isFr ? 'Ce que la technologie ne fait pas' : 'What the technology does not do'}</h2><p>{isFr ? 'Digital Academy Intelligence n’utilise pas University Match pour admettre ou refuser des candidats, ni pour décider de bourses, visas, financements, logements, emplois ou inscriptions. Les universités et les autorités compétentes restent responsables de leurs propres décisions et exigences officielles.' : 'Digital Academy Intelligence does not use University Match to admit or reject applicants or to decide scholarships, visas, funding, accommodation, employment, or enrolment. Universities and competent authorities remain responsible for their own decisions and official requirements.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">4. {isFr ? 'Limites' : 'Limitations'}</h2><p>{isFr ? 'Les résultats automatisés et assistés par IA peuvent être incomplets ou inexacts, et les informations universitaires peuvent évoluer. Les scores de correspondance indiquent l’adéquation du profil selon les informations disponibles pour University Match ; ils ne représentent pas une probabilité d’admission. Vérifiez toujours les exigences importantes, les frais, les échéances, les détails des programmes et les liens officiels auprès de l’établissement ou de l’autorité concernée.' : 'Automated and AI-assisted outputs can be incomplete or incorrect, and university information can change. Match scores indicate profile fit using information available to University Match; they are not admission probabilities. Always verify important requirements, fees, deadlines, programme details, and official links with the relevant institution or authority.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">5. {isFr ? 'Questions et corrections' : 'Questions and corrections'}</h2><p>{isFr ? 'Si vous pensez qu’une information utilisée pour vos recommandations est inexacte, ou si vous avez des questions sur la manière dont le traitement automatisé contribue à vos résultats, contactez Digital Academy Intelligence à ' : 'If you believe information used for your recommendations is inaccurate, or you have questions about how automated processing contributes to your results, contact Digital Academy Intelligence at '}<a className="font-semibold text-[#071c2f] underline decoration-[#c89b3c] underline-offset-4" href={`mailto:${supportEmail}`}>{supportEmail}</a>.</p></section>
          </div>
        </article>
      </div>
    </main>
  )
}
