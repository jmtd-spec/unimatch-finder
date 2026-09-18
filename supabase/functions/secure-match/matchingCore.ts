import { getPathwayMatch, getPathwayScore } from './fieldPathways.ts';

export type DegreeLevel = 'undergraduate' | 'postgraduate';
export type QualificationScale = 'waec' | 'gce' | 'bac' | 'kcse' | 'percent' | 'gpa4' | 'gpa5' | 'other';
export type LanguageRequirement = 'English' | 'French' | 'English/French' | 'Other' | 'Any' | 'Unknown';
export type Locale = 'en' | 'fr';

export type PrerequisiteRules = {
  allOf?: string[];
  groups?: Array<{ subjects: string[]; minCount?: number }>;
  appliesTo?: {
    qualificationScales?: QualificationScale[];
    applicantCountryCodes?: string[];
  };
};

export type UniversityRecord = {
  id: number;
  name: string;
  universityName?: string;
  country: string;
  city: string;
  degreeLevel: DegreeLevel;
  languageRequirement: LanguageRequirement;
  fieldArea: string;
  requiredGrade: number | null;
  requiredSubjects?: string[];
  prerequisiteStatus?: 'verified' | 'unverified';
  prerequisiteSource?: string | null;
  prerequisiteRules?: PrerequisiteRules | null;
  tuition: string;
  deadline: string;
  documents: string[];
  embassy: string;
  applicationLink: string | null;
  universityWebsite?: string | null;
};

export type RecommendationType = 'exact' | 'related' | 'broader';

export type MatchResult = UniversityRecord & {
  score: number;
  gradeComponent: number;
  languageComponent: number;
  fieldComponent: number;
  scoreGap: number;
  tier: 'Safety' | 'Match' | 'Reach';
  recommendationType: RecommendationType;
  rationale: string;
};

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



export const getOfficialUniversityDisplayName = (
  universityName: string | null | undefined,
) => {
  if (!universityName) return undefined;

  const trimmed = universityName.trim();

  // Official Bulgarian university naming.
  // Remove the erroneous source suffix "(AU)" for this institution only.
  if (
    trimmed ===
      '"St. Cyril and St. Methodius" University of Veliko Tarnovo (AU)' ||
    trimmed ===
      'St. Cyril and St. Methodius University of Veliko Tarnovo (AU)' ||
    trimmed ===
      'St. Cyril and St. Methodius University of Veliko Turnovo (AU)'
  ) {
    return 'St. Cyril and St. Methodius University of Veliko Tarnovo';
  }

  return trimmed;
};

export const normalizeUniversityLookupKey = (value: string) =>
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

export const getResolvedOfficialUrl = (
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

const normalizeSubjectName = (value: string) =>
  normalizeDesiredFieldText(value)
    .replace(/\b(mathematiques|mathematics)\b/g, 'math')
    .replace(/\b(physique|physics)\b/g, 'physics')
    .replace(/\b(chimie|chemistry)\b/g, 'chemistry')
    .replace(/\b(biologie|biology|life science|sciences de la vie)\b/g, 'biology');

const extractApplicantSubjects = (rawGrade: string) => {
  const subjects = new Set<string>();
  for (const entry of rawGrade.split(';')) {
    const subject = entry.split(':')[0]?.trim();
    if (subject) subjects.add(normalizeSubjectName(subject));
  }
  return subjects;
};

const SUBJECT_GATE_FAMILIES: Array<{ pattern: RegExp; anyOf: string[] }> = [
  { pattern: /\b(civil|mechanical|electrical|chemical|biomedical) engineering\b/, anyOf: ['math', 'physics', 'chemistry'] },
  { pattern: /\b(computer science|software engineering|data science|artificial intelligence|cybersecurity)\b/, anyOf: ['math'] },
  { pattern: /\b(chemistry|biochemistry|pharmaceutical chemistry)\b/, anyOf: ['chemistry'] },
  { pattern: /\b(physics|mathematics|statistics|actuarial)\b/, anyOf: ['math', 'physics'] },
  { pattern: /\b(biology|biomedical sciences|life sciences)\b/, anyOf: ['biology', 'chemistry'] },
  { pattern: /\b(medicine|pharmacy|nursing)\b/, anyOf: ['biology', 'chemistry'] },
];

const passesVerifiedProgrammePrerequisites = (
  rawGrade: string,
  scale: QualificationScale,
  uni: UniversityRecord,
  applicantCountryCode?: string,
) => {
  if (
    uni.prerequisiteStatus !== 'verified' ||
    !uni.requiredSubjects?.length ||
    !['waec', 'gce'].includes(scale) ||
    !rawGrade.includes(':')
  ) return true;

  const subjects = extractApplicantSubjects(rawGrade);
  const hasSubject = (required: string) => {
    const normalizedRequired = normalizeSubjectName(required);
    return [...subjects].some((subject) =>
      subject.includes(normalizedRequired) ||
      normalizedRequired.includes(subject)
    );
  };

  if (uni.prerequisiteRules && typeof uni.prerequisiteRules === 'object') {
    const rules = uni.prerequisiteRules;
    const scopedScales = rules.appliesTo?.qualificationScales;
    if (scopedScales?.length && !scopedScales.includes(scale)) return true;
    const scopedCountries = rules.appliesTo?.applicantCountryCodes?.map((code) => code.trim().toUpperCase());
    if (
      scopedCountries?.length &&
      (!applicantCountryCode || !scopedCountries.includes(applicantCountryCode.trim().toUpperCase()))
    ) return true;
    const allOf = Array.isArray(rules.allOf)
      ? rules.allOf.filter((value): value is string => typeof value === 'string')
      : [];
    if (!allOf.every(hasSubject)) return false;

    const groups = Array.isArray(rules.groups) ? rules.groups : [];
    for (const rawGroup of groups) {
      if (!rawGroup || typeof rawGroup !== 'object') continue;
      const group = rawGroup as { subjects?: unknown; minCount?: unknown };
      const options = Array.isArray(group.subjects)
        ? group.subjects.filter((value): value is string => typeof value === 'string')
        : [];
      const minCount = typeof group.minCount === 'number'
        ? Math.max(0, Math.floor(group.minCount))
        : 1;
      if (options.filter(hasSubject).length < minCount) return false;
    }
    return true;
  }

  return uni.requiredSubjects?.every(hasSubject) ?? true;
};

const passesSubjectFamilyGate = (
  rawGrade: string,
  scale: QualificationScale,
  academicText: string,
) => {
  // Only enforce this gate when the profile actually contains
  // subject-by-subject results. A simple Bac average such as 12.5/20
  // does not tell us which sciences the applicant studied.
  if (!['waec', 'gce'].includes(scale) || !rawGrade.includes(':')) return true;

  const subjects = extractApplicantSubjects(rawGrade);
  const normalizedAcademic = normalizeDesiredFieldText(academicText);
  const gate = SUBJECT_GATE_FAMILIES.find(({ pattern }) => pattern.test(normalizedAcademic));
  if (!gate) return true;

  // This is deliberately a family-level plausibility gate, not a claim about
  // a university's exact prerequisites. Programme-specific prerequisites must
  // come from verified catalogue data before they can be enforced strictly.
  return gate.anyOf.some((required) =>
    [...subjects].some((subject) => subject.includes(required))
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

export const computeMatches = ({
  universityPool,
  targetLevel,
  desiredFields,
  fieldOfInterest,
  rawGrade,
  effectiveGradeScale,
  studentLanguage,
  locale,
  applicantCountryCode,
}: {
  universityPool: UniversityRecord[];
  targetLevel: DegreeLevel;
  desiredFields: string[];
  fieldOfInterest: string;
  rawGrade: string;
  effectiveGradeScale: QualificationScale;
  studentLanguage: LanguageRequirement;
  locale: Locale;
  applicantCountryCode?: string;
}): MatchResult[] => {
  if (!rawGrade.trim()) {
return [];
  }

const normalizedGrade = normalizeGradeScore(rawGrade, effectiveGradeScale);

const compatiblePool = universityPool
  .filter((uni) => {
    // Degree level remains a hard requirement.
    if (uni.degreeLevel !== targetLevel) {
      return false;
    }

    // Defensive level guard for catalogue rows whose structured level is
    // incomplete/misclassified. A pre-master/graduate pathway must never be
    // recommended to an undergraduate applicant.
    const normalizedProgrammeName = normalizeDesiredFieldText(uni.name);
    if (
      targetLevel === 'undergraduate' &&
      /\b(pre master|premaster|pre masters|graduate certificate|graduate diploma|postgraduate)\b/.test(normalizedProgrammeName)
    ) {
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

    // Medicine is especially vulnerable to keyword false positives:
    // "telemedicine", "software ... medicine" and electronic/technology
    // programmes are not medical-degree pathways merely because their title
    // contains the word medicine.
    const normalizedPrimaryField = normalizeDesiredFieldText(fieldOfInterest);
    const normalizedAcademicText = normalizeDesiredFieldText(academicText);
    if (
      normalizedPrimaryField === 'medicine' &&
      (
        /\btelemedicine\b/.test(normalizedAcademicText) ||
        /\bsoftware\b.*\bmedicine\b/.test(normalizedAcademicText) ||
        /\b(electronic|electronics|engineering|technology|technologies|digital)\b.*\bmedicine\b/.test(normalizedAcademicText)
      )
    ) {
      return false;
    }

    if (!passesVerifiedProgrammePrerequisites(
      rawGrade,
      effectiveGradeScale,
      uni,
      applicantCountryCode,
    )) {
      return false;
    }

    const hasApplicableVerifiedRules = (() => {
      if (uni.prerequisiteStatus !== 'verified' || !uni.prerequisiteRules) return false;
      const scopedScales = uni.prerequisiteRules.appliesTo?.qualificationScales;
      const scopedCountries = uni.prerequisiteRules.appliesTo?.applicantCountryCodes?.map((code) => code.trim().toUpperCase());
      const scaleApplies = !scopedScales?.length || scopedScales.includes(effectiveGradeScale);
      const countryApplies = !scopedCountries?.length ||
        (!!applicantCountryCode && scopedCountries.includes(applicantCountryCode.trim().toUpperCase()));
      return scaleApplies && countryApplies;
    })();

    const hasScopedVerifiedRules = uni.prerequisiteStatus === 'verified' &&
      !!uni.prerequisiteRules &&
      (!!uni.prerequisiteRules.appliesTo?.qualificationScales?.length ||
        !!uni.prerequisiteRules.appliesTo?.applicantCountryCodes?.length);

    if (!hasApplicableVerifiedRules && !hasScopedVerifiedRules && !passesSubjectFamilyGate(
      rawGrade,
      effectiveGradeScale,
      academicText,
    )) {
      return false;
    }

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

    if (exact || pathwayMatch === 'direct') {
      recommendationType = 'exact';
    } else if (pathwayMatch === 'related') {
      recommendationType = 'related';
    } else if (pathwayMatch === 'management') {
      recommendationType = 'broader';
    } else {
      // Unknown rows are not academic recommendations. The upstream query is
      // intentionally broad for discovery, so query membership alone must
      // never turn an unknown programme into a Broader match just to fill 20.
      return null;
    }

    return {
      uni,
      recommendationType,
    };
  })
  .filter((entry): entry is { uni: UniversityRecord; recommendationType: RecommendationType } =>
    entry !== null
  );

const scored = compatiblePool
  .map(({ uni, recommendationType }) => {
    const languageComponent = getLanguageReadiness(studentLanguage, uni.languageRequirement);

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
    // Academic proximity must be visible in the final score rather than
    // being hidden by affordability/accessibility components.
    const pathwayWeight =
      recommendationType === 'exact'
        ? 1
        : recommendationType === 'related'
          ? 0.92
          : 0.82;
    const composite = clamp(
      (
        gradeComponent * 0.34 +
        languageComponent * 0.2 +
        fieldComponent * 0.16 +
        affordabilityComponent * 0.14 +
        accessibilityComponent * 0.1 +
        institutionSizeComponent * 0.06
      ) * pathwayWeight,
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
// - favour affordable Central/Eastern European destinations;
// - preserve geographic diversity within the destination-filtered pool;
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

// The upstream catalogue query already filters programmes by the applicant's
// selected destination countries. Do not apply a second geographic allow-list here.
//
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

const broaderMatches = scored.filter(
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
};
