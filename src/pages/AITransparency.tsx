const supportEmail = 'studygo.europe@gmail.com'

export default function AITransparency() {
  return (
    <main className="min-h-screen bg-[#f6f3ea] px-6 py-12 text-slate-800">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 text-center">
          <img src="/university-match-logo.png" alt="University Match" className="mx-auto h-24 w-24 object-contain" />
          <h1 className="mt-4 text-4xl font-black text-[#071c2f]">AI Transparency</h1>
          <p className="mt-2 text-sm text-slate-500">Last updated: September 2026</p>
          <div className="mx-auto mt-4 h-px w-20 bg-[#c89b3c]" />
        </header>

        <article className="rounded-3xl border border-[#c89b3c]/25 bg-white p-8 shadow-[0_20px_50px_rgba(7,28,47,0.08)] sm:p-10">
          <p className="text-lg leading-8 text-slate-600">University Match is a product operated by Digital Academy Intelligence. The service uses automated analysis and may use artificial intelligence to support personalised university discovery. We want users to understand clearly how this technology contributes to University Match.</p>
          <div className="mt-8 space-y-7 text-sm leading-7 text-slate-700">
            <section><h2 className="text-xl font-bold text-[#071c2f]">1. What the technology does</h2><p>The service analyses information you provide, such as academic background, qualifications or grades, target degree level, fields of study, and other preferences, and compares relevant aspects of that profile with information in our university and programme catalogue.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">2. What you may receive</h2><p>Automated systems may contribute to university recommendations, match scores, ordering of results, explanations, and personalised guidance. These outputs are designed to help you research options; they are not decisions made by a university.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">3. What the technology does not do</h2><p>Digital Academy Intelligence does not use University Match to admit or reject applicants or to decide scholarships, visas, funding, accommodation, employment, or enrolment. Universities and competent authorities remain responsible for their own decisions and official requirements.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">4. Limitations</h2><p>Automated and AI-assisted outputs can be incomplete or incorrect, and university information can change. Match scores indicate profile fit using information available to University Match; they are not admission probabilities. Always verify important requirements, fees, deadlines, programme details, and official links with the relevant institution or authority.</p></section>
            <section><h2 className="text-xl font-bold text-[#071c2f]">5. Questions and corrections</h2><p>If you believe information used for your recommendations is inaccurate, or you have questions about how automated processing contributes to your results, contact Digital Academy Intelligence at <a className="font-semibold text-[#071c2f] underline decoration-[#c89b3c] underline-offset-4" href={`mailto:${supportEmail}`}>{supportEmail}</a>.</p></section>
          </div>
        </article>
      </div>
    </main>
  )
}
