import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Download, ExternalLink, Globe, Lock, MapPin } from 'lucide-react';
import { getSupabaseErrorMessage, hasSupabaseConfig, supabase } from './lib/supabaseClient';
import PrivacyPolicy from './pages/PrivacyPolicy';
import Terms from './pages/Terms';
import Contact from './pages/Contact';
import { getPathwayMatch, getPathwayScore } from './fieldPathways';

type DegreeLevel = 'undergraduate' | 'postgraduate';
type QualificationScale = 'waec' | 'gce' | 'bac' | 'percent' | 'other';
type LanguageRequirement = 'English' | 'French' | 'English/French' | 'Other' | 'Any';
type Locale = 'en' | 'fr';

type QualificationType = {
  id: string;
  name: string;
  level: DegreeLevel;
  scale: QualificationScale;
  language: LanguageRequirement;
};

type CountryOption = {
  id: string;
  name: string;
  qualTypes: QualificationType[];
};

type UniversityRecord = {
  id: number;
  name: string;
  country: string;
  city: string;
  degreeLevel: DegreeLevel;
  languageRequirement: LanguageRequirement;
  fieldArea: string;
  requiredGrade: number | null;
  tuition: string;
  deadline: string;
  documents: string[];
  embassy: string;
  applicationLink: string;
};

type MatchResult = UniversityRecord & {
  score: number;
  gradeComponent: number;
  languageComponent: number;
  fieldComponent: number;
  scoreGap: number;
  tier: 'Safety' | 'Match' | 'Reach';
  rationale: string;
};

const STRIPE_LINK = 'https://buy.stripe.com/3cI6oH9wA7YCb8E2o08N201';

const ROUTES = {
  home: '/',
  privacy: '/privacy-policy',
  terms: '/terms-of-use',
  contact: '/contact',
} as const;

const getCurrentRoute = () => {
  const pathname = window.location.pathname;
  if (pathname === ROUTES.privacy) return ROUTES.privacy;
  if (pathname === ROUTES.terms) return ROUTES.terms;
  if (pathname === ROUTES.contact) return ROUTES.contact;
  return ROUTES.home;
};

const translations = {
  en: {
    brand: '20 Best University Matches',
    subBrand: 'Personalised university discovery & matching platform',
    platform: 'University Matching Platform',
    heroTitle: 'Discover your 20 best university matches.',
    heroCopy:
      'Your personalised university matches are built from your academic profile, interests, preferences, budget, and study goals — helping you find universities that fit you.',
    fullName: 'Full Name',
    homeCountry: 'Home Country',
    countryPlaceholder: 'Select your country',
    targetLevel: 'Target Degree Level',
    undergrad: 'Undergraduate',
    postgrad: 'Postgraduate',
    qualificationSystem: 'Qualification System',
    autoMatched: 'Auto-matched',
    selectQualification: 'Select your qualification type',
    academicGrade: 'Academic Grade',
    fieldOfStudy: 'Field of Study',
    fieldPlaceholder: 'e.g. Computer Science, Mechanical Engineering',
    calculate: 'Find My University Matches',
    results: 'Match results',
    resultsTitle: 'Your 20 European university matches',
    unlock: 'Unlock Full Details & PDF Report (€99)',
    pdf: 'Download PDF Report',
    easy: 'Easy match',
    moderate: 'Moderate match',
    hard: 'Hard match',
    score: 'Match score',
    exactBreakdown: 'Exact breakdown',
    tuition: 'Tuition',
    intake: 'Intake',
    embassy: 'Local embassy',
    docs: 'Required docs',
    application: 'Application',
    viewApp: 'View application page',
    completeForm: 'Complete the form to generate your university matches.',
    noVerifiedMatches: 'No verified university matches are available for this profile yet. Please check back as the live catalogue expands.',
    lockedUniversity: 'Locked University',
    europe: 'Europe',
    lockedPremium: 'Locked premium details',
    lockedPremiumCopy: 'Tuition, intake dates, embassy address, docs & application link',
    languageToggleLabel: 'Language',
  },
  fr: {
    brand: '20 Best University Matches',
    subBrand: 'Plateforme personnalisée de découverte universitaire',
    platform: 'Plateforme de matching universitaire',
    heroTitle: 'Découvrez vos 20 meilleures universités.',
    heroCopy:
      'Vos meilleurs matches universitaires sont construits à partir de votre profil académique, de vos intérêts, de vos préférences, de votre budget et de vos objectifs d’études.',
    fullName: 'Nom complet',
    homeCountry: 'Pays d’origine',
    countryPlaceholder: 'Sélectionnez votre pays',
    targetLevel: 'Niveau d’études visé',
    undergrad: 'Licence / Premier cycle',
    postgrad: 'Master / Deuxième cycle',
    qualificationSystem: 'Système de qualification',
    autoMatched: 'Correspondance automatique',
    selectQualification: 'Sélectionnez votre système de diplôme',
    academicGrade: 'Note académique',
    fieldOfStudy: 'Domaine d’études',
    fieldPlaceholder: 'ex. Informatique, Génie mécanique',
    calculate: 'Trouver mes universités',
    results: 'Résultats',
    resultsTitle: 'Vos 20 universités européennes correspondantes',
    unlock: 'Débloquer les détails complets & rapport PDF (€99)',
    pdf: 'Télécharger le rapport PDF',
    easy: 'Très probable',
    moderate: 'Modéré',
    hard: 'Difficile',
    score: 'Score de correspondance',
    exactBreakdown: 'Détail exact',
    tuition: 'Frais de scolarité',
    intake: 'Date de rentrée',
    embassy: 'Ambassade locale',
    docs: 'Documents requis',
    application: 'Candidature',
    viewApp: 'Voir la page de candidature',
    completeForm: 'Remplissez le formulaire pour générer vos matches universitaires.',
    noVerifiedMatches: 'Aucune correspondance universitaire vérifiée n’est encore disponible pour ce profil. Revenez bientôt pendant que le catalogue s’enrichit.',
    lockedUniversity: 'Université verrouillée',
    europe: 'Europe',
    lockedPremium: 'Détails premium verrouillés',
    lockedPremiumCopy: 'Frais, dates d’admission, adresse de l’ambassade, documents & lien de candidature',
    languageToggleLabel: 'Langue',
  },
} as const;

const COUNTRIES: CountryOption[] = [
  {
    id: 'ng',
    name: 'Nigeria',
    qualTypes: [
      { id: 'ng-waec', name: 'WAEC / NECO (Senior School Certificate)', level: 'undergraduate', scale: 'waec', language: 'English' },
      { id: 'ng-bsc', name: 'Nigeria Degree / Bachelor Transcript', level: 'postgraduate', scale: 'percent', language: 'English' },
    ],
  },
  {
    id: 'gh',
    name: 'Ghana',
    qualTypes: [
      { id: 'gh-wassce', name: 'WASSCE / Senior Secondary', level: 'undergraduate', scale: 'waec', language: 'English' },
      { id: 'gh-degree', name: 'Bachelor Degree', level: 'postgraduate', scale: 'percent', language: 'English' },
    ],
  },
  {
    id: 'cm',
    name: 'Cameroon',
    qualTypes: [
      { id: 'cm-bac', name: 'Baccalauréat', level: 'undergraduate', scale: 'bac', language: 'French' },
      { id: 'cm-gce', name: 'GCE A-Level', level: 'undergraduate', scale: 'gce', language: 'English' },
      { id: 'cm-master', name: 'Cameroon Diploma / Degree', level: 'postgraduate', scale: 'percent', language: 'English/French' },
    ],
  },
  {
    id: 'sn',
    name: 'Senegal',
    qualTypes: [
      { id: 'sn-bac', name: 'Baccalauréat / Secondary Certificate', level: 'undergraduate', scale: 'bac', language: 'French' },
      { id: 'sn-degree', name: 'Diplôme de Licence / Degree', level: 'postgraduate', scale: 'percent', language: 'French' },
    ],
  },
  {
    id: 'ci',
    name: 'Côte d’Ivoire',
    qualTypes: [
      { id: 'ci-bac', name: 'Baccalauréat / Terminale', level: 'undergraduate', scale: 'bac', language: 'French' },
      { id: 'ci-degree', name: 'Diplôme supérieur / Degree', level: 'postgraduate', scale: 'percent', language: 'French' },
    ],
  },
  {
    id: 'bj',
    name: 'Benin',
    qualTypes: [
      { id: 'bj-bac', name: 'Baccalauréat / Secondary Certificate', level: 'undergraduate', scale: 'bac', language: 'French' },
      { id: 'bj-degree', name: 'Bachelor / Diploma', level: 'postgraduate', scale: 'percent', language: 'French' },
    ],
  },
  {
    id: 'ke',
    name: 'Kenya',
    qualTypes: [
      { id: 'ke-kcse', name: 'KCSE / Secondary Certificate', level: 'undergraduate', scale: 'percent', language: 'English' },
      { id: 'ke-degree', name: 'Kenyan Degree Transcript', level: 'postgraduate', scale: 'percent', language: 'English' },
    ],
  },
  {
    id: 'ug',
    name: 'Uganda',
    qualTypes: [
      { id: 'ug-uce', name: 'UCE / Uganda Certificate of Education', level: 'undergraduate', scale: 'percent', language: 'English' },
      { id: 'ug-degree', name: 'Undergraduate Degree Transcript', level: 'postgraduate', scale: 'percent', language: 'English' },
    ],
  },
  {
    id: 'tz',
    name: 'Tanzania',
    qualTypes: [
      { id: 'tz-acsee', name: 'ACSEE / Secondary School Certificate', level: 'undergraduate', scale: 'percent', language: 'English' },
      { id: 'tz-degree', name: 'Bachelor Degree Transcript', level: 'postgraduate', scale: 'percent', language: 'English' },
    ],
  },
  {
    id: 'za',
    name: 'South Africa',
    qualTypes: [
      { id: 'za-nsc', name: 'National Senior Certificate', level: 'undergraduate', scale: 'percent', language: 'English' },
      { id: 'za-degree', name: 'Bachelor Degree / Diploma', level: 'postgraduate', scale: 'percent', language: 'English' },
    ],
  },
  {
    id: 'eg',
    name: 'Egypt',
    qualTypes: [
      { id: 'eg-thannawia', name: 'Thanaweya Amma / Secondary Certificate', level: 'undergraduate', scale: 'percent', language: 'English' },
      { id: 'eg-degree', name: 'Bachelor Degree', level: 'postgraduate', scale: 'percent', language: 'English' },
    ],
  },
  {
    id: 'rw',
    name: 'Rwanda',
    qualTypes: [
      { id: 'rw-advanced', name: 'Advanced Level / Secondary Certificate', level: 'undergraduate', scale: 'gce', language: 'English' },
      { id: 'rw-degree', name: 'Bachelor Degree / Diploma', level: 'postgraduate', scale: 'percent', language: 'English' },
    ],
  },
  {
    id: 'other',
    name: 'Other / International',
    qualTypes: [
      { id: 'intl-any', name: 'International Equivalent / Other System', level: 'undergraduate', scale: 'other', language: 'Other' },
      { id: 'intl-master', name: 'International Degree / Equivalent', level: 'postgraduate', scale: 'other', language: 'Other' },
    ],
  },
];

type SupabaseCountryRow = {
  id?: string;
  name?: string;
  iso_code?: string;
};

type SupabaseInstitutionRow = {
  id?: string;
  name?: string;
  country_id?: string;
  city?: string;
  source_url?: string;
  last_verified_at?: string;
  is_verified?: boolean;
  countries?: SupabaseCountryRow;
};

type SupabaseAdmissionRequirementRow = {
  id?: string;
  program_id?: string;
  min_grade_canonical?: number | null;
  required_documents?: string[] | null;
  source_url?: string;
  last_verified_at?: string;
  is_verified?: boolean;
};

type SupabaseProgramRow = {
  id?: string;
  name?: string;
  institution_id?: string;
  field_of_study?: string;
  degree_level?: DegreeLevel;
  language?: LanguageRequirement;
  tuition_amount?: string | number;
  tuition_currency?: string;
  application_url?: string;
  duration_months?: number;
  next_intake_date?: string;
  source_url?: string;
  last_verified_at?: string;
  is_verified?: boolean;
  institutions?: SupabaseInstitutionRow;
  admission_requirements?: SupabaseAdmissionRequirementRow | SupabaseAdmissionRequirementRow[] | null;
};

const BASE_DOCUMENT_REQUIREMENTS = ['Passport', 'Diploma / GCE Certificate', 'Transcript'];

const normalizeUniversityDocuments = (documents: string[] = []) => {
  const seen = new Set<string>();

  const canonicalize = (document: string) => {
    const label = document.trim();
    const lower = label.toLowerCase();

    if (!label) return null;
    if (lower.includes('passport')) return 'Passport';
    if (lower.includes('diploma') || lower.includes('degree certificate') || lower.includes('certificate') || lower.includes('gce') || lower.includes('secondary certificate')) return 'Diploma / GCE Certificate';
    if (lower.includes('transcript') || lower.includes('academic records') || lower.includes('academic transcript')) return 'Transcript';
    if (lower.includes('study plan')) return 'Study plan';
    if (lower.includes('motivation')) return 'Letter of motivation';
    if (lower.includes('statement of purpose')) return 'Statement of purpose';
    if (lower.includes('recommendation')) return 'Letter of recommendation';
    if (lower.includes('portfolio')) return 'Portfolio';
    if (lower.includes('cv')) return 'CV';
    if (lower.includes('language') || lower.includes('english proof') || lower.includes('french level') || lower.includes('english proficiency')) return 'Language proficiency proof';
    if (lower.includes('research proposal')) return 'Research proposal';
    if (lower.includes('id')) return 'ID / National ID';
    if (lower.includes('reference')) return 'Reference letter';
    if (lower.includes('personal statement')) return 'Personal statement';

    return label;
  };

  const merged = [...BASE_DOCUMENT_REQUIREMENTS, ...documents];
  const normalized = merged
    .map(canonicalize)
    .filter((value): value is string => Boolean(value));

  return normalized.filter((document) => {
    const key = document.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const MAX_VERIFICATION_AGE_DAYS = 365;

const isFreshVerification = (timestamp?: string) => {
  if (!timestamp) return false;
  const verifiedAt = new Date(timestamp).getTime();
  if (!Number.isFinite(verifiedAt)) return false;
  const ageMs = Date.now() - verifiedAt;
  return ageMs >= 0 && ageMs <= MAX_VERIFICATION_AGE_DAYS * 24 * 60 * 60 * 1000;
};

const mapSupabaseProgramsToUniversityPool = (
  programRows: SupabaseProgramRow[] = [],
): UniversityRecord[] => {
  if (!programRows.length) {
    return [];
  }

  return programRows
    .map((program, index) => {
      // Get institution data from nested relation
      const institution = program.institutions;
      if (!institution) return null;

      const countryName = institution.countries?.name ?? 'Europe';
      const city = institution.city ?? 'TBD';
      const programName = program.name ?? institution?.name ?? `Program ${index + 1}`;

      // Get admission requirement data (normalized grade)
      const admissionReq = Array.isArray(program.admission_requirements)
        ? program.admission_requirements[0]
        : program.admission_requirements ?? undefined;

      // Programme and institution verification are mandatory.
      // Admission requirements are optional enrichment data.
      if (
        program.is_verified !== true ||
        institution.is_verified !== true
      ) return null;

      if (!program.source_url || !institution.source_url) return null;

      if (
        !isFreshVerification(program.last_verified_at) ||
        !isFreshVerification(institution.last_verified_at)
      ) return null;

      const admissionIsUsable =
        admissionReq?.is_verified === true &&
        Boolean(admissionReq?.source_url) &&
        isFreshVerification(admissionReq?.last_verified_at);

      const requiredGrade =
        admissionIsUsable &&
        typeof admissionReq?.min_grade_canonical === 'number'
          ? admissionReq.min_grade_canonical
          : null;

      // Map normalized fields to the shape consumed by the existing matching engine.
      const degreeLevel = (program.degree_level ?? 'undergraduate') as DegreeLevel;
      const languageRequirement = (program.language ?? 'Other') as LanguageRequirement;
      const fieldArea = program.field_of_study ?? 'General Studies';

      const tuition = program.tuition_amount == null
        ? 'Not published'
        : `${program.tuition_currency ?? 'EUR'} ${Number(program.tuition_amount).toLocaleString()}`;

      const deadline = program.next_intake_date ?? 'Check official programme page';
      const documents = normalizeUniversityDocuments(admissionReq?.required_documents ?? []);
      const embassy = 'Verify current consular guidance with the destination country';
      const applicationLink = program.application_url ?? program.source_url;

      return {
        id: index + 1,
        name: programName,
        country: countryName,
        city,
        degreeLevel,
        languageRequirement,
        fieldArea,
        requiredGrade,
        tuition,
        deadline,
        documents,
        embassy,
        applicationLink,
      } satisfies UniversityRecord;
    })
    .filter((program): program is UniversityRecord => Boolean(program && program.name && program.applicationLink));
};

const UNIVERSITY_POOL: UniversityRecord[] = [
  { id: 1, name: 'University of Hamburg', country: 'Germany', city: 'Hamburg', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Computer Science', requiredGrade: 75, tuition: '€0-€1,500 / year', deadline: '15 July 2026', documents: ['Passport', 'Transcript', 'Motivation letter', 'English proof'], embassy: 'German Embassy, Abuja', applicationLink: 'https://www.uni-hamburg.de/en', },
  { id: 2, name: 'University of Amsterdam', country: 'Netherlands', city: 'Amsterdam', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Data Science', requiredGrade: 80, tuition: '€2,000-€4,000 / year', deadline: '1 July 2026', documents: ['Passport', 'Transcript', 'CV', 'English proficiency'], embassy: 'Netherlands Embassy, Nairobi', applicationLink: 'https://www.uva.nl/en', },
  { id: 3, name: 'KU Leuven', country: 'Belgium', city: 'Leuven', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Engineering', requiredGrade: 78, tuition: '€1,200-€2,500 / year', deadline: '15 June 2026', documents: ['Passport', 'Certificate', 'Academic records'], embassy: 'Belgian Embassy, Accra', applicationLink: 'https://www.kuleuven.be/english', },
  { id: 4, name: 'KTH Royal Institute of Technology', country: 'Sweden', city: 'Stockholm', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Engineering', requiredGrade: 82, tuition: '€10,000 / year', deadline: '15 October 2026', documents: ['Transcript', 'Statement of purpose', 'CV'], embassy: 'Swedish Embassy, Cairo', applicationLink: 'https://www.kth.se/en', },
  { id: 5, name: 'University of Copenhagen', country: 'Denmark', city: 'Copenhagen', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Biotechnology', requiredGrade: 79, tuition: '€5,000-€7,000 / year', deadline: '1 July 2026', documents: ['Passport', 'Transcript', 'Letter of recommendation'], embassy: 'Danish Embassy, Johannesburg', applicationLink: 'https://www.ku.dk/english', },
  { id: 6, name: 'University of Lisbon', country: 'Portugal', city: 'Lisbon', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Architecture', requiredGrade: 74, tuition: '€1,000-€2,000 / year', deadline: '30 June 2026', documents: ['Passport', 'Academic transcript', 'Portfolio'], embassy: 'Portuguese Embassy, Dakar', applicationLink: 'https://www.ulisboa.pt/en', },
  { id: 7, name: 'Aalto University', country: 'Finland', city: 'Espoo', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Computer Science', requiredGrade: 77, tuition: '€0-€1,500 / year', deadline: '31 July 2026', documents: ['Transcript', 'Passport', 'Motivation essay'], embassy: 'Finnish Embassy, Nairobi', applicationLink: 'https://www.aalto.fi/en', },
  { id: 8, name: 'University of Padua', country: 'Italy', city: 'Padua', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Biomedical Science', requiredGrade: 72, tuition: '€0-€2,000 / year', deadline: '30 June 2026', documents: ['Transcript', 'ID', 'Language proof'], embassy: 'Italian Embassy, Lagos', applicationLink: 'https://www.unipd.it/en', },
  { id: 9, name: 'University of Barcelona', country: 'Spain', city: 'Barcelona', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Economics', requiredGrade: 76, tuition: '€3,000-€6,000 / year', deadline: '20 June 2026', documents: ['Passport', 'Transcript', 'Recommendation letter'], embassy: 'Spanish Embassy, Accra', applicationLink: 'https://www.ub.edu/en', },
  { id: 10, name: 'University of Toulouse', country: 'France', city: 'Toulouse', degreeLevel: 'undergraduate', languageRequirement: 'French', fieldArea: 'Mechatronics', requiredGrade: 80, tuition: '€2,500-€5,000 / year', deadline: '1 July 2026', documents: ['Passport', 'Transcript', 'French level proof'], embassy: 'French Embassy, Yaoundé', applicationLink: 'https://www.univ-toulouse.fr', },
  { id: 11, name: 'University of Sheffield', country: 'United Kingdom', city: 'Sheffield', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Computer Science', requiredGrade: 78, tuition: '£12,000 / year', deadline: '31 July 2026', documents: ['Degree certificate', 'CV', 'Statement of purpose'], embassy: 'British High Commission, Lagos', applicationLink: 'https://www.sheffield.ac.uk', },
  { id: 12, name: 'Technical University of Darmstadt', country: 'Germany', city: 'Darmstadt', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Data Science', requiredGrade: 81, tuition: '€0-€2,000 / year', deadline: '25 July 2026', documents: ['Bachelor transcript', 'Passport', 'Motivation letter'], embassy: 'German Embassy, Nairobi', applicationLink: 'https://www.tu-darmstadt.de', },
  { id: 13, name: 'University of Groningen', country: 'Netherlands', city: 'Groningen', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Business Analytics', requiredGrade: 80, tuition: '€2,000-€4,000 / year', deadline: '1 August 2026', documents: ['Degree transcript', 'CV', 'Reference letters'], embassy: 'Netherlands Embassy, Pretoria', applicationLink: 'https://www.rug.nl', },
  { id: 14, name: 'University of Gothenburg', country: 'Sweden', city: 'Gothenburg', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Sustainable Energy', requiredGrade: 77, tuition: '€7,000-€10,000 / year', deadline: '15 August 2026', documents: ['Degree certificate', 'Portfolio', 'Passport'], embassy: 'Swedish Embassy, Accra', applicationLink: 'https://www.gu.se/en', },
  { id: 15, name: 'University of Bologna', country: 'Italy', city: 'Bologna', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Engineering', requiredGrade: 73, tuition: '€0-€2,000 / year', deadline: '1 September 2026', documents: ['Bachelor transcript', 'CV', 'Language test'], embassy: 'Italian Embassy, Cairo', applicationLink: 'https://www.unibo.it/en', },
  { id: 16, name: 'University of Valencia', country: 'Spain', city: 'Valencia', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Climate Science', requiredGrade: 76, tuition: '€3,000-€5,000 / year', deadline: '31 July 2026', documents: ['Transcript', 'Passport', 'Statement of purpose'], embassy: 'Spanish Embassy, Dakar', applicationLink: 'https://www.uv.es/en', },
  { id: 17, name: 'Ecole Polytechnique', country: 'France', city: 'Paris', degreeLevel: 'postgraduate', languageRequirement: 'French', fieldArea: 'Computer Science', requiredGrade: 83, tuition: '€5,000 / year', deadline: '20 June 2026', documents: ['Academic transcript', 'Research proposal', 'CV'], embassy: 'French Embassy, Yaoundé', applicationLink: 'https://www.polytechnique.edu', },
  { id: 18, name: 'University of Aberdeen', country: 'United Kingdom', city: 'Aberdeen', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Energy Systems', requiredGrade: 75, tuition: '£11,000 / year', deadline: '30 June 2026', documents: ['Degree certificate', 'Personal statement', 'Passport'], embassy: 'British High Commission, Accra', applicationLink: 'https://www.abdn.ac.uk', },
  { id: 19, name: 'University of Turku', country: 'Finland', city: 'Turku', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Public Policy', requiredGrade: 74, tuition: '€2,000-€6,000 / year', deadline: '15 July 2026', documents: ['Transcript', 'CV', 'Motivation letter'], embassy: 'Finnish Embassy, Cairo', applicationLink: 'https://www.utu.fi/en', },
  { id: 20, name: 'University of Mons', country: 'Belgium', city: 'Mons', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Industrial Engineering', requiredGrade: 78, tuition: '€1,200-€2,500 / year', deadline: '30 August 2026', documents: ['Diploma', 'Transcript', 'Passport'], embassy: 'Belgian Embassy, Lagos', applicationLink: 'https://web.umons.ac.be/en', },
  { id: 21, name: 'University of Debrecen', country: 'Hungary', city: 'Debrecen', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Computer Science', requiredGrade: 67, tuition: '€4,000-€6,000 / year', deadline: '31 July 2026', documents: ['Passport', 'Transcript', 'Letter of motivation'], embassy: 'Hungarian Embassy, Nairobi', applicationLink: 'https://www.unideb.hu/en' },
  { id: 22, name: 'Babeș-Bolyai University', country: 'Romania', city: 'Cluj-Napoca', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Business Administration', requiredGrade: 69, tuition: '€2,000-€4,500 / year', deadline: '16 July 2026', documents: ['Transcript', 'Passport', 'Study plan'], embassy: 'Romanian Embassy, Abuja', applicationLink: 'https://www.ubbcluj.ro/en' },
  { id: 23, name: 'Sofia University St. Kliment Ohridski', country: 'Bulgaria', city: 'Sofia', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Economics', requiredGrade: 66, tuition: '€1,800-€3,500 / year', deadline: '15 July 2026', documents: ['Passport', 'Secondary certificate', 'CV'], embassy: 'Bulgarian Embassy, Accra', applicationLink: 'https://www.uni-sofia.bg/en' },
  { id: 24, name: 'University of Novi Sad', country: 'Serbia', city: 'Novi Sad', degreeLevel: 'undergraduate', languageRequirement: 'English', fieldArea: 'Engineering', requiredGrade: 68, tuition: '€1,500-€3,000 / year', deadline: '18 July 2026', documents: ['Transcript', 'Passport', 'Recommendation'], embassy: 'Serbian Embassy, Lagos', applicationLink: 'https://www.uns.ac.rs/en/' },
  { id: 25, name: 'University of Pécs', country: 'Hungary', city: 'Pécs', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Public Health', requiredGrade: 71, tuition: '€3,500-€5,000 / year', deadline: '31 August 2026', documents: ['Bachelor transcript', 'CV', 'Statement of purpose'], embassy: 'Hungarian Embassy, Cairo', applicationLink: 'https://pte.hu/en' },
  { id: 26, name: 'Bucharest University of Economic Studies', country: 'Romania', city: 'Bucharest', degreeLevel: 'postgraduate', languageRequirement: 'English', fieldArea: 'Business Analytics', requiredGrade: 73, tuition: '€2,500-€4,000 / year', deadline: '20 August 2026', documents: ['Diploma', 'Transcript', 'Reference letter'], embassy: 'Romanian Embassy, Nairobi', applicationLink: 'https://www.ase.ro/en' },
].map((uni) => ({
  ...uni,
  degreeLevel: uni.degreeLevel as DegreeLevel,
  languageRequirement: uni.languageRequirement as LanguageRequirement,
  documents: normalizeUniversityDocuments(uni.documents),
}));

const getLocalFallbackPool = () =>
  import.meta.env.VITE_ENABLE_LOCAL_FALLBACK === 'true'
    ? UNIVERSITY_POOL
    : [];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const normalizeGradeScore = (rawGrade: string, scale: QualificationScale) => {
  if (!rawGrade.trim()) return 65;

  const text = rawGrade.toLowerCase().trim();
  const letterMap: Record<string, number> = {
    a1: 96,
    a: 90,
    a2: 88,
    b1: 82,
    b: 76,
    b2: 74,
    c1: 68,
    c: 62,
    c2: 60,
    d: 50,
    distinction: 95,
    'first class': 95,
    'upper second': 82,
    'second class upper': 82,
    'second class lower': 72,
    pass: 58,
  };

  if (letterMap[text]) return clamp(letterMap[text], 0, 100);

  const numericMatch = text.match(/(\d+(?:\.\d+)?)/g);
  if (!numericMatch) return 65;

  const value = Number(numericMatch[0]);
  const denominator = text.includes('/') && numericMatch.length > 1 ? Number(numericMatch[1]) : undefined;

  // Explicit fractions always take priority, regardless of qualification scale.
  // Examples: 14/20 -> 70, 12/15 -> 80, 3.8/4 -> 95.
  if (denominator && denominator > 0) {
    return clamp((value / denominator) * 100, 0, 100);
  }

  if (scale === 'waec' || scale === 'gce' || scale === 'bac') {
    if (value <= 20) return clamp((value / 20) * 100, 0, 100);
    if (value <= 100) return clamp(value, 0, 100);
  }

  if (scale === 'percent') {
    if (value <= 100) return clamp(value, 0, 100);
    return clamp((value / 10) * 10, 0, 100);
  }

  if (scale === 'other') {
    if (value <= 100) return clamp(value, 0, 100);
    return clamp((value / 20) * 100, 0, 100);
  }

  return clamp(value, 0, 100);
};

const getTuitionValue = (tuition: string) => {
  const numbers = (tuition.match(/\d+(?:[.,]\d+)?/g) ?? []).map((value) => Number(value.replace(',', '')));
  if (!numbers.length) return null;
  const numericValues = numbers.slice(0, 2);
  const average = numericValues.reduce((sum, value) => sum + value, 0) / numericValues.length;
  return average;
};

const getAffordabilityScore = (uni: UniversityRecord) => {
  const moderateCostCountries = ['Belgium', 'Romania', 'Hungary', 'Bulgaria', 'Serbia', 'Portugal', 'Italy', 'Spain', 'France'];
  const expensiveCountries = ['United Kingdom', 'Sweden', 'Denmark', 'Finland', 'Netherlands', 'Germany'];
  const tuitionValue = getTuitionValue(uni.tuition);

  if (tuitionValue == null) return 60;

  let score = 72;

  if (moderateCostCountries.includes(uni.country)) score += 22;
  if (expensiveCountries.includes(uni.country)) score -= 26;

  if (tuitionValue <= 2000) score += 18;
  else if (tuitionValue <= 5000) score += 10;
  else if (tuitionValue <= 8000) score += 2;
  else if (tuitionValue <= 12000) score -= 10;
  else score -= 24;

  return clamp(score, 0, 100);
};

const getAccessibilityScore = (uni: UniversityRecord) => {
  // No published/verified minimum grade = unknown, not difficult.
  if (uni.requiredGrade == null) return 70;

  let score = 70;

  if (uni.requiredGrade <= 72) score += 18;
  else if (uni.requiredGrade <= 78) score += 10;
  else if (uni.requiredGrade <= 82) score += 2;
  else score -= 10;

  if (['Belgium', 'Romania', 'Hungary', 'Bulgaria', 'Serbia', 'Portugal', 'Italy', 'France', 'Spain'].includes(uni.country)) {
    score += 12;
  }

  if (['United Kingdom', 'Sweden', 'Denmark', 'Finland', 'Netherlands', 'Germany'].includes(uni.country)) {
    score -= 12;
  }

  if (uni.languageRequirement === 'French') score += 8;
  if (uni.languageRequirement === 'English/French') score += 6;

  return clamp(score, 0, 100);
};

const getInstitutionSizeScore = (uni: UniversityRecord) => {
  const smallerNames = ['University of Debrecen', 'Babeș-Bolyai University', 'University of Pécs', 'University of Novi Sad', 'University of Mons', 'University of Toulouse', 'University of Lisbon', 'Sofia University St. Kliment Ohridski', 'Bucharest University of Economic Studies'];
  const regionalOrSpecialized = ['University of Debrecen', 'University of Pécs', 'University of Novi Sad', 'University of Mons', 'University of Toulouse', 'Sofia University St. Kliment Ohridski', 'Bucharest University of Economic Studies'];

  let score = 60;

  if (smallerNames.includes(uni.name)) score += 18;
  if (regionalOrSpecialized.includes(uni.name)) score += 12;

  if (uni.country === 'Belgium' || uni.country === 'Romania' || uni.country === 'Hungary' || uni.country === 'Bulgaria' || uni.country === 'Serbia') {
    score += 12;
  }

  return clamp(score, 0, 100);
};

const getLanguageReadiness = (studentLanguage: LanguageRequirement, requiredLanguage: LanguageRequirement) => {
  if (studentLanguage === 'Other' || requiredLanguage === 'Any') return 100;
  if (studentLanguage === requiredLanguage) return 100;
  if (studentLanguage === 'English/French' && (requiredLanguage === 'English' || requiredLanguage === 'French')) return 92;
  if (requiredLanguage === 'English/French' && (studentLanguage === 'English' || studentLanguage === 'French')) return 94;

  if (studentLanguage === 'French' && requiredLanguage === 'French') return 100;
  if (studentLanguage === 'French' && requiredLanguage === 'English/French') return 96;
  if (studentLanguage === 'French' && requiredLanguage === 'English') return 68;

  if (studentLanguage === 'English' && requiredLanguage === 'French') return 52;
  if (studentLanguage === 'English' && requiredLanguage === 'English') return 100;

  return 0;
};

const getFieldCloseness = (fieldOfInterest: string, programField: string) => {
  const normalizedField = fieldOfInterest.toLowerCase().trim();
  const normalizedProgramField = programField.toLowerCase().trim();

  if (!normalizedField) return 70;

  // Technical pathways take priority:
  // exact/related technical programmes -> management bridges -> exclusions.
  const pathwayMatch = getPathwayMatch(
    normalizedField,
    normalizedProgramField,
  );

  if (pathwayMatch !== 'unknown') {
    return getPathwayScore(
      normalizedField,
      normalizedProgramField,
    );
  }

  // Preserve the general matcher for fields not yet covered
  // by the technical pathway matrix.
  if (
    normalizedField.includes(normalizedProgramField) ||
    normalizedProgramField.includes(normalizedField)
  ) {
    return 100;
  }

  const fieldAliases: Record<string, string[]> = {
    'computer science': ['software', 'computer science', 'ai', 'data science', 'it'],
    engineering: ['engineering', 'mechanical', 'electrical', 'industrial', 'civil', 'systems'],
    'data science': ['data', 'analytics', 'statistics', 'ai', 'machine learning'],
    business: ['business', 'economics', 'finance', 'management'],
    health: ['biomedical', 'health', 'medical', 'science'],
    architecture: ['architecture', 'design', 'built environment'],
    energy: ['energy', 'sustainable', 'renewables', 'environment'],
  };

  const score = Object.entries(fieldAliases).find(([key, options]) => {
    const interest = normalizedField;

    return (
      key.includes(interest) ||
      options.some(
        (option) =>
          interest.includes(option) ||
          option.includes(interest),
      )
    );
  });

  if (score) return 85;

  return 65;
};

export default function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [route, setRoute] = useState<string>(getCurrentRoute());
  const [studentName, setStudentName] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('');
  const [targetLevel, setTargetLevel] = useState<DegreeLevel>('undergraduate');
  const [selectedQualType, setSelectedQualType] = useState('');
  const [rawGrade, setRawGrade] = useState('');
  const [fieldOfInterest, setFieldOfInterest] = useState('Computer Science');
  const [submitted, setSubmitted] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminAuthError, setAdminAuthError] = useState('');
  const [adminAuthLoading, setAdminAuthLoading] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [paymentReturnPending, setPaymentReturnPending] = useState(false);
  const [reportGeneratedAt, setReportGeneratedAt] = useState('');
  const [universityPool, setUniversityPool] = useState<UniversityRecord[]>(getLocalFallbackPool());

  const t = translations[locale];

  // Premium access is granted either by a verified admin role
  // or by the existing customer payment/unlock flow.
  const canViewPremium = isAdmin || isUnlocked;

  useEffect(() => {
    const supabaseClient = supabase;

    if (!supabaseClient) {
      setIsAdmin(false);
      return;
    }

    let active = true;

    const syncAdminRole = async (userId: string | null) => {
      if (!userId) {
        if (active) setIsAdmin(false);
        return;
      }

      const { data, error } = await supabaseClient
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.warn('[Auth] Unable to read admin role.', error);
        setIsAdmin(false);
        return;
      }

      setIsAdmin(data?.role === 'admin');
    };

    void supabaseClient.auth.getSession().then(({ data }) => {
      void syncAdminRole(data.session?.user.id ?? null);
    });

    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange((_event, session) => {
      void syncAdminRole(session?.user.id ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleAdminLogin = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!supabase) {
      setAdminAuthError('Supabase authentication is unavailable.');
      return;
    }

    setAdminAuthLoading(true);
    setAdminAuthError('');

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: adminEmail.trim(),
        password: adminPassword,
      });

      if (error || !data.user) {
        setAdminAuthError(
          error?.message ?? 'Unable to sign in.',
        );
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileError || profile?.role !== 'admin') {
        await supabase.auth.signOut();
        setIsAdmin(false);
        setAdminAuthError(
          'This account does not have administrator access.',
        );
        return;
      }

      setIsAdmin(true);
      setAdminPassword('');
      setAdminAuthOpen(false);
    } finally {
      setAdminAuthLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }

    setIsAdmin(false);
    setAdminPassword('');
    setAdminAuthError('');
    setAdminAuthOpen(false);
  };

  useEffect(() => {
    const handlePopState = () => setRoute(getCurrentRoute());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (nextRoute: string) => {
    window.history.pushState({}, '', nextRoute);
    setRoute(nextRoute);
  };

  const currentCountry = useMemo(
    () => COUNTRIES.find((country) => country.id === selectedCountry),
    [selectedCountry],
  );

  const availableQualTypes = useMemo(
    () => (currentCountry ? currentCountry.qualTypes.filter((qual) => qual.level === targetLevel) : []),
    [currentCountry, targetLevel],
  );

  const selectedQualification = useMemo(
    () => availableQualTypes.find((qual) => qual.id === selectedQualType) ?? availableQualTypes[0] ?? null,
    [availableQualTypes, selectedQualType],
  );

  useEffect(() => {
    if (!currentCountry) {
      setSelectedQualType('');
      return;
    }

    const fits = currentCountry.qualTypes.filter((qual) => qual.level === targetLevel);
    if (fits.length === 1) {
      setSelectedQualType(fits[0].id);
      return;
    }

    if (!fits.some((qual) => qual.id === selectedQualType)) {
      setSelectedQualType(fits[0]?.id ?? '');
    }
  }, [currentCountry, selectedQualType, targetLevel]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('success') === 'true' || params.get('unlocked') === 'true') {
      // A browser redirect is not proof of payment. Keep premium content locked
      // until a trusted server-side Stripe verification flow is implemented.
      setPaymentReturnPending(true);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadUniversityData = async () => {
      if (!hasSupabaseConfig || !supabase) {
        setUniversityPool(getLocalFallbackPool());
        return;
      }

      try {
        // Fetch programs with related institution and country data, plus admission requirements
        // Schema: programs -> institutions -> countries (via FK)
        //         programs -> admission_requirements (via FK)
        const programsResult = await supabase
          .from('programs')
          .select(
            `id, 
             name, 
             institution_id,
             field_of_study,
             degree_level,
             language,
             tuition_amount,
             tuition_currency,
             application_url,
             duration_months,
             next_intake_date,
             source_url,
             last_verified_at,
             is_verified,
             institutions(
               id,
               name,
               country_id,
               city,
               source_url,
               last_verified_at,
               is_verified,
               countries(id, name, iso_code)
             ),
             admission_requirements(
               id,
               program_id,
               min_grade_canonical,
               required_documents,
               source_url,
               last_verified_at,
               is_verified
             )`
          )
          .eq('is_verified', true);

        if (programsResult.error) {
          throw new Error(`Failed to fetch programs: ${programsResult.error.message}`);
        }

        const programRows = (programsResult.data ?? []) as SupabaseProgramRow[];

        if (!isMounted) return;

        if (programRows.length > 0) {
          const mappedPrograms = mapSupabaseProgramsToUniversityPool(programRows);
          if (mappedPrograms.length > 0) {
            setUniversityPool(mappedPrograms);
            return;
          }
        }

        setUniversityPool(getLocalFallbackPool());
      } catch (error) {
        if (!isMounted) return;

        const message = getSupabaseErrorMessage(error);
        console.warn('[Supabase] Live university data unavailable. Live verified university data unavailable.', {
          message,
          table: 'programs (with institutions and admission_requirements joins)',
        });

        setUniversityPool(getLocalFallbackPool());
      }
    };

    void loadUniversityData();

    return () => {
      isMounted = false;
    };
  }, []);

  const gradePlaceholder = selectedQualification
    ? selectedQualification.scale === 'waec'
      ? 'e.g. A1, B2, 14/20, or 78%'
      : selectedQualification.scale === 'gce'
        ? 'e.g. A, B, or 12/15'
        : selectedQualification.scale === 'bac'
          ? 'e.g. 15/20 or 82%'
          : 'e.g. 78% or 3.8/4.0'
    : 'e.g. 14/20 or 78%';

  const matches = useMemo<MatchResult[]>(() => {
    if (!selectedCountry || !selectedQualification || !rawGrade.trim()) {
      return [];
    }

    const normalizedGrade = normalizeGradeScore(rawGrade, selectedQualification.scale);
    const filtered = universityPool.filter((uni) => {
      // Degree level is a hard requirement.
      // Language readiness is handled by the scoring component below;
      // it must not remove an otherwise relevant programme entirely.
      return uni.degreeLevel === targetLevel;
    });

    const scored = filtered
      .map((uni) => {
        const languageComponent = getLanguageReadiness(selectedQualification.language, uni.languageRequirement);
        const fieldComponent = getFieldCloseness(fieldOfInterest, uni.fieldArea);
        const affordabilityComponent = getAffordabilityScore(uni);
        const accessibilityComponent = getAccessibilityScore(uni);
        const institutionSizeComponent = getInstitutionSizeScore(uni);
        const gradeMargin =
          uni.requiredGrade == null
            ? null
            : normalizedGrade - uni.requiredGrade;

        // If the university does not publish a verified minimum grade,
        // do not invent one and do not penalise the applicant.
        const gradeComponent =
          gradeMargin == null
            ? normalizedGrade
            : clamp(70 + gradeMargin * 2.5, 0, 100);
        const composite = clamp(
          gradeComponent * 0.34 +
            languageComponent * 0.2 +
            fieldComponent * 0.16 +
            affordabilityComponent * 0.14 +
            accessibilityComponent * 0.1 +
            institutionSizeComponent * 0.06,
          0,
          100,
        );
        const scoreGap = composite - 70;
        const tier: MatchResult['tier'] = scoreGap >= 3 ? 'Safety' : scoreGap < -2 ? 'Reach' : 'Match';

        let rationale = '';

        if (uni.requiredGrade == null) {
          rationale = locale === 'fr'
            ? `Aucun seuil académique minimum vérifié n’est publié pour ${uni.name}. Votre note n’est donc pas pénalisée artificiellement ; les autres critères vérifiés sont utilisés pour évaluer la correspondance.`
            : `No verified minimum academic grade is published for ${uni.name}. Your grade is therefore not artificially penalised; the other verified criteria are used to assess the match.`;
        } else if (tier === 'Safety') {
          rationale = locale === 'fr'
            ? `Votre profil est nettement au-dessus du seuil habituel pour ${uni.name}. C’est une option solide et peu risquée.`
            : `Your profile is comfortably above the usual threshold for ${uni.name}. This is a strong, low-risk option.`;
        } else if (tier === 'Match') {
          rationale = locale === 'fr'
            ? `Votre profil se situe près de la fourchette d’admission typique pour ${uni.name}. C’est une option compétitive mais réaliste.`
            : `Your profile sits near the typical admission band for ${uni.name}. This is a competitive but realistic option.`;
        } else {
          rationale = locale === 'fr'
            ? `Votre profil est en dessous du seuil habituel pour ${uni.name}. C’est un objectif ambitieux, mais possible avec une candidature plus forte.`
            : `Your profile sits below the usual threshold for ${uni.name}. This is a stretch but still possible with a stronger application.`;
        }

        return {
          ...uni,
          score: Math.round(composite),
          gradeComponent: Math.round(gradeComponent),
          languageComponent,
          fieldComponent,
          scoreGap: Number(scoreGap.toFixed(1)),
          tier,
          rationale,
        };
      })
      .sort((a, b) => b.score - a.score);

    // Geographic diversity:
    // try to include the best compatible option from
    // Hungary, Bulgaria, Poland and Romania when available.
    const priorityCountries = [
      'Hungary',
      'Bulgaria',
      'Poland',
      'Romania',
    ];

    const topMatches = scored.slice(0, 20);

    for (const country of priorityCountries) {
      const alreadyIncluded = topMatches.some(
        (match) => match.country === country
      );

      if (alreadyIncluded) continue;

      const bestFromCountry = scored.find(
        (match) => match.country === country
      );

      // Never fabricate a country result.
      if (!bestFromCountry) continue;

      if (topMatches.length < 20) {
        topMatches.push(bestFromCountry);
        continue;
      }

      // Replace the lowest-scoring non-priority result.
      // Existing priority-country matches are protected.
      const replaceCandidate = topMatches
        .map((match, index) => ({ match, index }))
        .filter(
          ({ match }) =>
            !priorityCountries.includes(match.country)
        )
        .sort(
          (a, b) =>
            a.match.score - b.match.score
        )[0];

      if (replaceCandidate) {
        topMatches[replaceCandidate.index] =
          bestFromCountry;
      }
    }

    return topMatches
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
  }, [fieldOfInterest, locale, rawGrade, selectedCountry, selectedQualification, targetLevel, universityPool]);

  const handleUnlock = () => {
    setIsUnlocked(false);
    setPaymentReturnPending(false);

    const reportRef = crypto.randomUUID();

    sessionStorage.setItem(
      'unimatch_pending_report',
      JSON.stringify({
        reportRef,
        studentName,
        selectedCountry,
        targetLevel,
        selectedQualType,
        rawGrade,
        fieldOfInterest,
        reportGeneratedAt,
      }),
    );

    const checkoutUrl = new URL(STRIPE_LINK);
    checkoutUrl.searchParams.set(
      'client_reference_id',
      reportRef,
    );

    // Use the same tab so the report can be restored
    // securely after Stripe redirects back.
    window.location.assign(checkoutUrl.toString());
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    const payment = params.get('payment');
    const sessionId = params.get('session_id');

    if (payment !== 'success' || !sessionId) {
      return;
    }

    setPaymentReturnPending(true);

    const stored = sessionStorage.getItem(
      'unimatch_pending_report',
    );

    if (!stored) {
      console.warn(
        '[Payment] No pending UniMatch report was found.',
      );
      return;
    }

    let report: {
      reportRef?: string;
      studentName?: string;
      selectedCountry?: string;
      targetLevel?: DegreeLevel;
      selectedQualType?: string;
      rawGrade?: string;
      fieldOfInterest?: string;
      reportGeneratedAt?: string;
    };

    try {
      report = JSON.parse(stored);
    } catch {
      console.warn('[Payment] Invalid pending report state.');
      return;
    }

    if (!report.reportRef) {
      console.warn('[Payment] Missing report reference.');
      return;
    }

    // Restore the candidate report in the same state
    // it had immediately before checkout.
    if (report.studentName != null)
      setStudentName(report.studentName);

    if (report.selectedCountry != null)
      setSelectedCountry(report.selectedCountry);

    if (report.targetLevel != null)
      setTargetLevel(report.targetLevel);

    if (report.selectedQualType != null)
      setSelectedQualType(report.selectedQualType);

    if (report.rawGrade != null)
      setRawGrade(report.rawGrade);

    if (report.fieldOfInterest != null)
      setFieldOfInterest(report.fieldOfInterest);

    if (report.reportGeneratedAt != null)
      setReportGeneratedAt(report.reportGeneratedAt);

    // Do not display the results page until React has restored
    // the qualification derived from the saved country/type.
    // Payment verification can happen immediately; submitted is
    // restored in a separate effect once the profile is complete.

    let active = true;

    const verifyPayment = async () => {
      if (!supabase) {
        console.warn(
          '[Payment] Supabase verification unavailable.',
        );
        return;
      }

      const { data, error } =
        await supabase.functions.invoke(
          'verify-stripe-session',
          {
            body: {
              session_id: sessionId,
              client_reference_id: report.reportRef,
            },
          },
        );

      if (!active) return;

      if (error || data?.paid !== true) {
        console.warn(
          '[Payment] Stripe payment could not be verified.',
          error ?? data,
        );
        return;
      }

      // This is the ONLY customer-payment path
      // that unlocks premium content.
      setIsUnlocked(true);
      setPaymentReturnPending(false);

      sessionStorage.removeItem(
        'unimatch_pending_report',
      );

      // Remove Stripe identifiers from the visible URL
      // after successful verification.
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('payment');
      cleanUrl.searchParams.delete('session_id');

      window.history.replaceState(
        {},
        '',
        `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`,
      );
    };

    void verifyPayment();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isPaymentReturn =
      params.get('payment') === 'success' &&
      Boolean(params.get('session_id'));

    if (
      isPaymentReturn &&
      selectedCountry &&
      selectedQualification &&
      rawGrade.trim()
    ) {
      setSubmitted(true);
    }
  }, [selectedCountry, selectedQualification, rawGrade]);

  const handleDownloadPdf = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const reportQrCodeUrl = useMemo(() => {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(baseUrl)}`;
  }, []);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setReportGeneratedAt(
      new Date().toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    );
    setSubmitted(true);
  };

  if (route === ROUTES.privacy) {
    return <PrivacyPolicy />;
  }

  if (route === ROUTES.terms) {
    return <Terms />;
  }

  if (route === ROUTES.contact) {
    return <Contact />;
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#f6f3ea_0%,_#f0ead8_20%,_#e9e0ce_100%)] text-slate-900">
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-[#071c2f]/95 text-white backdrop-blur-md shadow-[0_12px_30px_rgba(7,28,47,0.15)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/10 transition duration-200 hover:bg-white/15">
              <Globe className="h-5 w-5 text-emerald-300" />
            </div>
            <div className="text-base font-bold tracking-tight sm:text-lg">{t.brand}</div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <span className="hidden text-xs text-slate-300 md:block md:text-sm">{t.subBrand}</span>
            <div className="flex items-center gap-1 rounded-full border border-white/15 bg-white/5 p-1">
              <button
                type="button"
                onClick={() => setLocale('en')}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${locale === 'en' ? 'bg-white text-[#071c2f]' : 'text-slate-200'}`}
                aria-label="English"
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLocale('fr')}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${locale === 'fr' ? 'bg-white text-[#071c2f]' : 'text-slate-200'}`}
                aria-label="Français"
              >
                FR
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-12">
        {paymentReturnPending && (
          <div className="mx-auto mb-6 max-w-5xl rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-emerald-900 shadow-sm">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="text-sm font-semibold uppercase tracking-[0.14em]">Payment verification required</div>
                <div className="mt-1 text-base font-semibold">
                  Your payment return was received, but premium access remains locked until payment is verified securely.
                </div>
              </div>
            </div>
          </div>
        )}

        {!submitted ? (
          <div className="mx-auto max-w-5xl space-y-6">
            <div className="rounded-[30px] border border-slate-200 bg-white/90 p-5 shadow-[0_32px_80px_rgba(7,28,47,0.10)] backdrop-blur-xl ring-1 ring-slate-200/80 md:p-8">
              <div className="mb-8 text-center">
                <div className="mb-4 inline-flex items-center rounded-full border border-[#071c2f]/10 bg-[#071c2f] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-300 shadow-sm md:text-xs">
                  {t.platform}
                </div>
                <h1 className="text-4xl font-black tracking-[-0.06em] text-[#071c2f] sm:text-5xl md:text-6xl">
                  {t.heroTitle}
                </h1>
                <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-slate-600 md:text-lg">{t.heroCopy}</p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-600 sm:gap-3 sm:text-xs md:text-sm">
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">{locale === 'fr' ? 'Recommandations personnalisées' : 'Personalised recommendations'}</span>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">{locale === 'fr' ? 'Basé sur votre profil' : 'Based on your profile'}</span>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">{locale === 'fr' ? 'Conseils personnalisés' : 'Personalised guidance'}</span>
                </div>

                <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  
                  
                </div>
              </div>

              <section id="how-it-works" className="grid gap-4 md:grid-cols-3">
                {[
                  { title: locale === 'fr' ? '1. PARTAGEZ VOTRE PROFIL' : '1. SHARE YOUR PROFILE', description: locale === 'fr' ? 'Parlez-nous de votre parcours, de vos notes, de vos centres d’intérêt et de vos objectifs d’études.' : 'Tell us about your background, grades, interests, and study goals.' },
                  { title: locale === 'fr' ? '2. COMPAREZ VOTRE PROFIL' : '2. COMPARE YOUR FIT', description: locale === 'fr' ? 'Nous évaluons votre profil académique, vos préférences, votre budget et votre niveau de préparation.' : 'We assess your academic profile, preferences, affordability, and readiness.' },
                  { title: locale === 'fr' ? '3. DÉCOUVREZ VOS UNIVERSITÉS' : '3. DISCOVER YOUR MATCHES', description: locale === 'fr' ? 'Consultez vos recommandations universitaires personnalisées et les prochaines étapes.' : 'Review your personalised university recommendations and next steps.' },
                ].map((step) => (
                  <div key={step.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-5 transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-white hover:shadow-[0_14px_30px_rgba(7,28,47,0.06)]">
                    <div className="text-sm font-bold uppercase tracking-[0.12em] text-[#071c2f]">{step.title}</div>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{step.description}</p>
                  </div>
                ))}
              </section>
            </div>

            <form id="match-form" onSubmit={handleSubmit} className="mx-auto max-w-3xl rounded-[28px] border border-slate-200 bg-white/90 p-5 shadow-[0_25px_60px_rgba(7,28,47,0.08)] backdrop-blur-xl md:p-8">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">{t.fullName}</label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(event) => setStudentName(event.target.value)}
                  placeholder={locale === 'fr' ? 'Ex. Amina Diop' : 'e.g. Amina Diop'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">{t.homeCountry}</label>
                <select
                  value={selectedCountry}
                  onChange={(event) => setSelectedCountry(event.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-slate-900 shadow-sm outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                  required
                >
                  <option value="">{t.countryPlaceholder}</option>
                  {COUNTRIES.map((country) => (
                    <option key={country.id} value={country.id}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">{t.targetLevel}</label>
                <select
                  value={targetLevel}
                  onChange={(event) => setTargetLevel(event.target.value as DegreeLevel)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-slate-900 shadow-sm outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                >
                  <option value="undergraduate">{t.undergrad}</option>
                  <option value="postgraduate">{t.postgrad}</option>
                </select>
              </div>

              {selectedCountry && (
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    {t.qualificationSystem}
                    {availableQualTypes.length === 1 && <span className="ml-2 text-xs font-medium text-emerald-700">{t.autoMatched}</span>}
                  </label>

                  {availableQualTypes.length > 1 ? (
                    <select
                      value={selectedQualType}
                      onChange={(event) => setSelectedQualType(event.target.value)}
                      className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-slate-900 shadow-sm outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                      required
                    >
                      <option value="">{t.selectQualification}</option>
                      {availableQualTypes.map((qual) => (
                        <option key={qual.id} value={qual.id}>
                          {qual.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={selectedQualification?.name ?? ''}
                      disabled
                      className="w-full rounded-2xl border border-slate-300 bg-slate-100 px-4 py-3.5 text-slate-700 shadow-sm outline-none"
                    />
                  )}
                </div>
              )}

              {selectedCountry && selectedQualification && (
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">{t.academicGrade}</label>
                  <input
                    type="text"
                    value={rawGrade}
                    onChange={(event) => setRawGrade(event.target.value)}
                    placeholder={gradePlaceholder}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                    required
                  />
                  <p className="mt-2 text-xs text-slate-500">{locale === 'fr' ? 'Format de note adapté à' : 'Grade format adapted for'} {selectedQualification.name}.</p>
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">{t.fieldOfStudy}</label>
                <input
                  type="text"
                  value={fieldOfInterest}
                  onChange={(event) => setFieldOfInterest(event.target.value)}
                  placeholder={t.fieldPlaceholder}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                  required
                />
              </div>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#071c2f] px-6 py-4 text-base font-semibold text-white shadow-[0_18px_40px_rgba(7,28,47,0.2)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#0d2641]"
              >
                <span>{t.calculate}</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-col justify-between gap-4 rounded-[28px] border border-slate-200 bg-gradient-to-r from-[#071c2f] via-[#0c2644] to-[#0f2f52] p-6 text-white shadow-[0_25px_70px_rgba(7,28,47,0.18)] md:flex-row md:items-center">
              <div>
                <div className="text-sm font-semibold uppercase tracking-[0.15em] text-white/70">{t.results}</div>
                <h2 className="mt-1 text-2xl font-black text-white">{t.resultsTitle}</h2>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-200">
                  <span className="rounded-full bg-white/10 px-3 py-1 font-bold text-white ring-1 ring-white/10">{studentName || 'Applicant'}</span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-slate-200">
                    {locale === 'fr' ? 'Généré le' : 'Generated on'}: {reportGeneratedAt || new Date().toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-stretch gap-3 md:items-end">
                {!canViewPremium ? (
                  <button
                    type="button"
                    onClick={handleUnlock}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f3c66] px-5 py-3.5 font-semibold text-white shadow-[0_16px_35px_rgba(15,60,102,0.20)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#103d6d] md:w-auto"
                  >
                    <Lock className="h-4 w-4" />
                    {locale === 'fr' ? 'Payer €99 pour continuer' : 'Pay €99 to Continue'}
                  </button>
                ) : (
                  <div className="flex w-full flex-col gap-3 md:w-auto md:flex-row">
                    <button
                      type="button"
                      onClick={() => setIsPdfModalOpen(true)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold text-[#071c2f] transition duration-200 hover:-translate-y-0.5 hover:bg-slate-50"
                    >
                      Preview PDF Report
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-500"
                    >
                      <Download className="h-4 w-4" />
                      {t.pdf}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {matches.length > 0 ? (
                matches.map((match) => {
                  const lockedLabel = `${t.lockedUniversity} #${match.id}`;
                  const matchTier = match.tier === 'Safety' ? t.easy : match.tier === 'Match' ? t.moderate : t.hard;

                  return (
                    <div
                      key={match.id}
                      className="relative overflow-hidden rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_20px_50px_rgba(7,28,47,0.10)] transition duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_24px_60px_rgba(7,28,47,0.14)] sm:p-6"
                    >
                      <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-emerald-500 via-[#071c2f] to-amber-400" />

                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-bold uppercase tracking-[0.12em] ${
                            match.tier === 'Safety'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : match.tier === 'Match'
                                ? 'border-blue-200 bg-blue-50 text-blue-700'
                                : 'border-amber-200 bg-amber-50 text-amber-700'
                          }`}
                        >
                          {matchTier}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-black text-[#071c2f]">{match.score}%</span>
                      </div>

                      <div className="mt-5">
                        <h3 className="text-xl font-black text-[#071c2f]">
                          {canViewPremium ? match.name : `${lockedLabel} — ${t.europe}`}
                        </h3>
                        <div className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                          <MapPin className="h-4 w-4 text-[#071c2f]" />
                          <span>{canViewPremium ? `${match.city}, ${match.country}` : t.europe}</span>
                        </div>
                      </div>

                      {!canViewPremium && (
                        <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                          <span className="font-medium">🔒</span> {t.lockedPremiumCopy}
                        </div>
                      )}

                      {canViewPremium && (
                        <div className="mt-5 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 to-emerald-50/70 p-3 text-sm text-slate-700 shadow-sm">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-semibold">{t.score}</span>
                            <span className="font-black text-[#071c2f]">{match.score}/100</span>
                          </div>
                          <div className="mt-2 text-sm leading-6">{match.rationale}</div>
                        </div>
                      )}

                      {canViewPremium && (
                        <div className="mt-5 space-y-3 text-sm text-slate-700">
                          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                            <span className="text-slate-500">{t.exactBreakdown}</span>
                            <span className="font-semibold text-[#071c2f]">
                              {locale === 'fr' ? 'Note' : 'Grade'} {match.gradeComponent} · {locale === 'fr' ? 'Langue' : 'Language'} {match.languageComponent} · {locale === 'fr' ? 'Domaine' : 'Field'} {match.fieldComponent}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">{t.tuition}</span>
                            <span className="font-semibold text-[#071c2f]">
                              {getTuitionValue(match.tuition) == null
                                ? locale === 'fr'
                                  ? "Vérifiez sur le site de l’université"
                                  : 'Check university website'
                                : match.tuition}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">{t.intake}</span>
                            <span className="font-semibold text-[#071c2f]">{match.deadline}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">{t.embassy}</span>
                            <span className="max-w-[50%] text-right font-semibold text-[#071c2f]">{match.embassy}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">{t.docs}</span>
                            <span className="font-semibold text-[#071c2f]">{match.documents.join(', ')}</span>
                          </div>
                        </div>
                      )}

                      {!canViewPremium && (
                        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm">
                          <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-center text-white">
                            <div className="mb-2 flex justify-center">
                              <Lock className="h-5 w-5 text-amber-300" />
                            </div>
                            <div className="text-sm font-semibold">{t.lockedPremium}</div>
                            <div className="mt-1 text-xs text-slate-200">{t.lockedPremiumCopy}</div>
                          </div>
                        </div>
                      )}

                      {canViewPremium && (
                        <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
                          <span className="text-xs uppercase tracking-[0.12em] text-slate-500">{t.application}</span>
                          <a
                            href={match.applicationLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 text-sm font-semibold text-[#071c2f] hover:text-emerald-700"
                          >
                            {t.viewApp}
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="col-span-full rounded-[24px] border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
                  {universityPool.length === 0 ? t.noVerifiedMatches : t.completeForm}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white/70 px-4 py-5 text-center text-xs text-slate-500 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 md:flex-row">
          <div className="font-medium text-slate-600">© 2026 20 Best University Matches</div>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <button type="button" onClick={() => navigateTo(ROUTES.privacy)} className="transition hover:text-slate-700">Privacy Policy</button>
            <button type="button" onClick={() => navigateTo(ROUTES.terms)} className="transition hover:text-slate-700">Terms of Use</button>
            <button type="button" onClick={() => navigateTo(ROUTES.contact)} className="transition hover:text-slate-700">Contact / Support</button>
            {isAdmin ? (
              <button
                type="button"
                onClick={() => void handleAdminLogout()}
                className="font-semibold text-slate-700 transition hover:text-slate-950"
              >
                Admin · Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAdminAuthError('');
                  setAdminAuthOpen(true);
                }}
                className="font-semibold text-slate-700 transition hover:text-slate-950"
              >
                Admin
              </button>
            )}
          </div>
        </div>
      </footer>

      {adminAuthOpen && !isAdmin && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleAdminLogin}
            className="w-full max-w-md rounded-[28px] border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="mb-6">
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                Administrator
              </div>
              <h3 className="mt-2 text-2xl font-black text-[#071c2f]">
                Admin sign in
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Sign in with your administrator account to view premium results without payment.
              </p>
            </div>

            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Email
                </span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={adminEmail}
                  onChange={(event) => setAdminEmail(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-slate-500"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Password
                </span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={adminPassword}
                  onChange={(event) => setAdminPassword(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-slate-500"
                />
              </label>

              {adminAuthError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {adminAuthError}
                </div>
              )}
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setAdminPassword('');
                  setAdminAuthError('');
                  setAdminAuthOpen(false);
                }}
                className="flex-1 rounded-xl border border-slate-300 px-4 py-3 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={adminAuthLoading}
                className="flex-1 rounded-xl bg-[#071c2f] px-4 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {adminAuthLoading ? 'Signing in…' : 'Sign in'}
              </button>
            </div>
          </form>
        </div>
      )}

      {isPdfModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[28px] border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="flex-1 pl-1">
                <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">European University Pathway Report</div>
                <h3 className="mt-2 text-2xl font-black text-[#071c2f]">Candidate Profile Summary</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPdfModalOpen(false)}
                className="shrink-0 rounded-full border border-slate-300 px-3 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <div className="space-y-8">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <div className="mb-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Candidate</div>
                    <div className="mt-1 text-2xl font-black text-[#071c2f]">{studentName || 'Applicant'}</div>
                    <div className="mt-1 text-sm text-slate-600">{fieldOfInterest}</div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div style={{ textAlign: 'center', marginTop: 20 }}>
                      <img
                        src={reportQrCodeUrl}
                        alt="QR code to open this site on mobile"
                        style={{ width: '100px', height: '100px', border: '1px solid #ddd', padding: '4px', borderRadius: '8px' }}
                      />
                      <p style={{ fontSize: '10px', color: '#666', marginTop: '5px' }}>Open this site on mobile</p>
                    </div>
                    <div className="text-right">
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-emerald-700">
                        Passport Pathway Report
                      </span>
                      <div className="mt-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                        Generated: {reportGeneratedAt || new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Metric</th>
                        <th className="px-4 py-3 font-semibold">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white text-slate-700">
                      <tr>
                        <td className="px-4 py-3 font-medium">Country of origin</td>
                        <td className="px-4 py-3">{currentCountry?.name ?? 'Not selected'}</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium">Qualification type</td>
                        <td className="px-4 py-3">{selectedQualification?.name ?? 'Not selected'}</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium">Academic grade</td>
                        <td className="px-4 py-3">{rawGrade || 'Not provided'}</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium">Target level</td>
                        <td className="px-4 py-3">{targetLevel}</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium">Top match score</td>
                        <td className="px-4 py-3">{matches[0]?.score ?? 0}/100</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-6">
                {matches.map((match) => (
                  <div key={match.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">University Match #{match.id}</div>
                        <div className="mt-1 text-xl font-black text-[#071c2f]">{match.name}</div>
                        <div className="mt-1 text-sm text-slate-600">{match.city}, {match.country}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Score</div>
                        <div className="mt-1 text-2xl font-black text-[#071c2f]">{match.score}</div>
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-3 rounded-xl bg-slate-50 p-4">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Tier</div>
                          <div className="mt-1 font-bold text-slate-800">{match.tier}</div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Match rationale</div>
                          <div className="mt-1 text-sm text-slate-700">{match.rationale}</div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Tuition</div>
                          <div className="mt-1 font-semibold text-slate-800">
                            {getTuitionValue(match.tuition) == null
                              ? locale === 'fr'
                                ? "Vérifiez sur le site de l’université"
                                : 'Check university website'
                              : match.tuition}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 rounded-xl bg-slate-50 p-4">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Intake deadline</div>
                          <div className="mt-1 font-semibold text-slate-800">{match.deadline}</div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Local embassy / consulate</div>
                          <div className="mt-1 text-sm text-slate-800">{match.embassy}</div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Application link</div>
                          <a href={match.applicationLink} target="_blank" rel="noreferrer" className="mt-1 inline-flex text-sm font-semibold text-[#071c2f] underline">
                            {match.applicationLink}
                          </a>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-emerald-50/60 p-4">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Document checklist</div>
                        <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-700">
                          Required
                        </span>
                      </div>
                      <ul className="grid gap-2.5 text-sm text-slate-700 md:grid-cols-2">
                        {normalizeUniversityDocuments(match.documents).map((document) => (
                          <li key={document} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-2.5 py-2 shadow-sm">
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-black text-white">
                              ✓
                            </span>
                            <span className="font-medium">{document}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
