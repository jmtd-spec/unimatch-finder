const supportEmail = 'studygo.europe@gmail.com'

export default function Contact() {
  return (
    <main className="min-h-screen bg-[#f6f3ea] px-6 py-12 text-slate-800">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 text-center">
          <img src="/university-match-logo.png" alt="University Match" className="mx-auto h-24 w-24 object-contain" />
          <h1 className="mt-4 text-4xl font-black text-[#071c2f]">Contact</h1>
          <div className="mx-auto mt-4 h-px w-20 bg-[#c89b3c]" />
        </header>

        <section className="rounded-3xl border border-[#c89b3c]/25 bg-white p-8 text-center shadow-[0_20px_50px_rgba(7,28,47,0.08)] sm:p-10">
          <p className="text-xl font-bold text-[#071c2f]">We’re here to help.</p>
          <p className="mx-auto mt-3 max-w-xl leading-7 text-slate-600">
            Have a question about your University Match report, your account, or our service? Our support team is available to assist you.
          </p>

          <div className="mx-auto mt-8 max-w-lg rounded-2xl border border-slate-200 bg-slate-50 px-6 py-5">
            <div className="text-xs font-bold uppercase tracking-[0.18em] text-[#a9781e]">Support</div>
            <a href={`mailto:${supportEmail}`} className="mt-2 inline-block text-base font-semibold text-[#071c2f] underline decoration-[#c89b3c] underline-offset-4">
              {supportEmail}
            </a>
          </div>

          <p className="mt-6 text-sm text-slate-500">We aim to respond within 1–2 business days.</p>
        </section>
      </div>
    </main>
  )
}
