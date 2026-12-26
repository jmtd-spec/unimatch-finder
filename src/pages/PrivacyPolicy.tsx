import { useState } from 'react'
import { getPreferredLegalLocale, rememberLegalLocale, type LegalLocale } from './legalLocale'

const contactEmail = 'contact@universitymatch.eu'

export default function PrivacyPolicy() {
  const [locale, setLocale] = useState<LegalLocale>(getPreferredLegalLocale)
  const isFr = locale === 'fr'

  const changeLocale = (nextLocale: LegalLocale) => {
    rememberLegalLocale(nextLocale)
    setLocale(nextLocale)
  }

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-8 text-slate-800 sm:py-12">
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
          <h1 className="mt-4 text-4xl font-black text-[#071c2f]">{isFr ? 'Politique de confidentialité' : 'Privacy Policy'}</h1>
                   <p className="mt-2 text-sm text-slate-500">{isFr ? 'Dernière mise à jour : 26 décembre 2026' : 'Last updated: December 26, 2026'}</p>
          <div className="mx-auto mt-4 h-px w-20 bg-slate-300" />
        </header>

        <article className="rounded-3xl border border-[#c89b3c]/25 bg-white p-8 shadow-[0_20px_50px_rgba(7,28,47,0.08)] sm:p-10">
          <p className="text-slate-600">
            {isFr
              ? 'University Match est un produit exploité par Digimatch. Dans la présente Politique de confidentialité, « nous », « notre » et « nos » désignent Digimatch dans le cadre de l’exploitation de University Match.'
              : 'University Match is a product operated by Digimatch. In this Privacy Policy, “we”, “us”, and “our” refer to Digimatch when operating University Match.'}
          </p>

          <div className="mt-8 space-y-7 text-sm leading-7 text-slate-700">
            <section><h2 className="text-xl font-bold text-[#071c2f]">1. {isFr ? 'Informations que nous collectons' : 'Information we collect'}</h2><p>{isFr ? 'Lorsque vous utilisez University Match, nous pouvons collecter les informations que vous fournissez, notamment votre nom, votre adresse e-mail, votre pays de résidence, votre parcours académique, vos notes ou diplômes, votre domaine d’études préféré, vos préférences de destination, votre budget et d’autres informations nécessaires à la fourniture de recommandations universitaires personnalisées. Nous pouvons également collecter des informations de base sur l’appareil, le navigateur, la sécurité et l’utilisation du site lorsque la loi applicable le permet.' : 'When you use University Match, we may collect information you provide, including your name, email address, country of residence, academic background, grades or qualifications, preferred field of study, study destination preferences, budget, and other information needed to provide personalised university recommendations. We may also collect basic device, browser, security, and website usage information where permitted by applicable law.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">2. {isFr ? 'Comment nous utilisons les informations' : 'How we use information'}</h2><p>{isFr ? 'Digimatch utilise les informations afin d’exploiter et de personnaliser University Match, de générer des recommandations, de maintenir et d’améliorer la plateforme, de répondre aux demandes d’assistance, de traiter ou faciliter les achats, de protéger le service contre les abus et de respecter les obligations légales applicables.' : 'Digimatch uses information to operate and personalise University Match, generate recommendations, maintain and improve the platform, respond to support requests, process or support purchases, protect the service from misuse, and comply with applicable legal obligations.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">3. {isFr ? 'Recommandations assistées par IA et traitement automatisé' : 'AI-assisted recommendations and automated processing'}</h2><p>{isFr ? 'University Match utilise des analyses automatisées et peut utiliser l’intelligence artificielle afin de comparer les informations de votre profil avec celles de notre catalogue d’universités et de programmes. Ce traitement contribue à générer des correspondances personnalisées, des scores, des explications et des conseils associés. Ces résultats sont fournis à titre indicatif et ne prennent pas de décisions d’admission, de bourse, de visa, de financement, d’emploi ou d’autres décisions au nom d’une université ou d’une autorité publique.' : 'University Match uses automated analysis and may use artificial intelligence to compare information from your profile with information in our university and programme catalogue. This processing helps generate personalised matches, scores, explanations, and related guidance. These outputs are advisory and do not make admission, scholarship, visa, funding, employment, or other decisions on behalf of a university or public authority.'}</p><p className="mt-2">{isFr ? 'Les systèmes automatisés peuvent produire des résultats incomplets ou inexacts. Les informations importantes doivent être vérifiées auprès de l’université concernée ou de l’autorité compétente avant d’agir sur la base d’une recommandation. Vous pouvez nous contacter si vous pensez que les informations utilisées pour vos recommandations sont inexactes ou si vous avez des questions sur le traitement automatisé utilisé par le service.' : 'Automated systems can be incomplete or incorrect. Material information should be verified with the relevant university or competent authority before you act on a recommendation. You may contact us if you believe information used for your recommendations is inaccurate or if you have questions about the automated processing used by the service.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">4. {isFr ? 'Bases juridiques et vos choix' : 'Legal bases and your choices'}</h2><p>{isFr ? 'Lorsque le RGPD ou une législation similaire s’applique, nous traitons les données personnelles uniquement lorsqu’une base juridique appropriée existe. Celle-ci peut notamment être l’exécution du service que vous demandez, nos intérêts légitimes liés à l’exploitation et à la sécurisation du service, le respect d’obligations légales ou votre consentement lorsque celui-ci est requis. Lorsque le traitement repose sur votre consentement, vous pouvez le retirer à tout moment sans remettre en cause la licéité du traitement effectué auparavant.' : 'Where the GDPR or similar law applies, we process personal information only where we have an appropriate legal basis, which may include performing the service you request, our legitimate interests in operating and securing the service, compliance with legal obligations, or your consent where consent is required. Where processing is based on consent, you may withdraw it at any time without affecting earlier lawful processing.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">5. {isFr ? 'Services tiers' : 'Third-party services'}</h2><p>{isFr ? 'Nous pouvons recourir à des prestataires de confiance pour l’hébergement, les bases de données, l’analyse, l’e-mail, l’assistance, l’authentification et le traitement des paiements. Cela peut notamment inclure Supabase et Stripe. Ces prestataires peuvent traiter des informations dans la mesure nécessaire à la fourniture de leurs services et sont soumis à leurs obligations contractuelles et de confidentialité applicables.' : 'We may use trusted providers for hosting, database services, analytics, email, support, authentication, and payment processing. This may include Supabase and Stripe. Providers may process information as necessary to deliver their services and are subject to their applicable privacy and contractual obligations.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">6. {isFr ? 'Sécurité, transferts et conservation des données' : 'Data security, transfers, and retention'}</h2><p>{isFr ? 'Nous mettons en œuvre des mesures techniques et organisationnelles raisonnables pour protéger les données personnelles. Aucun service en ligne ne peut garantir une sécurité absolue. Lorsque des données sont transférées à l’international, nous utilisons les garanties applicables lorsque cela est requis. Nous conservons les données personnelles uniquement pendant la durée raisonnablement nécessaire aux finalités pour lesquelles elles ont été collectées, y compris pour répondre aux obligations légales, comptables, de sécurité et de résolution des litiges.' : 'We use reasonable technical and organisational measures to protect personal information. No online service can guarantee absolute security. Where information is transferred internationally, we use applicable safeguards where required. We retain personal information only for as long as reasonably necessary for the purposes for which it was collected, including legal, accounting, security, and dispute-resolution requirements.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">7. {isFr ? 'Vos droits en matière de protection des données' : 'Your privacy rights'}</h2><p className="mt-2">{isFr ? "Conformément au RGPD et aux lois applicables sur la protection des données, vous disposez des droits suivants concernant vos données personnelles : (1) droit d'accès (obtenir une copie de vos données) ; (2) droit de rectification (corriger des données inexactes ou incomplètes) ; (3) droit à l'effacement (« droit à l'oubli ») ; (4) droit à la limitation du traitement ; (5) droit à la portabilité des données ; (6) droit d'opposition au traitement ; (7) droit de retirer votre consentement à tout moment ; et (8) droit d'introduire une réclamation auprès d'une autorité de contrôle compétente (telle que la CNIL ou la Data Protection Commission)."
                  : 'Under the GDPR and applicable data protection laws, you have the following rights regarding your personal data: (1) right of access (request a copy of your data); (2) right to rectification (correct inaccurate or incomplete data); (3) right to erasure ("right to be forgotten"); (4) right to restriction of processing; (5) right to data portability; (6) right to object to processing; (7) right to withdraw consent at any time; and (8) right to lodge a complaint with a supervisory authority (such as the Data Protection Commission or your local EU data protection authority).'}
              </p>
              <p className="mt-2">
                {isFr
                  ? `Pour exercer l'un de ces droits, envoyez votre demande à ${contactEmail}. Nous répondrons dans un délai d'un mois.`
                  : `To exercise any of these rights, email your request to ${contactEmail}. We will respond within one month.`}
              </p>
            </section>


            <section><h2 className="text-xl font-bold text-[#071c2f]">8. Cookies</h2><p>{isFr ? 'Le site peut utiliser des cookies ou technologies similaires pour les fonctionnalités essentielles et, lorsqu’ils sont activés, pour l’analyse ou l’amélioration du service. Lorsque cela est requis, votre consentement sera demandé avant l’utilisation de cookies non essentiels.' : 'The website may use cookies or similar technologies for essential functionality and, where enabled, analytics or service improvement. Where required, consent will be requested before non-essential cookies are used.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">9. {isFr ? 'Modifications de la présente politique' : 'Changes to this policy'}</h2><p>{isFr ? 'Nous pouvons mettre à jour la présente Politique de confidentialité lorsque University Match, notre technologie ou les exigences légales évoluent. La version la plus récente sera publiée sur ce site avec sa date de mise à jour.' : 'We may update this Privacy Policy as University Match, our technology, or legal requirements change. The latest version will be published on this website with its update date.'}</p></section>

            <section><h2 className="text-xl font-bold text-[#071c2f]">10. Contact</h2><p>{isFr ? 'Pour toute question ou demande relative à la confidentialité concernant University Match, contactez Digimatch à ' : 'For privacy questions or requests concerning University Match, contact Digimatch at '}<a className="font-semibold text-[#071c2f] underline decoration-[#c89b3c] underline-offset-4" href={`mailto:${contactEmail}`}>{contactEmail}</a>.</p></section>
          </div>
        </article>
      </div>
    </main>
  )
}
