import { useState } from 'react'
import { getPreferredLegalLocale, rememberLegalLocale, type LegalLocale } from './legalLocale'

const contactEmail = 'contact@universitymatch.eu'

export default function Terms() {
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
          <h1 className="mt-4 text-4xl font-black text-[#071c2f]">{isFr ? 'Conditions d’utilisation' : 'Terms of Use'}</h1>
          <p className="mt-2 text-sm text-slate-500">{isFr ? 'Dernière mise à jour : septembre 2026' : 'Last updated: September 2026'}</p>
          <div className="mx-auto mt-4 h-px w-20 bg-[#c89b3c]" />
        </header>

        <article className="rounded-3xl border border-[#c89b3c]/25 bg-white p-8 shadow-[0_20px_50px_rgba(7,28,47,0.08)] sm:p-10">
          <p className="text-slate-600">
            {isFr
              ? 'University Match est un produit exploité par Digital Academy Intelligence. Dans les présentes Conditions d’utilisation, « nous », « notre » et « nos » désignent Digital Academy Intelligence lorsqu’elle exploite University Match. En accédant à University Match ou en l’utilisant, vous acceptez les présentes Conditions d’utilisation.'
              : 'University Match is a product operated by Digital Academy Intelligence. In these Terms of Use, “we”, “us”, and “our” refer to Digital Academy Intelligence when operating University Match. By accessing or using University Match, you agree to these Terms of Use.'}
          </p>
          <div className="mt-8 space-y-7 text-sm leading-7 text-slate-700">
            <section><h2 className="text-xl font-bold text-[#071c2f]">1. {isFr ? 'Notre service' : 'Our service'}</h2><p>{isFr ? 'Digital Academy Intelligence propose University Match comme service personnalisé de découverte et de mise en correspondance universitaire, conçu pour aider les utilisateurs à identifier des universités et des programmes susceptibles de correspondre à leur profil académique, leurs centres d’intérêt, leurs préférences et leur situation.' : 'Digital Academy Intelligence provides University Match as a personalised university discovery and matching service designed to help users identify universities and programmes that may correspond to their academic profile, interests, preferences, and circumstances.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">2. {isFr ? 'Recommandations assistées par IA et automatisées' : 'AI-assisted and automated recommendations'}</h2><p>{isFr ? 'University Match utilise des analyses automatisées et peut utiliser l’intelligence artificielle, des algorithmes et des technologies connexes afin d’analyser les informations fournies par les utilisateurs et de générer des recommandations universitaires, des scores de correspondance, des explications et des conseils associés. Les utilisateurs doivent comprendre que ces résultats peuvent être générés ou assistés par des systèmes automatisés.' : 'University Match uses automated analysis and may use artificial intelligence, algorithms, and related technologies to analyse information supplied by users and generate university recommendations, match scores, explanations, and related guidance. Users should understand that these outputs may be generated or assisted by automated systems.'}</p><p className="mt-2">{isFr ? 'University Match est un service de recherche et d’aide à la décision. Digital Academy Intelligence ne prend pas de décision d’admission au nom des universités et University Match ne remplace pas un conseil professionnel académique, juridique, financier ou en matière d’immigration.' : 'University Match is a research and decision-support service. Digital Academy Intelligence does not make admission decisions on behalf of universities, and University Match does not replace professional academic, immigration, legal, or financial advice.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">3. {isFr ? 'Les recommandations sont fournies à titre indicatif' : 'Recommendations are guidance'}</h2><p>{isFr ? 'Une correspondance, un score, un classement ou une recommandation ne garantit ni admission, ni acceptation, ni bourse, ni financement, ni logement, ni visa étudiant, ni emploi, ni diplôme, ni aucun autre résultat. Les critères universitaires, frais, programmes, échéances, possibilités de bourse et exigences de visa peuvent changer. Vérifiez les informations importantes directement auprès de l’université concernée ou de l’autorité compétente avant de prendre une décision relative à une candidature, un financement, des études ou l’immigration.' : 'A match, score, ranking, or recommendation does not guarantee admission, acceptance, scholarships, funding, accommodation, a student visa, employment, graduation, or any other outcome. University requirements, fees, programmes, deadlines, scholarship opportunities, and visa requirements can change. Verify material information directly with the relevant university or competent authority before making application, financial, educational, or immigration decisions.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">4. {isFr ? 'Limites des informations automatisées' : 'Limitations of automated information'}</h2><p>{isFr ? 'Les systèmes automatisés peuvent commettre des erreurs et s’appuyer sur des informations incomplètes, indisponibles ou obsolètes. University Match ne prétend pas que son catalogue contient toutes les universités ou tous les programmes. Les scores de correspondance décrivent l’évaluation, par le service, de l’adéquation du profil à partir des informations disponibles et ne doivent pas être interprétés comme une probabilité d’admission.' : 'Automated systems can make errors and may rely on incomplete, unavailable, or outdated information. University Match does not claim that its catalogue contains every university or programme. Match scores describe the service’s assessment of profile fit using available information and should not be interpreted as an admission probability.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">5. {isFr ? 'Informations que vous fournissez' : 'Information you provide'}</h2><p>{isFr ? 'Vous acceptez de fournir des informations raisonnablement exactes et à jour. La pertinence et la qualité des recommandations peuvent dépendre de l’exactitude et de l’exhaustivité des informations que vous transmettez.' : 'You agree to provide reasonably accurate and up-to-date information. The relevance and quality of recommendations may depend on the accuracy and completeness of the information you submit.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">6. {isFr ? 'Paiements' : 'Payments'}</h2><p>{isFr ? 'Lorsqu’une fonctionnalité payante est proposée, le prix applicable et les conditions de paiement sont affichés avant l’achat. Les paiements peuvent être traités par Stripe ou un autre prestataire de paiement autorisé. L’accès premium n’est fourni qu’après vérification sécurisée du paiement.' : 'Where a paid feature is offered, the applicable price and payment conditions will be shown before purchase. Payments may be processed by Stripe or another authorised payment provider. Premium access is provided only after payment has been securely verified.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">7. {isFr ? 'Utilisation acceptable' : 'Acceptable use'}</h2><p>{isFr ? 'Vous ne devez pas utiliser la plateforme de manière illégale, perturber son fonctionnement ou sa sécurité, tenter d’obtenir un accès non autorisé, ni copier, extraire, reproduire ou exploiter commercialement la plateforme ou son contenu sans autorisation lorsque la loi ou les présentes Conditions l’interdisent.' : 'You must not use the platform unlawfully, interfere with its operation or security, attempt unauthorised access, or copy, scrape, reproduce, or commercially exploit the platform or its content without permission where prohibited by law or these Terms.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">8. {isFr ? 'Propriété intellectuelle' : 'Intellectual property'}</h2><p>{isFr ? 'La marque University Match, le logiciel, la conception, les rapports originaux et les autres contenus originaux de la plateforme exploités ou détenus par Digital Academy Intelligence sont protégés par les lois applicables en matière de propriété intellectuelle. Les présentes Conditions ne transfèrent aucun droit de propriété intellectuelle aux utilisateurs.' : 'University Match branding, software, design, original reports, and other original platform content operated or owned by Digital Academy Intelligence are protected by applicable intellectual property laws. These Terms do not transfer ownership of that intellectual property to users.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">9. {isFr ? 'Disponibilité du service' : 'Service availability'}</h2><p>{isFr ? 'Nous visons à fournir un service fiable, mais nous ne garantissons pas une disponibilité ininterrompue ou sans erreur. Les fonctionnalités, les données du catalogue et les méthodes de recommandation peuvent être mises à jour, suspendues ou arrêtées lorsque cela est raisonnablement nécessaire.' : 'We aim to provide a reliable service but do not guarantee uninterrupted or error-free availability. Features, catalogue data, and recommendation methods may be updated, suspended, or discontinued where reasonably necessary.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">10. {isFr ? 'Modifications des présentes Conditions' : 'Changes to these Terms'}</h2><p>{isFr ? 'Nous pouvons mettre à jour les présentes Conditions lorsque notre service, notre technologie ou nos obligations légales évoluent. La version la plus récente sera publiée sur le site avec sa date de mise à jour.' : 'We may update these Terms when our service, technology, or legal obligations change. The latest version will be published on the website with its update date.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">11. Contact</h2><p>{isFr ? 'Pour toute question concernant les présentes Conditions ou University Match en tant que produit de Digital Academy Intelligence, écrivez à ' : 'Questions about these Terms or about University Match as a Digital Academy Intelligence product can be sent to '}<a className="font-semibold text-[#071c2f] underline decoration-[#c89b3c] underline-offset-4" href={`mailto:${contactEmail}`}>{contactEmail}</a>.</p></section>
          </div>
        </article>
      </div>
    </main>
  )
}
