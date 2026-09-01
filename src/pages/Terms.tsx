const supportEmail = 'studygo.europe@gmail.com'

export default function Terms() {
  return (
    <main className="min-h-screen bg-[#f6f3ea] px-6 py-12 text-slate-800">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 text-center">
          <img src="/university-match-logo.png" alt="University Match" className="mx-auto h-24 w-24 object-contain" />
          <h1 className="mt-4 text-4xl font-black text-[#071c2f]">Terms of Use</h1>
          <p className="mt-2 text-sm text-slate-500">Last updated: September 2026</p>
          <div className="mx-auto mt-4 h-px w-20 bg-[#c89b3c]" />
        </header>

        <article className="rounded-3xl border border-[#c89b3c]/25 bg-white p-8 shadow-[0_20px_50px_rgba(7,28,47,0.08)] sm:p-10">
          <p className="text-slate-600">University Match is a product operated by Digital Academy Intelligence. In these Terms of Use, “we”, “us”, and “our” refer to Digital Academy Intelligence when operating University Match. By accessing or using University Match, you agree to these Terms of Use.</p>
          <div className="mt-8 space-y-7 text-sm leading-7 text-slate-700">
            <section><h2 className="text-xl font-bold text-[#071c2f]">1. Our service</h2><p>Digital Academy Intelligence provides University Match as a personalised university discovery and matching service designed to help users identify universities and programmes that may correspond to their academic profile, interests, preferences, and circumstances.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">2. AI-assisted and automated recommendations</h2><p>University Match uses automated analysis and may use artificial intelligence, algorithms, and related technologies to analyse information supplied by users and generate university recommendations, match scores, explanations, and related guidance. Users should understand that these outputs may be generated or assisted by automated systems.</p><p className="mt-2">University Match is a research and decision-support service. Digital Academy Intelligence does not make admission decisions on behalf of universities, and University Match does not replace professional academic, immigration, legal, or financial advice.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">3. Recommendations are guidance</h2><p>A match, score, ranking, or recommendation does not guarantee admission, acceptance, scholarships, funding, accommodation, a student visa, employment, graduation, or any other outcome. University requirements, fees, programmes, deadlines, scholarship opportunities, and visa requirements can change. Verify material information directly with the relevant university or competent authority before making application, financial, educational, or immigration decisions.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">4. Limitations of automated information</h2><p>Automated systems can make errors and may rely on incomplete, unavailable, or outdated information. University Match does not claim that its catalogue contains every university or programme. Match scores describe the service’s assessment of profile fit using available information and should not be interpreted as an admission probability.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">5. Information you provide</h2><p>You agree to provide reasonably accurate and up-to-date information. The relevance and quality of recommendations may depend on the accuracy and completeness of the information you submit.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">6. Payments</h2><p>Where a paid feature is offered, the applicable price and payment conditions will be shown before purchase. Payments may be processed by Stripe or another authorised payment provider. Premium access is provided only after payment has been securely verified.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">7. Acceptable use</h2><p>You must not use the platform unlawfully, interfere with its operation or security, attempt unauthorised access, or copy, scrape, reproduce, or commercially exploit the platform or its content without permission where prohibited by law or these Terms.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">8. Intellectual property</h2><p>University Match branding, software, design, original reports, and other original platform content operated or owned by Digital Academy Intelligence are protected by applicable intellectual property laws. These Terms do not transfer ownership of that intellectual property to users.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">9. Service availability</h2><p>We aim to provide a reliable service but do not guarantee uninterrupted or error-free availability. Features, catalogue data, and recommendation methods may be updated, suspended, or discontinued where reasonably necessary.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">10. Changes to these Terms</h2><p>We may update these Terms when our service, technology, or legal obligations change. The latest version will be published on the website with its update date.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">11. Contact</h2><p>Questions about these Terms or about University Match as a Digital Academy Intelligence product can be sent to <a className="font-semibold text-[#071c2f] underline decoration-[#c89b3c] underline-offset-4" href={`mailto:${supportEmail}`}>{supportEmail}</a>.</p></section>
          </div>
        </article>
      </div>
    </main>
  )
}
