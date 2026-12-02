import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Award, BookOpen, CalendarDays, Check, ChevronDown, Copy, Download, ExternalLink, Globe, GraduationCap, Lock, MapPin, Search, SlidersHorizontal, UserRound } from 'lucide-react';
import { supabase } from './lib/supabaseClient';
import { detectVisitorCountry, fetchEuroRates, formatLocalPrice, getCurrencyForCountry } from './lib/localCurrency';
import PrivacyPolicy from './pages/PrivacyPolicy';
import Terms from './pages/Terms';
import Contact from './pages/Contact';
import DestinationSelector, { getTargetCountryCodes, isStudyDestination, type StudyDestination } from './DestinationSelector';
import { getResultsTitle } from './resultsTitle';
import {
  getDesiredFieldOptions,
  getPathwayMatch,
  getPathwayScore,
} from './fieldPathways';

type DegreeLevel = 'undergraduate' | 'postgraduate';
type QualificationScale = 'waec' | 'gce' | 'bac' | 'kcse' | 'percent' | 'gpa4' | 'gpa5' | 'other';
type LanguageRequirement = 'English' | 'French' | 'English/French' | 'Other' | 'Any' | 'Unknown';
type Locale = 'en' | 'fr';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

type QualificationType = {
  id: string;
  name: string;
  level: DegreeLevel;
  scale: QualificationScale;
  scaleOptions?: QualificationScale[];
  language: LanguageRequirement;
};

const QUALIFICATION_LABELS: Record<string, { en: string; fr: string }> = {
  'WAEC / WASSCE': { en: 'WAEC / WASSCE', fr: 'WAEC / WASSCE' },
  'NECO Senior School Certificate': {
    en: 'NECO Senior School Certificate',
    fr: 'Certificat de fin d’études secondaires NECO',
  },
  'WASSCE': { en: 'WASSCE', fr: 'WASSCE' },
  'Baccalauréat': { en: 'Baccalauréat', fr: 'Baccalauréat' },
  'GCE Advanced Level': { en: 'GCE Advanced Level', fr: 'GCE Advanced Level' },
  'Licence / Bachelor Degree': {
    en: 'Licence (Bachelor’s degree)',
    fr: 'Licence (diplôme de premier cycle)',
  },
  'Bachelor Degree / Transcript': {
    en: 'Bachelor’s degree / transcript',
    fr: 'Licence / relevé de notes',
  },
  'Bachelor Degree / Diploma': {
    en: 'Bachelor’s degree / diploma',
    fr: 'Licence / diplôme',
  },
  'Bachelor Degree': { en: 'Bachelor’s degree', fr: 'Licence' },
  "Master's Degree": { en: 'Master’s degree', fr: 'Master' },
  'PhD / Doctorate (already completed)': {
    en: 'Doctorate (PhD)',
    fr: 'Doctorat (PhD)',
  },
  'MBA': { en: 'MBA', fr: 'MBA' },
  'KCSE': { en: 'KCSE', fr: 'KCSE' },
  'Uganda Advanced Certificate of Education (UACE)': {
    en: 'Uganda Advanced Certificate of Education (UACE)',
    fr: 'Certificat ougandais d’études avancées (UACE)',
  },
  'ACSEE / Advanced Level': {
    en: 'ACSEE / Advanced Level',
    fr: 'ACSEE / niveau avancé',
  },
  'National Senior Certificate (NSC)': {
    en: 'National Senior Certificate (NSC)',
    fr: 'Certificat national de fin d’études secondaires (NSC)',
  },
  'Thanaweya Amma / Secondary Certificate': {
    en: 'Thanaweya Amma / secondary certificate',
    fr: 'Thanaweya Amma / certificat secondaire',
  },
  'Advanced Level / Secondary Certificate': {
    en: 'Advanced Level / secondary certificate',
    fr: 'Niveau avancé / certificat secondaire',
  },
  'Bachelor Degree / Equivalent': {
    en: 'Bachelor’s degree / equivalent',
    fr: 'Licence ou équivalent',
  },
  'Master\'s Degree / Equivalent': {
    en: 'Master’s degree / equivalent',
    fr: 'Master ou équivalent',
  },
  'Secondary school qualification / Other': {
    en: 'Secondary school qualification / other',
    fr: 'Diplôme d’études secondaires / autre',
  },
};

const PRIOR_QUALIFICATION_OPTIONS = [
  {
    id: 'baccalaureat',
    name: 'Baccalauréat',
    sourceLevel: 'undergraduate',
    matches: (name: string) => name.toLocaleLowerCase().includes('baccalauréat'),
  },
  {
    id: 'gce-advanced-level',
    name: 'GCE Advanced Level',
    sourceLevel: 'undergraduate',
    matches: (name: string) => {
      const normalized = name.toLocaleLowerCase();
      return normalized.includes('gce') || normalized.includes('advanced level');
    },
  },
  {
    id: 'licence',
    name: 'Licence / Bachelor Degree',
    sourceLevel: 'postgraduate',
    matches: (name: string) => {
      const normalized = name.toLocaleLowerCase();
      return normalized.includes('licence') || normalized.includes('bachelor');
    },
  },
  {
    id: 'master',
    name: "Master's Degree",
    sourceLevel: 'postgraduate',
    matches: (name: string) => name.toLocaleLowerCase().includes('master'),
  },
  {
    id: 'doctorate',
    name: 'PhD / Doctorate (already completed)',
    sourceLevel: 'postgraduate',
    matches: (name: string) => {
      const normalized = name.toLocaleLowerCase();
      return normalized.includes('phd') || normalized.includes('doctorate');
    },
  },
  {
    id: 'mba',
    name: 'MBA',
    sourceLevel: 'postgraduate',
    matches: (name: string) => name.toLocaleLowerCase().includes('mba'),
  },
] as const;

const getQualificationLabel = (qualification: QualificationType, locale: Locale) =>
  QUALIFICATION_LABELS[qualification.name]?.[locale] ?? qualification.name;

type SubjectGradeResult = {
  subject: string;
  grade: string;
};

type CountryOption = {
  id: string;
  name: string;
  qualTypes: QualificationType[];
};

type UniversityRecord = {
  id: number;
  name: string;
  universityName?: string;
  country: string;
  city: string;
  degreeLevel: DegreeLevel;
  languageRequirement: LanguageRequirement;
  fieldArea: string;
  requiredGrade: number | null;
  tuition: string;
  tuitionDetails?: string | null;
  tuitionLink?: string | null;
  deadline: string;
  documents: string[];
  embassy: string;
  applicationLink: string | null;
  admissionsLink?: string | null;
  universityWebsite?: string | null;
};

type RecommendationType =
  | 'exact'
  | 'related'
  | 'broader';

type MatchResult = UniversityRecord & {
  score: number;
  gradeComponent: number;
  languageComponent: number;
  fieldComponent: number;
  scoreGap: number;
  tier: 'Safety' | 'Match' | 'Reach';
  recommendationType: RecommendationType;
  rationale: string;
};

const normalizeApplicationUrl = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  const candidate = /^[a-z][a-z\d+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed.replace(/^\/\//, '')}`;

  try {
    const url = new URL(candidate);
    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
};

function WizardFieldLabel({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <span className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-slate-700 sm:text-sm">
      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200">
        {icon}
      </span>
      {children}
    </span>
  );
}

type StoredPaidReport = {
  reportRef: string;
  studentName?: string;
  selectedCountry?: string;
  studyDestinations?: StudyDestination[];
  targetCountryCodes?: string[];
  targetLevel?: DegreeLevel;
  selectedQualType?: string;
  rawGrade?: string;
  selectedGradeScale?: QualificationScale;
  studentLanguage?: LanguageRequirement;
  fieldOfInterest?: string;
  desiredFields?: string[];
  locale?: Locale;
  reportGeneratedAt?: string;
  verifiedSessionId?: string;
  verifiedAt?: string;
};

const STRIPE_LINK = import.meta.env.VITE_STRIPE_PAYMENT_LINK ||
  'https://buy.stripe.com/9B628reQUbaO3Gc3s48N202';
const CHECKOUT_REF_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.[A-Za-z0-9_-]{43}$/i;

const createStripeCheckoutUrl = (checkoutRef: string) => {
  if (!CHECKOUT_REF_PATTERN.test(checkoutRef) || !URL.canParse(STRIPE_LINK)) {
    return null;
  }

  const checkoutUrl = new URL(STRIPE_LINK);
  if (
    checkoutUrl.protocol !== 'https:' ||
    checkoutUrl.hostname !== 'buy.stripe.com'
  ) {
    return null;
  }

  checkoutUrl.searchParams.set('client_reference_id', checkoutRef);
  return checkoutUrl;
};

// Human-friendly report reference derived from the server-issued checkout
// reference. Nothing new is stored in Supabase: this is only an identifier
// the student can keep with their PDF or payment records.
const getReportReferenceCode = (checkoutRef: string) => {
  const nonce = checkoutRef.split('.')[0] ?? '';
  const compact = nonce.replace(/[^a-f0-9]/gi, '').toUpperCase();
  if (compact.length < 20) return '';

  const reference = compact.slice(0, 20).match(/.{1,4}/g)?.join('-') ?? '';
  return reference ? `UM-${reference}` : '';
};

const createAdminTestReportReferenceCode = () => {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    return '';
  }

  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const compact = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  const reference = compact.match(/.{1,4}/g)?.join('-') ?? '';
  return reference ? `UM-${reference}` : '';
};

const ROUTES = {
  home: '/',
  privacy: '/privacy-policy',
  terms: '/terms-of-use',
  contact: '/contact',
  admin: '/admin',
} as const;

const getCurrentRoute = () => {
  const pathname = window.location.pathname;
  if (pathname === ROUTES.privacy) return ROUTES.privacy;
  if (pathname === ROUTES.terms) return ROUTES.terms;
  if (pathname === ROUTES.contact) return ROUTES.contact;
  if (pathname === ROUTES.admin) return ROUTES.admin;
  return ROUTES.home;
};

const translations = {
  en: {
    brand: 'Digimatch',
    subBrand: 'Personalised university discovery & matching platform',
    platform: 'University Matching Platform',
    heroTitle: 'Find the right university for your next chapter.',
    heroCopy:
      'Share your study goals and academic background to discover programmes that fit. Choose a region or individual countries, including Ireland, the UK, the USA, Canada, France and Germany.',
    destinationCount: 'supported destinations',
    matchesCount: 'personalised matches',
    startYear: 'Preferred start year (optional)',
    startTerm: 'Preferred start term (optional)',
    academicContext: 'Your academic context',
    contextHelp: 'Used to tailor your university recommendations.',
    selectYear: 'Choose a year',
    selectTerm: 'Choose a term',
    fallTerm: 'Fall',
    winterTerm: 'Winter',
    springTerm: 'Spring',
    missingFields: 'Complete the required fields above to generate your matches.',
    fullName: 'Full Name',
    homeCountry: 'Country where your qualification was obtained',
    countryPlaceholder: 'Select a country',
    targetLevel: 'Target Degree Level',
    undergrad: 'Undergraduate',
    postgrad: 'Postgraduate',
    qualificationSystem: 'Qualification already obtained',
    autoMatched: 'Auto-matched',
    selectQualification: 'Select your qualification type',
    academicGrade: 'Academic result',
    gradingScale: 'Grading scale used by your institution',
    profileProgress: 'Profile completion',
    readyToMatch: 'Profile complete — ready to match',
    fieldOfStudy: 'Field of Study',
    fieldPlaceholder: 'e.g. Computer Science, Mechanical Engineering',
    calculate: 'Find My University Matches',
    results: 'Match results',
    resultsTitle: 'Your University Matches',
    unlock: 'Unlock Full Details & PDF Report ({price})',
    flashDiscount: 'Flash launch discount: {price} instead of 99 € — locked-in rate.',
    localCurrencyNote: 'Local conversion is indicative; final billing is processed in EUR via Stripe.',
    pdf: 'Download PDF Report',
    easy: 'Easy match',
    moderate: 'Moderate match',
    hard: 'Hard match',
    score: 'Match score',
    exactBreakdown: 'Exact breakdown',
    tuition: 'Tuition',
    intake: 'Intake',
    embassy: 'Local embassy',
    docs: 'Typical documents',
    application: 'Programme / Institution link',
    viewApp: 'View programme or institution page',
    completeForm: 'Complete the form to generate your university matches.',
    noVerifiedMatches: 'No verified university matches are available for this profile yet. Please check back as the live catalogue expands.',
    lockedUniversity: 'Locked University',
    europe: 'Europe',
    lockedPremium: 'Locked premium details',
    lockedPremiumCopy: 'Tuition information when available and links to programme or institution pages',
    languageToggleLabel: 'Language',
  },
  fr: {
    brand: 'Digimatch',
    subBrand: 'Plateforme personnalisée de découverte universitaire',
    platform: 'Plateforme de matching universitaire',
    heroTitle: 'Trouvez l’université qui accompagnera votre prochain chapitre.',
    heroCopy:
      'Indiquez vos objectifs et votre parcours académique pour découvrir des programmes adaptés. Choisissez une région ou des pays, notamment l’Irlande, le Royaume-Uni, les États-Unis, le Canada, la France et l’Allemagne.',
    destinationCount: 'destinations prises en charge',
    matchesCount: 'correspondances personnalisées',
    startYear: 'Année de rentrée souhaitée (facultatif)',
    startTerm: 'Session souhaitée (facultatif)',
    academicContext: 'Votre contexte académique',
    contextHelp: 'Ces informations permettent de personnaliser vos recommandations.',
    selectYear: 'Choisissez une année',
    selectTerm: 'Choisissez une session',
    fallTerm: 'Automne',
    winterTerm: 'Hiver',
    springTerm: 'Printemps',
    missingFields: 'Complétez les champs obligatoires ci-dessus pour obtenir vos résultats.',
    fullName: 'Nom complet',
    homeCountry: 'Pays où votre diplôme a été obtenu',
    countryPlaceholder: 'Choisissez un pays',
    targetLevel: 'Niveau d’études visé',
    undergrad: 'Licence / Premier cycle',
    postgrad: 'Master / Deuxième cycle',
    qualificationSystem: 'Diplôme déjà obtenu',
    autoMatched: 'Correspondance automatique',
    selectQualification: 'Sélectionnez votre système de diplôme',
    academicGrade: 'Résultat académique',
    gradingScale: 'Barème utilisé par votre établissement',
    profileProgress: 'Progression du profil',
    readyToMatch: 'Profil complet — prêt pour le matching',
    fieldOfStudy: 'Domaine d’études',
    fieldPlaceholder: 'ex. Informatique, Génie mécanique',
    calculate: 'Trouver mes universités',
    results: 'Résultats',
    resultsTitle: 'Vos correspondances universitaires',
    unlock: 'Débloquer les détails complets & rapport PDF ({price})',
    flashDiscount: 'Réduction flash : {price} au lieu de 99 € — tarif bloqué.',
    localCurrencyNote: 'La conversion locale est indicative ; le paiement final est traité en EUR via Stripe.',
    pdf: 'Télécharger le rapport PDF',
    easy: 'Très probable',
    moderate: 'Modéré',
    hard: 'Difficile',
    score: 'Score de correspondance',
    exactBreakdown: 'Détail exact',
    tuition: 'Frais de scolarité',
    intake: 'Date de rentrée',
    embassy: 'Ambassade locale',
    docs: 'Documents indicatifs',
    application: 'Lien programme / établissement',
    viewApp: 'Voir la page du programme ou de l’établissement',
    completeForm: 'Remplissez le formulaire pour générer vos matches universitaires.',
    noVerifiedMatches: 'Aucune correspondance universitaire vérifiée n’est encore disponible pour ce profil. Revenez bientôt pendant que le catalogue s’enrichit.',
    lockedUniversity: 'Université verrouillée',
    europe: 'Europe',
    lockedPremium: 'Détails premium verrouillés',
    lockedPremiumCopy: 'Informations sur les frais lorsqu’elles sont disponibles et liens vers le programme ou l’établissement',
    languageToggleLabel: 'Langue',
  },
} as const;

const PRIMARY_FIELD_LABELS_FR: Record<string, string> = {
  'Computer Science': 'Informatique',
  'Artificial Intelligence': 'Intelligence artificielle',
  'Data Science': 'Science des données',
  'Cybersecurity': 'Cybersécurité',
  'Software Engineering': 'Génie logiciel',
  'Information Technology': 'Technologies de l’information',
  'Business Administration': 'Administration des affaires',
  'Finance': 'Finance',
  'Economics': 'Économie',
  'Accounting': 'Comptabilité',
  'Marketing': 'Marketing',
  'Management': 'Gestion',
  'Mechanical Engineering': 'Génie mécanique',
  'Electrical Engineering': 'Génie électrique',
  'Civil Engineering': 'Génie civil',
  'Chemical Engineering': 'Génie chimique',
  'Biomedical Engineering': 'Génie biomédical',
  'Medicine': 'Médecine',
  'Nursing': 'Sciences infirmières',
  'Pharmacy': 'Pharmacie',
  'Public Health': 'Santé publique',
  'Psychology': 'Psychologie',
  'Law': 'Droit',
  'International Relations': 'Relations internationales',
  'Political Science': 'Science politique',
  'Education': 'Éducation',
  'Architecture': 'Architecture',
  'Environmental Science': 'Sciences de l’environnement',
  'Biology': 'Biologie',
  'Chemistry': 'Chimie',
  'Physics': 'Physique',
  'Mathematics': 'Mathématiques',
};

const FIELD_OF_INTEREST_OPTIONS = Object.keys(PRIMARY_FIELD_LABELS_FR);

const COUNTRIES: CountryOption[] = [
  {
    id: 'ng',
    name: 'Nigeria',
    qualTypes: [
      { id: 'ng-waec', name: 'WAEC / WASSCE', level: 'undergraduate', scale: 'waec', language: 'English' },
      { id: 'ng-neco', name: 'NECO Senior School Certificate', level: 'undergraduate', scale: 'waec', language: 'English' },
      { id: 'ng-bsc', name: 'Bachelor Degree / Transcript', level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
      { id: 'ng-master', name: "Master's Degree", level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
      { id: 'ng-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
      { id: 'ng-mba', name: 'MBA', level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
    ],
  },
  {
    id: 'gh',
    name: 'Ghana',
    qualTypes: [
      { id: 'gh-wassce', name: 'WASSCE', level: 'undergraduate', scale: 'waec', language: 'English' },
      { id: 'gh-degree', name: 'Bachelor Degree', level: 'postgraduate', scale: 'gpa4', scaleOptions: ['gpa4', 'percent'], language: 'English' },
      { id: 'gh-master', name: "Master's Degree", level: 'postgraduate', scale: 'gpa4', scaleOptions: ['gpa4', 'percent'], language: 'English' },
      { id: 'gh-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'gpa4', scaleOptions: ['gpa4', 'percent'], language: 'English' },
      { id: 'gh-mba', name: 'MBA', level: 'postgraduate', scale: 'gpa4', scaleOptions: ['gpa4', 'percent'], language: 'English' },
    ],
  },
  {
    id: 'cm',
    name: 'Cameroon',
    qualTypes: [
      { id: 'cm-bac', name: 'Baccalauréat', level: 'undergraduate', scale: 'bac', language: 'French' },
      { id: 'cm-gce', name: 'GCE Advanced Level', level: 'undergraduate', scale: 'gce', language: 'English' },
      { id: 'cm-licence', name: 'Licence / Bachelor Degree', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'English/French' },
      { id: 'cm-master', name: "Master's Degree", level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'English/French' },
      { id: 'cm-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'English/French' },
      { id: 'cm-mba', name: 'MBA', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'English/French' },
    ],
  },
  {
    id: 'sn',
    name: 'Senegal',
    qualTypes: [
      { id: 'sn-bac', name: 'Baccalauréat', level: 'undergraduate', scale: 'bac', language: 'French' },
      { id: 'sn-degree', name: 'Licence / Bachelor Degree', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
      { id: 'sn-master', name: "Master's Degree", level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
      { id: 'sn-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
      { id: 'sn-mba', name: 'MBA', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
    ],
  },
  {
    id: 'ci',
    name: 'Côte d’Ivoire',
    qualTypes: [
      { id: 'ci-bac', name: 'Baccalauréat', level: 'undergraduate', scale: 'bac', language: 'French' },
      { id: 'ci-degree', name: 'Licence / Bachelor Degree', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
      { id: 'ci-master', name: "Master's Degree", level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
      { id: 'ci-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
      { id: 'ci-mba', name: 'MBA', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
    ],
  },
  {
    id: 'bj',
    name: 'Benin',
    qualTypes: [
      { id: 'bj-bac', name: 'Baccalauréat', level: 'undergraduate', scale: 'bac', language: 'French' },
      { id: 'bj-degree', name: 'Licence / Bachelor Degree', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
      { id: 'bj-master', name: "Master's Degree", level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
      { id: 'bj-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
      { id: 'bj-mba', name: 'MBA', level: 'postgraduate', scale: 'bac', scaleOptions: ['bac', 'percent', 'gpa4'], language: 'French' },
    ],
  },
  {
    id: 'ke',
    name: 'Kenya',
    qualTypes: [
      { id: 'ke-kcse', name: 'KCSE', level: 'undergraduate', scale: 'kcse', language: 'English' },
      { id: 'ke-degree', name: 'Bachelor Degree / Transcript', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4', 'gpa5'], language: 'English' },
      { id: 'ke-master', name: "Master's Degree", level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4', 'gpa5'], language: 'English' },
      { id: 'ke-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4', 'gpa5'], language: 'English' },
      { id: 'ke-mba', name: 'MBA', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4', 'gpa5'], language: 'English' },
    ],
  },
  {
    id: 'ug',
    name: 'Uganda',
    qualTypes: [
      { id: 'ug-uace', name: 'Uganda Advanced Certificate of Education (UACE)', level: 'undergraduate', scale: 'gce', language: 'English' },
      { id: 'ug-degree', name: 'Bachelor Degree / Transcript', level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
      { id: 'ug-master', name: "Master's Degree", level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
      { id: 'ug-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
      { id: 'ug-mba', name: 'MBA', level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
    ],
  },
  {
    id: 'tz',
    name: 'Tanzania',
    qualTypes: [
      { id: 'tz-acsee', name: 'ACSEE / Advanced Level', level: 'undergraduate', scale: 'gce', language: 'English' },
      { id: 'tz-degree', name: 'Bachelor Degree / Transcript', level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
      { id: 'tz-master', name: "Master's Degree", level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
      { id: 'tz-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
      { id: 'tz-mba', name: 'MBA', level: 'postgraduate', scale: 'gpa5', scaleOptions: ['gpa5', 'gpa4', 'percent'], language: 'English' },
    ],
  },
  {
    id: 'za',
    name: 'South Africa',
    qualTypes: [
      { id: 'za-nsc', name: 'National Senior Certificate (NSC)', level: 'undergraduate', scale: 'percent', language: 'English' },
      { id: 'za-degree', name: 'Bachelor Degree / Diploma', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
      { id: 'za-master', name: "Master's Degree", level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
      { id: 'za-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
      { id: 'za-mba', name: 'MBA', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
    ],
  },
  {
    id: 'eg',
    name: 'Egypt',
    qualTypes: [
      { id: 'eg-thannawia', name: 'Thanaweya Amma / Secondary Certificate', level: 'undergraduate', scale: 'percent', language: 'English' },
      { id: 'eg-degree', name: 'Bachelor Degree', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
      { id: 'eg-master', name: "Master's Degree", level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
      { id: 'eg-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
      { id: 'eg-mba', name: 'MBA', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
    ],
  },
  {
    id: 'rw',
    name: 'Rwanda',
    qualTypes: [
      { id: 'rw-advanced', name: 'Advanced Level / Secondary Certificate', level: 'undergraduate', scale: 'gce', language: 'English' },
      { id: 'rw-degree', name: 'Bachelor Degree / Diploma', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
      { id: 'rw-master', name: "Master's Degree", level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
      { id: 'rw-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
      { id: 'rw-mba', name: 'MBA', level: 'postgraduate', scale: 'percent', scaleOptions: ['percent', 'gpa4'], language: 'English' },
    ],
  },
  {
    id: 'other',
    name: 'Other / International',
    qualTypes: [
      { id: 'intl-secondary', name: 'Secondary school qualification / Other', level: 'undergraduate', scale: 'other', scaleOptions: ['percent', 'bac', 'gpa4', 'gpa5', 'other'], language: 'Other' },
      { id: 'intl-bachelor', name: 'Bachelor Degree / Equivalent', level: 'postgraduate', scale: 'other', scaleOptions: ['percent', 'bac', 'gpa4', 'gpa5', 'other'], language: 'Other' },
      { id: 'intl-master', name: "Master's Degree / Equivalent", level: 'postgraduate', scale: 'other', scaleOptions: ['percent', 'bac', 'gpa4', 'gpa5', 'other'], language: 'Other' },
      { id: 'intl-phd', name: 'PhD / Doctorate (already completed)', level: 'postgraduate', scale: 'other', scaleOptions: ['percent', 'bac', 'gpa4', 'gpa5', 'other'], language: 'Other' },
      { id: 'intl-mba', name: 'MBA', level: 'postgraduate', scale: 'other', scaleOptions: ['percent', 'bac', 'gpa4', 'gpa5', 'other'], language: 'Other' },
    ],
  },
];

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

const WAEC_SUBJECTS = [
  'English Language',
  'General Mathematics',
  'Further Mathematics',
  'Biology',
  'Chemistry',
  'Physics',
  'Economics',
  'Government',
  'Geography',
  'Accounting',
  'Commerce',
  'Marketing',
  'Literature-in-English',
  'Computer Science',
  'Agriculture',
  'French',
  'History',
  'Religious Studies',
  'Other / not listed',
] as const;

const WAEC_GRADES = ['A1', 'B2', 'B3', 'C4', 'C5', 'C6', 'D7', 'E8', 'F9'] as const;
const GCE_GRADES = ['A', 'B', 'C', 'D', 'E', 'O', 'F'] as const;
const KCSE_GRADES = ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'E'] as const;
const DECIMAL_OPTIONS = Array.from({ length: 100 }, (_, index) => String(index).padStart(2, '0'));

const getGradeScaleLabel = (scale: QualificationScale, locale: Locale) => {
  const labels: Record<QualificationScale, { en: string; fr: string }> = {
    waec: { en: 'WAEC / WASSCE / NECO subject grades', fr: 'Notes WAEC / WASSCE / NECO par matière' },
    gce: { en: 'GCE / Advanced Level subject grades', fr: 'Notes GCE / Advanced Level par matière' },
    bac: { en: '20-point scale (/20)', fr: 'Barème sur 20 (/20)' },
    kcse: { en: 'KCSE letter grade', fr: 'Note alphabétique KCSE' },
    percent: { en: 'Percentage (%)', fr: 'Pourcentage (%)' },
    gpa4: { en: 'GPA / 4.00', fr: 'GPA / 4,00' },
    gpa5: { en: 'GPA / 5.00', fr: 'GPA / 5,00' },
    other: { en: 'Other / exact transcript format', fr: 'Autre / format exact du relevé' },
  };
  return labels[scale][locale];
};

const createInitialSubjectResults = (scale: QualificationScale): SubjectGradeResult[] => {
  if (scale === 'waec') {
    return [
      { subject: 'English Language', grade: '' },
      { subject: 'General Mathematics', grade: '' },
      { subject: '', grade: '' },
      { subject: '', grade: '' },
      { subject: '', grade: '' },
    ];
  }

  if (scale === 'gce') {
    return [
      { subject: '', grade: '' },
      { subject: '', grade: '' },
    ];
  }

  return [];
};

const serialiseSubjectResults = (results: SubjectGradeResult[]) =>
  results
    .filter((result) => result.subject && result.grade)
    .map((result) => `${result.subject}:${result.grade}`)
    .join('; ');

function NumericGradeDropdown({
  value,
  onChange,
  maxWhole,
  suffix,
  locale,
}: {
  value: string;
  onChange: (value: string) => void;
  maxWhole: number;
  suffix: string;
  locale: Locale;
}) {
  const match = value.match(/(\d{1,3})(?:[.,](\d{1,2}))?/);
  const whole = match?.[1] ?? '';
  const decimal = match?.[2]?.padEnd(2, '0').slice(0, 2) ?? '00';

  const update = (nextWhole: string, nextDecimal: string) => {
    if (!nextWhole) {
      onChange('');
      return;
    }

    const numericWhole = Number(nextWhole);
    const safeDecimal = numericWhole >= maxWhole ? '00' : nextDecimal;
    onChange(`${numericWhole}.${safeDecimal}${suffix}`);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
      <select
        value={whole}
        onChange={(event) => update(event.target.value, decimal)}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-900 outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
        aria-label={locale === 'fr' ? 'Partie entière de la note' : 'Whole-number grade'}
      >
        <option value="">--</option>
        {Array.from({ length: maxWhole + 1 }, (_, index) => index).map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>

      <select
        value={decimal}
        onChange={(event) => update(whole, event.target.value)}
        disabled={!whole || Number(whole) >= maxWhole}
        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-900 outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10 disabled:bg-slate-100"
        aria-label={locale === 'fr' ? 'Décimales de la note' : 'Grade decimals'}
      >
        {DECIMAL_OPTIONS.map((option) => (
          <option key={option} value={option}>.{option}</option>
        ))}
      </select>

      <span className="min-w-16 text-sm font-bold text-slate-600">{suffix}</span>
    </div>
  );
}

function SubjectGradeEditor({
  scale,
  results,
  onChange,
  locale,
}: {
  scale: 'waec' | 'gce';
  results: SubjectGradeResult[];
  onChange: (results: SubjectGradeResult[]) => void;
  locale: Locale;
}) {
  const minimum = scale === 'waec' ? 5 : 2;
  const maximum = scale === 'waec' ? 9 : 5;
  const rows = results.length > 0 ? results : createInitialSubjectResults(scale);
  const grades = scale === 'waec' ? WAEC_GRADES : GCE_GRADES;
  const completed = rows.filter((row) => row.subject && row.grade).length;

  const updateRow = (index: number, patch: Partial<SubjectGradeResult>) => {
    const next = rows.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row);
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
      {rows.map((row, index) => (
        <div key={`${index}-${row.subject}`} className="grid min-w-0 grid-cols-[minmax(0,1fr)_42px_24px] gap-1">
          <select
            value={row.subject}
            onChange={(event) => updateRow(index, { subject: event.target.value })}
            aria-label={`${locale === 'fr' ? 'Matière' : 'Subject'} ${index + 1}`}
            className="min-w-0 rounded-lg border border-slate-300 bg-white px-1.5 py-2 text-[10px] text-slate-900 outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
          >
            <option value="">{locale === 'fr' ? 'Sélectionner' : 'Select subject'}</option>
            {WAEC_SUBJECTS.map((subject) => (
              <option key={subject} value={subject}>{subject}</option>
            ))}
          </select>

          <select
            value={row.grade}
            onChange={(event) => updateRow(index, { grade: event.target.value })}
            aria-label={`${locale === 'fr' ? 'Note' : 'Grade'} ${index + 1}`}
            className="min-w-0 rounded-lg border border-slate-300 bg-white px-1 py-2 text-[10px] font-bold text-slate-900 outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
          >
            <option value="">--</option>
            {grades.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
          </select>

          <button
            type="button"
            onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}
            disabled={rows.length <= minimum}
            className="rounded-lg border border-slate-200 text-base font-bold text-slate-400 transition hover:border-red-200 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-25"
            aria-label={locale === 'fr' ? 'Supprimer cette matière' : 'Remove this subject'}
          >
            ×
          </button>
        </div>
      ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs font-semibold ${completed >= minimum ? 'text-emerald-700' : 'text-slate-500'}`}>
          {locale === 'fr'
            ? `${completed}/${minimum} résultats minimum complétés`
            : `${completed}/${minimum} minimum results completed`}
        </span>

        {rows.length < maximum && (
          <button
            type="button"
            onClick={() => onChange([...rows, { subject: '', grade: '' }])}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#071c2f] transition hover:bg-slate-50"
          >
            {locale === 'fr' ? '+ Ajouter une matière' : '+ Add subject'}
          </button>
        )}
      </div>
    </div>
  );
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const normalizeGradeScore = (rawGrade: string, scale: QualificationScale) => {
  if (!rawGrade.trim()) return 65;

  const text = rawGrade.toLowerCase().trim();

  const waecMap: Record<string, number> = {
    a1: 96,
    b2: 88,
    b3: 82,
    c4: 76,
    c5: 71,
    c6: 66,
    d7: 56,
    e8: 46,
    f9: 30,
  };

  const gceMap: Record<string, number> = {
    a: 95,
    b: 85,
    c: 75,
    d: 65,
    e: 55,
    o: 45,
    f: 30,
  };

  const kcsePoints: Record<string, number> = {
    a: 12,
    'a-': 11,
    'b+': 10,
    b: 9,
    'b-': 8,
    'c+': 7,
    c: 6,
    'c-': 5,
    'd+': 4,
    d: 3,
    'd-': 2,
    e: 1,
  };

  if (scale === 'kcse' && kcsePoints[text]) {
    return clamp((kcsePoints[text] / 12) * 100, 0, 100);
  }

  // Subject-by-subject exam results are stored as
  // "Subject:Grade; Subject:Grade". Average only the completed grades.
  if ((scale === 'waec' || scale === 'gce') && text.includes(':')) {
    const map = scale === 'waec' ? waecMap : gceMap;
    const scores = text
      .split(';')
      .map((entry) => entry.split(':').pop()?.trim() ?? '')
      .map((grade) => map[grade])
      .filter((score): score is number => typeof score === 'number');

    if (scores.length > 0) {
      return clamp(scores.reduce((sum, score) => sum + score, 0) / scores.length, 0, 100);
    }
  }

  if (scale === 'waec' && waecMap[text]) return waecMap[text];
  if (scale === 'gce' && gceMap[text]) return gceMap[text];

  const letterMap: Record<string, number> = {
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

  if (scale === 'bac') {
    if (value <= 20) return clamp((value / 20) * 100, 0, 100);
    if (value <= 100) return clamp(value, 0, 100);
  }

  if (scale === 'gpa4') {
    return clamp((value / 4) * 100, 0, 100);
  }

  if (scale === 'gpa5') {
    return clamp((value / 5) * 100, 0, 100);
  }

  if (scale === 'percent') {
    return clamp(value, 0, 100);
  }

  if (scale === 'other') {
    if (value <= 5) return clamp((value / 5) * 100, 0, 100);
    if (value <= 20) return clamp((value / 20) * 100, 0, 100);
    if (value <= 100) return clamp(value, 0, 100);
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

const isVerifiedOfficialUniversityLink = (link: string | null) => {
  if (!link) return false;

  try {
    const url = new URL(link);

    if (url.protocol !== 'https:') return false;

    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const path = url.pathname.toLowerCase();

    // Government/open-data/catalogue/aggregator domains are NOT counted
    // as university/application links in the premium report.
    const blockedDomains = [
      'radon.nauka.gov.pl',
      'polon.nauka.gov.pl',
      'nauka.gov.pl',
      'study.gov.pl',
      'studia.gov.pl',
      'hochschulkompass.de',
      'daad.de',
      'studyinfo.fi',
      'universityadmissions.se',
      'studielink.nl',
      'campusfrance.org',
      'monmaster.gouv.fr',
      'studyportals.com',
      'mastersportal.com',
      'bachelorsportal.com',
      'phdportal.com',
      'educations.com',
      'study.eu',
      'findamasters.com',
      'findabachelor.com',
      'hotcoursesabroad.com',
      'mastersstudies.com',
      'bachelorstudies.com',
    ];

    if (
      blockedDomains.some(
        (blocked) => host === blocked || host.endsWith(`.${blocked}`),
      )
    ) {
      return false;
    }

    if (
      host.startsWith('api.') ||
      host.startsWith('data.') ||
      host.includes('opendata') ||
      host.includes('open-data') ||
      host.endsWith('.europa.eu') ||
      /(^|\.)gov(\.|$)/.test(host) ||
      host.includes('.gouv.')
    ) {
      return false;
    }

    if (
      path.includes('/opendata/') ||
      path.includes('/open-data/') ||
      path.startsWith('/api/')
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
};


const normalizeUniversityLookupKey = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

type VerifiedOfficialUrl = {
  url: string;
  kind: 'programme' | 'university';
};

/**
 * Curated fallback URLs.
 * Add entries only after manual verification on the university's official domain.
 * This resolver is display/data enrichment only and does not affect matching.
 */
const VERIFIED_PROGRAM_URLS: Record<string, string> = {
  // Bocconi University — International Economics and Management
  'universita commerciale luigi bocconi di milano|international economics and management':
    'https://www.unibocconi.it/en/current-students/bachelor-programs/international-economics-and-management',
  'bocconi university|international economics and management':
    'https://www.unibocconi.it/en/current-students/bachelor-programs/international-economics-and-management',

  // University of Bonn — Law and Economics
  'rheinische friedrich wilhelms universitat bonn|law and economics':
    'https://www.uni-bonn.de/en/studying/degree-programs/degree-programs-a-z/law-and-economics-llb',
  'university of bonn|law and economics':
    'https://www.uni-bonn.de/en/studying/degree-programs/degree-programs-a-z/law-and-economics-llb',
  'university of regensburg|data science':
    'https://www.uni-regensburg.de/en/studies/prospective-students/study-programs/bachelor/data-science-bsc',
  'universitat regensburg|data science':
    'https://www.uni-regensburg.de/en/studies/prospective-students/study-programs/bachelor/data-science-bsc',

  'schiller international university|bachelor of science in computer science':
    'https://www.schiller.edu/programs/bachelor-of-science-in-computer-science/',
  'schiller international university paris campus|bachelor of science in computer science':
    'https://www.schiller.edu/programs/bachelor-of-science-in-computer-science/',

  'university of economics varna|data science':
    'https://ue-varna.bg/en/subject/5571',
  'ikonomicheski universitet varna|data science':
    'https://ue-varna.bg/en/subject/5571',

  'university of applied sciences st polten|data science and artificial intelligence':
    'https://www.ustp.at/en/study-programmes/computer-science-security/data-science-and-artificial-intelligence',
  'fachhochschule st polten gmbh|data science and artificial intelligence':
    'https://www.ustp.at/en/study-programmes/computer-science-security/data-science-and-artificial-intelligence',
  'hochschule fur angewandte wissenschaften st polten gmbh|data science and artificial intelligence':
    'https://www.ustp.at/en/study-programmes/computer-science-security/data-science-and-artificial-intelligence',
  'ustp university of applied sciences st polten|data science and artificial intelligence':
    'https://www.ustp.at/en/study-programmes/computer-science-security/data-science-and-artificial-intelligence',
};

const VERIFIED_UNIVERSITY_WEBSITES: Record<string, string> = {
  // St. Cyril and St. Methodius University of Veliko Tarnovo
  'st cyril and st methodius university of veliko tarnovo':
    'https://www.uni-vt.bg/eng/',
  'st cyril and st methodius university of veliko turnovo':
    'https://www.uni-vt.bg/eng/',
  'university of veliko tarnovo':
    'https://www.uni-vt.bg/eng/',
  // University of Vienna
  'universitat wien': 'https://www.univie.ac.at/',
  'university of vienna': 'https://www.univie.ac.at/',

  // Bocconi University
  'universita commerciale luigi bocconi di milano': 'https://www.unibocconi.it/',
  'universita commerciale luigi bocconi': 'https://www.unibocconi.it/',
  'bocconi university': 'https://www.unibocconi.it/',

  // University of Bonn
  'rheinische friedrich wilhelms universitat bonn': 'https://www.uni-bonn.de/',
  'university of bonn': 'https://www.uni-bonn.de/',

  // Lazarski University
  'uczelnia lazarskiego w warszawie': 'https://www.lazarski.pl/en',
  'uczelnia lazarskiego': 'https://www.lazarski.pl/en',
  'lazarski university': 'https://www.lazarski.pl/en',

  // Masaryk University
  'masarykova univerzita': 'https://www.muni.cz/',
  'masaryk university': 'https://www.muni.cz/',
  'university of regensburg': 'https://www.uni-regensburg.de/en/',
  'universitat regensburg': 'https://www.uni-regensburg.de/en/',

  'schiller international university': 'https://www.schiller.edu/',
  'schiller international university paris campus': 'https://www.schiller.edu/',

  'university of economics varna': 'https://ue-varna.bg/en/',
  'ikonomicheski universitet varna': 'https://ue-varna.bg/en/',

  'university of applied sciences st polten': 'https://www.ustp.at/en/',
  'fachhochschule st polten gmbh': 'https://www.ustp.at/en/',
  'hochschule fur angewandte wissenschaften st polten gmbh': 'https://www.ustp.at/en/',
  'ustp university of applied sciences st polten': 'https://www.ustp.at/en/',
};

const isVerifiedProviderWebsite = (link: string | null | undefined) => {
  if (!link) return false;

  try {
    const url = new URL(link);

    return (
      url.protocol === 'https:' &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
};

const getResolvedOfficialUrl = (
  match: Pick<
    UniversityRecord,
    'name' | 'universityName' | 'applicationLink' | 'universityWebsite'
  >,
): VerifiedOfficialUrl | null => {
  // Step 1: preserve an already-valid official link from the catalogue.
  if (isVerifiedOfficialUniversityLink(match.applicationLink)) {
    return {
      url: match.applicationLink as string,
      kind: 'programme',
    };
  }

  // Step 2: use the provider website stored in the canonical catalogue.
  // These URLs are populated only through the provider website verification
  // pipeline, so they are a stronger fallback than the old hard-coded map.
  if (isVerifiedProviderWebsite(match.universityWebsite)) {
    return {
      url: match.universityWebsite as string,
      kind: 'university',
    };
  }

  if (!match.universityName) {
    return null;
  }

  const universityKey = normalizeUniversityLookupKey(
    match.universityName,
  );
  const programmeKey = normalizeUniversityLookupKey(
    match.name,
  );

  // Step 3A: manually verified programme page.
  const programmeUrl =
    VERIFIED_PROGRAM_URLS[
      `${universityKey}|${programmeKey}`
    ];

  if (programmeUrl) {
    return {
      url: programmeUrl,
      kind: 'programme',
    };
  }

  // Step 3B: manually verified university homepage.
  const universityUrl =
    VERIFIED_UNIVERSITY_WEBSITES[universityKey];

  if (universityUrl) {
    return {
      url: universityUrl,
      kind: 'university',
    };
  }

  return null;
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

const getLanguageReadiness = (
  studentLanguage: LanguageRequirement,
  requiredLanguage: LanguageRequirement,
) => {
  // Missing catalogue language is uncertainty, not incompatibility.
  if (requiredLanguage === 'Unknown') return 70;

  // "Any" explicitly means no language restriction in our model.
  if (requiredLanguage === 'Any') return 100;

  // The applicant's "Other" value does not prove incompatibility.
  if (studentLanguage === 'Other') return 70;

  if (studentLanguage === requiredLanguage) return 100;

  if (
    studentLanguage === 'English/French' &&
    (
      requiredLanguage === 'English' ||
      requiredLanguage === 'French'
    )
  ) {
    return 92;
  }

  if (
    requiredLanguage === 'English/French' &&
    (
      studentLanguage === 'English' ||
      studentLanguage === 'French'
    )
  ) {
    return 94;
  }

  if (
    studentLanguage === 'French' &&
    requiredLanguage === 'English'
  ) {
    return 68;
  }

  if (
    studentLanguage === 'English' &&
    requiredLanguage === 'French'
  ) {
    return 52;
  }

  // A published language outside the current English/French
  // normalization is not evidence of zero readiness.
  if (requiredLanguage === 'Other') return 60;

  return 60;
};


const normalizeDesiredFieldText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Different universities often use different titles for programmes
 * belonging to the same academic family.
 *
 * These aliases broaden NAME recognition only.
 * They must never introduce unrelated academic subjects.
 */
const desiredFieldAliases: Record<string, string[]> = {
  'civil engineering': [
    'civil engineering',
    'civil and structural engineering',
    'civil infrastructure',
    'civil infrastructure engineering',
    'infrastructure engineering',
    'civil construction engineering',
  ],

  'structural engineering': [
    'structural engineering',
    'structural design',
    'structural mechanics',
    'structures engineering',
    'structural and civil engineering',
  ],

  'construction engineering': [
    'construction engineering',
    'civil construction engineering',
    'construction technology',
    'building construction engineering',
  ],

  'construction management': [
    'construction management',
    'construction project management',
    'construction and engineering management',
    'engineering and construction management',
    'construction economics and management',
    'built environment management',
  ],

  'building engineering': [
    'building engineering',
    'building services engineering',
    'building technology',
    'building and architectural engineering',
  ],

  'environmental engineering': [
    'environmental engineering',
    'environmental technology',
    'environmental systems engineering',
    'water and environmental engineering',
  ],

  'transportation engineering': [
    'transportation engineering',
    'transport engineering',
    'transport infrastructure',
    'mobility engineering',
  ],

  'geotechnical engineering': [
    'geotechnical engineering',
    'geotechnics',
    'soil engineering',
    'foundation engineering',
  ],

  'water engineering': [
    'water engineering',
    'water resources engineering',
    'hydraulic engineering',
    'water and environmental engineering',
  ],

  'data science': [
    'data science',
    'applied data science',
    'data analytics',
    'data engineering',
    'statistics and data science',
  ],

  'artificial intelligence': [
    'artificial intelligence',
    'ai engineering',
    'machine intelligence',
    'intelligent systems',
  ],

  'cybersecurity': [
    'cybersecurity',
    'cyber security',
    'information security',
    'network security',
    'security engineering',
  ],

  'software engineering': [
    'software engineering',
    'software development',
    'software systems engineering',
  ],

  'computer science': [
    'computer science',
    'computing science',
    'computer and information science',
  ],

  'business administration': [
    'business administration',
    'business management',
    'management and business administration',
  ],

  'finance': [
    'finance',
    'banking and finance',
    'financial management',
    'accounting and finance',
  ],

  'accounting': [
    'accounting',
    'accountancy',
    'accounting and finance',
  ],

  'public health': [
    'public health',
    'global public health',
    'community health',
    'population health',
  ],

  'international relations': [
    'international relations',
    'international affairs',
    'global affairs',
  ],
};

const genericAcademicWords = new Set([
  'engineering',
  'engineer',
  'management',
  'science',
  'sciences',
  'studies',
  'technology',
  'technologies',
  'systems',
  'programme',
  'program',
  'master',
  'masters',
  'msc',
  'bachelor',
  'bachelors',
  'bsc',
  'degree',
  'applied',
]);

const isStrictDesiredFieldMatch = (
  desiredField: string,
  ...programmeValues: string[]
) => {
  const desired = normalizeDesiredFieldText(desiredField);

  const programme = normalizeDesiredFieldText(
    programmeValues.filter(Boolean).join(' '),
  );

  if (!desired || !programme) {
    return false;
  }

  // Exact academic phrase.
  //
  // Broad single-word academic categories such as "management"
  // must not make every programme containing that word an
  // exact match.
  const desiredTokens = desired.split(' ');

  const genericStandaloneDesired =
    desiredTokens.length === 1 &&
    genericAcademicWords.has(desired);

  if (
    programme.includes(desired) &&
    !genericStandaloneDesired
  ) {
    return true;
  }

  if (
    genericStandaloneDesired &&
    programme === desired
  ) {
    return true;
  }

  // Explicit aliases from the same academic family.
  const aliases = desiredFieldAliases[desired] ?? [];

  if (
    aliases.some((alias) =>
      programme.includes(normalizeDesiredFieldText(alias)),
    )
  ) {
    return true;
  }

  // Controlled fallback:
  // generic words such as "engineering" alone never create a match.
  const distinctiveTokens = desired
    .split(' ')
    .filter(
      (token) =>
        token.length >= 3 &&
        !genericAcademicWords.has(token),
    );

  if (distinctiveTokens.length === 0) {
    return false;
  }

  const programmeTokens = new Set(programme.split(' '));

  return distinctiveTokens.every((token) =>
    programmeTokens.has(token),
  );
};

const getFieldCloseness = (fieldOfInterest: string, programField: string) => {
  const normalizedField = fieldOfInterest.toLowerCase().trim();
  const normalizedProgramField = programField.toLowerCase().trim();

  if (!normalizedField) return 70;

  // Missing programme field information must never become a
  // perfect match through ''.includes(...).
  if (!normalizedProgramField) return 65;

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
  //
  // Broad standalone fields such as "management" must not
  // receive 100 merely because that generic word occurs in
  // the programme title.
  const genericStandaloneField =
    !normalizedField.includes(' ') &&
    genericAcademicWords.has(normalizedField);

  if (
    !genericStandaloneField &&
    (
      normalizedField.includes(normalizedProgramField) ||
      normalizedProgramField.includes(normalizedField)
    )
  ) {
    return 100;
  }

  if (
    genericStandaloneField &&
    normalizedProgramField === normalizedField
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

  const matchingAliasFamily = Object.entries(
    fieldAliases,
  ).find(([key, options]) => {
    const interest = normalizedField;

    return (
      key.includes(interest) ||
      interest.includes(key) ||
      options.some(
        (option) =>
          interest.includes(option) ||
          option.includes(interest),
      )
    );
  });

  if (matchingAliasFamily) {
    const [, options] = matchingAliasFamily;

    const programmeMatchesAlias =
      options.some(
        (option) =>
          normalizedProgramField.includes(option) ||
          option.includes(normalizedProgramField),
      );

    if (programmeMatchesAlias) {
      return 85;
    }
  }

  return 65;
};

export default function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [route, setRoute] = useState<string>(getCurrentRoute());
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [isAppInstalled, setIsAppInstalled] = useState(false);
  const [isIosDevice, setIsIosDevice] = useState(false);
  const [studentName, setStudentName] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('');
  const [visitorCountryCode, setVisitorCountryCode] = useState<string | null>(null);
  const [euroRates, setEuroRates] = useState<Record<string, number> | null>(null);
  const [studyDestinations, setStudyDestinations] = useState<StudyDestination[]>([]);
  const [targetLevel, setTargetLevel] = useState<DegreeLevel>('undergraduate');
  const [selectedQualType, setSelectedQualType] = useState('');
  const [selectedGradeScale, setSelectedGradeScale] = useState<QualificationScale | ''>('');
  const [subjectGradeResults, setSubjectGradeResults] = useState<SubjectGradeResult[]>([]);
  const [rawGrade, setRawGrade] = useState('');
  const [fieldOfInterest, setFieldOfInterest] = useState('');
  const [fieldSearch, setFieldSearch] = useState('');
  const [desiredFields, setDesiredFields] = useState<string[]>([]);
  const [studyStartYear, setStudyStartYear] = useState('');
  const [studyStartTerm, setStudyStartTerm] = useState('');
  const [showMissingFields, setShowMissingFields] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminAuthError, setAdminAuthError] = useState('');
  const [adminAuthLoading, setAdminAuthLoading] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [paymentReturnPending, setPaymentReturnPending] = useState(false);
  const [reportGeneratedAt, setReportGeneratedAt] = useState('');
  const [reportCodeCopied, setReportCodeCopied] = useState(false);
  const [adminTestReportReferenceCode, setAdminTestReportReferenceCode] = useState('');
  const [paymentDisclosureAccepted, setPaymentDisclosureAccepted] = useState(false);
  const [secureMatches, setSecureMatches] = useState<MatchResult[] | null>(null);
  const [secureAdditionalOptions, setSecureAdditionalOptions] = useState<MatchResult[]>([]);
  const [secureCheckoutRef, setSecureCheckoutRef] = useState('');
  const [secureVerifiedOfficialLinkCount, setSecureVerifiedOfficialLinkCount] = useState<number | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [universityPool] = useState<UniversityRecord[]>(getLocalFallbackPool());

  const t = translations[locale];
  const localCurrency = getCurrencyForCountry(selectedCountry || visitorCountryCode);
  const localRate = localCurrency ? euroRates?.[localCurrency] : undefined;
  const localPriceLabel = `37 €${localCurrency && localRate
    ? ` (≈ ${formatLocalPrice(37, localCurrency, localRate, locale)})`
    : ''}`;
  const flashDiscountLabel = t.flashDiscount.replace('{price}', localPriceLabel);
  const hasLocalConversion = Boolean(localCurrency && localRate);

  useEffect(() => {
    let active = true;
    void detectVisitorCountry().then((countryCode) => {
      if (active) setVisitorCountryCode(countryCode);
    });
    void fetchEuroRates()
      .then((rates) => {
        if (active) setEuroRates(rates);
      })
      .catch((error: unknown) => {
        console.warn('[local-currency] Unable to load EUR exchange rates.', error);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const navigatorWithStandalone = window.navigator as Navigator & {
      standalone?: boolean;
    };
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      navigatorWithStandalone.standalone === true;
    const isAppleMobile =
      /iPhone|iPad|iPod/i.test(window.navigator.userAgent) ||
      (window.navigator.platform === 'MacIntel' &&
        window.navigator.maxTouchPoints > 1);
    setIsAppInstalled(isStandalone);
    setIsIosDevice(isAppleMobile);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsAppInstalled(true);
      setDeferredInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!installHelpOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setInstallHelpOpen(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [installHelpOpen]);

  const handleInstallClick = async () => {
    if (deferredInstallPrompt && !isAppInstalled) {
      try {
        await deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') setIsAppInstalled(true);
        setDeferredInstallPrompt(null);
      } catch (error) {
        console.error('[pwa] Unable to prompt for app installation.', error);
        setDeferredInstallPrompt(null);
        setInstallHelpOpen(true);
      }
      return;
    }

    setInstallHelpOpen(true);
  };

  const desiredFieldOptions = useMemo(
    () => getDesiredFieldOptions(fieldOfInterest),
    [fieldOfInterest],
  );

  const getAcademicFieldDisplayLabel = (value: string) => {
    if (locale !== 'fr' || !value) return value;

    return PRIMARY_FIELD_LABELS_FR[value]
      ?? getDesiredFieldOptions(fieldOfInterest).find((option) => option.value === value)?.labelFr
      ?? value;
  };

  const toggleDesiredField = (value: string) => {
    setDesiredFields((current) => {
      if (current.includes(value)) {
        return current.filter((field) => field !== value);
      }

      if (current.length >= 3) {
        return current;
      }

      return [...current, value];
    });
  };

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

      if (window.location.pathname === ROUTES.admin) {
        window.history.replaceState({}, '', ROUTES.home);
        setRoute(ROUTES.home);
      }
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

  useEffect(() => {
    if (route !== ROUTES.admin) return;

    if (isAdmin) {
      window.history.replaceState({}, '', ROUTES.home);
      setRoute(ROUTES.home);
      return;
    }

    setAdminAuthError('');
    setAdminAuthOpen(true);
  }, [route, isAdmin]);

  const navigateTo = (nextRoute: string) => {
    window.history.pushState({}, '', nextRoute);
    setRoute(nextRoute);
  };

  const currentCountry = useMemo(
    () => COUNTRIES.find((country) => country.id === selectedCountry),
    [selectedCountry],
  );

  const availableQualTypes = useMemo(
    () => {
      if (!currentCountry) return [];

      return PRIOR_QUALIFICATION_OPTIONS.flatMap((option): QualificationType[] => {
        const sourceQualification =
          currentCountry.qualTypes.find((qualification) =>
            option.matches(qualification.name),
          ) ??
          currentCountry.qualTypes.find(
            (qualification) => qualification.level === option.sourceLevel,
          );

        if (!sourceQualification) return [];

        return [{
          ...sourceQualification,
          id: `${currentCountry.id}-${option.id}`,
          name: option.name,
          level: targetLevel,
        }];
      });
    },
    [currentCountry, targetLevel],
  );

  const selectedQualification = useMemo(
    () =>
      availableQualTypes.find((qual) => qual.id === selectedQualType) ??
      currentCountry?.qualTypes.find((qual) => qual.id === selectedQualType) ??
      null,
    [availableQualTypes, currentCountry, selectedQualType],
  );

  const gradeScaleOptions = useMemo(
    () => selectedQualification
      ? (selectedQualification.scaleOptions?.length
        ? selectedQualification.scaleOptions
        : [selectedQualification.scale])
      : [],
    [selectedQualification],
  );

  const effectiveGradeScale: QualificationScale =
    selectedGradeScale || selectedQualification?.scale || 'other';

  const resetAcademicResult = (scale: QualificationScale | '' = '') => {
    setSelectedGradeScale(scale);
    setRawGrade('');
    setSubjectGradeResults(scale ? createInitialSubjectResults(scale) : []);
  };

  const handleQualificationCountryChange = (countryId: string) => {
    setSelectedCountry(countryId);
    setSelectedQualType('');
    resetAcademicResult('');
  };

  const handleTargetLevelChange = (level: DegreeLevel) => {
    setTargetLevel(level);
    setSelectedQualType('');
    resetAcademicResult('');
  };

  const handleQualificationTypeChange = (qualificationId: string) => {
    const qualification = availableQualTypes.find((qual) => qual.id === qualificationId);
    setSelectedQualType(qualificationId);
    resetAcademicResult(qualification?.scale ?? '');
  };

  const handleGradeScaleChange = (scale: QualificationScale) => {
    resetAcademicResult(scale);
  };

  const handleSubjectGradeResultsChange = (results: SubjectGradeResult[]) => {
    setSubjectGradeResults(results);
    setRawGrade(serialiseSubjectResults(results));
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('success') === 'true' || params.get('unlocked') === 'true') {
      // A browser redirect is not proof of payment. Keep premium content locked
      // until a trusted server-side Stripe verification flow is implemented.
      setPaymentReturnPending(true);
    }
  }, []);

  // Catalogue details are intentionally NOT loaded in the browser.
  // The secure-match Edge Function performs catalogue retrieval and ranking server-side.


  const manualGradePlaceholder = locale === 'fr'
    ? 'Saisissez exactement la note indiquée sur votre relevé'
    : 'Enter the grade exactly as shown on your transcript';

  const completedExamResultCount = useMemo(() => {
    if (subjectGradeResults.length > 0) {
      return subjectGradeResults.filter((result) => result.subject && result.grade).length;
    }

    if (rawGrade.includes(':')) {
      return rawGrade
        .split(';')
        .filter((entry) => entry.includes(':') && entry.split(':').pop()?.trim())
        .length;
    }

    return 0;
  }, [rawGrade, subjectGradeResults]);

  const minimumExamResults = effectiveGradeScale === 'waec'
    ? 5
    : effectiveGradeScale === 'gce'
      ? 2
      : 0;

  const academicResultComplete = minimumExamResults > 0
    ? completedExamResultCount >= minimumExamResults
    : Boolean(rawGrade.trim());

  const targetCountryCodes = useMemo(
    () => getTargetCountryCodes(studyDestinations),
    [studyDestinations],
  );

  const validFieldOfInterest = FIELD_OF_INTEREST_OPTIONS.includes(fieldOfInterest);
  const formProgressItems = [
    Boolean(studentName.trim()),
    Boolean(selectedCountry),
    studyDestinations.length > 0,
    Boolean(targetLevel),
    Boolean(selectedQualification),
    academicResultComplete,
    validFieldOfInterest,
    desiredFields.length > 0,
  ];
  const formProgress = Math.round(
    (formProgressItems.filter(Boolean).length / formProgressItems.length) * 100,
  );
  const formReady = formProgress === 100;
  const nextStudyStartYears = useMemo(() => {
    const firstUpcomingYear = new Date().getFullYear() + 1;
    return [firstUpcomingYear, firstUpcomingYear + 1, firstUpcomingYear + 2].map(String);
  }, []);

  const academicGradeDisplay = useMemo(() => {
    if ((effectiveGradeScale === 'waec' || effectiveGradeScale === 'gce') && rawGrade.includes(':')) {
      const entries = rawGrade.split(';').map((entry) => entry.trim()).filter(Boolean);
      const preview = entries.slice(0, 3).join(' · ');
      return entries.length > 3 ? `${preview} · +${entries.length - 3}` : preview;
    }

    return rawGrade;
  }, [effectiveGradeScale, rawGrade]);

  const localMatches = useMemo<MatchResult[]>(() => {
    if (!selectedCountry || !selectedQualification || !rawGrade.trim()) {
      return [];
    }

    const normalizedGrade = normalizeGradeScore(rawGrade, effectiveGradeScale);

    const compatiblePool = universityPool
      .filter((uni) => {
        // Degree level remains a hard requirement.
        if (uni.degreeLevel !== targetLevel) {
          return false;
        }

        // Global catalogue quality rule:
        // A recommendation is eligible only when UniMatch can resolve
        // a usable official programme/application URL or an official
        // provider website. This prevents any catalogue row without a
        // verified destination from reaching the Top 20 or a paid report.
        if (!getResolvedOfficialUrl(uni)) {
          return false;
        }

        const academicText = [
          uni.fieldArea,
          uni.name,
        ]
          .filter(Boolean)
          .join(' ');

        const pathwayMatch = getPathwayMatch(
          fieldOfInterest,
          academicText,
        );

        // Explicit pathway exclusions always win.
        return pathwayMatch !== 'excluded';
      })
      .map((uni) => {
        const academicText = [
          uni.fieldArea,
          uni.name,
        ]
          .filter(Boolean)
          .join(' ');

        const exact = desiredFields.some(
          (desiredField) =>
            isStrictDesiredFieldMatch(
              desiredField,
              uni.fieldArea,
              uni.name,
            ),
        );

        const pathwayMatch = getPathwayMatch(
          fieldOfInterest,
          academicText,
        );

        let recommendationType: RecommendationType;

        if (exact) {
          recommendationType = 'exact';
        } else if (
          pathwayMatch === 'direct' ||
          pathwayMatch === 'related' ||
          pathwayMatch === 'management'
        ) {
          recommendationType = 'related';
        } else {
          // The live catalogue query has already constrained this pool
          // using the candidate's field, desired fields and approved
          // pathway options. Rows that reach this point are therefore
          // broader academic alternatives, not fabricated exact matches.
          recommendationType = 'broader';
        }

        return {
          uni,
          recommendationType,
        };
      });

    const scored = compatiblePool
      .map(({ uni, recommendationType }) => {
        const languageComponent = getLanguageReadiness(selectedQualification.language, uni.languageRequirement);

        const academicText = [
          uni.fieldArea,
          uni.name,
        ]
          .filter(Boolean)
          .join(' ');

        const fieldComponent = getFieldCloseness(
          fieldOfInterest,
          academicText,
        );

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
        const scoreGap = composite - 75;

        const tier: MatchResult['tier'] =
          composite >= 75
            ? 'Safety'
            : composite >= 60
              ? 'Match'
              : 'Reach';

        let rationale = '';

        if (uni.requiredGrade == null) {
          rationale = locale === 'fr'
            ? `Aucun seuil académique minimum propre à ce programme n’est vérifié. Le score reflète la correspondance globale de votre profil avec ${uni.name} et non une probabilité d’admission.`
            : `No verified programme-specific minimum grade is available. The score reflects your overall profile fit with ${uni.name} and should not be interpreted as an admission probability.`;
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
          recommendationType,
          rationale,
        };
      })
      .sort((a, b) => b.score - a.score);

    // Final result composition only.
    // IMPORTANT: scoring, composite values and internal tiers are untouched.
    //
    // Goal:
    // - preserve geographic diversity across the selected destinations;
    // - prevent one country from dominating the 20 results;
    // - never fabricate a result: only compatible programmes already in
    //   `scored` can be selected.

    // Higher caps for the destinations we want to prioritise for affordability.
    // More expensive destinations remain represented, but cannot dominate.
    const countryCap = (country: string) => {
      if (country === 'Hungary') return 4;

      if (
        [
          'Poland',
          'Romania',
          'Bulgaria',
          'Lithuania',
          'Latvia',
          'Slovakia',
          'Croatia',
          'Czech Republic',
          'Czechia',
          'Slovenia',
          'Estonia',
        ].includes(country)
      ) {
        return 3;
      }

      return 2;
    };

    // Recommendation priority is strict:
    //   1. exact
    //   2. related
    //   3. broader
    //
    // Within every category, the existing score order and geographic
    // diversity rules remain in force.
    const exactMatches = scored.filter(
      (match) => match.recommendationType === 'exact'
    );

    const relatedMatches = scored.filter(
      (match) => match.recommendationType === 'related'
    );

    const broaderMatches = desiredFields.length > 0
      ? []
      : scored.filter(
          (match) => match.recommendationType === 'broader'
        );

    const selected: MatchResult[] = [];
    const selectedIds = new Set<number>();
    const countryCounts = new Map<string, number>();

    const addMatch = (
      match: MatchResult,
      ignoreCountryCap = false,
    ) => {
      if (
        selected.length >= 20 ||
        selectedIds.has(match.id)
      ) {
        return false;
      }

      const currentCount =
        countryCounts.get(match.country) ?? 0;

      if (
        !ignoreCountryCap &&
        currentCount >= countryCap(match.country)
      ) {
        return false;
      }

      selected.push(match);
      selectedIds.add(match.id);
      countryCounts.set(
        match.country,
        currentCount + 1,
      );

      return true;
    };

    const addCategory = (
      candidates: MatchResult[],
    ) => {
      if (selected.length >= 20) {
        return;
      }

      // PASS A:
      // Give different countries one place where possible.
      const representedInCategory =
        new Set<string>();

      for (const match of candidates) {
        if (selected.length >= 20) break;

        if (
          representedInCategory.has(match.country)
        ) {
          continue;
        }

        if (addMatch(match)) {
          representedInCategory.add(
            match.country,
          );
        }
      }

      // PASS B:
      // Fill the rest with the highest-scoring candidates in
      // this same recommendation category.
      for (const match of candidates) {
        if (selected.length >= 20) break;
        addMatch(match);
      }
    };

    // Never sacrifice an exact recommendation in favour of a
    // related/broader one merely to fill the list.
    addCategory(exactMatches);
    addCategory(relatedMatches);
    addCategory(broaderMatches);

    // Final safety pass:
    // if country caps alone prevent reaching 20, relax only those caps.
    // Academic category ordering remains exact -> related -> broader.
    if (selected.length < 20) {
      for (const candidates of [
        exactMatches,
        relatedMatches,
        broaderMatches,
      ]) {
        for (const match of candidates) {
          if (selected.length >= 20) break;

          addMatch(
            match,
            true,
          );
        }

        if (selected.length >= 20) {
          break;
        }
      }
    }

    return selected.slice(0, 20);
  }, [desiredFields, effectiveGradeScale, fieldOfInterest, locale, rawGrade, selectedCountry, selectedQualification, targetLevel, universityPool]);

  // Submitted reports always use the server-generated result set. The local
  // calculation remains only as an inert development fallback and never
  // receives live catalogue rows in production.
  const matches = secureMatches ?? localMatches;

  const locallyResolvedOfficialLinkCount = useMemo(
    () =>
      matches.filter((match) =>
        Boolean(getResolvedOfficialUrl(match))
      ).length,
    [matches],
  );

  const verifiedOfficialLinkCount =
    secureVerifiedOfficialLinkCount ?? locallyResolvedOfficialLinkCount;

  const unverifiedOfficialLinkCount =
    Math.max(matches.length - verifiedOfficialLinkCount, 0);

  useEffect(() => {
    // The student must accept the disclosure for the CURRENT report.
    setPaymentDisclosureAccepted(false);
  }, [matches.length, verifiedOfficialLinkCount]);

  const handleUnlock = () => {
    if (
      matches.length === 0 ||
      !paymentDisclosureAccepted ||
      !selectedQualification
    ) {
      return;
    }

    const checkoutUrl = createStripeCheckoutUrl(secureCheckoutRef);
    if (!checkoutUrl) {
      setCheckoutError(
        locale === 'fr'
          ? 'La référence sécurisée du rapport est manquante ou invalide. Relancez la recherche avant de procéder au paiement.'
          : 'The secure report reference is missing or invalid. Run the match search again before continuing to payment.',
      );
      return;
    }

    setCheckoutError('');
    setIsUnlocked(false);
    setPaymentReturnPending(false);

    // The checkout reference is signed by secure-match and binds this exact
    // candidate profile to the Stripe payment. Never generate it client-side.
    const reportRef = secureCheckoutRef;

    sessionStorage.setItem(
      'unimatch_pending_report',
      JSON.stringify({
        reportRef,
        studentName,
        selectedCountry,
        studyDestinations,
        targetCountryCodes,
        targetLevel,
        selectedQualType,
        selectedGradeScale: effectiveGradeScale,
        studentLanguage: selectedQualification.language,
        rawGrade,
        fieldOfInterest,
        desiredFields,
        locale,
        reportGeneratedAt,
        paymentDisclosureAccepted: true,
        totalMatches: matches.length,
        verifiedOfficialLinkCount,
      }),
    );

    // Use the same tab so the report can be restored
    // securely after Stripe redirects back.
    window.location.assign(checkoutUrl.toString());
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('payment');
    const returnedSessionId = params.get('session_id');
    const isPaymentReturn =
      payment === 'success' && Boolean(returnedSessionId);

    const pendingRaw = sessionStorage.getItem(
      'unimatch_pending_report',
    );
    const verifiedRaw = sessionStorage.getItem(
      'unimatch_verified_report',
    );

    const parseStoredReport = (
      raw: string | null,
    ): StoredPaidReport | null => {
      if (!raw) return null;

      try {
        const parsed = JSON.parse(raw) as Partial<StoredPaidReport>;

        if (
          typeof parsed.reportRef !== 'string' ||
          !parsed.reportRef
        ) {
          return null;
        }

        return parsed as StoredPaidReport;
      } catch {
        return null;
      }
    };

    const pendingReport = parseStoredReport(pendingRaw);
    const verifiedReport = parseStoredReport(verifiedRaw);

    const report = isPaymentReturn
      ? pendingReport
      : verifiedReport;

    const sessionId = isPaymentReturn
      ? returnedSessionId
      : verifiedReport?.verifiedSessionId ?? null;

    if (!report || !sessionId) {
      if (isPaymentReturn) {
        setPaymentReturnPending(true);
        console.warn(
          '[Payment] No recoverable pending report was found.',
        );
      }
      return;
    }

    // Restore the exact matching criteria captured before checkout.
    // In particular, Desired Fields must be restored; otherwise the
    // live catalogue query falls back to a different local pool after
    // returning from Stripe.
    if (report.studentName != null)
      setStudentName(report.studentName);

    if (report.selectedCountry != null)
      setSelectedCountry(report.selectedCountry);

    if (Array.isArray(report.studyDestinations))
      setStudyDestinations(report.studyDestinations.filter(isStudyDestination));

    if (report.targetLevel != null)
      setTargetLevel(report.targetLevel);

    if (report.selectedQualType != null)
      setSelectedQualType(report.selectedQualType);

    if (report.selectedGradeScale != null)
      setSelectedGradeScale(report.selectedGradeScale);

    if (report.rawGrade != null)
      setRawGrade(report.rawGrade);

    if (report.fieldOfInterest != null)
      setFieldOfInterest(report.fieldOfInterest);

    if (Array.isArray(report.desiredFields)) {
      setDesiredFields(
        report.desiredFields
          .filter(
            (field): field is string =>
              typeof field === 'string' && Boolean(field.trim()),
          )
          .slice(0, 3),
      );
    }

    if (report.locale === 'en' || report.locale === 'fr') {
      setLocale(report.locale);
    }

    if (report.reportGeneratedAt != null)
      setReportGeneratedAt(report.reportGeneratedAt);

    setPaymentReturnPending(true);

    let active = true;

    const verifyPayment = async () => {
      if (!supabase) {
        console.warn(
          '[Payment] Supabase verification unavailable.',
        );
        return;
      }

      if (
        !report.studentName ||
        !report.selectedCountry ||
        !report.targetLevel ||
        !report.selectedQualType ||
        !report.selectedGradeScale ||
        !report.studentLanguage ||
        !report.rawGrade ||
        !report.fieldOfInterest ||
        !Array.isArray(report.desiredFields) ||
        report.desiredFields.length === 0 ||
        !report.locale
      ) {
        console.warn('[Payment] Stored report criteria are incomplete.');
        return;
      }

      const { data, error } = await supabase.functions.invoke(
        'secure-match',
        {
          body: {
            mode: 'full',
            checkout_ref: report.reportRef,
            session_id: sessionId,
            profile: {
              studentName: report.studentName,
              selectedCountry: report.selectedCountry,
              studyDestinations: report.studyDestinations ?? ['all'],
              targetCountryCodes: report.targetCountryCodes ?? [],
              targetLevel: report.targetLevel,
              selectedQualType: report.selectedQualType,
              gradeScale: report.selectedGradeScale,
              rawGrade: report.rawGrade,
              fieldOfInterest: report.fieldOfInterest,
              desiredFields: report.desiredFields,
              studentLanguage: report.studentLanguage,
              locale: report.locale,
            },
          },
        },
      );

      if (!active) return;

      if (
        error ||
        data?.paid !== true ||
        data?.access !== 'paid' ||
        !Array.isArray(data?.matches)
      ) {
        console.warn(
          '[Payment] Secure paid report could not be verified.',
          error ?? data,
        );
        return;
      }

      setSecureMatches(data.matches as MatchResult[]);
      setSecureAdditionalOptions(
        Array.isArray(data.additionalOptions)
          ? data.additionalOptions as MatchResult[]
          : [],
      );
      setSecureCheckoutRef(report.reportRef);
      setSecureVerifiedOfficialLinkCount(
        typeof data?.verifiedOfficialLinkCount === 'number'
          ? data.verifiedOfficialLinkCount
          : data.matches.length,
      );

      // Premium access is granted only after fresh server-side Stripe
      // verification. Persist only the checkout identifiers + report
      // criteria in sessionStorage so a browser refresh can re-verify
      // the same paid report without trusting a client-side unlock flag.
      const verifiedState: StoredPaidReport = {
        ...report,
        verifiedSessionId: sessionId,
        verifiedAt: new Date().toISOString(),
      };

      sessionStorage.setItem(
        'unimatch_verified_report',
        JSON.stringify(verifiedState),
      );
      sessionStorage.removeItem(
        'unimatch_pending_report',
      );

      setIsUnlocked(true);
      setPaymentReturnPending(false);

      if (isPaymentReturn) {
        // Remove Stripe identifiers from the visible URL after
        // successful verification. A refresh will use the verified
        // sessionStorage record and re-check Stripe server-side.
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('payment');
        cleanUrl.searchParams.delete('session_id');

        window.history.replaceState(
          {},
          '',
          `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`,
        );
      }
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
      (isPaymentReturn || isUnlocked) &&
      selectedCountry &&
      selectedQualification &&
      rawGrade.trim() &&
      desiredFields.length > 0
    ) {
      setSubmitted(true);
    }
  }, [
    desiredFields.length,
    isUnlocked,
    rawGrade,
    selectedCountry,
    selectedQualification,
  ]);

  const reportReferenceCode = useMemo(
    () => isAdmin
      ? adminTestReportReferenceCode
      : getReportReferenceCode(secureCheckoutRef),
    [adminTestReportReferenceCode, isAdmin, secureCheckoutRef],
  );

  const handleCopyReportCode = async () => {
    if (!reportReferenceCode) return;

    try {
      await navigator.clipboard.writeText(reportReferenceCode);
      setReportCodeCopied(true);
      window.setTimeout(() => setReportCodeCopied(false), 1800);
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = reportReferenceCode;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setReportCodeCopied(true);
      window.setTimeout(() => setReportCodeCopied(false), 1800);
    }
  };

  const reportQrCodeUrl = useMemo(() => {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(baseUrl)}`;
  }, []);

  const createPremiumPdfFile = async () => {
    const PAGE_WIDTH = 595.28;
    const PAGE_HEIGHT = 841.89;
    const MARGIN = 42;
    const CONTENT_WIDTH = PAGE_WIDTH - (MARGIN * 2);

    type PdfLink = { x: number; y: number; width: number; height: number; url: string };
    type PdfPage = { commands: string[]; links: PdfLink[] };
    type PdfRgb = [number, number, number];
    type QrJpeg = { hex: string; width: number; height: number };

    const colors = {
      navy: [7, 28, 47] as PdfRgb,
      navySoft: [18, 48, 76] as PdfRgb,
      emerald: [52, 211, 153] as PdfRgb,
      emeraldDark: [5, 122, 85] as PdfRgb,
      emeraldSoft: [236, 253, 245] as PdfRgb,
      blue: [37, 99, 235] as PdfRgb,
      blueSoft: [239, 246, 255] as PdfRgb,
      amber: [180, 83, 9] as PdfRgb,
      amberSoft: [248, 250, 252] as PdfRgb,
      slate900: [15, 23, 42] as PdfRgb,
      slate700: [51, 65, 85] as PdfRgb,
      slate600: [71, 85, 105] as PdfRgb,
      slate500: [100, 116, 139] as PdfRgb,
      slate300: [203, 213, 225] as PdfRgb,
      slate200: [226, 232, 240] as PdfRgb,
      slate100: [241, 245, 249] as PdfRgb,
      slate50: [248, 250, 252] as PdfRgb,
      white: [255, 255, 255] as PdfRgb,
    };

    const rgb = ([r, g, b]: PdfRgb) => `${(r / 255).toFixed(4)} ${(g / 255).toFixed(4)} ${(b / 255).toFixed(4)}`;
    const pdfY = (top: number) => PAGE_HEIGHT - top;
    const pdfRectY = (top: number, height: number) => PAGE_HEIGHT - top - height;

    const winAnsiSpecial: Record<string, number> = {
      '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87,
      'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
      '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
      '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
    };

    const transliteration: Record<string, string> = {
      'ș': 's', 'Ș': 'S', 'ş': 's', 'Ş': 'S', 'ț': 't', 'Ț': 'T', 'ţ': 't', 'Ţ': 'T',
      'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', 'ð': 'd', 'Ð': 'D', 'þ': 'th', 'Þ': 'Th',
      'ı': 'i', 'ĸ': 'k', 'ε': 'e', 'Ε': 'E', 'ă': 'a', 'Ă': 'A', 'ą': 'a', 'Ą': 'A',
    };

    const normalisePdfText = (value: unknown) => String(value ?? '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/\r?\n/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/\benglish\s*langgaria\b/gi, 'English language')
      .trim();

    const toWinAnsiHex = (value: unknown) => {
      const source = normalisePdfText(value);
      const bytes: number[] = [];

      for (const originalChar of source) {
        const expanded = transliteration[originalChar] ?? originalChar;
        for (const char of expanded) {
          const direct = winAnsiSpecial[char];
          if (typeof direct === 'number') {
            bytes.push(direct);
            continue;
          }

          const code = char.codePointAt(0) ?? 63;
          if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) {
            bytes.push(code);
            continue;
          }

          const fallback = char.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          if (fallback && fallback !== char) {
            for (const fallbackChar of fallback) {
              const fallbackCode = fallbackChar.codePointAt(0) ?? 63;
              bytes.push(fallbackCode <= 255 ? fallbackCode : 63);
            }
          } else {
            bytes.push(63);
          }
        }
      }

      return bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
    };

    const utf8Hex = (value: string) => Array.from(new TextEncoder().encode(value))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();

    const textWidth = (value: string, size: number) => Array.from(value).reduce((total, char) => {
      if (char === ' ') return total + (size * 0.27);
      if (/[ilI1.,:;'|]/.test(char)) return total + (size * 0.24);
      if (/[MW@%]/.test(char)) return total + (size * 0.78);
      return total + (size * 0.52);
    }, 0);

    const wrapText = (value: unknown, maxWidth: number, size: number, maxLines = 99) => {
      const text = normalisePdfText(value);
      if (!text) return [locale === 'fr' ? 'Non publié' : 'Not published'];
      const words = text.split(' ');
      const lines: string[] = [];
      let current = '';

      const pushCurrent = () => {
        if (current) lines.push(current);
        current = '';
      };

      words.forEach((word) => {
        if (lines.length >= maxLines) return;
        const candidate = current ? `${current} ${word}` : word;
        if (textWidth(candidate, size) <= maxWidth) {
          current = candidate;
          return;
        }

        if (current) pushCurrent();
        if (textWidth(word, size) <= maxWidth) {
          current = word;
          return;
        }

        let fragment = '';
        Array.from(word).forEach((char) => {
          const next = `${fragment}${char}`;
          if (textWidth(next, size) > maxWidth && fragment) {
            lines.push(fragment);
            fragment = char;
          } else {
            fragment = next;
          }
        });
        current = fragment;
      });

      if (current && lines.length < maxLines) lines.push(current);
      const clipped = lines.slice(0, maxLines);
      if (lines.length > maxLines && clipped.length > 0) {
        clipped[clipped.length - 1] = `${clipped[clipped.length - 1].replace(/[. ]+$/, '')}...`;
      }
      return clipped.length > 0 ? clipped : [locale === 'fr' ? 'Non publié' : 'Not published'];
    };

    const fitTextToLines = (
      value: unknown,
      maxWidth: number,
      preferredSize: number,
      minSize: number,
      maxLines: number,
    ) => {
      for (let size = preferredSize; size >= minSize; size -= 0.25) {
        const lines = wrapText(value, maxWidth, size, 99);
        if (lines.length <= maxLines) return { lines, size };
      }

      const size = minSize;
      return { lines: wrapText(value, maxWidth, size, maxLines), size };
    };

    const createPage = (): PdfPage => ({ commands: [], links: [] });
    const pages: PdfPage[] = [];

    const fillRect = (page: PdfPage, x: number, top: number, width: number, height: number, color: PdfRgb) => {
      page.commands.push(`${rgb(color)} rg ${x.toFixed(2)} ${pdfRectY(top, height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`);
    };

    const strokeRect = (page: PdfPage, x: number, top: number, width: number, height: number, color: PdfRgb, lineWidth = 0.7) => {
      page.commands.push(`${rgb(color)} RG ${lineWidth.toFixed(2)} w ${x.toFixed(2)} ${pdfRectY(top, height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re S`);
    };

    const drawLine = (page: PdfPage, x1: number, top1: number, x2: number, top2: number, color: PdfRgb, lineWidth = 0.7) => {
      page.commands.push(`${rgb(color)} RG ${lineWidth.toFixed(2)} w ${x1.toFixed(2)} ${pdfY(top1).toFixed(2)} m ${x2.toFixed(2)} ${pdfY(top2).toFixed(2)} l S`);
    };

    const drawText = (
      page: PdfPage,
      value: unknown,
      x: number,
      top: number,
      size = 10,
      color: PdfRgb = colors.slate900,
      bold = false,
    ) => {
      const hex = toWinAnsiHex(value);
      if (!hex) return;
      page.commands.push(`BT /${bold ? 'F2' : 'F1'} ${size.toFixed(2)} Tf ${rgb(color)} rg ${x.toFixed(2)} ${pdfY(top).toFixed(2)} Td <${hex}> Tj ET`);
    };

    const drawWrappedText = (
      page: PdfPage,
      value: unknown,
      x: number,
      top: number,
      maxWidth: number,
      size = 9,
      color: PdfRgb = colors.slate700,
      bold = false,
      maxLines = 99,
      lineHeight = size * 1.35,
    ) => {
      const lines = wrapText(value, maxWidth, size, maxLines);
      lines.forEach((line, index) => drawText(page, line, x, top + (index * lineHeight), size, color, bold));
      return lines.length * lineHeight;
    };

    const addLinkArea = (page: PdfPage, x: number, top: number, width: number, height: number, url?: string | null) => {
      if (!url) return;
      page.links.push({ x, y: top, width, height, url });
    };

    const drawLinkText = (
      page: PdfPage,
      value: unknown,
      x: number,
      top: number,
      maxWidth: number,
      url: string | null | undefined,
      size = 9,
      bold = true,
      maxLines = 2,
    ) => {
      const lines = wrapText(value, maxWidth, size, maxLines);
      const lineHeight = size * 1.3;
      lines.forEach((line, index) => {
        drawText(page, line, x, top + (index * lineHeight), size, colors.blue, bold);
        const width = Math.min(maxWidth, textWidth(line, size));
        drawLine(page, x, top + (index * lineHeight) + 1.5, x + width, top + (index * lineHeight) + 1.5, colors.blue, 0.35);
        addLinkArea(page, x, top + (index * lineHeight) - size, width, lineHeight + 2, url);
      });
      return lines.length * lineHeight;
    };

    const getOfficialUrl = (match: MatchResult) => getResolvedOfficialUrl(match)?.url ?? null;
    const getProgrammeTitle = (match: MatchResult) =>
      normalisePdfText(match.name) ||
      (locale === 'fr' ? 'Titre du programme non publié' : 'Programme title not published');
    const getLocation = (match: MatchResult) => {
      const city = normalisePdfText(match.city);
      const country = normalisePdfText(match.country);
      const usableCity = city && !/^(location not published|non publié|non renseigné)$/i.test(city);
      if (usableCity && country) return `${city}, ${country}`;
      return country || (locale === 'fr' ? 'Lieu non publié' : 'Location not published');
    };
    const hasPublishedTuitionAmount = (value: string) =>
      !/not published|non publié/i.test(value) &&
      /(?:€|£|\$|\b(?:EUR|GBP|USD|CAD|CHF)\b)\s*[\d,.]+|[\d,.]+\s*(?:€|£|\$|\b(?:EUR|GBP|USD|CAD|CHF)\b)/i.test(value);
    const getTuition = (match: MatchResult) => {
      const tuition = normalisePdfText(match.tuition);
      if (tuition && hasPublishedTuitionAmount(tuition)) return tuition;
      const details = normalisePdfText(match.tuitionDetails);
      if (details) return details;
      if (
        normalizeApplicationUrl(match.tuitionLink) ||
        normalizeApplicationUrl(match.universityWebsite)
      ) {
        return locale === 'fr'
          ? 'Consulter la page officielle des frais'
          : 'See official university fee information';
      }
      return locale === 'fr'
        ? 'Vérifiez les frais auprès de l’université.'
        : 'Check current fees with the university.';
    };
    const getAdmissionsUrl = (match: MatchResult) =>
      normalizeApplicationUrl(match.admissionsLink) ??
      normalizeApplicationUrl(match.applicationLink) ??
      normalizeApplicationUrl(getOfficialUrl(match)) ??
      normalizeApplicationUrl(match.universityWebsite);
    const getTuitionUrl = (match: MatchResult) =>
      normalizeApplicationUrl(match.tuitionLink) ??
      normalizeApplicationUrl(match.universityWebsite);
    const getIntake = (match: MatchResult) => {
      const value = normalisePdfText(match.deadline);
      if (!value || /not published|non publié|non précisé|unknown/i.test(value)) {
        return locale === 'fr'
          ? 'À vérifier sur la page officielle'
          : 'Check the official programme page';
      }
      return value;
    };
    const getTierLabel = (match: MatchResult) => match.tier === 'Safety'
      ? locale === 'fr' ? 'Meilleure correspondance' : 'Best match'
      : match.tier === 'Match'
        ? locale === 'fr' ? 'Bonne correspondance' : 'Good match'
        : locale === 'fr' ? 'Option ambitieuse' : 'Ambitious option';
    const getTierColor = (match: MatchResult): PdfRgb => match.tier === 'Safety'
      ? colors.emeraldDark
      : match.tier === 'Match'
        ? colors.blue
        : colors.amber;
    const getTierSoft = (match: MatchResult): PdfRgb => match.tier === 'Safety'
      ? colors.emeraldSoft
      : match.tier === 'Match'
        ? colors.blueSoft
        : colors.amberSoft;
    const getPdfLanguageLabel = (language: LanguageRequirement | null | undefined) => {
      const normalized = normalisePdfText(language);
      const languageLabels: Record<LanguageRequirement, { en: string; fr: string }> = {
        English: { en: 'English', fr: 'Anglais' },
        French: { en: 'French', fr: 'Français' },
        'English/French': { en: 'English / French', fr: 'Anglais / Français' },
        Other: { en: 'Other', fr: 'Autre' },
        Any: { en: 'Any language', fr: 'Toutes langues' },
        Unknown: { en: 'Not specified', fr: 'Non précisée' },
      };
      if (normalized.toLowerCase() === 'english language') {
        return locale === 'fr' ? 'Anglais' : 'English';
      }
      const canonicalLanguage = (Object.keys(languageLabels) as LanguageRequirement[])
        .find((key) => key.toLowerCase() === normalized.toLowerCase());
      if (canonicalLanguage) return languageLabels[canonicalLanguage][locale];
      return locale === 'fr' ? 'Non précisée' : 'Not specified';
    };

    const safeAcademicResult = academicGradeDisplay || (locale === 'fr' ? 'Non renseigné' : 'Not provided');
    const targetLevelLabel = targetLevel === 'undergraduate' ? t.undergrad : t.postgrad;
    const desiredFieldLabel = desiredFields.length > 0 ? desiredFields.map(getAcademicFieldDisplayLabel).join(', ') : getAcademicFieldDisplayLabel(fieldOfInterest);
    const primaryFieldLabel = getAcademicFieldDisplayLabel(fieldOfInterest) || (locale === 'fr' ? 'Non renseigné' : 'Not provided');
    const qualificationLabel = selectedQualification
      ? getQualificationLabel(selectedQualification, locale)
      : locale === 'fr' ? 'Non renseignée' : 'Not provided';
    const qualificationCountryLabel = currentCountry?.name ?? (locale === 'fr' ? 'Non renseigné' : 'Not provided');
    const candidateLabel = normalisePdfText(studentName) || (locale === 'fr' ? 'Candidat' : 'Applicant');
    const generatedLabel = reportGeneratedAt || new Date().toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
    const referenceLabel = reportReferenceCode || (locale === 'fr' ? 'Non disponible' : 'Not available');
    const isAdminTestReport = isAdmin && !isUnlocked;

    const bestCount = matches.filter((match) => match.tier === 'Safety').length;
    const goodCount = matches.filter((match) => match.tier === 'Match').length;
    const ambitiousCount = matches.filter((match) => match.tier === 'Reach').length;
    const getPersonalizedMatchRationale = (match: MatchResult) => {
      const matchFieldLabel = normalisePdfText(getAcademicFieldDisplayLabel(match.fieldArea));
      const primaryField = normalisePdfText(getAcademicFieldDisplayLabel(fieldOfInterest));
      const specialisations = desiredFields
        .map((field) => normalisePdfText(getAcademicFieldDisplayLabel(field)))
        .filter(Boolean);
      const relation = match.recommendationType === 'exact'
        ? 'directly matches'
        : match.recommendationType === 'related'
          ? 'is closely related to'
          : 'connects with';
      const frenchRelation = match.recommendationType === 'exact'
        ? 'correspond directement à'
        : match.recommendationType === 'related'
          ? 'est étroitement liée à'
          : 's’inscrit dans la continuité de';
      const alignmentParts = [
        primaryField && (locale === 'fr'
          ? `votre domaine principal (${primaryField})`
          : `your primary field (${primaryField})`),
        specialisations.length > 0 && (locale === 'fr'
          ? `vos spécialisations souhaitées (${specialisations.join(', ')})`
          : `your desired specialisations (${specialisations.join(', ')})`),
      ].filter((part): part is string => Boolean(part));
      const fieldAlignment = matchFieldLabel && alignmentParts.length
        ? locale === 'fr'
          ? `Sur le plan académique, son orientation en ${matchFieldLabel} ${frenchRelation} ${alignmentParts.join(' et ')}.`
          : `Academically, its focus on ${matchFieldLabel} ${relation} ${alignmentParts.join(' and ')}.`
        : matchFieldLabel
          ? locale === 'fr'
            ? `Sur le plan académique, son orientation en ${matchFieldLabel} a été prise en compte dans l’évaluation de votre profil.`
            : `Academically, its focus on ${matchFieldLabel} was considered when assessing your profile.`
        : alignmentParts.length
          ? locale === 'fr'
            ? `Sur le plan académique, les informations disponibles sur ce programme ont été rapprochées de ${alignmentParts.join(' et ')}.`
            : `Academically, the available programme information was considered in relation to ${alignmentParts.join(' and ')}.`
        : locale === 'fr'
          ? 'Sur le plan académique, cette option a été retenue en fonction des informations disponibles sur le programme et de vos objectifs d’études.'
          : 'Academically, this option was selected using the available programme information and your study goals.';

      return locale === 'fr'
        ? `${candidateLabel}, votre parcours comprend un diplôme de type ${normalisePdfText(qualificationLabel)}, obtenu en ${normalisePdfText(qualificationCountryLabel)}, ainsi que des résultats académiques de ${normalisePdfText(safeAcademicResult)}. Ces éléments ont servi à évaluer votre adéquation au niveau ${normalisePdfText(targetLevelLabel)}. ${fieldAlignment} Le score de ${Math.round(match.score)} % reflète l’adéquation de votre profil ; il ne prédit pas une admission.`
        : `${candidateLabel}, your academic profile includes your ${normalisePdfText(qualificationLabel)} from ${normalisePdfText(qualificationCountryLabel)}, with results of ${normalisePdfText(safeAcademicResult)}. These details were considered when assessing your fit for ${normalisePdfText(targetLevelLabel)} study. ${fieldAlignment} The ${Math.round(match.score)}% score reflects your profile fit; it does not predict admission.`;
    };

    const loadQrJpeg = async (): Promise<QrJpeg | null> => {
      if (typeof document === 'undefined' || typeof fetch !== 'function') return null;
      try {
        const response = await fetch(reportQrCodeUrl, { mode: 'cors' });
        if (!response.ok) return null;
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        try {
          const image = await new Promise<HTMLImageElement>((resolve, reject) => {
            const nextImage = new Image();
            nextImage.onload = () => resolve(nextImage);
            nextImage.onerror = () => reject(new Error('Unable to load QR image'));
            nextImage.src = objectUrl;
          });
          const canvas = document.createElement('canvas');
          canvas.width = 220;
          canvas.height = 220;
          const context = canvas.getContext('2d');
          if (!context) return null;
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 10, 10, 200, 200);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          const base64 = dataUrl.split(',')[1];
          if (!base64) return null;
          const binary = atob(base64);
          let hex = '';
          for (let index = 0; index < binary.length; index += 1) {
            hex += binary.charCodeAt(index).toString(16).padStart(2, '0');
          }
          return { hex: hex.toUpperCase(), width: 220, height: 220 };
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      } catch {
        return null;
      }
    };

    const qrJpeg = await loadQrJpeg();

    const drawQr = (page: PdfPage, x: number, top: number, size: number) => {
      fillRect(page, x - 5, top - 5, size + 10, size + 10, colors.white);
      strokeRect(page, x - 5, top - 5, size + 10, size + 10, colors.slate200, 0.8);
      if (qrJpeg) {
        page.commands.push(`q ${size.toFixed(2)} 0 0 ${size.toFixed(2)} ${x.toFixed(2)} ${pdfRectY(top, size).toFixed(2)} cm /QR Do Q`);
      } else {
        drawText(page, 'DIGIMATCH', x + 8, top + 27, 7.5, colors.navy, true);
        drawText(page, 'UNIVERSITY MATCH', x + 3, top + 40, 6.4, colors.navy, true);
      }
      addLinkArea(page, x - 5, top - 5, size + 10, size + 10, typeof window !== 'undefined' ? window.location.origin : 'https://www.universitymatch.eu');
    };

    const drawFooter = (page: PdfPage, pageNumber: number, totalPages: number) => {
      drawLine(page, MARGIN, 797, PAGE_WIDTH - MARGIN, 797, colors.slate200, 0.6);
      drawText(page, 'UNIVERSITY MATCH', MARGIN, 817, 7.5, colors.slate500, true);
      drawText(page, `${locale === 'fr' ? 'Rapport personnalisé' : 'Personalised report'} | ${pageNumber}/${totalPages}`, PAGE_WIDTH - MARGIN - 125, 817, 7.5, colors.slate500, false);
    };

    // PAGE 1 - Profile & executive summary
    {
      const page = createPage();
      pages.push(page);
      fillRect(page, 0, 0, PAGE_WIDTH, 178, colors.navy);
      drawText(page, 'DIGIMATCH', MARGIN, 43, 9, colors.emerald, true);
      drawText(page, locale === 'fr' ? 'RAPPORT PREMIUM DE MATCHING UNIVERSITAIRE' : 'PREMIUM UNIVERSITY MATCH REPORT', MARGIN, 78, locale === 'fr' ? 17.5 : 22, colors.white, true);
      drawWrappedText(
        page,
        locale === 'fr'
          ? 'Une synthèse personnalisée de votre profil académique et de vos correspondances universitaires.'
          : 'A personalised overview of your academic profile and university matches.',
        MARGIN,
        105,
        365,
        9.5,
        [203, 213, 225],
        false,
        2,
        13,
      );
      fillRect(page, MARGIN, 137, 205, 25, colors.navySoft);
      strokeRect(page, MARGIN, 137, 205, 25, [55, 85, 115], 0.7);
      drawText(
        page,
        isAdminTestReport
          ? locale === 'fr' ? 'RAPPORT DE TEST ADMINISTRATEUR' : 'ADMIN TEST REPORT'
          : `${locale === 'fr' ? 'RÉF. RAPPORT' : 'REPORT REF'} ${referenceLabel}`,
        MARGIN + 12,
        154,
        8.2,
        colors.white,
        true,
      );
      drawQr(page, PAGE_WIDTH - MARGIN - 54 - 5, 22, 54);

      fillRect(page, MARGIN, 205, CONTENT_WIDTH, 302, colors.white);
      strokeRect(page, MARGIN, 205, CONTENT_WIDTH, 302, colors.slate200, 0.8);
      drawText(page, locale === 'fr' ? 'VOTRE PROFIL' : 'YOUR PROFILE', MARGIN + 18, 233, 10, colors.navy, true);
      drawLine(page, MARGIN + 18, 245, PAGE_WIDTH - MARGIN - 18, 245, colors.slate200, 0.6);

      const leftX = MARGIN + 18;
      const rightX = MARGIN + 270;
      const valueWidth = 215;
      const profileMetric = (label: string, value: string, x: number, top: number, width = valueWidth) => {
        drawText(page, label.toUpperCase(), x, top, 6.8, colors.slate500, true);
        drawWrappedText(page, value, x, top + 17, width, 10.2, colors.navy, true, 2, 13.2);
      };

      profileMetric(locale === 'fr' ? 'Candidat' : 'Candidate', candidateLabel, leftX, 269);
      profileMetric(locale === 'fr' ? 'Pays du diplôme' : 'Qualification country', qualificationCountryLabel, leftX, 327);
      profileMetric(locale === 'fr' ? 'Qualification' : 'Qualification', qualificationLabel, leftX, 385);
      profileMetric(locale === 'fr' ? 'Niveau visé' : 'Target level', targetLevelLabel, leftX, 443);

      profileMetric(locale === 'fr' ? 'Domaine principal' : 'Primary field', primaryFieldLabel, rightX, 269);
      profileMetric(locale === 'fr' ? 'Domaines souhaités' : 'Desired fields', desiredFieldLabel || (locale === 'fr' ? 'Non renseignés' : 'Not provided'), rightX, 327);
      profileMetric(locale === 'fr' ? 'Langue du diplôme' : 'Qualification language', selectedQualification ? getPdfLanguageLabel(selectedQualification.language) : (locale === 'fr' ? 'Non renseignée' : 'Not provided'), rightX, 385);
      profileMetric(locale === 'fr' ? 'Généré le' : 'Generated', generatedLabel, rightX, 443);

      fillRect(page, MARGIN + 18, 469, CONTENT_WIDTH - 36, 25, colors.slate50);
      drawText(page, locale === 'fr' ? 'RÉSULTATS ACADÉMIQUES' : 'ACADEMIC RESULTS', MARGIN + 28, 486, 6.8, colors.slate500, true);
      drawWrappedText(page, safeAcademicResult, MARGIN + 138, 486, CONTENT_WIDTH - 185, 8.4, colors.slate700, false, 2, 10.8);

      drawText(page, locale === 'fr' ? 'SYNTHÈSE DES CORRESPONDANCES' : 'MATCH SUMMARY', MARGIN, 544, 10, colors.navy, true);
      const summaryTop = 562;
      const boxWidth = (CONTENT_WIDTH - 24) / 3;
      const summaryBox = (index: number, value: number, label: string, fill: PdfRgb, accent: PdfRgb) => {
        const x = MARGIN + (index * (boxWidth + 12));
        fillRect(page, x, summaryTop, boxWidth, 82, fill);
        strokeRect(page, x, summaryTop, boxWidth, 82, colors.slate200, 0.6);
        drawText(page, String(value), x + 18, summaryTop + 36, 24, accent, true);
        drawWrappedText(page, label, x + 18, summaryTop + 57, boxWidth - 36, 7.8, colors.slate600, true, 2, 9.5);
      };
      summaryBox(0, bestCount, locale === 'fr' ? 'Meilleures correspondances' : 'Best matches', colors.emeraldSoft, colors.emeraldDark);
      summaryBox(1, goodCount, locale === 'fr' ? 'Bonnes correspondances' : 'Good matches', colors.blueSoft, colors.blue);
      summaryBox(2, ambitiousCount, locale === 'fr' ? 'Options ambitieuses' : 'Ambitious options', colors.amberSoft, colors.amber);

      fillRect(page, MARGIN, 672, CONTENT_WIDTH, 83, colors.slate50);
      strokeRect(page, MARGIN, 672, CONTENT_WIDTH, 83, colors.slate200, 0.6);
      drawText(page, locale === 'fr' ? 'À PROPOS DU SCORE' : 'ABOUT YOUR MATCH SCORE', MARGIN + 16, 695, 7.5, colors.navy, true);
      drawWrappedText(
        page,
        locale === 'fr'
          ? 'Les scores sont des indicateurs d’aide à la décision fondés sur les informations académiques et les préférences que vous avez fournies. Ils ne constituent pas une probabilité d’admission et ne garantissent pas une admission.'
          : 'Match scores are decision-support indicators based on the academic information and study preferences you provided. They are not admission probabilities and do not guarantee admission.',
        MARGIN + 16,
        716,
        CONTENT_WIDTH - 32,
        8.1,
        colors.slate600,
        false,
        4,
        10.5,
      );
    }

    // PAGE 2+ - Overview table; paginate when exact catalogue names need more room.
    {
      const widths = [23, 210, 88, 56, 134];
      const tableTop = 116;
      const headerHeight = 29;
      const availableRowsHeight = 610;
      const overviewRows = matches.slice(0, 20).map((match, index) => {
        const programmeLayout = fitTextToLines(getProgrammeTitle(match), widths[1] - 12, 6.4, 3.5, 2);
        const universityLayout = match.universityName
          ? fitTextToLines(match.universityName, widths[1] - 12, 5.5, 3.5, 1)
          : null;
        const programmeLineHeight = Math.max(4.5, programmeLayout.size * 1.18);
        const universityLineHeight = universityLayout
          ? Math.max(4.5, universityLayout.size * 1.2)
          : 0;
        const textHeight =
          programmeLayout.size +
          ((programmeLayout.lines.length - 1) * programmeLineHeight) +
          (universityLayout
            ? 3 + universityLayout.size +
              ((universityLayout.lines.length - 1) * universityLineHeight)
            : 0);

        return {
          match,
          index,
          programmeLayout,
          universityLayout,
          programmeLineHeight,
          universityLineHeight,
          rowHeight: Math.max(30.4, textHeight + 8),
        };
      });
      const overviewPages: typeof overviewRows[] = [];
      let pageRows: typeof overviewRows = [];
      let pageRowsHeight = 0;

      for (const row of overviewRows) {
        if (
          pageRows.length &&
          pageRowsHeight + row.rowHeight > availableRowsHeight
        ) {
          overviewPages.push(pageRows);
          pageRows = [];
          pageRowsHeight = 0;
        }
        pageRows.push(row);
        pageRowsHeight += row.rowHeight;
      }
      if (pageRows.length) overviewPages.push(pageRows);

      overviewPages.forEach((rows, pageIndex) => {
        const page = createPage();
        pages.push(page);
        const heading = locale === 'fr'
          ? 'VUE D’ENSEMBLE DES CORRESPONDANCES'
          : 'MATCH OVERVIEW';
        drawText(
          page,
          overviewPages.length > 1
            ? `${heading} (${pageIndex + 1}/${overviewPages.length})`
            : heading,
          MARGIN,
          57,
          18,
          colors.navy,
          true,
        );
        drawWrappedText(
          page,
          locale === 'fr'
            ? 'Les noms sont repris du catalogue. Cliquez sur un nom bleu pour ouvrir la page officielle lorsqu’un lien vérifié est disponible.'
            : 'Names are reproduced from the catalogue. Click a blue name to open its verified official page when available.',
          MARGIN,
          80,
          CONTENT_WIDTH,
          8.5,
          colors.slate600,
          false,
          2,
          11,
        );

        const xPositions = [MARGIN];
        widths.forEach((width, index) => {
          if (index < widths.length - 1) xPositions.push(xPositions[index] + width);
        });
        fillRect(page, MARGIN, tableTop, CONTENT_WIDTH, headerHeight, colors.navy);
        const headers = ['#', locale === 'fr' ? 'Programme / Université' : 'Programme / University', locale === 'fr' ? 'Lieu' : 'Location', 'Match', locale === 'fr' ? 'Frais' : 'Tuition'];
        headers.forEach((header, index) => drawText(page, header, xPositions[index] + 6, tableTop + 19, 7.1, colors.white, true));

        let rowTop = tableTop + headerHeight;
        rows.forEach((row) => {
          const {
            match,
            index,
            programmeLayout,
            universityLayout,
            programmeLineHeight,
            universityLineHeight,
            rowHeight,
          } = row;
          fillRect(page, MARGIN, rowTop, CONTENT_WIDTH, rowHeight, index % 2 === 0 ? colors.white : colors.slate50);
          drawLine(page, MARGIN, rowTop + rowHeight, MARGIN + CONTENT_WIDTH, rowTop + rowHeight, colors.slate200, 0.45);
          drawText(page, String(index + 1), xPositions[0] + 8, rowTop + 19, 7.6, colors.slate600, true);

          const officialUrl = getOfficialUrl(match);
          const programmeContentHeight =
            programmeLayout.size +
            ((programmeLayout.lines.length - 1) * programmeLineHeight);
          const universityContentHeight = universityLayout
            ? 3 + universityLayout.size +
              ((universityLayout.lines.length - 1) * universityLineHeight)
            : 0;
          const totalTextHeight = programmeContentHeight + universityContentHeight;
          const programmeTop =
            rowTop + Math.max(4, (rowHeight - totalTextHeight) / 2) + programmeLayout.size;
          programmeLayout.lines.forEach((line, lineIndex) => {
            drawText(
              page,
              line,
              xPositions[1] + 6,
              programmeTop + (lineIndex * programmeLineHeight),
              programmeLayout.size,
              officialUrl ? colors.blue : colors.navy,
              true,
            );
          });
          if (universityLayout) {
            const universityTop =
              programmeTop +
              (programmeLayout.lines.length * programmeLineHeight) +
              universityLayout.size;
            universityLayout.lines.forEach((line, lineIndex) => {
              drawText(
                page,
                line,
                xPositions[1] + 6,
                universityTop + (lineIndex * universityLineHeight),
                universityLayout.size,
                officialUrl ? colors.blue : colors.slate600,
                false,
              );
            });
          }
          if (officialUrl) {
            addLinkArea(page, xPositions[1] + 3, rowTop + 3, widths[1] - 6, rowHeight - 6, officialUrl);
          }

          drawWrappedText(page, getLocation(match), xPositions[2] + 5, rowTop + 12, widths[2] - 10, 6.7, colors.slate700, false, 2, 9);
          drawText(page, `${Math.round(match.score)}%`, xPositions[3] + 7, rowTop + 13, 8.4, getTierColor(match), true);
          drawText(page, `${getTierLabel(match)}.`, xPositions[3] + 7, rowTop + 24, 5.6, colors.slate500, false);
          drawWrappedText(page, getTuition(match), xPositions[4] + 5, rowTop + 13, widths[4] - 10, 6.4, colors.slate700, false, 2, 8.4);
          const tuitionUrl = getTuitionUrl(match);
          if (tuitionUrl) {
            addLinkArea(page, xPositions[4] + 3, rowTop + 3, widths[4] - 6, rowHeight - 6, tuitionUrl);
          }
          rowTop += rowHeight;
        });

        drawWrappedText(
          page,
          locale === 'fr'
            ? 'Les frais peuvent varier selon le programme et le profil. Vérifiez les montants à jour sur la page officielle de l’université.'
            : 'Fees may vary by programme and applicant profile. Confirm current amounts on the university’s official website.',
          MARGIN,
          770,
          CONTENT_WIDTH,
          7.2,
          colors.slate500,
          false,
          2,
          9.2,
        );
      });
    }

    // Keep card metadata in fixed slots while allowing unusually long titles
    // and rationales to expand the card and paginate cleanly.
    const detailedCards = matches.slice(0, 20).map((match) => {
      const programmeLayout = fitTextToLines(getProgrammeTitle(match), 300, 12.2, 3.5, 99);
      const programmeLineHeight = Math.max(9, programmeLayout.size * 1.22);
      const universityName = normalisePdfText(match.universityName) ||
        (locale === 'fr' ? 'Nom de l’établissement non renseigné' : 'Institution name not provided');
      const universityLayout = fitTextToLines(universityName, 360, 8.6, 5, 99);
      const universityLineHeight = Math.max(6, universityLayout.size * 1.3);
      const locationLines = wrapText(getLocation(match), 360, 7.5, 99);
      const rationaleLines = wrapText(getPersonalizedMatchRationale(match), 315, 5.2, 99);
      const documentList = Array.isArray(match.documents)
        ? match.documents.map(normalisePdfText).filter(Boolean).join(', ')
        : '';
      const documentText = `${locale === 'fr' ? 'Documents :' : 'Documents:'} ${documentList ||
        (locale === 'fr'
          ? 'Passeport, diplôme ou certificat, relevé de notes, preuve de langue'
          : 'Passport, diploma or certificate, academic transcript, language evidence')}`;
      const documentLines = wrapText(documentText, 315, 5.6, 99);
      const locationTop = Math.max(
        103,
        54 +
          (programmeLayout.lines.length * programmeLineHeight) +
          2 +
          (universityLayout.lines.length * universityLineHeight) +
          6,
      );
      const rationaleLabelTop = locationTop + (locationLines.length * 8.5) + 6;
      const rationaleTop = rationaleLabelTop + 13;
      const documentsTop = rationaleTop + (rationaleLines.length * 6.2) + 5;
      const cardHeight = Math.max(
        165,
        documentsTop + (documentLines.length * 6.8) + 8,
      );

      return {
        match,
        programmeLayout,
        programmeLineHeight,
        universityLayout,
        universityLineHeight,
        locationLines,
        locationTop,
        rationaleLines,
        rationaleLabelTop,
        rationaleTop,
        documentLines,
        documentsTop,
        cardHeight,
      };
    });
    const detailedPages: typeof detailedCards[] = [];
    let detailedPage: typeof detailedCards = [];
    let detailedPageHeight = 0;
    const detailedPageCapacity = PAGE_HEIGHT - MARGIN - 8 - 111;

    for (const card of detailedCards) {
      if (
        detailedPage.length &&
        (
          detailedPage.length >= 4 ||
          detailedPageHeight + card.cardHeight + 4 > detailedPageCapacity
        )
      ) {
        detailedPages.push(detailedPage);
        detailedPage = [];
        detailedPageHeight = 0;
      }
      detailedPage.push(card);
      detailedPageHeight += card.cardHeight + 4;
    }
    if (detailedPage.length) detailedPages.push(detailedPage);

    detailedPages.forEach((chunk) => {
      const page = createPage();
      pages.push(page);
      const startNumber = detailedCards.indexOf(chunk[0]) + 1;
      const endNumber = startNumber + chunk.length - 1;
      drawText(page, locale === 'fr' ? 'FICHES DÉTAILLÉES' : 'DETAILED MATCHES', MARGIN, 52, 17, colors.navy, true);
      drawText(page, `${startNumber}-${endNumber} / ${Math.min(matches.length, 20)}`, PAGE_WIDTH - MARGIN - 60, 52, 8, colors.slate500, true);
      drawWrappedText(
        page,
        locale === 'fr'
          ? 'Chaque fiche résume les données disponibles et vous donne un accès direct à la page officielle vérifiée lorsque celle-ci est disponible.'
          : 'Each card summarises the available data and gives direct access to the verified official page when available.',
        MARGIN,
        75,
        CONTENT_WIDTH,
        8.2,
        colors.slate600,
        false,
        2,
        10.5,
      );

      let cardTop = 111;
      chunk.forEach((card) => {
        const {
          match,
          programmeLayout,
          programmeLineHeight,
          universityLayout,
          locationLines,
          locationTop,
          rationaleLines,
          rationaleLabelTop,
          rationaleTop,
          documentLines,
          documentsTop,
          cardHeight,
        } = card;
        const top = cardTop;
        const height = cardHeight;
        const tierColor = getTierColor(match);
        const soft = getTierSoft(match);
        const officialUrl = getOfficialUrl(match);
        const applicationUrl = getAdmissionsUrl(match);
        const tuitionPageUrl = normalizeApplicationUrl(match.tuitionLink);
        const tuitionUrl = getTuitionUrl(match);
        const tuitionDetails = normalisePdfText(match.tuitionDetails);
        const hasPublishedTuition =
          hasPublishedTuitionAmount(match.tuition) ||
          Boolean(tuitionDetails);
        fillRect(page, MARGIN, top, CONTENT_WIDTH, height, colors.white);
        strokeRect(page, MARGIN, top, CONTENT_WIDTH, height, colors.slate200, 0.75);
        fillRect(page, MARGIN, top, 5, height, tierColor);
        fillRect(page, MARGIN + 16, top + 14, 120, 19, soft);
        drawText(
          page,
          getTierLabel(match).toLocaleUpperCase(locale === 'fr' ? 'fr-FR' : 'en-US'),
          MARGIN + 24,
          top + 27,
          6.2,
          tierColor,
          true,
        );
        fillRect(page, PAGE_WIDTH - MARGIN - 62, top + 12, 49, 28, colors.slate100);
        drawText(page, `${Math.round(match.score)}%`, PAGE_WIDTH - MARGIN - 50, top + 31, 12.5, colors.navy, true);

        // Keep long programme titles inside the left content column so they never collide
        // with the official-link / tuition panel on the right. The width is intentionally
        // conservative because the lightweight PDF width estimator is narrower than
        // Helvetica-Bold for some strings.
        drawWrappedText(
          page,
          getProgrammeTitle(match),
          MARGIN + 18,
          top + 54,
          300,
          programmeLayout.size,
          colors.navy,
          true,
          programmeLayout.lines.length,
          programmeLineHeight,
        );
        const universityTop =
          top + 54 + (programmeLayout.lines.length * programmeLineHeight) + 2;
        drawLinkText(
          page,
          normalisePdfText(match.universityName) ||
            (locale === 'fr' ? 'Nom de l’établissement non renseigné' : 'Institution name not provided'),
          MARGIN + 18,
          universityTop,
          360,
          officialUrl,
          universityLayout.size,
          true,
          universityLayout.lines.length,
        );
        drawWrappedText(
          page,
          locationLines.join(' '),
          MARGIN + 18,
          top + locationTop,
          360,
          7.5,
          colors.slate500,
          false,
          locationLines.length,
          8.5,
        );

        const metaX = MARGIN + 385;
        drawText(
          page,
          locale === 'fr' ? 'ADMISSIONS OFFICIELLES' : 'OFFICIAL ADMISSIONS',
          metaX,
          top + 54,
          5.2,
          colors.slate500,
          true,
        );
        if (applicationUrl) {
          drawLinkText(
            page,
            locale === 'fr' ? 'Postuler ici' : 'Apply here',
            metaX,
            top + 62,
            115,
            applicationUrl,
            6.1,
            true,
            2,
          );
        } else {
          drawWrappedText(
            page,
            locale === 'fr'
              ? 'Vérifiez la procédure sur le site officiel de l’université.'
              : 'Check the university’s official website for application details.',
            metaX,
            top + 62,
            115,
            5.2,
            colors.slate500,
            false,
            2,
            6.2,
          );
        }
        drawText(page, locale === 'fr' ? 'FRAIS' : 'TUITION', metaX, top + 82, 5.8, colors.slate500, true);
        if (tuitionUrl && !hasPublishedTuitionAmount(match.tuition) && !tuitionDetails) {
          drawLinkText(
            page,
            getTuition(match),
            metaX,
            top + 91,
            115,
            tuitionUrl,
            5.8,
            true,
            2,
          );
        } else {
          drawWrappedText(page, getTuition(match), metaX, top + 91, 115, 6.2, colors.slate700, true, 2, 7.2);
        }
        if (tuitionDetails && tuitionDetails.toLowerCase() !== getTuition(match).toLowerCase()) {
          drawWrappedText(page, tuitionDetails, metaX, top + 107, 115, 5.0, colors.slate600, false, 2, 5.8);
        }
        if (tuitionUrl && hasPublishedTuition) {
          drawLinkText(
            page,
            tuitionPageUrl
              ? locale === 'fr' ? 'Détails officiels des frais' : 'Official fee details'
              : locale === 'fr' ? 'Site officiel de l’université' : 'Official university website',
            metaX,
            top + 120,
            115,
            tuitionUrl,
            5.2,
            true,
            1,
          );
        }
        drawText(page, locale === 'fr' ? 'LANGUE' : 'LANGUAGE', metaX, top + 130, 5.6, colors.slate500, true);
        drawWrappedText(page, getPdfLanguageLabel(match.languageRequirement) || (locale === 'fr' ? 'Non publiée' : 'Not published'), metaX, top + 138, 115, 5.8, colors.slate700, true, 1, 6.8);
        drawText(page, locale === 'fr' ? 'RENTRÉE / PÉRIODE' : 'INTAKE / PERIOD', metaX, top + 147, 5.0, colors.slate500, true);
        drawWrappedText(page, getIntake(match), metaX, top + 155, 115, 5.1, colors.slate600, false, 1, 6.2);

        drawText(page, locale === 'fr' ? 'POURQUOI CE MATCH' : 'WHY THIS MATCH', MARGIN + 18, top + rationaleLabelTop, 5.8, colors.slate500, true);
        drawWrappedText(
          page,
          getPersonalizedMatchRationale(match),
          MARGIN + 18,
          top + rationaleTop,
          315,
          5.2,
          colors.slate600,
          false,
          rationaleLines.length,
          6.2,
        );
        drawWrappedText(
          page,
          documentLines.join(' '),
          MARGIN + 18,
          top + documentsTop,
          315,
          5.6,
          colors.slate500,
          false,
          documentLines.length,
          6.8,
        );
        cardTop += cardHeight + 4;
      });
    });

    if (matches.length >= 1 && matches.length <= 2) {
      const page = createPage();
      pages.push(page);
      drawText(
        page,
        locale === 'fr'
          ? 'PISTES COMPLÉMENTAIRES À EXPLORER'
          : 'ADDITIONAL OPTIONS TO EXPLORE',
        MARGIN,
        57,
        locale === 'fr' ? 16 : 18,
        colors.navy,
        true,
      );
      drawWrappedText(
        page,
        locale === 'fr'
          ? 'Ces pistes supplémentaires correspondent à votre niveau d’études, à vos domaines ou à vos préférences linguistiques. Elles sont indicatives et ne modifient pas les scores des correspondances principales. Vérifiez les informations directement auprès des universités.'
          : 'These supplementary options align with your study level, fields of interest or language preferences. They are for exploration only and do not change the main match scores. Verify all details directly with the universities.',
        MARGIN,
        83,
        CONTENT_WIDTH,
        8.3,
        colors.slate600,
        false,
        3,
        11,
      );

      const options = secureAdditionalOptions.slice(0, 3);
      if (!options.length) {
        drawWrappedText(
          page,
          locale === 'fr'
            ? 'Aucune autre option vérifiée n’est disponible pour le moment. Le catalogue évolue régulièrement.'
            : 'No additional verified options are available at this time. The catalogue is updated regularly.',
          MARGIN + 18,
          160,
          CONTENT_WIDTH - 36,
          9,
          colors.slate600,
          false,
          3,
          12,
        );
      }

      options.forEach((option, index) => {
        const top = 145 + (index * 190);
        const height = 172;
        const officialUrl = getOfficialUrl(option);
        const admissionsUrl = getAdmissionsUrl(option);
        fillRect(page, MARGIN, top, CONTENT_WIDTH, height, colors.white);
        strokeRect(page, MARGIN, top, CONTENT_WIDTH, height, colors.slate200, 0.75);
        fillRect(page, MARGIN, top, 5, height, colors.blue);
        drawText(
          page,
          locale === 'fr'
            ? `OPTION COMPLÉMENTAIRE ${index + 1}`
            : `SUPPLEMENTARY OPTION ${index + 1}`,
          MARGIN + 18,
          top + 25,
          6.5,
          colors.blue,
          true,
        );

        const optionTitle = normalisePdfText(option.name) ||
          (locale === 'fr' ? 'Titre du programme non publié' : 'Programme title not published');
        const programmeLayout = fitTextToLines(optionTitle, 330, 11.5, 5, 3);
        const programmeLineHeight = Math.max(6, programmeLayout.size * 1.2);
        drawWrappedText(
          page,
          optionTitle,
          MARGIN + 18,
          top + 50,
          330,
          programmeLayout.size,
          colors.navy,
          true,
          programmeLayout.lines.length,
          programmeLineHeight,
        );
        const universityTop =
          top + 50 + (programmeLayout.lines.length * programmeLineHeight) + 4;
        const optionUniversityLayout = option.universityName
          ? fitTextToLines(option.universityName, 330, 8, 5, 2)
          : null;
        if (option.universityName && optionUniversityLayout) {
          drawLinkText(
            page,
            option.universityName,
            MARGIN + 18,
            universityTop,
            330,
            officialUrl,
            optionUniversityLayout.size,
            true,
            optionUniversityLayout.lines.length,
          );
        }
        drawWrappedText(
          page,
          `${getLocation(option)} · ${getAcademicFieldDisplayLabel(option.fieldArea)} · ${getPdfLanguageLabel(option.languageRequirement)}`,
          MARGIN + 18,
          top + 120,
          340,
          6.8,
          colors.slate600,
          false,
          2,
          8.5,
        );

        const actionX = MARGIN + 390;
        drawText(
          page,
          locale === 'fr' ? 'ADMISSIONS OFFICIELLES' : 'OFFICIAL ADMISSIONS',
          actionX,
          top + 52,
          5.2,
          colors.slate500,
          true,
        );
        if (admissionsUrl) {
          drawLinkText(
            page,
            locale === 'fr' ? 'Postuler ici' : 'Apply here',
            actionX,
            top + 65,
            115,
            admissionsUrl,
            7,
            true,
            2,
          );
        } else {
          drawWrappedText(
            page,
            locale === 'fr'
              ? 'Consultez le site officiel de l’université.'
              : 'Check the university’s official website.',
            actionX,
            top + 65,
            115,
            5.5,
            colors.slate600,
            false,
            3,
            7,
          );
        }
        const tuitionUrl = getTuitionUrl(option);
        drawText(
          page,
          locale === 'fr' ? 'FRAIS' : 'TUITION',
          actionX,
          top + 105,
          5.8,
          colors.slate500,
          true,
        );
        drawWrappedText(
          page,
          getTuition(option),
          actionX,
          top + 117,
          115,
          6,
          colors.slate700,
          false,
          3,
          7.5,
        );
        if (tuitionUrl) {
          addLinkArea(page, actionX, top + 110, 115, 48, tuitionUrl);
        }
      });
    }

    // FINAL PAGE - next steps
    {
      const page = createPage();
      pages.push(page);
      fillRect(page, 0, 0, PAGE_WIDTH, 135, colors.navy);
      drawText(page, locale === 'fr' ? 'PROCHAINES ÉTAPES RECOMMANDÉES' : 'RECOMMENDED NEXT STEPS', MARGIN, 59, 21, colors.white, true);
      drawWrappedText(
        page,
        locale === 'fr'
          ? 'Utilisez ce rapport comme point de départ pour vérifier et préparer vos candidatures sur les sites officiels.'
          : 'Use this report as a starting point to verify and prepare your applications on official university websites.',
        MARGIN,
        88,
        395,
        9,
        [203, 213, 225],
        false,
        2,
        12,
      );
      drawQr(page, PAGE_WIDTH - MARGIN - 78, 35, 68);

      const steps = locale === 'fr'
        ? [
            ['1', 'Sélectionnez vos priorités', 'Choisissez les programmes qui correspondent le mieux à votre projet académique, votre localisation et vos contraintes.'],
            ['2', 'Ouvrez les liens officiels', 'Vérifiez les conditions d’admission, les frais, les langues d’enseignement et les dates directement auprès de l’établissement.'],
            ['3', 'Préparez vos documents', 'Rassemblez les relevés de notes, diplômes, pièce d’identité et preuves linguistiques demandées par chaque programme.'],
            ['4', 'Vérifiez les échéances', 'Les dates peuvent évoluer. La page officielle du programme reste la source de référence avant toute soumission.'],
            ['5', 'Soumettez via le canal officiel', 'Effectuez votre candidature uniquement via le portail officiel indiqué par l’université ou l’autorité compétente.'],
          ]
        : [
            ['1', 'Shortlist your priorities', 'Choose the programmes that best fit your academic goals, preferred location and practical constraints.'],
            ['2', 'Open the official links', 'Verify entry requirements, tuition, language of instruction and deadlines directly with the institution.'],
            ['3', 'Prepare your documents', 'Gather transcripts, certificates, identification and language evidence requested by each programme.'],
            ['4', 'Verify deadlines', 'Dates can change. The official programme page remains the reference source before you submit an application.'],
            ['5', 'Apply through the official channel', 'Submit your application only through the official portal indicated by the university or competent authority.'],
          ];

      steps.forEach(([number, title, copy], index) => {
        const top = 165 + (index * 103);
        fillRect(page, MARGIN, top, CONTENT_WIDTH, 84, index % 2 === 0 ? colors.slate50 : colors.white);
        strokeRect(page, MARGIN, top, CONTENT_WIDTH, 84, colors.slate200, 0.65);
        fillRect(page, MARGIN + 16, top + 17, 34, 34, colors.navy);
        drawText(page, number, MARGIN + 28, top + 40, 13, colors.white, true);
        drawText(page, title, MARGIN + 66, top + 30, 10.2, colors.navy, true);
        drawWrappedText(page, copy, MARGIN + 66, top + 49, CONTENT_WIDTH - 92, 7.5, colors.slate600, false, 3, 9.6);
      });

      fillRect(page, MARGIN, 700, CONTENT_WIDTH, 64, colors.emeraldSoft);
      strokeRect(page, MARGIN, 700, CONTENT_WIDTH, 64, [167, 243, 208], 0.7);
      drawText(page, locale === 'fr' ? 'RÉFÉRENCE DU RAPPORT' : 'REPORT REFERENCE', MARGIN + 16, 722, 6.8, colors.emeraldDark, true);
      drawText(page, referenceLabel, MARGIN + 16, 745, 12, colors.navy, true);
      drawLinkText(page, 'www.universitymatch.eu', PAGE_WIDTH - MARGIN - 145, 744, 130, 'https://www.universitymatch.eu', 8.2, true, 1);

      drawWrappedText(
        page,
        locale === 'fr'
          ? 'University Match est un outil d’aide à la recherche et à la décision. Les recommandations ne constituent pas une garantie d’admission ; les décisions finales appartiennent aux établissements.'
          : 'University Match is a research and decision-support tool. Recommendations do not guarantee admission; final decisions are made by the institutions.',
        MARGIN,
        786,
        CONTENT_WIDTH,
        7.2,
        colors.slate500,
        false,
        2,
        9.2,
      );
    }

    const totalPages = pages.length;
    pages.forEach((page, index) => drawFooter(page, index + 1, totalPages));

    const objects: string[] = [''];
    const reserveObject = () => {
      objects.push('');
      return objects.length - 1;
    };
    const addObject = (body: string) => {
      objects.push(body);
      return objects.length - 1;
    };

    const catalogId = reserveObject();
    const pagesId = reserveObject();
    const regularFontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const boldFontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const qrImageId = qrJpeg
      ? addObject(`<< /Type /XObject /Subtype /Image /Width ${qrJpeg.width} /Height ${qrJpeg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${qrJpeg.hex.length + 1} >>\nstream\n${qrJpeg.hex}>\nendstream`)
      : null;

    const pageObjectIds: number[] = [];
    pages.forEach((page) => {
      const content = page.commands.join('\n');
      const contentId = addObject(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      const annotationIds = page.links.map((link) => {
        const left = link.x;
        const bottom = PAGE_HEIGHT - link.y - link.height;
        const right = link.x + link.width;
        const top = PAGE_HEIGHT - link.y;
        return addObject(`<< /Type /Annot /Subtype /Link /Rect [${left.toFixed(2)} ${bottom.toFixed(2)} ${right.toFixed(2)} ${top.toFixed(2)}] /Border [0 0 0] /A << /S /URI /URI <${utf8Hex(link.url)}> >> >>`);
      });
      const pageId = reserveObject();
      pageObjectIds.push(pageId);
      const xObjectResource = qrImageId ? ` /XObject << /QR ${qrImageId} 0 R >>` : '';
      const annotsResource = annotationIds.length > 0 ? ` /Annots [${annotationIds.map((id) => `${id} 0 R`).join(' ')}]` : '';
      objects[pageId] = `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH.toFixed(2)} ${PAGE_HEIGHT.toFixed(2)}] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >>${xObjectResource} >> /Contents ${contentId} 0 R${annotsResource} >>`;
    });

    objects[pagesId] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjectIds.length} >>`;
    objects[catalogId] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;

    let pdf = '%PDF-1.4\n%UniversityMatch\n';
    const offsets: number[] = [0];
    for (let objectId = 1; objectId < objects.length; objectId += 1) {
      offsets[objectId] = pdf.length;
      pdf += `${objectId} 0 obj\n${objects[objectId]}\nendobj\n`;
    }
    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objects.length}\n`;
    pdf += '0000000000 65535 f \n';
    for (let objectId = 1; objectId < objects.length; objectId += 1) {
      pdf += `${String(offsets[objectId]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

    const safeCandidate = (studentName || 'report')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'report';
    const referenceSuffix = reportReferenceCode ? `-${reportReferenceCode}` : '';
    const fileName = `University-Match-${safeCandidate}${referenceSuffix}.pdf`;
    return new File([pdf], fileName, { type: 'application/pdf' });
  };

  const downloadPdfFile = (file: File) => {
    const fileUrl = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1500);
  };

  const handlePreviewPdf = async () => {
    if (isGeneratingPdf) return;
    const previewWindow = window.open('', '_blank');
    setIsGeneratingPdf(true);
    try {
      const file = await createPremiumPdfFile();
      const fileUrl = URL.createObjectURL(file);
      if (previewWindow) {
        previewWindow.location.href = fileUrl;
        window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60_000);
      } else {
        downloadPdfFile(file);
      }
    } catch (error) {
      previewWindow?.close();
      console.error('[premium-report] Unable to preview PDF.', error);
      window.alert(locale === 'fr' ? 'Impossible de générer l’aperçu du rapport PDF.' : 'Unable to generate the PDF preview.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      const file = await createPremiumPdfFile();
      downloadPdfFile(file);
    } catch (error) {
      console.error('[premium-report] Unable to download PDF.', error);
      window.alert(locale === 'fr' ? 'Impossible de générer le rapport PDF.' : 'Unable to generate the PDF report.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };



  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!formReady) {
      setShowMissingFields(true);
      return;
    }

    if (!selectedQualification || !supabase || matchLoading) {
      return;
    }

    setMatchLoading(true);
    setMatchError('');
    setCheckoutError('');
    setIsUnlocked(false);
    setSecureMatches(null);
    setSecureAdditionalOptions([]);
    setSecureCheckoutRef('');
    setSecureVerifiedOfficialLinkCount(null);
    setAdminTestReportReferenceCode('');

    try {
      // supabase.functions.invoke can otherwise fall back to the project's
      // publishable/anon authorization. Explicitly forward the signed-in
      // user's access token so secure-match can verify the admin role server-side.
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      const { data, error } = await supabase.functions.invoke(
        'secure-match',
        {
          body: {
            mode: 'preview',
            profile: {
              studentName,
              selectedCountry,
              studyDestinations,
              targetCountryCodes,
              targetLevel,
              selectedQualType,
              gradeScale: effectiveGradeScale,
              rawGrade,
              fieldOfInterest,
              desiredFields,
              studentLanguage: selectedQualification.language,
              locale,
            },
          },
          headers: accessToken
            ? { Authorization: `Bearer ${accessToken}` }
            : undefined,
        },
      );

      if (
        error ||
        data?.ok !== true ||
        !Array.isArray(data?.matches) ||
        (data?.access !== 'admin' &&
          typeof data?.checkout_ref !== 'string')
      ) {
        throw error ?? new Error('Invalid secure-match response');
      }

      setSecureMatches(data.matches as MatchResult[]);
      setSecureAdditionalOptions(
        Array.isArray(data.additionalOptions)
          ? data.additionalOptions as MatchResult[]
          : [],
      );
      setAdminTestReportReferenceCode(
        data?.access === 'admin' ? createAdminTestReportReferenceCode() : '',
      );
      setSecureCheckoutRef(
        typeof data.checkout_ref === 'string' ? data.checkout_ref : '',
      );
      setCheckoutError('');
      setSecureVerifiedOfficialLinkCount(
        typeof data?.verifiedOfficialLinkCount === 'number'
          ? data.verifiedOfficialLinkCount
          : data.matches.length,
      );
      setReportGeneratedAt(
        new Date().toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-GB', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      );
      setSubmitted(true);
    } catch (error) {
      console.warn('[secure-match] Preview generation failed.', error);
      setMatchError(
        locale === 'fr'
          ? 'Impossible de générer les recommandations pour le moment. Veuillez réessayer.'
          : 'Unable to generate recommendations right now. Please try again.',
      );
    } finally {
      setMatchLoading(false);
    }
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
    <div className="min-h-screen bg-[#fbfaf7] text-[#172a39]">
      <header className="sticky top-0 z-50 border-b border-[#e7e2d9] bg-[#fbfaf7]/95 text-[#172a39] backdrop-blur-md">
        <div className="mx-auto flex min-h-20 max-w-7xl flex-wrap items-center justify-between gap-5 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#edf2ed] text-[#285c4b]">
              <Globe className="h-5 w-5" />
            </div>
            <div className="text-base font-bold uppercase tracking-tight sm:text-lg">University Match</div>
          </div>

          <nav aria-label={locale === 'fr' ? 'Navigation principale' : 'Main navigation'} className="hidden items-center gap-7 lg:flex">
            <a href="#how-it-works" className="text-sm font-medium text-[#52616a] transition hover:text-[#173f34]">
              {locale === 'fr' ? 'Comment ça marche' : 'How it works'}
            </a>
            <a href="#sample-pathways" className="text-sm font-medium text-[#52616a] transition hover:text-[#173f34]">
              {locale === 'fr' ? 'Exemples de parcours' : 'Sample pathways'}
            </a>
            <a href="#proof" className="text-sm font-medium text-[#52616a] transition hover:text-[#173f34]">
              {locale === 'fr' ? 'Transparence' : 'Proof'}
            </a>
          </nav>
          <nav aria-label={locale === 'fr' ? 'Navigation principale' : 'Main navigation'} className="order-3 flex w-full items-center justify-center gap-6 pb-3 text-xs font-medium text-[#52616a] lg:hidden">
            <a href="#how-it-works" className="transition hover:text-[#173f34]">{locale === 'fr' ? 'Comment ça marche' : 'How it works'}</a>
            <a href="#sample-pathways" className="transition hover:text-[#173f34]">{locale === 'fr' ? 'Exemples' : 'Sample pathways'}</a>
            <a href="#proof" className="transition hover:text-[#173f34]">{locale === 'fr' ? 'Transparence' : 'Proof'}</a>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              aria-label={locale === 'fr' ? 'Installer l’application' : 'Get the app'}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ded9cf] px-2.5 py-2 text-xs font-medium text-[#52616a] transition hover:border-[#c8c0b2] hover:bg-white hover:text-[#173f34] sm:px-3"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {locale === 'fr' ? 'Installer l’app' : 'Get the app'}
              </span>
            </button>
            <div className="flex items-center gap-1 rounded-full border border-[#ded9cf] bg-white p-1">
              <button
                type="button"
                onClick={() => setLocale('en')}
                aria-pressed={locale === 'en'}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${locale === 'en' ? 'bg-[#173f34] text-white' : 'text-[#52616a]'}`}
                aria-label="English"
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLocale('fr')}
                aria-pressed={locale === 'fr'}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${locale === 'fr' ? 'bg-[#173f34] text-white' : 'text-[#52616a]'}`}
                aria-label="Français"
              >
                FR
              </button>
            </div>
            <a href="#match-form" className="hidden rounded-full bg-[#173f34] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#225746] sm:inline-flex">
              {locale === 'fr' ? 'Lancer le matching' : 'Start Matching'}
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6">
        <section className="grid items-center gap-12 border-b border-[#e7e2d9] py-16 sm:py-24 lg:grid-cols-[1.08fr_0.92fr] lg:py-28">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#32634f] sm:text-sm">
              <span className="h-px w-8 bg-[#a2824b]" />
              {locale === 'fr'
                ? '30 destinations · Europe, Canada, Royaume-Uni et États-Unis · Matching gratuit des parcours d’études'
                : '30 Destinations · Europe, Canada, UK & US · Free Study Pathway Matcher'}
            </div>
            <h1 className="mt-6 max-w-3xl font-serif text-5xl font-semibold leading-[1.08] tracking-[-0.045em] text-[#172a39] sm:text-6xl lg:text-7xl">
              {locale === 'fr'
                ? 'Trouvez le programme universitaire qui vous correspond vraiment.'
                : 'Find the university program that actually fits you.'}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-[#59666c] sm:text-xl">
              {locale === 'fr'
                ? 'University Match compare votre profil aux programmes en Europe, au Canada, au Royaume-Uni et aux États-Unis pour vous proposer de 1 à 20 parcours personnalisés en moins de 60 secondes.'
                : 'University Match compares your profile with programs across Europe, Canada, the UK and the US to suggest 1–20 tailored pathways in under 60 seconds.'}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              <a href="#match-form" className="inline-flex items-center gap-3 rounded-full bg-[#173f34] px-6 py-3.5 text-base font-semibold text-white transition hover:bg-[#225746]">
                {locale === 'fr' ? 'Lancer mon matching gratuitement ↓' : 'Start Matching Free ↓'}
              </a>
              <a href="#sample-pathways" className="text-sm font-semibold text-[#284b40] underline decoration-[#b8a47a] underline-offset-4 transition hover:text-[#173f34]">
                {locale === 'fr' ? 'Voir des exemples de correspondances' : 'See Sample Matches'}
              </a>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[510px]">
            <div className="absolute -left-5 -top-5 h-32 w-32 rounded-full bg-[#e8ede5]" />
            <div className="absolute -bottom-5 -right-4 h-40 w-40 rounded-full bg-[#f0e9db]" />
            <div className="relative rounded-[2rem] border border-[#e6e0d5] bg-white p-5 shadow-[0_24px_70px_rgba(34,48,42,0.10)] sm:p-7">
              <div className="flex items-center justify-between border-b border-[#eee9e0] pb-5">
                <div>
                  <div className="text-xs font-bold uppercase tracking-[0.13em] text-[#718078]">
                    {locale === 'fr' ? 'Votre aperçu de parcours' : 'Your pathway preview'}
                  </div>
                  <div className="mt-1 font-serif text-xl font-semibold text-[#172a39]">
                    {locale === 'fr' ? 'Profil académique' : 'Academic profile'}
                  </div>
                </div>
                <span className="rounded-full bg-[#edf3ee] px-3 py-1 text-xs font-semibold text-[#32634f]">
                  {locale === 'fr' ? 'Correspondance prête' : 'Match-ready'}
                </span>
              </div>
              <div className="space-y-4 py-5">
                {[
                  {
                    label: locale === 'fr' ? 'Domaine d’études' : 'Field of study',
                    value: locale === 'fr' ? 'Informatique et IA' : 'Computer Science & AI',
                    icon: <BookOpen className="h-4 w-4" />,
                  },
                  {
                    label: locale === 'fr' ? 'Destinations' : 'Destinations',
                    value: locale === 'fr' ? 'Allemagne · Pays-Bas · Canada' : 'Germany · Netherlands · Canada',
                    icon: <MapPin className="h-4 w-4" />,
                  },
                  {
                    label: locale === 'fr' ? 'Langue d’enseignement' : 'Instruction language',
                    value: locale === 'fr' ? 'Anglais · Français' : 'English · French',
                    icon: <Globe className="h-4 w-4" />,
                  },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-4 rounded-2xl bg-[#faf9f6] p-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#32634f] shadow-sm">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#78827d]">{item.label}</div>
                      <div className="mt-1 text-sm font-semibold text-[#263b40]">{item.value}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl bg-[#173f34] p-5 text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-white/70">{locale === 'fr' ? 'Parcours sélectionnés' : 'Curated pathways'}</div>
                    <div className="mt-1 text-2xl font-semibold">1–20</div>
                  </div>
                  <div className="flex -space-x-2">
                    <span className="h-9 w-9 rounded-full border-2 border-[#173f34] bg-[#d5dfd2]" />
                    <span className="h-9 w-9 rounded-full border-2 border-[#173f34] bg-[#d9c9aa]" />
                    <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#173f34] bg-[#f3f0e8] text-xs font-bold text-[#173f34]">+</span>
                  </div>
                </div>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full w-4/5 rounded-full bg-[#d8c59d]" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="numbers-title" className="border-b border-[#e7e2d9] py-12 sm:py-16">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
            <h2 id="numbers-title" className="font-serif text-2xl font-semibold text-[#172a39] sm:text-3xl">
              {locale === 'fr' ? 'University Match en chiffres' : 'University Match in Numbers'}
            </h2>
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#7b817a]">{locale === 'fr' ? 'Un parcours plus clair' : 'A clearer pathway'}</span>
          </div>
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4 lg:gap-10">
            {[
              { value: '30', label: locale === 'fr' ? 'Pays en Europe, au Canada, au Royaume-Uni et aux États-Unis' : 'Countries across Europe, Canada, the UK & US' },
              { value: '1–20', label: locale === 'fr' ? 'Correspondances universitaires sélectionnées par profil' : 'Curated university matches per profile' },
              { value: '3', label: locale === 'fr' ? 'Langues d’enseignement comparées à la fois' : 'Instruction languages compared at once' },
              { value: '< 1 min', label: locale === 'fr' ? 'Du profil académique à la sélection adaptée' : 'From academic profile to matched shortlist' },
            ].map((item) => (
              <div key={item.value} className="border-l border-[#d9d2c5] pl-5">
                <div className="font-serif text-4xl font-semibold tracking-tight text-[#285c4b] sm:text-5xl">{item.value}</div>
                <p className="mt-2 max-w-[210px] text-sm leading-6 text-[#68736e]">{item.label}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="match-form" className="scroll-mt-20 py-14 sm:py-20">
          <div className="mx-auto max-w-5xl">
            <div className="mb-8 max-w-2xl">
              <div className="text-xs font-bold uppercase tracking-[0.15em] text-[#32634f]">
                {locale === 'fr' ? 'Votre prochaine étape' : 'Your next step'}
              </div>
              <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-[#172a39] sm:text-4xl">
                {locale === 'fr' ? 'Construisez votre sélection personnalisée.' : 'Build your tailored shortlist.'}
              </h2>
              <p className="mt-3 text-base leading-7 text-[#68736e]">
                {locale === 'fr' ? 'Partagez quelques détails académiques pour découvrir les parcours qui vous correspondent.' : 'Share a few academic details to discover pathways that fit your profile.'}
              </p>
            </div>
            {!submitted && (
              <div className="rounded-[2rem] border border-[#e5dfd4] bg-white p-4 shadow-[0_20px_65px_rgba(34,48,42,0.08)] sm:p-8">

            <form
              onSubmit={handleSubmit}
              onInvalid={() => setShowMissingFields(true)}
              className="p-0"
            >
              {paymentReturnPending && (
                <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900">
                  <span className="font-semibold">
                    {locale === 'fr' ? 'Vérification du paiement requise :' : 'Payment verification required:'}
                  </span>{' '}
                  {locale === 'fr'
                    ? 'Votre retour de paiement a été reçu, mais l’accès premium reste verrouillé jusqu’à sa vérification sécurisée.'
                    : 'Your payment return was received, but premium access remains locked until payment is verified securely.'}
                </div>
              )}

              <div className="mb-4">
                <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-slate-600">{t.profileProgress}</span>
                  <span className="font-bold tabular-nums text-[#071c2f]">{formProgress}%</span>
                </div>
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-slate-200"
                  role="progressbar"
                  aria-label={t.profileProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={formProgress}
                >
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-[width] duration-300 ease-out"
                    style={{ width: `${formProgress}%` }}
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-12">
                <fieldset className="lg:col-span-6">
                  <legend className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-700 sm:text-sm">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200">
                      <GraduationCap className="h-3.5 w-3.5" />
                    </span>
                    {t.targetLevel}
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      { value: 'undergraduate' as const, label: t.undergrad },
                      { value: 'postgraduate' as const, label: t.postgrad },
                    ]).map((option) => {
                      const selected = targetLevel === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => handleTargetLevelChange(option.value)}
                          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition sm:text-sm ${
                            selected
                              ? 'border-emerald-300 bg-emerald-50 text-[#071c2f] shadow-sm ring-1 ring-emerald-100'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                            selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white'
                          }`}>
                            {selected && <Check className="h-2.5 w-2.5" />}
                          </span>
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="lg:col-span-6">
                  <DestinationSelector
                    locale={locale}
                    value={studyDestinations}
                    onChange={setStudyDestinations}
                  />
                </div>

                <section className="md:col-span-2 lg:col-span-7">
                  <WizardFieldLabel icon={<BookOpen className="h-3.5 w-3.5" />}>
                    {t.fieldOfStudy}
                  </WizardFieldLabel>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      list={`study-fields-${locale}`}
                      value={fieldOfInterest ? getAcademicFieldDisplayLabel(fieldOfInterest) : fieldSearch}
                      onChange={(event) => {
                        const nextValue = event.target.value;
                        const match = FIELD_OF_INTEREST_OPTIONS.find((field) =>
                          [field, getAcademicFieldDisplayLabel(field)].some(
                            (label) => label.toLocaleLowerCase() === nextValue.trim().toLocaleLowerCase(),
                          ),
                        );
                        setFieldSearch(nextValue);
                        if (match !== fieldOfInterest) setDesiredFields([]);
                        setFieldOfInterest(match ?? '');
                      }}
                      placeholder={locale === 'fr' ? 'Rechercher un domaine ou une spécialité…' : 'Search a subject or specialisation…'}
                      aria-label={locale === 'fr' ? 'Rechercher un domaine d’études' : 'Search field of study'}
                      aria-invalid={!validFieldOfInterest}
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                    />
                    <datalist id={`study-fields-${locale}`}>
                      {FIELD_OF_INTEREST_OPTIONS.map((field) => (
                        <option
                          key={field}
                          value={locale === 'fr' ? getAcademicFieldDisplayLabel(field) : field}
                        />
                      ))}
                    </datalist>
                  </div>

                  {validFieldOfInterest && (
                    <div className="mt-2">
                      <div className="mb-1 text-[11px] font-semibold text-slate-600">
                        {locale === 'fr' ? 'Spécialisations souhaitées (jusqu’à 3)' : 'Preferred specialisations (up to 3)'}
                      </div>
                      <details className="group rounded-xl border border-slate-200 bg-white">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
                          <span className={desiredFields.length ? 'font-semibold text-[#071c2f]' : 'text-slate-500'}>
                            {desiredFields.length === 0
                              ? locale === 'fr' ? 'Sélectionnez jusqu’à 3 spécialisations' : 'Choose up to 3 specialisations'
                              : locale === 'fr'
                                ? `${desiredFields.length} sélectionnée${desiredFields.length > 1 ? 's' : ''}`
                                : `${desiredFields.length} selected`}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400 transition group-open:rotate-180">▼</span>
                        </summary>
                        <div className="max-h-48 space-y-1 overflow-y-auto border-t border-slate-200 p-2">
                          {desiredFieldOptions.length > 0 ? desiredFieldOptions.map((option) => {
                            const checked = desiredFields.includes(option.value);
                            const maxReached = desiredFields.length >= 3 && !checked;
                            return (
                              <label
                                key={option.value}
                                className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
                                  checked ? 'bg-emerald-50 font-semibold text-[#071c2f]' : 'text-slate-700 hover:bg-slate-50'
                                } ${maxReached ? 'cursor-not-allowed opacity-45' : ''}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={maxReached}
                                  onChange={() => toggleDesiredField(option.value)}
                                  className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
                                />
                                {locale === 'fr' ? option.labelFr : option.value}
                              </label>
                            );
                          }) : (
                            <p className="px-2 py-3 text-xs text-slate-500">
                              {locale === 'fr'
                                ? 'Aucune spécialisation corrélée n’est encore disponible.'
                                : 'No related specialisations are available for this subject yet.'}
                            </p>
                          )}
                        </div>
                      </details>
                    </div>
                  )}
                </section>

                <section className="lg:col-span-5">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-700 sm:text-sm">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200">
                      <CalendarDays className="h-3.5 w-3.5" />
                    </span>
                    {locale === 'fr' ? 'Quand souhaitez-vous commencer ?' : 'When would you like to start?'}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <fieldset>
                      <legend className="mb-1.5 text-[10px] font-semibold text-slate-500">{t.startYear}</legend>
                      <div className="grid grid-cols-3 gap-1">
                        {nextStudyStartYears.map((year) => {
                          const selected = studyStartYear === year;
                          return (
                            <button
                              key={year}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setStudyStartYear(year)}
                              className={`rounded-lg border px-1 py-2 text-[10px] font-bold transition sm:text-xs ${
                                selected ? 'border-emerald-300 bg-emerald-50 text-[#071c2f]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {year}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                    <fieldset>
                      <legend className="mb-1.5 text-[10px] font-semibold text-slate-500">{t.startTerm}</legend>
                      <div className="grid grid-cols-3 gap-1">
                        {([
                          { value: 'fall', label: t.fallTerm },
                          { value: 'winter', label: t.winterTerm },
                          { value: 'spring', label: t.springTerm },
                        ]).map((term) => {
                          const selected = studyStartTerm === term.value;
                          return (
                            <button
                              key={term.value}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setStudyStartTerm(term.value)}
                              className={`rounded-lg border px-1 py-2 text-[10px] font-bold transition sm:text-xs ${
                                selected ? 'border-emerald-300 bg-emerald-50 text-[#071c2f]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {term.label}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 sm:p-4 md:col-span-2 lg:col-span-12">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200">
                      <UserRound className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-xs font-bold text-slate-700 sm:text-sm">{t.academicContext}</h2>
                      <p className="text-[10px] leading-4 text-slate-500">{t.contextHelp}</p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
                    <label className="lg:col-span-3">
                      <WizardFieldLabel icon={<UserRound className="h-3.5 w-3.5" />}>{t.fullName}</WizardFieldLabel>
                      <input
                        type="text"
                        value={studentName}
                        onChange={(event) => setStudentName(event.target.value)}
                        placeholder={locale === 'fr' ? 'Ex. Amina Diop' : 'e.g. Amina Diop'}
                        required
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                      />
                      <span className="mt-1.5 block text-[11px] leading-4 text-slate-500">
                        {locale === 'fr'
                          ? 'Utilisé uniquement pour personnaliser votre rapport de correspondances — jamais vendu à des recruteurs tiers.'
                          : 'Used only to personalize your match report — never sold to third-party recruiters.'}
                      </span>
                    </label>

                    <label className="min-w-0 lg:col-span-3">
                      <WizardFieldLabel icon={<MapPin className="h-3.5 w-3.5" />}>{t.homeCountry}</WizardFieldLabel>
                      <span className="relative block w-full min-w-0">
                        <select
                          value={selectedCountry}
                          onChange={(event) => handleQualificationCountryChange(event.target.value)}
                          required
                          className="block w-full min-w-0 max-w-full appearance-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 pr-9 text-sm text-slate-900 shadow-sm outline-none transition hover:border-slate-400 focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                        >
                          <option value="">{t.countryPlaceholder}</option>
                          {COUNTRIES.map((country) => (
                            <option key={country.id} value={country.id}>{country.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                      </span>
                    </label>

                    <label className="min-w-0 lg:col-span-6">
                      <WizardFieldLabel icon={<Award className="h-3.5 w-3.5" />}>
                        {t.qualificationSystem}
                        {selectedQualification && availableQualTypes.length === 1 && (
                          <span className="ml-1 text-[10px] font-medium text-emerald-700">{t.autoMatched}</span>
                        )}
                      </WizardFieldLabel>
                      {availableQualTypes.length > 1 ? (
                        <span className="relative block w-full min-w-0">
                          <select
                            value={selectedQualType}
                            onChange={(event) => handleQualificationTypeChange(event.target.value)}
                            required
                            className="block w-full min-w-0 max-w-full appearance-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 pr-9 text-sm text-slate-900 shadow-sm outline-none transition hover:border-slate-400 focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                          >
                            <option value="">{t.selectQualification}</option>
                            {availableQualTypes.map((qual) => (
                              <option key={qual.id} value={qual.id}>{getQualificationLabel(qual, locale)}</option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                        </span>
                      ) : (
                        <input
                          type="text"
                          value={selectedQualification ? getQualificationLabel(selectedQualification, locale) : ''}
                          placeholder={selectedCountry ? locale === 'fr' ? 'Aucun diplôme disponible' : 'No qualification available' : t.selectQualification}
                          disabled
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-500 shadow-sm outline-none disabled:bg-slate-100"
                        />
                      )}
                    </label>

                    {selectedQualification && gradeScaleOptions.length > 1 && (
                      <label className="lg:col-span-3">
                        <WizardFieldLabel icon={<SlidersHorizontal className="h-3.5 w-3.5" />}>{t.gradingScale}</WizardFieldLabel>
                        <select
                          value={effectiveGradeScale}
                          onChange={(event) => handleGradeScaleChange(event.target.value as QualificationScale)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition hover:border-slate-400 focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                        >
                          {gradeScaleOptions.map((scale) => (
                            <option key={scale} value={scale}>{getGradeScaleLabel(scale, locale)}</option>
                          ))}
                        </select>
                      </label>
                    )}

                    {selectedQualification && (
                      <div className="sm:col-span-2 lg:col-span-12">
                        <WizardFieldLabel icon={<Award className="h-3.5 w-3.5" />}>{t.academicGrade}</WizardFieldLabel>
                        {(effectiveGradeScale === 'waec' || effectiveGradeScale === 'gce') && (
                          <SubjectGradeEditor
                            scale={effectiveGradeScale}
                            results={subjectGradeResults}
                            onChange={handleSubjectGradeResultsChange}
                            locale={locale}
                          />
                        )}
                        {effectiveGradeScale === 'kcse' && (
                          <select
                            value={rawGrade}
                            onChange={(event) => setRawGrade(event.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                          >
                            <option value="">{locale === 'fr' ? 'Sélectionnez votre note KCSE' : 'Select your KCSE grade'}</option>
                            {KCSE_GRADES.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
                          </select>
                        )}
                        {effectiveGradeScale === 'bac' && <NumericGradeDropdown value={rawGrade} onChange={setRawGrade} maxWhole={20} suffix="/20" locale={locale} />}
                        {effectiveGradeScale === 'percent' && <NumericGradeDropdown value={rawGrade} onChange={setRawGrade} maxWhole={100} suffix="%" locale={locale} />}
                        {effectiveGradeScale === 'gpa4' && <NumericGradeDropdown value={rawGrade} onChange={setRawGrade} maxWhole={4} suffix="/4.00" locale={locale} />}
                        {effectiveGradeScale === 'gpa5' && <NumericGradeDropdown value={rawGrade} onChange={setRawGrade} maxWhole={5} suffix="/5.00" locale={locale} />}
                        {effectiveGradeScale === 'other' && (
                          <input
                            type="text"
                            value={rawGrade}
                            onChange={(event) => setRawGrade(event.target.value)}
                            placeholder={manualGradePlaceholder}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#071c2f] focus:ring-2 focus:ring-[#071c2f]/10"
                          />
                        )}
                        <p className="mt-1 text-[10px] leading-4 text-slate-500">
                          {effectiveGradeScale === 'waec'
                            ? locale === 'fr' ? 'Saisissez au moins 5 matières avec leurs notes.' : 'Enter at least 5 subjects with their grades.'
                            : effectiveGradeScale === 'gce'
                              ? locale === 'fr' ? 'Saisissez au moins 2 matières Advanced Level avec leurs notes.' : 'Enter at least 2 Advanced Level subjects with their grades.'
                              : locale === 'fr'
                                ? `Format adapté à ${getQualificationLabel(selectedQualification, locale)}.`
                                : `Grade format adapted for ${getQualificationLabel(selectedQualification, locale)}.`}
                        </p>
                      </div>
                    )}
                  </div>
                </section>

                <div className="md:col-span-2 lg:col-span-12" data-preferred-language-selector-host />
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4 text-center">
                {showMissingFields && !formReady && (
                  <p className="mb-2 text-xs text-red-700" role="alert" aria-live="polite">
                    {t.missingFields}
                  </p>
                )}
                {matchError && (
                  <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700" role="alert">
                    {matchError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={matchLoading}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#071c2f] px-8 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(7,28,47,0.2)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#0d2641] hover:shadow-[0_12px_24px_rgba(7,28,47,0.25)] disabled:cursor-not-allowed disabled:opacity-40 sm:min-w-72 sm:text-base"
                >
                  {matchLoading
                    ? locale === 'fr' ? 'Analyse sécurisée…' : 'Matching…'
                    : t.calculate}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <p className="mx-auto mt-3 w-fit max-w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold leading-4 text-emerald-900">
                  {flashDiscountLabel}
                </p>
                {hasLocalConversion && (
                  <p className="mx-auto mt-1 max-w-2xl text-[11px] leading-4 text-slate-500">
                    {t.localCurrencyNote}
                  </p>
                )}
              </div>
            </form>
              </div>
            )}
            {submitted && (
              <div className="space-y-6">
            <section className="overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-[0_24px_65px_rgba(7,28,47,0.10)]">
              <div className="bg-gradient-to-r from-[#071c2f] via-[#0c2644] to-[#0f2f52] px-5 py-6 text-white sm:px-7">
                <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-[0.17em] text-emerald-300">
                      {locale === 'fr' ? 'Analyse terminée' : 'Analysis complete'}
                    </div>

                    <h2 className="mt-2 text-3xl font-black tracking-tight text-white">
                      {getResultsTitle(studyDestinations, locale)}
                    </h2>

                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
                      {matches.length === 0
                        ? locale === 'fr'
                          ? 'Aucune correspondance n’a été trouvée avec ces critères. Modifiez votre domaine, votre sujet ou les filtres du formulaire pour lancer une nouvelle recherche.'
                          : 'No matches were found with these criteria. Change your subject, study topic or form filters and run a new search.'
                        : locale === 'fr'
                          ? 'Vos recommandations ont été calculées à partir de votre profil académique, de votre domaine d’études et de votre niveau visé.'
                          : 'Your recommendations were calculated from your academic profile, field of study and target degree level.'}
                    </p>
                  </div>

                  {canViewPremium ? (
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => void handlePreviewPdf()}
                        disabled={isGeneratingPdf}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white px-5 py-3 font-bold text-[#071c2f] transition hover:-translate-y-0.5 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-70"
                      >
                        {isGeneratingPdf
                          ? locale === 'fr' ? 'Génération du PDF...' : 'Generating PDF...'
                          : locale === 'fr' ? 'Aperçu du rapport PDF' : 'Preview PDF Report'}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDownloadPdf()}
                        disabled={isGeneratingPdf}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 font-black text-[#071c2f] transition hover:-translate-y-0.5 hover:bg-emerald-300 disabled:cursor-wait disabled:opacity-70"
                      >
                        <Download className="h-4 w-4" />
                        {isGeneratingPdf
                          ? locale === 'fr' ? 'Génération...' : 'Generating...'
                          : t.pdf}
                      </button>
                    </div>
                  ) : matches.length > 0 ? (
                    <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 text-center backdrop-blur-sm">
                      <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300">
                        {locale === 'fr' ? 'Rapport complet' : 'Full report'}
                      </div>
                      <div className="mt-1 flex items-center justify-center gap-2">
                        <span className="text-sm font-bold text-slate-300 line-through">€99</span>
                        <span className="text-xl font-black text-white">{localPriceLabel}</span>
                      </div>
                      <div className="text-xs text-slate-300">
                        {locale === 'fr' ? 'paiement unique' : 'one-time payment'}
                      </div>
                      <div className="mt-2 max-w-56 text-xs font-semibold text-emerald-200">
                        {flashDiscountLabel}
                      </div>
                      {hasLocalConversion && (
                        <div className="mt-1 max-w-56 text-[10px] leading-4 text-slate-300">
                          {t.localCurrencyNote}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-4 border-b border-slate-200 bg-slate-50/80 p-5 sm:grid-cols-2 lg:grid-cols-4 lg:px-7">
                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    {locale === 'fr' ? 'Candidat' : 'Candidate'}
                  </div>
                  <div className="mt-1 truncate font-black text-[#071c2f]">
                    {studentName || (locale === 'fr' ? 'Candidat' : 'Applicant')}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    {locale === 'fr' ? 'Niveau visé' : 'Target level'}
                  </div>
                  <div className="mt-1 font-black text-[#071c2f]">
                    {targetLevel === 'undergraduate'
                      ? t.undergrad
                      : t.postgrad}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    {locale === 'fr' ? 'Domaine' : 'Field'}
                  </div>
                  <div className="mt-1 truncate font-black text-[#071c2f]">
                    {getAcademicFieldDisplayLabel(fieldOfInterest)}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    {locale === 'fr' ? 'Note académique' : 'Academic grade'}
                  </div>
                  <div className="mt-1 font-black text-[#071c2f]">
                    {academicGradeDisplay}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 p-5 sm:grid-cols-3 lg:px-7">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4">
                  <div className="text-3xl font-black text-emerald-700">
                    {matches.filter((match) => match.tier === 'Safety').length}
                  </div>
                  <div className="mt-1 text-sm font-bold text-emerald-900">
                    {locale === 'fr' ? 'Meilleures correspondances' : 'Best matches'}
                  </div>
                </div>

                <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-4">
                  <div className="text-3xl font-black text-blue-700">
                    {matches.filter((match) => match.tier === 'Match').length}
                  </div>
                  <div className="mt-1 text-sm font-bold text-blue-900">
                    {locale === 'fr' ? 'Bonnes correspondances' : 'Good matches'}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                  <div className="text-3xl font-black text-amber-700">
                    {matches.filter((match) => match.tier === 'Reach').length}
                  </div>
                  <div className="mt-1 text-sm font-bold text-amber-900">
                    {locale === 'fr' ? 'Options plus ambitieuses' : 'More ambitious options'}
                  </div>
                </div>
              </div>
            </section>

            {canViewPremium && reportReferenceCode && (
              <section className="rounded-[26px] border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="text-xs font-black uppercase tracking-[0.15em] text-emerald-800">
                      {isAdmin && !isUnlocked
                        ? locale === 'fr' ? 'Référence de test administrateur' : 'Admin test reference'
                        : locale === 'fr' ? 'Référence de votre rapport' : 'Your report reference'}
                    </div>
                    <div className="mt-2 font-mono text-xl font-black tracking-[0.08em] text-[#071c2f] sm:text-2xl">
                      {reportReferenceCode}
                    </div>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-700">
                      {isAdmin && !isUnlocked
                        ? locale === 'fr'
                          ? 'Code de test local pour vérifier la mise en page administrateur. Il n’est associé à aucun paiement Stripe.'
                          : 'Local test code for checking the administrator report layout. It is not associated with a Stripe payment.'
                        : locale === 'fr'
                          ? 'Conservez ce code avec votre PDF ou votre reçu Stripe. Aucun rapport supplémentaire n’est stocké pour ce code : il sert uniquement de référence.'
                          : 'Keep this code with your PDF or Stripe receipt. No additional report copy is stored for this code: it is a reference only.'}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleCopyReportCode}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-3 text-sm font-black text-[#071c2f] transition hover:bg-emerald-50"
                    >
                      <Copy className="h-4 w-4" />
                      {reportCodeCopied
                        ? locale === 'fr' ? 'Copié' : 'Copied'
                        : locale === 'fr' ? 'Copier le code' : 'Copy code'}
                    </button>

                  </div>
                </div>
              </section>
            )}

            {!canViewPremium && matches.length > 0 && (
              <section className="grid overflow-hidden rounded-[30px] border border-emerald-200 bg-white shadow-[0_22px_60px_rgba(7,28,47,0.09)] lg:grid-cols-[1fr_auto]">
                <div className="p-5 sm:p-7">
                  <div className="text-xs font-black uppercase tracking-[0.15em] text-emerald-700">
                    {locale === 'fr' ? 'Débloquez votre rapport complet' : 'Unlock your complete report'}
                  </div>

                  <h3 className="mt-2 text-2xl font-black tracking-tight text-[#071c2f]">
                    {locale === 'fr'
                      ? 'Découvrez les universités derrière vos scores'
                      : 'Discover the universities behind your scores'}
                  </h3>

                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                    {locale === 'fr'
                      ? 'Les scores et niveaux de correspondance sont déjà visibles. Débloquez les noms des programmes et établissements, leur localisation, les informations sur les frais lorsqu’elles sont disponibles, les liens vers les pages du programme ou de l’établissement et le rapport PDF.'
                      : 'Your match scores and fit levels are already visible. Unlock programme and institution names, locations, tuition information when available, links to programme or institution pages, and the PDF report.'}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-slate-700">
                    <span>
                      ✓ {matches.length} {locale === 'fr' ? 'universités correspondantes' : 'university matches'}
                    </span>
                    <span>
                      ✓ {verifiedOfficialLinkCount} {locale === 'fr'
                        ? 'liens vers le programme ou l’établissement disponibles'
                        : 'programme or institution links available'}
                    </span>
                    <span>✓ {locale === 'fr' ? 'Détails du programme' : 'Programme details'}</span>
                    <span>✓ {locale === 'fr' ? 'Rapport PDF' : 'PDF report'}</span>
                  </div>

                  <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-800">
                    {locale === 'fr' ? (
                      <>
                        Votre rapport contient <strong>{matches.length} correspondances universitaires</strong>.
                        {' '}<strong>{verifiedOfficialLinkCount}</strong> disposent actuellement d’un lien vers la page du programme ou le site de l’établissement.
                        {unverifiedOfficialLinkCount > 0 && (
                          <>
                            {' '}Pour <strong>{unverifiedOfficialLinkCount}</strong> résultat{unverifiedOfficialLinkCount > 1 ? 's' : ''},
                            le lien officiel n’est pas encore vérifié.
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        Your report contains <strong>{matches.length} university matches</strong>.
                        {' '}<strong>{verifiedOfficialLinkCount}</strong> currently include a link to the programme page or institution website.
                        {unverifiedOfficialLinkCount > 0 && (
                          <>
                            {' '}For <strong>{unverifiedOfficialLinkCount}</strong> match{unverifiedOfficialLinkCount > 1 ? 'es' : ''},
                            the official link is not yet verified.
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="flex min-w-[300px] flex-col justify-center bg-emerald-50 p-5 sm:p-7">
                  <div className="text-center">
                    <span className="mr-2 text-lg font-bold text-slate-400 line-through">€99</span>
                    <span className="text-2xl font-black tracking-tight text-[#071c2f]">{localPriceLabel}</span>
                    <div className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      {locale === 'fr' ? 'Paiement unique' : 'One-time payment'}
                    </div>
                    <p className="mt-2 text-sm font-bold text-emerald-800">{flashDiscountLabel}</p>
                    {hasLocalConversion && (
                      <p className="mt-1 text-[11px] leading-4 text-slate-500">{t.localCurrencyNote}</p>
                    )}
                  </div>

                  <div className="mt-5 rounded-xl border border-emerald-200 bg-white p-3 text-xs leading-5 text-slate-700">
                    <div className="font-black uppercase tracking-[0.1em] text-emerald-700">
                      {locale === 'fr' ? 'Information sur l’utilisation de l’IA' : 'AI transparency notice'}
                    </div>
                    <p className="mt-1">
                      {locale === 'fr'
                        ? 'Ce rapport personnalisé de matching universitaire est généré avec l’assistance de l’intelligence artificielle à partir des informations que vous fournissez et des données académiques d’UniMatch. Les recommandations sont fournies à titre informatif et ne constituent ni une décision d’admission ni une garantie d’acceptation.'
                        : 'This personalised university matching report is generated with the assistance of artificial intelligence using the information you provide and UniMatch’s academic data. The recommendations are informational guidance only and do not constitute an admission decision or guarantee of acceptance.'}
                    </p>
                  </div>

                  <label
                    className={`mt-5 block cursor-pointer rounded-2xl border-2 p-4 shadow-sm transition duration-200 ${
                      paymentDisclosureAccepted
                        ? 'border-emerald-400 bg-emerald-50 ring-2 ring-emerald-100'
                        : 'border-slate-300 bg-slate-50 ring-2 ring-slate-100'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <input
                        type="checkbox"
                        checked={paymentDisclosureAccepted}
                        onChange={(event) =>
                          setPaymentDisclosureAccepted(event.target.checked)
                        }
                        className="mt-1 h-6 w-6 shrink-0 cursor-pointer accent-emerald-600"
                      />

                      <div className="min-w-0 flex-1">
                        <div
                          className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-black uppercase tracking-[0.12em] ${
                            paymentDisclosureAccepted
                              ? 'bg-emerald-200 text-emerald-950'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {locale === 'fr'
                            ? 'Étape 1 — Confirmation obligatoire'
                            : 'Step 1 — Required confirmation'}
                        </div>

                        <div className="mt-2 text-sm font-black leading-5 text-[#071c2f]">
                          {locale === 'fr'
                            ? 'Cochez cette case pour activer le paiement'
                            : 'Tick this box to activate payment'}
                        </div>

                        <p className="mt-1 text-sm font-medium leading-6 text-slate-700">
                          {locale === 'fr'
                            ? `Je comprends que mon rapport contient ${matches.length} correspondances, dont ${verifiedOfficialLinkCount} avec un lien vers la page du programme ou le site de l’établissement actuellement disponible, et j’accepte de poursuivre le paiement de ${localPriceLabel}.`
                            : `I understand that my report contains ${matches.length} matches, including ${verifiedOfficialLinkCount} with a programme page or institution website link currently available, and I agree to continue with the ${localPriceLabel} payment.`}
                        </p>
                      </div>
                    </div>
                  </label>

                  <div
                    className={`mt-4 rounded-2xl border-2 p-3 transition duration-200 ${
                      paymentDisclosureAccepted
                        ? 'border-emerald-300 bg-white shadow-[0_14px_34px_rgba(16,185,129,0.16)]'
                        : 'border-slate-300 bg-slate-50 shadow-sm'
                    }`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-black uppercase tracking-[0.12em]">
                      <span className="text-[#071c2f]">
                        {locale === 'fr'
                          ? 'Étape 2 — Paiement sécurisé'
                          : 'Step 2 — Secure payment'}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 ${
                          paymentDisclosureAccepted
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {paymentDisclosureAccepted
                          ? locale === 'fr'
                            ? 'Prêt'
                            : 'Ready'
                          : locale === 'fr'
                            ? 'Complétez l’étape 1'
                            : 'Complete step 1'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleUnlock}
                      disabled={!paymentDisclosureAccepted}
                      className="inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-[#071c2f] px-7 py-5 text-base font-black text-white shadow-[0_18px_40px_rgba(7,28,47,0.22)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#0d2946] focus:outline-none focus:ring-4 focus:ring-emerald-300/40 disabled:cursor-not-allowed disabled:bg-[#071c2f]/70 disabled:text-white disabled:opacity-100 disabled:hover:translate-y-0"
                    >
                      <Lock className="h-5 w-5 text-emerald-300" />
                      {locale === 'fr'
                        ? `Débloquer mes ${matches.length} universités — ${localPriceLabel}`
                        : `Unlock My ${matches.length} Matches — ${localPriceLabel}`}
                    </button>

                    {checkoutError && (
                      <p className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-center text-sm font-semibold text-red-800" role="alert">
                        {checkoutError}
                      </p>
                    )}

                    {!paymentDisclosureAccepted ? (
                      <div className="mt-2 rounded-xl bg-slate-100 px-3 py-2 text-center text-sm font-black text-slate-700">
                        {locale === 'fr'
                          ? '↑ Cochez la confirmation ci-dessus pour activer ce bouton.'
                          : '↑ Tick the confirmation above to activate this button.'}
                      </div>
                    ) : (
                      <div className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm font-bold text-emerald-800">
                        {locale === 'fr'
                          ? 'Confirmation enregistrée — vous pouvez maintenant continuer.'
                          : 'Confirmation accepted — you can now continue.'}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 text-center text-xs font-semibold text-slate-600">
                    {locale === 'fr'
                      ? 'Paiement unique et sécurisé via Stripe'
                      : 'Secure one-time payment via Stripe'}
                  </div>
                </div>
              </section>
            )}

            {!canViewPremium && matches.length === 0 && (
              <section className="rounded-[30px] border border-amber-200 bg-white p-6 shadow-[0_22px_60px_rgba(7,28,47,0.09)] sm:p-8">
                <div className="mx-auto max-w-3xl text-center">
                  <div className="text-xs font-black uppercase tracking-[0.15em] text-amber-700">
                    {locale === 'fr' ? 'Aucun paiement nécessaire' : 'No payment required'}
                  </div>

                  <h3 className="mt-2 text-2xl font-black tracking-tight text-[#071c2f]">
                    {locale === 'fr'
                      ? 'Modifiez vos critères pour obtenir des correspondances'
                      : 'Change your criteria to find university matches'}
                  </h3>

                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    {locale === 'fr'
                      ? 'Nous ne vous demanderons jamais de payer lorsqu’aucune université ne correspond à votre recherche. Revenez au formulaire et essayez un autre domaine, sujet ou ensemble de filtres.'
                      : 'We will never ask you to pay when no universities match your search. Return to the form and try another subject, study topic or set of filters.'}
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentDisclosureAccepted(false);
                      setSubmitted(false);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="mt-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#071c2f] px-6 py-3.5 text-sm font-black text-white transition duration-200 hover:-translate-y-0.5 hover:bg-[#0d2946] focus:outline-none focus:ring-4 focus:ring-[#071c2f]/15"
                  >
                    <ArrowRight className="h-4 w-4 rotate-180" />
                    {locale === 'fr'
                      ? 'Modifier ma recherche'
                      : 'Change my search'}
                  </button>
                </div>
              </section>
            )}

            <div className="grid gap-6 md:grid-cols-2">
              {matches.length > 0 ? (
                matches.map((match) => {
                  const academicFitLabel =
                    match.tier === 'Safety'
                      ? locale === 'fr'
                        ? 'Forte compatibilité académique'
                        : 'Strong academic fit'
                      : match.tier === 'Match'
                        ? locale === 'fr'
                          ? 'Bonne compatibilité académique'
                          : 'Good academic fit'
                        : locale === 'fr'
                          ? 'Option ambitieuse'
                          : 'Ambitious option';



                  return (
                    <div
                      key={match.id}
                      className="relative overflow-hidden rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_20px_50px_rgba(7,28,47,0.10)] transition duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_24px_60px_rgba(7,28,47,0.14)] sm:p-6"
                    >
                      <div
                        className={`absolute inset-x-0 top-0 h-1.5 ${
                          match.tier === 'Safety'
                            ? 'bg-emerald-500'
                            : match.tier === 'Match'
                              ? 'bg-blue-500'
                              : 'bg-slate-400'
                        }`}
                      />

                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-bold uppercase tracking-[0.12em] ${
                            match.tier === 'Safety'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : match.tier === 'Match'
                                ? 'border-blue-200 bg-blue-50 text-blue-700'
                                : 'border-slate-300 bg-slate-50 text-amber-800'
                          }`}
                        >
                          {academicFitLabel}
                        </span>

                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-black text-[#071c2f]">
                          {match.score}%
                        </span>
                      </div>

                      <div className="mt-5">
                        <h3 className="text-xl font-black text-[#071c2f]">
                          {canViewPremium
                            ? match.name
                            : locale === 'fr'
                              ? `Université correspondante #${match.id}`
                              : `University Match #${match.id}`}
                        </h3>

                        {canViewPremium && match.universityName && (
                          <div className="mt-1 text-sm font-bold text-slate-700">
                            {locale === 'fr' ? 'Université : ' : 'University: '}
                            {match.universityName}
                          </div>
                        )}

                        <div className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                          <MapPin className="h-4 w-4 text-[#071c2f]" />
                          <span>
                            {canViewPremium
                              ? match.city === 'Location not published'
                                ? match.country
                                : `${match.city}, ${match.country}`
                              : match.country}
                          </span>
                        </div>
                      </div>

                      {canViewPremium && (
                        <div className="mt-5 overflow-hidden rounded-lg">
                          <table className="w-full table-fixed border-collapse text-sm text-slate-700">
                            <tbody>
                              <tr>
                                <td className="w-[44%] border border-slate-300 px-3 py-2 font-medium text-slate-600">
                                  {locale === 'fr' ? 'Frais de scolarité' : 'Tuition'}
                                </td>
                                <td className="border border-slate-300 px-3 py-2 font-semibold text-[#071c2f]">
                                  {getTuitionValue(match.tuition) == null
                                    ? locale === 'fr'
                                      ? 'Non publié'
                                      : 'Not published'
                                    : match.tuition}
                                </td>
                              </tr>

                              <tr>
                                <td className="border border-slate-300 px-3 py-2 font-medium text-slate-600">
                                  {locale === 'fr' ? 'Documents indicatifs' : 'Typical documents'}
                                </td>
                                <td className="border border-slate-300 px-3 py-2 break-words text-[#071c2f]">
                                  {match.documents.length > 0
                                    ? match.documents.join(', ')
                                    : locale === 'fr'
                                      ? 'Passeport, Diplôme/Certificat, Relevé de notes, Certificat de langue'
                                      : 'Passport, Diploma/Certificate, Academic Transcript, Language certificate'}
                                </td>
                              </tr>

                              <tr>
                                <td className="border border-slate-300 px-3 py-2 font-medium text-slate-600">
                                  {locale === 'fr' ? 'Rentrée / Période' : 'Intake / Period'}
                                </td>
                                <td className="border border-slate-300 px-3 py-2 text-[#071c2f]">
                                  {locale === 'fr' ? 'Non publié' : 'Not published'}
                                </td>
                              </tr>

                              <tr>
                                <td className="border border-slate-300 px-3 py-2 font-medium text-slate-600">
                                  {locale === 'fr' ? 'Lien programme / établissement' : 'Programme / institution link'}
                                </td>
                                <td className="border border-slate-300 px-3 py-2 break-words text-[#071c2f]">
                                  {(() => {
                                    const resolvedOfficialUrl =
                                      getResolvedOfficialUrl(match);

                                    return resolvedOfficialUrl ? (
                                      <a
                                        href={resolvedOfficialUrl.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-2 font-semibold hover:text-emerald-700"
                                      >
                                        {resolvedOfficialUrl.kind === 'programme'
                                          ? locale === 'fr'
                                            ? 'Voir la page du programme'
                                            : 'View programme page'
                                          : locale === 'fr'
                                            ? 'Voir le site de l’établissement'
                                            : 'View institution website'}
                                        <ExternalLink className="h-4 w-4 shrink-0" />
                                      </a>
                                    ) : (
                                      <span className="text-slate-500">
                                        {match.applicationLink
                                          ? locale === 'fr'
                                            ? 'Lien officiel pas encore vérifié'
                                            : 'Official link not yet verified'
                                          : locale === 'fr'
                                            ? 'Non publié'
                                            : 'Not published'}
                                      </span>
                                    );
                                  })()}
                                </td>
                              </tr>
                            </tbody>
                          </table>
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
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-20 border-t border-[#e7e2d9] py-16 sm:py-24">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.15em] text-[#32634f]">
                {locale === 'fr' ? 'Une méthode plus simple' : 'A simpler way to decide'}
              </div>
              <h2 className="mt-4 max-w-xl font-serif text-4xl font-semibold leading-tight tracking-tight text-[#172a39] sm:text-5xl">
                {locale === 'fr' ? 'Comment fonctionne University Match' : 'How University Match Works'}
              </h2>
              <p className="mt-5 max-w-lg text-lg leading-8 text-[#68736e]">
                {locale === 'fr'
                  ? 'Conçu pour remplacer des mois de recherches entre onglets par une sélection claire.'
                  : 'Built to replace months of tab-hopping with one clear shortlist.'}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  number: '01',
                  title: locale === 'fr' ? 'Reconnaissance des diplômes' : 'Qualification Recognition',
                  copy: locale === 'fr' ? 'Mettez en correspondance votre diplôme et votre niveau d’études visé.' : 'Map your qualification to the degree level you want to pursue.',
                },
                {
                  number: '02',
                  title: locale === 'fr' ? 'Adéquation linguistique' : 'Language Fit',
                  copy: locale === 'fr' ? 'Comparez les langues d’enseignement avec vos préférences.' : 'Compare instruction languages against your preferences.',
                },
                {
                  number: '03',
                  title: locale === 'fr' ? 'Rentrée 2027–2029' : '2027–2029 Intake Alignment',
                  copy: locale === 'fr' ? 'Repérez les parcours adaptés à votre calendrier de rentrée.' : 'Find pathways aligned with your intended start date.',
                },
                {
                  number: '04',
                  title: locale === 'fr' ? 'Clarté des frais et parcours' : 'Tuition & Pathway Clarity',
                  copy: locale === 'fr' ? 'Consultez les informations disponibles et les prochaines étapes.' : 'See available tuition information and practical next steps.',
                },
              ].map((item) => (
                <article key={item.number} className="rounded-2xl border border-[#e7e2d9] bg-white p-5 sm:p-6">
                  <div className="text-xs font-bold tracking-[0.12em] text-[#a2824b]">{item.number}</div>
                  <h3 className="mt-3 font-serif text-xl font-semibold text-[#172a39]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#68736e]">{item.copy}</p>
                </article>
              ))}
            </div>
          </div>

          <div className="mt-14 border-t border-[#e7e2d9] pt-10">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-[0.15em] text-[#32634f]">{locale === 'fr' ? 'Ce qui vous aide à choisir' : 'The work behind the shortlist'}</div>
                <h3 className="mt-2 font-serif text-2xl font-semibold text-[#172a39]">{locale === 'fr' ? 'La logique du matching' : 'The Matching Inside'}</h3>
              </div>
              <p className="max-w-md text-sm leading-6 text-[#68736e]">{locale === 'fr' ? 'Chaque parcours est examiné selon des critères pratiques, pas seulement le nom du programme.' : 'Each pathway is evaluated against practical criteria—not just a programme name.'}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: <MapPin className="h-5 w-5" />, title: locale === 'fr' ? 'Filtre multi-pays' : 'Multi-Country Filter', copy: locale === 'fr' ? 'Explorez plusieurs destinations dans une seule recherche.' : 'Explore several destinations in one search.' },
                { icon: <GraduationCap className="h-5 w-5" />, title: locale === 'fr' ? 'Correspondance de diplômes' : 'Qualification Matcher', copy: locale === 'fr' ? 'Reliez votre diplôme aux critères d’accès.' : 'Connect your qualification with entry criteria.' },
                { icon: <Globe className="h-5 w-5" />, title: locale === 'fr' ? 'Recherche trilingue' : 'Trilingual Search', copy: locale === 'fr' ? 'Comparez les parcours proposés en trois langues.' : 'Compare pathways offered across three languages.' },
                { icon: <Check className="h-5 w-5" />, title: locale === 'fr' ? 'Sélection classée de 1 à 20' : 'Ranked Shortlist 1–20', copy: locale === 'fr' ? 'Concentrez-vous sur une sélection facile à vérifier.' : 'Focus on a shortlist that is easy to verify.' },
              ].map((item) => (
                <article key={item.title} className="rounded-2xl bg-[#f1f3ee] p-5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#32634f]">{item.icon}</span>
                  <h4 className="mt-4 font-semibold text-[#203a37]">{item.title}</h4>
                  <p className="mt-2 text-sm leading-6 text-[#68736e]">{item.copy}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="sample-pathways" className="scroll-mt-20 border-t border-[#e7e2d9] py-16 sm:py-24">
          <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.15em] text-[#32634f]">{locale === 'fr' ? 'À quoi pourrait ressembler votre sélection' : 'A sense of what your shortlist could include'}</div>
              <h2 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-[#172a39] sm:text-5xl">{locale === 'fr' ? 'Exemples de parcours d’études' : 'Sample Study Pathways'}</h2>
            </div>
            <p className="max-w-sm text-sm leading-6 text-[#68736e]">{locale === 'fr' ? 'Des exemples illustratifs — votre sélection dépendra de votre profil et des données disponibles.' : 'Illustrative examples—your shortlist depends on your profile and available data.'}</p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                tag: locale === 'fr' ? 'Technologie' : 'Technology',
                title: locale === 'fr' ? 'Informatique et IA' : 'Computer Science & AI',
                places: locale === 'fr' ? 'Allemagne et Pays-Bas' : 'Germany & Netherlands',
                copy: locale === 'fr' ? 'Programmes en informatique, données et intelligence artificielle.' : 'Programmes in computing, data and artificial intelligence.',
              },
              {
                tag: locale === 'fr' ? 'Économie et gestion' : 'Economics & Management',
                title: locale === 'fr' ? 'Commerce et finance' : 'Business & Finance',
                places: locale === 'fr' ? 'Irlande et Canada' : 'Ireland & Canada',
                copy: locale === 'fr' ? 'Parcours en finance, commerce international et gestion.' : 'Pathways in finance, international business and management.',
              },
              {
                tag: locale === 'fr' ? 'Ingénierie' : 'Engineering',
                title: locale === 'fr' ? 'Ingénierie et énergies renouvelables' : 'Engineering & Renewable Energy',
                places: locale === 'fr' ? 'Scandinavie' : 'Scandinavia',
                copy: locale === 'fr' ? 'Options en ingénierie, énergie et technologies durables.' : 'Options across engineering, energy and sustainable technologies.',
              },
            ].map((item, index) => (
              <article key={item.title} className="group overflow-hidden rounded-[1.5rem] border border-[#e7e2d9] bg-white transition hover:-translate-y-1 hover:shadow-[0_20px_45px_rgba(34,48,42,0.08)]">
                <div className={`h-2 ${index === 0 ? 'bg-[#527861]' : index === 1 ? 'bg-[#b18a50]' : 'bg-[#657d91]'}`} />
                <div className="p-6 sm:p-7">
                  <div className="text-xs font-bold uppercase tracking-[0.13em] text-[#718078]">{item.tag}</div>
                  <h3 className="mt-4 font-serif text-2xl font-semibold leading-tight text-[#172a39]">{item.title}</h3>
                  <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-[#32634f]"><MapPin className="h-4 w-4" />{item.places}</div>
                  <p className="mt-4 min-h-12 text-sm leading-6 text-[#68736e]">{item.copy}</p>
                  <div className="mt-6 border-t border-[#eee9e0] pt-4 text-xs font-medium text-[#78827d]">{locale === 'fr' ? 'Exemple de recherche, non une recommandation' : 'Example search, not a recommendation'}</div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="proof" className="scroll-mt-20 border-t border-[#e7e2d9] py-16 sm:py-24">
          <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr]">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.15em] text-[#32634f]">{locale === 'fr' ? 'Un outil transparent, à vérifier' : 'A transparent tool you can verify'}</div>
              <h2 className="mt-4 font-serif text-4xl font-semibold leading-tight tracking-tight text-[#172a39] sm:text-5xl">{locale === 'fr' ? 'Des preuves, pas des promesses' : 'Proof, not promises'}</h2>
              <p className="mt-5 max-w-lg text-base leading-7 text-[#68736e]">
                {locale === 'fr'
                  ? 'Consultez les critères et les informations disponibles, puis vérifiez les détails directement auprès de chaque établissement. Le matching vous aide à explorer : il ne garantit pas une admission.'
                  : 'Review the criteria and available details, then verify information directly with each institution. Matching helps you explore—it does not guarantee admission.'}
              </p>
              <div className="mt-8 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#e7e2d9] bg-white p-5">
                  <div className="font-serif text-3xl font-semibold text-[#285c4b]">{getTargetCountryCodes(['all']).length}</div>
                  <div className="mt-1 text-sm leading-5 text-[#68736e]">{locale === 'fr' ? 'destinations couvertes par le catalogue' : 'destinations covered by the matching catalogue'}</div>
                </div>
                <div className="rounded-2xl border border-[#e7e2d9] bg-white p-5">
                  <div className="font-serif text-3xl font-semibold text-[#285c4b]">3</div>
                  <div className="mt-1 text-sm leading-5 text-[#68736e]">{locale === 'fr' ? 'langues d’enseignement comparées' : 'instruction languages compared'}</div>
                </div>
              </div>
              <p className="mt-4 text-xs leading-5 text-[#7b817a]">
                {locale === 'fr' ? 'La couverture évolue ; les informations de frais et les liens officiels peuvent varier selon le programme.' : 'Coverage evolves; tuition information and official links can vary by programme.'}
              </p>
            </div>
            <div>
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="font-serif text-2xl font-semibold text-[#172a39]">{locale === 'fr' ? 'Aperçu d’un rapport' : 'Sample match report'}</h3>
                <span className="rounded-full border border-[#ddd4c5] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7b715d]">{locale === 'fr' ? 'Illustratif' : 'Illustrative'}</span>
              </div>
              <div className="space-y-3">
                {[
                  {
                    score: '86%',
                    title: locale === 'fr' ? 'Adéquation académique' : 'Academic fit',
                    detail: locale === 'fr' ? 'Diplôme et niveau d’études comparés aux critères du programme.' : 'Qualification and degree level compared with programme criteria.',
                    status: locale === 'fr' ? 'Bonne adéquation' : 'Good fit',
                  },
                  {
                    score: '✓',
                    title: locale === 'fr' ? 'Langue d’enseignement' : 'Instruction language',
                    detail: locale === 'fr' ? 'Langue du programme comparée à vos préférences déclarées.' : 'Programme language compared with your stated preferences.',
                    status: locale === 'fr' ? 'Correspondance' : 'Aligned',
                  },
                  {
                    score: '2027',
                    title: locale === 'fr' ? 'Calendrier de rentrée' : 'Intake timing',
                    detail: locale === 'fr' ? 'Rentrée indicative à vérifier sur la page officielle du programme.' : 'Indicative intake to verify on the programme’s official page.',
                    status: locale === 'fr' ? 'À vérifier' : 'Verify details',
                  },
                ].map((item) => (
                  <article key={item.title} className="grid grid-cols-[52px_1fr_auto] items-center gap-4 rounded-2xl border border-[#e7e2d9] bg-white p-4 sm:grid-cols-[64px_1fr_auto] sm:p-5">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#edf3ee] font-serif text-lg font-semibold text-[#32634f] sm:h-14 sm:w-14">{item.score}</div>
                    <div className="min-w-0">
                      <h4 className="font-semibold text-[#203a37]">{item.title}</h4>
                      <p className="mt-1 text-xs leading-5 text-[#758078] sm:text-sm">{item.detail}</p>
                    </div>
                    <span className="hidden rounded-full bg-[#f3f0e8] px-3 py-1 text-xs font-semibold text-[#75633f] sm:inline-flex">{item.status}</span>
                  </article>
                ))}
              </div>
              <p className="mt-3 text-xs leading-5 text-[#7b817a]">{locale === 'fr' ? 'Les éléments ci-dessus illustrent la présentation ; ils ne décrivent pas un étudiant ou un programme réel.' : 'The items above illustrate the format; they do not describe a real student or programme.'}</p>
            </div>
          </div>
        </section>

        <section className="border-t border-[#e7e2d9] py-16 sm:py-24">
          <div className="text-center">
            <div className="text-xs font-bold uppercase tracking-[0.15em] text-[#32634f]">{locale === 'fr' ? 'De votre profil à votre prochaine étape' : 'From your profile to your next step'}</div>
            <h2 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-[#172a39] sm:text-5xl">{locale === 'fr' ? 'Quatre étapes. Une direction plus claire.' : 'Four steps. A clearer direction.'}</h2>
          </div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              locale === 'fr' ? 'Partagez votre parcours' : 'Share your background',
              locale === 'fr' ? 'Définissez vos préférences' : 'Set your preferences',
              locale === 'fr' ? 'Obtenez de 1 à 20 résultats classés' : 'Get 1–20 ranked matches',
              locale === 'fr' ? 'Vérifiez et candidatez directement' : 'Verify & apply directly',
            ].map((step, index) => (
              <div key={step} className="relative rounded-2xl border border-[#e7e2d9] bg-white p-5 sm:p-6">
                <div className="font-serif text-3xl font-semibold text-[#b18a50]">0{index + 1}</div>
                <div className="mt-3 font-semibold leading-6 text-[#203a37]">{step}</div>
                {index < 3 && <ArrowRight className="absolute right-5 top-7 hidden h-4 w-4 text-[#b8a47a] lg:block" />}
              </div>
            ))}
          </div>
          <div className="mt-10 text-center">
            <a href="#match-form" className="inline-flex items-center gap-3 rounded-full bg-[#173f34] px-7 py-4 text-base font-semibold text-white transition hover:bg-[#225746]">
              {locale === 'fr' ? 'Commencer mon matching gratuit' : 'Start Matching Free'}
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e7e2d9] bg-[#f3f1eb] px-4 py-7 text-center text-xs text-[#68736e] sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 md:flex-row">
          <div className="font-medium uppercase text-[#52616a]">© 2026 Digimatch</div>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <button type="button" onClick={() => navigateTo(ROUTES.privacy)} className="transition hover:text-[#173f34]">{locale === 'fr' ? 'Politique de confidentialité' : 'Privacy Policy'}</button>
            <button type="button" onClick={() => navigateTo(ROUTES.terms)} className="transition hover:text-[#173f34]">{locale === 'fr' ? 'Conditions d’utilisation' : 'Terms of Use'}</button>
            <button type="button" onClick={() => navigateTo(ROUTES.contact)} className="transition hover:text-[#173f34]">{locale === 'fr' ? 'Contact / Assistance' : 'Contact / Support'}</button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => void handleAdminLogout()}
                className="font-semibold text-slate-700 transition hover:text-slate-950"
              >
                Admin · Sign out
              </button>
            )}
          </div>
        </div>
      </footer>

      {installHelpOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#172a39]/55 p-4 backdrop-blur-sm"
          onClick={() => setInstallHelpOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-help-title"
            onClick={(event) => event.stopPropagation()}
            className="relative w-full max-w-md rounded-[28px] border border-[#e7e2d9] bg-[#fbfaf7] p-6 shadow-2xl sm:p-8"
          >
            <button
              type="button"
              onClick={() => setInstallHelpOpen(false)}
              aria-label={locale === 'fr' ? 'Fermer' : 'Close'}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-xl text-[#68736e] transition hover:bg-[#efede6]"
            >
              ×
            </button>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e8efe9] text-[#285c4b]">
              <Download className="h-5 w-5" />
            </div>
            <h2 id="install-help-title" className="mt-5 font-serif text-3xl font-semibold text-[#172a39]">
              {locale === 'fr' ? 'Installer University Match' : 'Get University Match'}
            </h2>
            {isAppInstalled && (
              <p className="mt-3 rounded-xl bg-[#edf3ee] px-4 py-3 text-sm font-medium leading-6 text-[#285c4b]">
                {locale === 'fr'
                  ? 'University Match est déjà installé sur cet appareil.'
                  : 'University Match is already installed on this device.'}
              </p>
            )}
            {(isIosDevice || isAppInstalled) ? (
              <div className="mt-5 space-y-3">
                <p className="text-sm leading-6 text-[#59666c]">
                  {locale === 'fr'
                    ? 'Pour ajouter l’application à votre écran d’accueil :'
                    : 'To add the app to your Home Screen:'}
                </p>
                <div className="flex items-center gap-3 rounded-xl border border-[#e7e2d9] bg-white p-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#edf3ee] text-sm font-bold text-[#285c4b]">1</span>
                  <span className="text-sm font-medium text-[#263b40]">
                    {locale === 'fr' ? 'Touchez Partager dans Safari.' : 'Tap Share in Safari.'}
                  </span>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-[#e7e2d9] bg-white p-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#edf3ee] text-sm font-bold text-[#285c4b]">2</span>
                  <span className="text-sm font-medium text-[#263b40]">
                    {locale === 'fr' ? 'Choisissez « Sur l’écran d’accueil ».' : 'Choose “Add to Home Screen”.'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm leading-6 text-[#59666c]">
                {locale === 'fr'
                  ? 'Si l’installation native n’est pas proposée, ouvrez le menu de votre navigateur et choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil », si cette option est disponible.'
                  : 'If native installation is not offered, open your browser menu and choose “Install app” or “Add to Home Screen”, if available.'}
              </p>
            )}
            <button
              type="button"
              onClick={() => setInstallHelpOpen(false)}
              className="mt-6 w-full rounded-full bg-[#173f34] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#225746]"
            >
              {locale === 'fr' ? 'Compris' : 'Got it'}
            </button>
          </section>
        </div>
      )}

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

                  if (route === ROUTES.admin) {
                    window.history.replaceState({}, '', ROUTES.home);
                    setRoute(ROUTES.home);
                  }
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

    </div>
  );
}
