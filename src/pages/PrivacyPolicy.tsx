const supportEmail = 'studygo.europe@gmail.com'

export default function PrivacyPolicy() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16 text-slate-800">
      <article className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-black text-[#071c2f]">Privacy Policy</h1>
        <p className="mt-2 text-sm text-slate-500">Last updated: August 2026</p>
        <p className="mt-4 text-slate-600">
          20 Best University Matches ("we", "us", or "our") respects your privacy and is committed to protecting your personal information.
        </p>

        <div className="mt-8 space-y-6 text-sm leading-7 text-slate-700">
          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">1. Information we collect</h2>
            <p>
              When you use the university matching service, we may collect information you provide such as your name, email address, country of residence, academic background, grades or qualifications, preferred field of study, study destination preferences, budget, and other information needed to provide personalised recommendations.
            </p>
            <p className="mt-2">
              We may also collect basic technical information such as device and browser information and website usage data where permitted by applicable law.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">2. How we use information</h2>
            <p>
              We use information to generate personalised university matches, operate and improve the platform, respond to support requests, process or support purchases, protect the service from misuse, and comply with applicable legal requirements.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">3. University recommendations</h2>
            <p>
              Recommendations are based on the information you provide and are intended as guidance. They do not guarantee university admission, scholarships, funding, accommodation, visas, employment, or any other outcome. Important requirements should always be verified with the relevant university or official authority.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">4. Third-party services</h2>
            <p>
              We may use trusted providers for hosting, database services, analytics, email, support, authentication, and payment processing. This may include Supabase and Stripe. These providers may process information as necessary to provide their services and are subject to their own privacy terms.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">5. Data security and retention</h2>
            <p>
              We take reasonable technical and organisational measures to protect personal information. No online service can guarantee absolute security. We retain personal information only for as long as reasonably necessary for the purposes for which it was collected or as required by applicable law.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">6. Your privacy rights</h2>
            <p>
              Depending on your location and applicable law, you may have rights to request access, correction, deletion, restriction, objection, or a copy of your personal information, and to withdraw consent where processing is based on consent.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">7. Cookies</h2>
            <p>
              The website may use cookies or similar technologies for essential functionality and, where enabled, analytics or service improvement. Where required, consent should be obtained before non-essential cookies are used.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">8. Changes to this policy</h2>
            <p>
              We may update this Privacy Policy as the service, technology, or legal requirements change. The latest version will be published on this website.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-[#071c2f]">9. Contact</h2>
            <p>
              For privacy questions or requests, email{' '}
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
