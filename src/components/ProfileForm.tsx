import { useMemo, useState } from "react"
import { percentage, type QualificationType } from "../data/qualifications"
import { useCountries } from "../hooks/useCountries"

type StudyLevel = "secondary" | "undergraduate" | "postgraduate"

const STUDY_LEVELS: { value: StudyLevel; label: string }[] = [
  { value: "secondary", label: "Secondary school (applying for a Bachelor's)" },
  { value: "undergraduate", label: "Bachelor's / Licence (applying for a Master's)" },
  { value: "postgraduate", label: "Master's 1 (applying for Master's 2 or further study)" },
]

export default function ProfileForm() {
  const [countryCode, setCountryCode] = useState("")
  const [studyLevel, setStudyLevel] = useState<StudyLevel | "">("")
  const [qualificationId, setQualificationId] = useState("")
  const [gradeValue, setGradeValue] = useState("")
  const [fieldOfStudy, setFieldOfStudy] = useState("")
  const [error, setError] = useState("")

  const { countries, loading } = useCountries()

  const countryOptions = useMemo(
    () => [{ code: "other", name: "Other" }, ...countries.map((country) => ({ code: country.id, name: country.name }))],
    [countries],
  )

  const selectedCountry = useMemo(
    () => countries.find((country) => country.id === countryCode),
    [countries, countryCode],
  )

  const availableQualifications = useMemo(() => {
    if (!countryCode || countryCode === "other" || !studyLevel || !selectedCountry) return []

    return selectedCountry.qualification_types
      .filter((qualification) => qualification.level === studyLevel)
      .map((qualification) => ({
        id: qualification.id,
        name: qualification.name,
        level: qualification.level,
        medium: qualification.medium_of_instruction === "Other" ? "Bilingual" : (qualification.medium_of_instruction ?? "English"),
        gradeInput: {
          ...percentage,
          label: "Grade / score",
          helpText: "Enter your overall average or equivalent score using your chosen grading scale.",
        },
      }))
  }, [countryCode, selectedCountry, studyLevel])

  const effectiveQualification: QualificationType | undefined = useMemo(() => {
    if (countryCode === "other") {
      if (!studyLevel) return undefined
      return {
        id: "other",
        name: "Other / not listed",
        level: studyLevel as QualificationType["level"],
        medium: "English",
        gradeInput: {
          ...percentage,
          helpText: "Enter your overall average or equivalent score if your qualification is not listed.",
        },
      }
    }

    if (availableQualifications.length === 1) return availableQualifications[0]
    return availableQualifications.find((q) => q.id === qualificationId)
  }, [availableQualifications, countryCode, qualificationId, studyLevel])

  function handleCountryChange(code: string) {
    setCountryCode(code)
    setQualificationId("")
    setGradeValue("")
  }

  function handleStudyLevelChange(level: StudyLevel) {
    setStudyLevel(level)
    setQualificationId("")
    setGradeValue("")
  }

  function handleSubmit() {
    if (!countryCode || !studyLevel || !effectiveQualification || !gradeValue.trim() || !fieldOfStudy.trim()) {
      setError("Please complete every field before continuing.")
      return
    }
    setError("")
    // Downstream: qualification_type_id + gradeValue feed grade conversion
    // (Matching Engine Technical Spec, Section 3) and language readiness
    // (Section 4.3) via effectiveQualification.medium.
    console.log({ countryCode, studyLevel, qualification: effectiveQualification, gradeValue, fieldOfStudy })
  }

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
      <h2 className="font-serif text-2xl text-stone-900">Your academic profile</h2>
      <p className="mt-1 text-sm text-stone-500">
        Select your country first — your grading system will be matched automatically.
      </p>

      <div className="mt-6 grid gap-5">
        <Field label="Home country">
          <select
            className="form-control"
            value={countryCode}
            onChange={(e) => handleCountryChange(e.target.value)}
            disabled={loading}
          >
            <option value="">{loading ? "Loading countries..." : "Select your country"}</option>
            {countryOptions.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="What are you applying with?">
          <select
            className="form-control"
            value={studyLevel}
            onChange={(e) => handleStudyLevelChange(e.target.value as StudyLevel)}
            disabled={!countryCode}
          >
            <option value="">Select a level</option>
            {STUDY_LEVELS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>

        {!loading && countryCode && studyLevel && availableQualifications.length === 0 && (
          <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
            We don't have this combination mapped yet. Try a different level, or check back soon — new
            countries and qualifications are added regularly.
          </p>
        )}

        {availableQualifications.length === 1 && (
          <Field label="Grading system of your past studies">
            <div className="form-control flex items-center justify-between bg-stone-50 text-stone-700">
              <span>{availableQualifications[0].name}</span>
              <span className="text-xs uppercase tracking-wide text-stone-400">Auto-matched</span>
            </div>
          </Field>
        )}

        {availableQualifications.length > 1 && (
          <Field label="Grading system of your past studies">
            <select
              className="form-control"
              value={qualificationId}
              onChange={(e) => {
                setQualificationId(e.target.value)
                setGradeValue("")
              }}
              disabled={loading}
            >
              <option value="">{loading ? "Loading grading systems..." : "Select your certificate"}</option>
              {availableQualifications.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </select>
          </Field>
        )}

        {effectiveQualification && (
          <Field
            label={
              studyLevel === "secondary" ? "Marks obtained in secondary school" : effectiveQualification.gradeInput.label
            }
          >
            <input
              className="form-control"
              type="text"
              placeholder={effectiveQualification.gradeInput.placeholder}
              value={gradeValue}
              onChange={(e) => setGradeValue(e.target.value)}
            />
            <p className="mt-1 text-xs text-stone-400">{effectiveQualification.gradeInput.helpText}</p>
          </Field>
        )}

        <Field label="Field of study">
          <input
            className="form-control"
            type="text"
            placeholder="e.g. Mechanical engineering"
            value={fieldOfStudy}
            onChange={(e) => setFieldOfStudy(e.target.value)}
          />
        </Field>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          onClick={handleSubmit}
          className="mt-2 rounded-lg bg-emerald-900 px-6 py-3 font-medium text-white transition hover:bg-emerald-800"
        >
          Calculate my 20 best matches
        </button>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-stone-500">{label}</span>
      {children}
    </label>
  )
}