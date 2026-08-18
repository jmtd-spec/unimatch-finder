// Reference data for Tier 1 source countries, per the Data Access Strategy
// and Matching Engine Technical Spec. Each country maps to one or more
// qualification types; each qualification type carries the grading scale
// and medium of instruction used for downstream conversion + language logic.

export type MediumOfInstruction = "English" | "French" | "Bilingual"

export interface GradeInputSpec {
  kind: "scale-0-20" | "letter-waec-gce" | "percentage" | "mention"
  label: string
  placeholder: string
  helpText: string
}

export interface QualificationType {
  id: string
  name: string
  level: "secondary" | "undergraduate" | "postgraduate"
  medium: MediumOfInstruction
  gradeInput: GradeInputSpec
}

export interface Country {
  code: string
  name: string
  regionBloc: "Africa" | "EU/EEA"
  qualifications: QualificationType[]
}

const scale20: GradeInputSpec = {
  kind: "scale-0-20",
  label: "Average grade (out of 20)",
  placeholder: "e.g. 13.5",
  helpText: "Your overall average as shown on your transcript, out of 20.",
}

const waecGrade: GradeInputSpec = {
  kind: "letter-waec-gce",
  label: "Best grades summary",
  placeholder: "e.g. 6 credits, best grade B3",
  helpText: "Enter your strongest subject grades (A1\u2013C6 are credit passes).",
}

export const percentage: GradeInputSpec = {
  kind: "percentage",
  label: "Average result (%)",
  placeholder: "e.g. 72",
  helpText: "Your overall average as a percentage.",
}

export const COUNTRIES: Country[] = [
  {
    code: "NG",
    name: "Nigeria",
    regionBloc: "Africa",
    qualifications: [
      { id: "ng-waec", name: "WAEC / WASSCE", level: "secondary", medium: "English", gradeInput: waecGrade },
      { id: "ng-neco", name: "NECO", level: "secondary", medium: "English", gradeInput: waecGrade },
    ],
  },
  {
    code: "CM",
    name: "Cameroon",
    regionBloc: "Africa",
    qualifications: [
      { id: "cm-bac", name: "Baccalaur\u00e9at", level: "secondary", medium: "French", gradeInput: scale20 },
      { id: "cm-gce", name: "GCE Advanced Level", level: "secondary", medium: "English", gradeInput: waecGrade },
      { id: "cm-licence", name: "Licence (Bachelor)", level: "undergraduate", medium: "French", gradeInput: scale20 },
      { id: "cm-m1", name: "Master 1", level: "postgraduate", medium: "French", gradeInput: scale20 },
      { id: "cm-m2", name: "Master 2", level: "postgraduate", medium: "French", gradeInput: scale20 },
    ],
  },
  {
    code: "GH",
    name: "Ghana",
    regionBloc: "Africa",
    qualifications: [
      { id: "gh-waec", name: "WASSCE", level: "secondary", medium: "English", gradeInput: waecGrade },
    ],
  },
  {
    code: "KE",
    name: "Kenya",
    regionBloc: "Africa",
    qualifications: [
      { id: "ke-kcse", name: "KCSE", level: "secondary", medium: "English", gradeInput: waecGrade },
    ],
  },
  {
    code: "SN",
    name: "Senegal",
    regionBloc: "Africa",
    qualifications: [
      { id: "sn-bac", name: "Baccalaur\u00e9at", level: "secondary", medium: "French", gradeInput: scale20 },
    ],
  },
  {
    code: "CI",
    name: "C\u00f4te d'Ivoire",
    regionBloc: "Africa",
    qualifications: [
      { id: "ci-bac", name: "Baccalaur\u00e9at", level: "secondary", medium: "French", gradeInput: scale20 },
    ],
  },
]

export const AFRICAN_COUNTRIES = COUNTRIES.filter((country) => country.regionBloc === "Africa")

export function getCountry(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code === code)
}

export function getQualificationsForCountry(code: string, level?: QualificationType["level"]): QualificationType[] {
  const country = getCountry(code)
  if (!country) return []
  return level ? country.qualifications.filter((q) => q.level === level) : country.qualifications
}