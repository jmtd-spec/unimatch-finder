type PreviewProfile = {
  targetCountryCodes?: string[]
  targetLevel?: string
  fieldOfInterest?: string
  desiredFields?: string[]
}

const previewProgrammes = [
  {
    id: 900001,
    name: 'Baccalaureat en informatique',
    universityName: 'Universite de Montreal',
    country: 'Canada',
    city: 'Montreal',
    degreeLevel: 'undergraduate',
    languageRequirement: 'French',
    fieldArea: 'Computer Science',
    requiredGrade: null,
    tuition: 'Applicant-specific — verify with institution',
    deadline: 'Verify on official programme page',
    documents: ['Applicant-specific international admission conditions must be verified'],
    embassy: 'Applicant-specific immigration requirements must be verified separately',
    applicationLink: 'https://admission.umontreal.ca/programmes/baccalaureat-en-informatique/',
    universityWebsite: 'https://www.umontreal.ca/',
  },
  {
    id: 900002,
    name: 'Baccalaureat en informatique',
    universityName: 'Universite Laval',
    country: 'Canada',
    city: 'Quebec City',
    degreeLevel: 'undergraduate',
    languageRequirement: 'French',
    fieldArea: 'Computer Science',
    requiredGrade: null,
    tuition: 'Applicant-specific — verify with institution',
    deadline: 'Verify on official programme page',
    documents: ['Applicant-specific international admission conditions must be verified'],
    embassy: 'Applicant-specific immigration requirements must be verified separately',
    applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-informatique',
    universityWebsite: 'https://www.ulaval.ca/',
  },
  {
    id: 900003,
    name: 'B.Sc. specialise informatique',
    universityName: 'University of Ottawa',
    country: 'Canada',
    city: 'Ottawa',
    degreeLevel: 'undergraduate',
    languageRequirement: 'English/French',
    fieldArea: 'Computer Science',
    requiredGrade: null,
    tuition: 'Applicant-specific — verify with institution',
    deadline: 'Verify on official programme page',
    documents: ['Applicant-specific international admission conditions must be verified'],
    embassy: 'Applicant-specific immigration requirements must be verified separately',
    applicationLink: 'https://catalogue.uottawa.ca/fr/premier-cycle/bsc-specialise-informatique/',
    universityWebsite: 'https://www.uottawa.ca/',
  },
  {
    id: 900004,
    name: 'Baccalaureat en genie logiciel',
    universityName: 'Universite Laval',
    country: 'Canada',
    city: 'Quebec City',
    degreeLevel: 'undergraduate',
    languageRequirement: 'French',
    fieldArea: 'Software Engineering',
    requiredGrade: null,
    tuition: 'Applicant-specific — verify with institution',
    deadline: 'Verify on official programme page',
    documents: ['Applicant-specific international admission conditions must be verified'],
    embassy: 'Applicant-specific immigration requirements must be verified separately',
    applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-genie-logiciel',
    universityWebsite: 'https://www.ulaval.ca/',
  },
  {
    id: 900005,
    name: 'B.Sc.A. genie logiciel',
    universityName: 'University of Ottawa',
    country: 'Canada',
    city: 'Ottawa',
    degreeLevel: 'undergraduate',
    languageRequirement: 'English/French',
    fieldArea: 'Software Engineering',
    requiredGrade: null,
    tuition: 'Applicant-specific — verify with institution',
    deadline: 'Verify on official programme page',
    documents: ['Applicant-specific international admission conditions must be verified'],
    embassy: 'Applicant-specific immigration requirements must be verified separately',
    applicationLink: 'https://catalogue.uottawa.ca/fr/premier-cycle/bsca-genie-logiciel/',
    universityWebsite: 'https://www.uottawa.ca/',
  },
  {
    id: 900006,
    name: 'Baccalaureat en informatique',
    universityName: 'Universite de Sherbrooke',
    country: 'Canada',
    city: 'Sherbrooke',
    degreeLevel: 'undergraduate',
    languageRequirement: 'French',
    fieldArea: 'Computer Science',
    requiredGrade: null,
    tuition: 'Applicant-specific — verify with institution',
    deadline: 'Verify on official programme page',
    documents: ['Applicant-specific international admission conditions must be verified'],
    embassy: 'Applicant-specific immigration requirements must be verified separately',
    applicationLink: 'https://www.usherbrooke.ca/admission/programme/220',
    universityWebsite: 'https://www.usherbrooke.ca/',
  },
] as const

const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export const isCanadaBranchPreview = () =>
  typeof window !== 'undefined' &&
  /git-feature-canada-c-04d6db|unimatch-finder-[a-z0-9]+-jmtd-specs-projects\.vercel\.app/i.test(window.location.hostname)

export const shouldUseCanadaPreviewFallback = (functionName: string, options: unknown) => {
  if (functionName !== 'secure-match' || !isCanadaBranchPreview()) return false
  const body = (options as { body?: { mode?: string; profile?: PreviewProfile } } | undefined)?.body
  const codes = body?.profile?.targetCountryCodes ?? []
  return body?.mode === 'preview' && codes.length === 1 && codes[0] === 'CA'
}

export const getCanadaPreviewFallback = (options: unknown) => {
  const body = (options as { body?: { profile?: PreviewProfile } } | undefined)?.body
  const profile = body?.profile ?? {}
  const wanted = normalise([profile.fieldOfInterest, ...(profile.desiredFields ?? [])].filter(Boolean).join(' '))

  const ranked = previewProgrammes
    .map((programme) => {
      const haystack = normalise(`${programme.fieldArea} ${programme.name}`)
      const relevant = !wanted || wanted.split(' ').some((token) => token.length > 3 && haystack.includes(token))
      return { programme, relevant }
    })
    .sort((a, b) => Number(b.relevant) - Number(a.relevant))
    .slice(0, 6)
    .map(({ programme, relevant }, index) => ({
      ...programme,
      score: relevant ? Math.max(82 - index * 3, 68) : Math.max(68 - index * 2, 58),
      gradeComponent: 70,
      languageComponent: 80,
      fieldComponent: relevant ? 90 : 65,
      scoreGap: relevant ? 7 - index * 2 : -7 - index,
      tier: relevant && index < 2 ? 'Safety' : index < 4 ? 'Match' : 'Reach',
      recommendationType: relevant ? 'related' : 'broader',
      rationale: 'Branch preview result from the verified Canada pilot catalogue. International admission eligibility remains applicant-specific and must be verified before recommendation.',
    }))

  return {
    data: {
      ok: true,
      access: 'preview',
      checkout_ref: 'canada-preview.branch-only',
      matches: ranked,
      verifiedOfficialLinkCount: ranked.length,
      previewFallback: true,
    },
    error: null,
  }
}
