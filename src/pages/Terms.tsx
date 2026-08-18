const supportEmail = 'studygo.europe@gmail.com'

export default function Terms() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16 text-slate-800">
      <article className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-black text-[#071c2f]">Terms of Use</h1>
        <p className="mt-2 text-sm text-slate-500">Last updated: August 2026</p>
        <p className="mt-4 text-slate-600">
          By accessing or using 20 Best University Matches, you agree to these Terms of Use.
        </p>

        <div className="mt-8 space-y-6 text-sm leading-7 text-slate-700">
          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">1. Our service</h2>
            <p>
              20 Best University Matches provides a personalised university discovery and matching service designed to help students identify universities and programmes that may be suitable for their academic profile, interests, preferences, and circumstances.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">2. Recommendations are guidance</h2>
            <p>
              A match or recommendation does not guarantee admission, acceptance, scholarships, funding, accommodation, a student visa, employment, graduation, or any other particular outcome.
            </p>
            <p className="mt-2">
              University requirements, fees, programmes, deadlines, scholarship opportunities, and visa requirements can change. You should verify important information directly with the relevant university or official authority before making application, financial, educational, or immigration decisions.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">3. Information you provide</h2>
            <p>
              You agree to provide reasonably accurate and up-to-date information. The quality of recommendations may depend on the accuracy and completeness of the information you submit.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">4. Payments</h2>
            <p>
              Where a paid feature is offered, the applicable price and payment conditions will be shown before purchase. Payments may be processed by Stripe or another authorised payment provider. Premium access must only be granted after payment has been securely verified.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">5. Acceptable use</h2>
            <p>
              You must not use the platform unlawfully, interfere with its operation or security, attempt unauthorised access, or copy, scrape, reproduce, or commercially exploit the platform or its content without permission where prohibited.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">6. Service availability</h2>
            <p>
              We aim to provide a reliable service but do not guarantee uninterrupted or error-free availability. Features may be updated, suspended, or discontinued where reasonably necessary.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">7. Contact</h2>
            <p>
              Questions about these Terms can be sent to{' '}
              <a className="font-semibold text-[#071c2f] underline" href={`mailto:${supportEmail}`}>
                {supportEmail}
              </a>.
            </p>
          </section>
        </div>
      </article>
    </main>
  )
}
