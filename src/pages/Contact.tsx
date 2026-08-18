export default function Contact() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 text-slate-800">
      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-black text-[#071c2f]">Contact</h1>
        <p className="mt-4 text-slate-600">
          Have a question about your university matches, the platform, or your results? Get in touch with our support team.
        </p>

        <div className="mt-8 space-y-4 text-sm leading-7 text-slate-700">
          <p>
            <strong>Email:</strong>{' '}
            <a href="mailto:studygo.europe@gmail.com" className="text-[#071c2f] underline underline-offset-2">
              studygo.europe@gmail.com
            </a>
          </p>
          <p>
            <strong>Support:</strong>{' '}
            <a href="mailto:studygo.europe@gmail.com" className="text-[#071c2f] underline underline-offset-2">
              studygo.europe@gmail.com
            </a>
          </p>
        </div>
      </div>
    </main>
  )
}
