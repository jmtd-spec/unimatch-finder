type PreviewProfile = {
  targetCountryCodes?: string[]
  targetLevel?: string
  fieldOfInterest?: string
  desiredFields?: string[]
}

type PreviewProgramme = {
  id: number
  name: string
  universityName: string
  country: 'Canada'
  city: string
  degreeLevel: 'undergraduate'
  languageRequirement: string
  fieldArea: string
  requiredGrade: null
  tuition: string
  deadline: string
  documents: string[]
  embassy: string
  applicationLink: string
  universityWebsite: string
}

const common = {
  country: 'Canada' as const,
  degreeLevel: 'undergraduate' as const,
  requiredGrade: null,
  tuition: 'Applicant-specific — verify with institution',
  deadline: 'Verify on official programme page',
  documents: ['Applicant-specific international admission conditions must be verified'],
  embassy: 'Applicant-specific immigration requirements must be verified separately',
}

// Branch-preview fixture derived from the verified university pilot catalogue.
// It intentionally spans several study fields so relevance can be tested; it
// is not a replacement for the production catalogue.
const previewProgrammes: PreviewProgramme[] = [
  { ...common, id: 900001, name: 'Baccalaureat en informatique', universityName: 'Universite de Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Computer Science', applicationLink: 'https://admission.umontreal.ca/programmes/baccalaureat-en-informatique/', universityWebsite: 'https://www.umontreal.ca/' },
  { ...common, id: 900002, name: 'Baccalaureat en informatique', universityName: 'Universite Laval', city: 'Quebec City', languageRequirement: 'French', fieldArea: 'Computer Science', applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-informatique', universityWebsite: 'https://www.ulaval.ca/' },
  { ...common, id: 900003, name: 'B.Sc. specialise informatique', universityName: 'University of Ottawa', city: 'Ottawa', languageRequirement: 'French and English', fieldArea: 'Computer Science', applicationLink: 'https://catalogue.uottawa.ca/fr/premier-cycle/bsc-specialise-informatique/', universityWebsite: 'https://www.uottawa.ca/' },
  { ...common, id: 900004, name: 'Baccalaureat en genie logiciel', universityName: 'Universite Laval', city: 'Quebec City', languageRequirement: 'French', fieldArea: 'Software Engineering', applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-genie-logiciel', universityWebsite: 'https://www.ulaval.ca/' },
  { ...common, id: 900005, name: 'Baccalaureat en administration des affaires', universityName: 'Universite Laval', city: 'Quebec City', languageRequirement: 'French and English', fieldArea: 'Business Administration', applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-administration-des-affaires', universityWebsite: 'https://www.ulaval.ca/' },
  { ...common, id: 900006, name: 'Baccalaureat specialise en sciences commerciales', universityName: 'University of Ottawa', city: 'Ottawa', languageRequirement: 'French and English', fieldArea: 'Business Administration', applicationLink: 'https://telfer.uottawa.ca/fr/bcom/votre-programme-d-etudes/structure-du-programme/', universityWebsite: 'https://www.uottawa.ca/' },
  { ...common, id: 900007, name: 'Baccalaureat en informatique de gestion', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Information Systems and Management', applicationLink: 'https://etudier.uqam.ca/programme?code=7116', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900008, name: 'Baccalaureat en administration - concentration finance', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Finance', applicationLink: 'https://etudier.uqam.ca/programme?code=7111', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900009, name: 'Baccalaureat en administration - concentration marketing', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Marketing', applicationLink: 'https://etudier.uqam.ca/programme?code=7112', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900010, name: 'Baccalaureat en administration - concentration gestion des ressources humaines', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Human Resources Management', applicationLink: 'https://etudier.uqam.ca/programme?code=7113', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900011, name: 'Baccalaureat en administration - concentration gestion des operations', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Operations Management', applicationLink: 'https://etudier.uqam.ca/programme?code=6538', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900012, name: 'Baccalaureat en administration - concentration gestion internationale', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'International Business', applicationLink: 'https://etudier.uqam.ca/programme?code=7669', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900013, name: 'Baccalaureat en administration - concentration management', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Management', applicationLink: 'https://etudier.uqam.ca/programme?code=7668', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900014, name: 'Baccalaureat en psychologie', universityName: 'Universite de Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Psychology', applicationLink: 'https://admission.umontreal.ca/programmes/baccalaureat-en-psychologie-campus-montreal/', universityWebsite: 'https://www.umontreal.ca/' },
  { ...common, id: 900015, name: 'Baccalaureat en sciences biologiques', universityName: 'Universite de Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Biology', applicationLink: 'https://admission.umontreal.ca/programmes/baccalaureat-en-sciences-biologiques/', universityWebsite: 'https://www.umontreal.ca/' },
  { ...common, id: 900016, name: 'Baccalaureat en biologie', universityName: 'Universite Laval', city: 'Quebec City', languageRequirement: 'French', fieldArea: 'Biology', applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-biologie', universityWebsite: 'https://www.ulaval.ca/' },
  { ...common, id: 900017, name: 'Baccalaureat en psychologie', universityName: 'Universite Laval', city: 'Quebec City', languageRequirement: 'French', fieldArea: 'Psychology', applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-psychologie', universityWebsite: 'https://www.ulaval.ca/' },
  { ...common, id: 900018, name: 'B.A. specialise psychologie', universityName: 'University of Ottawa', city: 'Ottawa', languageRequirement: 'French and English', fieldArea: 'Psychology', applicationLink: 'https://catalogue.uottawa.ca/fr/premier-cycle/ba-specialise-psychologie/', universityWebsite: 'https://www.uottawa.ca/' },
  { ...common, id: 900019, name: 'Baccalaureat en psychologie', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Psychology', applicationLink: 'https://etudier.uqam.ca/programme?code=6589', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900020, name: 'Baccalaureat en science politique', universityName: 'Universite de Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Political Science', applicationLink: 'https://admission.umontreal.ca/programmes/baccalaureat-en-science-politique/', universityWebsite: 'https://www.umontreal.ca/' },
  { ...common, id: 900021, name: 'Baccalaureat en science politique', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Political Science', applicationLink: 'https://etudier.uqam.ca/programme?code=6664', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900022, name: 'Baccalaureat en genie informatique', universityName: 'Universite Laval', city: 'Quebec City', languageRequirement: 'French', fieldArea: 'Computer Engineering', applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-genie-informatique', universityWebsite: 'https://www.ulaval.ca/' },
  { ...common, id: 900023, name: 'B.Sc.A. genie informatique', universityName: 'University of Ottawa', city: 'Ottawa', languageRequirement: 'French and English', fieldArea: 'Computer Engineering', applicationLink: 'https://catalogue.uottawa.ca/fr/premier-cycle/bsca-genie-informatique/', universityWebsite: 'https://www.uottawa.ca/' },
  { ...common, id: 900024, name: 'Baccalaureat en informatique et genie logiciel', universityName: 'Universite du Quebec a Montreal', city: 'Montreal', languageRequirement: 'French', fieldArea: 'Computer Science and Software Engineering', applicationLink: 'https://etudier.uqam.ca/programme?code=7416', universityWebsite: 'https://uqam.ca/' },
  { ...common, id: 900025, name: 'Baccalaureat en finance quantitative', universityName: 'Universite Laval', city: 'Quebec City', languageRequirement: 'French', fieldArea: 'Finance', applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-finance-quantitative', universityWebsite: 'https://www.ulaval.ca/' },
  { ...common, id: 900026, name: 'Baccalaureat en economique', universityName: 'Universite Laval', city: 'Quebec City', languageRequirement: 'French', fieldArea: 'Economics', applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-economique', universityWebsite: 'https://www.ulaval.ca/' },
  { ...common, id: 900027, name: 'Baccalaureat en administration des affaires - expertise comptable', universityName: 'Universite Laval', city: 'Quebec City', languageRequirement: 'French and English', fieldArea: 'Accounting and Finance', applicationLink: 'https://www.ulaval.ca/etudes/programmes/baccalaureat-en-administration-des-affaires-expertise-comptable', universityWebsite: 'https://www.ulaval.ca/' },
]

const normalise = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const fieldFamilies: Record<string, string[]> = {
  finance: ['finance', 'financial', 'investment', 'accounting', 'comptabilite', 'economics', 'economie', 'risk management', 'business analytics'],
  business: ['gestion', 'management', 'business', 'commerce', 'commercial', 'administration', 'marketing', 'ressources humaines', 'human resources', 'operations', 'entrepreneuriat'],
  computing: ['informatique', 'computer science', 'computer engineering', 'software', 'logiciel', 'information systems', 'technologie', 'technology'],
  psychology: ['psychologie', 'psychology'],
  biology: ['biologie', 'biology', 'biomedical', 'biomed'],
  politics: ['politique', 'political science'],
}

const detectFamilies = (wanted: string) => Object.entries(fieldFamilies)
  .filter(([, terms]) => terms.some((term) => wanted.includes(normalise(term))))
  .map(([family]) => family)

const programmeFamilies = (programme: PreviewProgramme) => {
  const text = normalise(`${programme.fieldArea} ${programme.name}`)
  return detectFamilies(text)
}

export const isCanadaBranchPreview = () => {
  if (typeof window === 'undefined') return false
  const hostname = window.location.hostname.toLowerCase()
  return hostname.endsWith('.vercel.app') && hostname !== 'university-match.vercel.app'
}

export const shouldUseCanadaPreviewFallback = (functionName: string, options: unknown) => {
  if (functionName !== 'secure-match' || !isCanadaBranchPreview()) return false
  const body = (options as { body?: { mode?: string; profile?: PreviewProfile } } | undefined)?.body
  const codes = body?.profile?.targetCountryCodes ?? []
  return body?.mode === 'preview' && codes.length === 1 && codes[0] === 'CA'
}

export const getCanadaPreviewFallback = (options: unknown) => {
  const body = (options as { body?: { profile?: PreviewProfile } } | undefined)?.body
  const profile = body?.profile ?? {}
  const primaryField = normalise(profile.fieldOfInterest ?? '')
  const primaryFamilies = detectFamilies(primaryField)

  // The primary field selected in the form is authoritative. Desired fields
  // can refine a search later, but they must never expand a Biology search into
  // Business/Computing (or vice versa) because of stale or cross-field state.
  // Never pad or cap the result set: return only programmes in the selected
  // primary family. Unsupported fields deliberately return zero results.
  const eligible = primaryFamilies.length === 0
    ? []
    : previewProgrammes.filter((programme) => {
        const families = programmeFamilies(programme)
        if (primaryFamilies.includes('finance')) {
          const text = normalise(`${programme.fieldArea} ${programme.name}`)
          const financeDirect = fieldFamilies.finance.some((term) => text.includes(normalise(term)))
          const financeManagementBridge = ['business administration', 'administration des affaires', 'sciences commerciales', 'international business', 'gestion internationale']
            .some((term) => text.includes(normalise(term)))
          return financeDirect || financeManagementBridge
        }
        return families.some((family) => primaryFamilies.includes(family))
      })

  const ranked = eligible.map((programme, index) => ({
    ...programme,
    score: Math.max(88 - index * 3, 67),
    gradeComponent: 70,
    languageComponent: 80,
    fieldComponent: 95,
    scoreGap: Math.max(8 - index * 2, -6),
    tier: index < 2 ? 'Safety' : index < 6 ? 'Match' : 'Reach',
    recommendationType: 'related',
    rationale: 'Branch preview result selected for field relevance from the verified Canada pilot catalogue. International admission eligibility remains applicant-specific and must be verified before recommendation.',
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
