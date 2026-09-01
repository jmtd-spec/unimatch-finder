const supportEmail = 'studygo.europe@gmail.com'

export default function PrivacyPolicy() {
  return (
    <main className="min-h-screen bg-[#f6f3ea] px-6 py-12 text-slate-800">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 text-center">
          <img src="/university-match-logo.png" alt="University Match" className="mx-auto h-24 w-24 object-contain" />
          <h1 className="mt-4 text-4xl font-black text-[#071c2f]">Privacy Policy</h1>
          <p className="mt-2 text-sm text-slate-500">Last updated: September 2026</p>
          <div className="mx-auto mt-4 h-px w-20 bg-[#c89b3c]" />
        </header>

        <article className="rounded-3xl border border-[#c89b3c]/25 bg-white p-8 shadow-[0_20px_50px_rgba(7,28,47,0.08)] sm:p-10">
          <p className="text-slate-600">University Match is a product operated by Digital Academy Intelligence. In this Privacy Policy, “we”, “us”, and “our” refer to Digital Academy Intelligence when operating University Match.</p>

          <div className="mt-8 space-y-7 text-sm leading-7 text-slate-700">
            <section><h2 className="text-xl font-bold text-[#071c2f]">1. Information we collect</h2><p>When you use University Match, we may collect information you provide, including your name, email address, country of residence, academic background, grades or qualifications, preferred field of study, study destination preferences, budget, and other information needed to provide personalised university recommendations. We may also collect basic device, browser, security, and website usage information where permitted by applicable law.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">2. How we use information</h2><p>Digital Academy Intelligence uses information to operate and personalise University Match, generate recommendations, maintain and improve the platform, respond to support requests, process or support purchases, protect the service from misuse, and comply with applicable legal obligations.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">3. AI-assisted recommendations and automated processing</h2><p>University Match uses automated analysis and may use artificial intelligence to compare information from your profile with information in our university and programme catalogue. This processing helps generate personalised matches, scores, explanations, and related guidance. These outputs are advisory and do not make admission, scholarship, visa, funding, employment, or other decisions on behalf of a university or public authority.</p><p className="mt-2">Automated systems can be incomplete or incorrect. Material information should be verified with the relevant university or competent authority before you act on a recommendation. You may contact us if you believe information used for your recommendations is inaccurate or if you have questions about the automated processing used by the service.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">4. Legal bases and your choices</h2><p>Where the GDPR or similar law applies, we process personal information only where we have an appropriate legal basis, which may include performing the service you request, our legitimate interests in operating and securing the service, compliance with legal obligations, or your consent where consent is required. Where processing is based on consent, you may withdraw it at any time without affecting earlier lawful processing.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">5. Third-party services</h2><p>We may use trusted providers for hosting, database services, analytics, email, support, authentication, and payment processing. This may include Supabase and Stripe. Providers may process information as necessary to deliver their services and are subject to their applicable privacy and contractual obligations.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">6. Data security, transfers, and retention</h2><p>We use reasonable technical and organisational measures to protect personal information. No online service can guarantee absolute security. Where information is transferred internationally, we use applicable safeguards where required. We retain personal information only for as long as reasonably necessary for the purposes for which it was collected, including legal, accounting, security, and dispute-resolution requirements.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">7. Your privacy rights</h2><p>Depending on your location and applicable law, you may have rights to request access, correction, deletion, restriction, objection, portability, or a copy of your personal information, and to withdraw consent where processing is based on consent. You may also have the right to lodge a complaint with the competent data protection authority.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">8. Cookies</h2><p>The website may use cookies or similar technologies for essential functionality and, where enabled, analytics or service improvement. Where required, consent will be requested before non-essential cookies are used.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">9. Changes to this policy</h2><p>We may update this Privacy Policy as University Match, our technology, or legal requirements change. The latest version will be published on this website with its update date.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">10. Contact</h2><p>For privacy questions or requests concerning University Match, contact Digital Academy Intelligence at <a className="font-semibold text-[#071c2f] underline decoration-[#c89b3c] underline-offset-4" href={`mailto:${supportEmail}`}>{supportEmail}</a>.</p></section>
          </div>
        </article>
      </div>
    </main>
  )
}
