import Stripe from 'npm:stripe@^22';
import { createClient } from 'npm:@supabase/supabase-js@^2.112.3';
import { getDesiredFieldOptions } from './fieldPathways.ts';
import {
  mapCatalogueProgram,
  type CatalogueProgramRow,
} from './catalogueMapper.ts';
import {
  computeMatches,
  getOfficialUniversityDisplayName,
  getResolvedOfficialUrl,
  normalizeUniversityLookupKey,
  type DegreeLevel,
  type LanguageRequirement,
  type Locale,
  type MatchResult,
  type QualificationScale,
  type UniversityRecord,
} from './matchingCore.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
const PAYWALL_SIGNING_SECRET = `unimatch-paywall-v1:${SUPABASE_SERVICE_ROLE_KEY}`;

const EXPECTED_STRIPE_PRICE_ID = Deno.env.get('STRIPE_PRICE_ID') ?? '';
const EXPECTED_AMOUNT_TOTAL = Number(Deno.env.get('STRIPE_AMOUNT_TOTAL'));
const EXPECTED_CURRENCY = 'eur';

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('Supabase server credentials are not configured.');
}

if (!STRIPE_SECRET_KEY) {
  throw new Error('STRIPE_SECRET_KEY is not configured.');
}

if (!EXPECTED_STRIPE_PRICE_ID || !Number.isSafeInteger(EXPECTED_AMOUNT_TOTAL) || EXPECTED_AMOUNT_TOTAL <= 0) {
  throw new Error('Stripe price configuration is missing or invalid.');
}


const supabaseAdmin = createClient(
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  },
);

const stripe = new Stripe(STRIPE_SECRET_KEY);

const allowedOrigins = new Set([
  'https://www.universitymatch.eu',
  'https://universitymatch.eu',
  'https://unimatch-finder-zeta.vercel.app',
  'https://unimatch-finder-jmtd-specs-projects.vercel.app',
  'https://unimatch-finder-git-main-jmtd-specs-projects.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
]);

const corsHeadersFor = (req: Request) => {
  const origin = req.headers.get('origin');
  const allowOrigin = origin && allowedOrigins.has(origin)
    ? origin
    : 'https://www.universitymatch.eu';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };
};

const jsonResponse = (
  req: Request,
  status: number,
  body: Record<string, unknown>,
) => new Response(JSON.stringify(body), {
  status,
  headers: corsHeadersFor(req),
});

const isAllowedOrigin = (req: Request) => {
  const origin = req.headers.get('origin');
  return !origin || allowedOrigins.has(origin);
};

const TARGET_LEVELS = new Set<DegreeLevel>(['undergraduate', 'postgraduate']);
const GRADE_SCALES = new Set<QualificationScale>([
  'waec', 'gce', 'bac', 'kcse', 'percent', 'gpa4', 'gpa5', 'other',
]);
const LANGUAGES = new Set<LanguageRequirement>([
  'English', 'French', 'English/French', 'Other', 'Any', 'Unknown',
]);
const LOCALES = new Set<Locale>(['en', 'fr']);

type PreferredStudyLanguage =
  | 'Any'
  | 'English'
  | 'French'
  | 'German'
  | 'Spanish'
  | 'Italian'
  | 'Portuguese'
  | 'Dutch';

const PREFERRED_STUDY_LANGUAGES = new Set<PreferredStudyLanguage>([
  'Any',
  'English',
  'French',
  'German',
  'Spanish',
  'Italian',
  'Portuguese',
  'Dutch',
]);

const MAX_PREFERRED_STUDY_LANGUAGES = 3;

const EU_TARGET_COUNTRY_CODES = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR',
  'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK',
  'SI', 'ES', 'SE',
] as const;

const ALLOWED_TARGET_COUNTRY_CODES = new Set<string>([
  ...EU_TARGET_COUNTRY_CODES,
  'CA',
]);

type SecureMatchProfile = {
  studentName: string;
  selectedCountry: string;
  targetLevel: DegreeLevel;
  selectedQualType: string;
  gradeScale: QualificationScale;
  rawGrade: string;
  fieldOfInterest: string;
  desiredFields: string[];
  studentLanguage: LanguageRequirement;
  preferredLanguages: PreferredStudyLanguage[];
  targetCountryCodes: string[];
  locale: Locale;
};

const asShortString = (
  value: unknown,
  maxLength: number,
  field: string,
  required = true,
) => {
  if (typeof value !== 'string') {
    if (!required && value == null) return '';
    throw new Error(`Invalid ${field}`);
  }

  const trimmed = value.trim();

  if (required && !trimmed) {
    throw new Error(`Missing ${field}`);
  }

  if (trimmed.length > maxLength) {
    throw new Error(`${field} is too long`);
  }

  return trimmed;
};

const canonicalizePreferredLanguages = (
  value: unknown,
): PreferredStudyLanguage[] => {
  // Backward compatibility for profiles created before the language filter.
  if (value == null) return ['Any'];
  if (!Array.isArray(value)) throw new Error('Invalid preferredLanguages');

  const unique = [...new Set(
    value.map((language) =>
      asShortString(language, 32, 'preferredLanguage') as PreferredStudyLanguage
    ),
  )];

  if (!unique.length) return ['Any'];

  for (const language of unique) {
    if (!PREFERRED_STUDY_LANGUAGES.has(language)) {
      throw new Error('Invalid preferredLanguage');
    }
  }

  if (unique.includes('Any')) return ['Any'];

  if (unique.length > MAX_PREFERRED_STUDY_LANGUAGES) {
    throw new Error('preferredLanguages must contain at most 3 items');
  }

  return unique;
};

const canonicalizeTargetCountryCodes = (value: unknown): string[] => {
  // Profiles created before destination selection default to the previous
  // European catalogue scope. An empty array is treated the same way so
  // restored legacy reports do not silently expand to Canada.
  if (value == null) return [...EU_TARGET_COUNTRY_CODES];
  if (!Array.isArray(value)) throw new Error('Invalid targetCountryCodes');

  const unique = [...new Set(
    value.map((countryCode) =>
      asShortString(countryCode, 2, 'targetCountryCode').toUpperCase()
    ),
  )];

  if (!unique.length) return [...EU_TARGET_COUNTRY_CODES];

  for (const countryCode of unique) {
    if (!ALLOWED_TARGET_COUNTRY_CODES.has(countryCode)) {
      throw new Error('Invalid targetCountryCode');
    }
  }

  return unique;
};

const canonicalizeProfile = (value: unknown): SecureMatchProfile => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid profile');
  }

  const input = value as Record<string, unknown>;
  const targetLevel = asShortString(input.targetLevel, 32, 'targetLevel') as DegreeLevel;
  const gradeScale = asShortString(input.gradeScale, 32, 'gradeScale') as QualificationScale;
  const studentLanguage = asShortString(input.studentLanguage, 32, 'studentLanguage') as LanguageRequirement;
  const locale = asShortString(input.locale, 8, 'locale') as Locale;

  if (!TARGET_LEVELS.has(targetLevel)) throw new Error('Invalid targetLevel');
  if (!GRADE_SCALES.has(gradeScale)) throw new Error('Invalid gradeScale');
  if (!LANGUAGES.has(studentLanguage)) throw new Error('Invalid studentLanguage');
  if (!LOCALES.has(locale)) throw new Error('Invalid locale');

  if (!Array.isArray(input.desiredFields)) {
    throw new Error('Invalid desiredFields');
  }

  const desiredFields = input.desiredFields
    .map((field) => asShortString(field, 120, 'desiredField'))
    .filter(Boolean);

  if (desiredFields.length < 1 || desiredFields.length > 3) {
    throw new Error('desiredFields must contain between 1 and 3 items');
  }

  return {
    studentName: asShortString(input.studentName, 120, 'studentName'),
    selectedCountry: asShortString(input.selectedCountry, 40, 'selectedCountry'),
    targetLevel,
    selectedQualType: asShortString(input.selectedQualType, 80, 'selectedQualType'),
    gradeScale,
    rawGrade: asShortString(input.rawGrade, 1500, 'rawGrade'),
    fieldOfInterest: asShortString(input.fieldOfInterest, 120, 'fieldOfInterest'),
    desiredFields,
    studentLanguage,
    preferredLanguages: canonicalizePreferredLanguages(input.preferredLanguages),
    targetCountryCodes: canonicalizeTargetCountryCodes(input.targetCountryCodes),
    locale,
  };
};

const encoder = new TextEncoder();

const importSigningKey = () => crypto.subtle.importKey(
  'raw',
  encoder.encode(PAYWALL_SIGNING_SECRET),
  { name: 'HMAC', hash: 'SHA-256' },
  false,
  ['sign', 'verify'],
);

const base64UrlEncode = (bytes: Uint8Array) => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
};

const base64UrlDecode = (value: string) => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4 || 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

const canonicalProfileJson = (profile: SecureMatchProfile) => JSON.stringify({
  studentName: profile.studentName,
  selectedCountry: profile.selectedCountry,
  targetLevel: profile.targetLevel,
  selectedQualType: profile.selectedQualType,
  gradeScale: profile.gradeScale,
  rawGrade: profile.rawGrade,
  fieldOfInterest: profile.fieldOfInterest,
  desiredFields: profile.desiredFields,
  studentLanguage: profile.studentLanguage,
  preferredLanguages: profile.preferredLanguages,
  targetCountryCodes: profile.targetCountryCodes,
  locale: profile.locale,
});

const previousCanonicalProfileJson = (profile: SecureMatchProfile) => JSON.stringify({
  studentName: profile.studentName,
  selectedCountry: profile.selectedCountry,
  targetLevel: profile.targetLevel,
  selectedQualType: profile.selectedQualType,
  gradeScale: profile.gradeScale,
  rawGrade: profile.rawGrade,
  fieldOfInterest: profile.fieldOfInterest,
  desiredFields: profile.desiredFields,
  studentLanguage: profile.studentLanguage,
  preferredLanguages: profile.preferredLanguages,
  locale: profile.locale,
});

const legacyCanonicalProfileJson = (profile: SecureMatchProfile) => JSON.stringify({
  studentName: profile.studentName,
  selectedCountry: profile.selectedCountry,
  targetLevel: profile.targetLevel,
  selectedQualType: profile.selectedQualType,
  gradeScale: profile.gradeScale,
  rawGrade: profile.rawGrade,
  fieldOfInterest: profile.fieldOfInterest,
  desiredFields: profile.desiredFields,
  studentLanguage: profile.studentLanguage,
  locale: profile.locale,
});

const createCheckoutRef = async (profile: SecureMatchProfile) => {
  const nonce = crypto.randomUUID();
  const payload = `${nonce}\n${canonicalProfileJson(profile)}`;
  const key = await importSigningKey();
  const signature = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(payload)),
  );

  return `${nonce}.${base64UrlEncode(signature)}`;
};

const verifyCheckoutRef = async (
  checkoutRef: string,
  profile: SecureMatchProfile,
) => {
  const match = checkoutRef.match(
    /^([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/i,
  );

  if (!match) return false;

  const [, nonce, signatureText] = match;
  const key = await importSigningKey();
  const signature = base64UrlDecode(signatureText);

  try {
    const currentPayload = `${nonce}\n${canonicalProfileJson(profile)}`;
    const currentValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signature,
      encoder.encode(currentPayload),
    );

    if (currentValid) return true;

    // Checkout references created before destination selection did not include
    // targetCountryCodes. Only accept that shape for the previous EU scope so
    // an old signed report cannot be reused to unlock Canadian results.
    const isLegacyDestinationScope =
      profile.targetCountryCodes.length === EU_TARGET_COUNTRY_CODES.length &&
      EU_TARGET_COUNTRY_CODES.every((countryCode) =>
        profile.targetCountryCodes.includes(countryCode)
      );

    if (!isLegacyDestinationScope) return false;

    const previousPayload = `${nonce}\n${previousCanonicalProfileJson(profile)}`;
    const previousValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signature,
      encoder.encode(previousPayload),
    );

    if (previousValid) return true;

    // The oldest checkout references also did not include preferredLanguages.
    // Accept them only when no language filter is being requested.
    if (profile.preferredLanguages.length !== 1 || profile.preferredLanguages[0] !== 'Any') {
      return false;
    }

    const legacyPayload = `${nonce}\n${legacyCanonicalProfileJson(profile)}`;
    return await crypto.subtle.verify(
      'HMAC',
      key,
      signature,
      encoder.encode(legacyPayload),
    );
  } catch {
    return false;
  }
};

const desiredFieldAliases: Record<string, string[]> = {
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
  cybersecurity: [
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
  finance: [
    'finance',
    'banking and finance',
    'financial management',
    'accounting and finance',
  ],
  accounting: [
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

const normalizeDesiredFieldText = (value: string) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const buildAcademicOrFilter = (
  desiredFields: string[],
  fieldOfInterest: string,
) => {
  const pathwayFields = getDesiredFieldOptions(fieldOfInterest)
    .map((option) => option.value);

  const searchFields = [
    ...desiredFields,
    fieldOfInterest,
    ...pathwayFields,
  ];

  const phrases = searchFields.flatMap((field) => {
    const normalized = normalizeDesiredFieldText(field);
    if (!normalized) return [];
    return [normalized, ...(desiredFieldAliases[normalized] ?? [])];
  });

  const uniquePhrases = [...new Set(phrases)].slice(0, 40);
  if (!uniquePhrases.length) return null;

  return uniquePhrases
    .flatMap((phrase) => [
      `name.ilike.%${phrase}%`,
      `matching_field_text.ilike.%${phrase}%`,
    ])
    .join(',');
};

const normalizeStudyLanguageText = (value: unknown): string => {
  if (value == null) return '';

  if (Array.isArray(value)) {
    return value.map((item) => normalizeStudyLanguageText(item)).join(' ');
  }

  if (typeof value === 'object') {
    return Object.values(value as Record<string, unknown>)
      .map((item) => normalizeStudyLanguageText(item))
      .join(' ');
  }

  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const STUDY_LANGUAGE_ALIASES: Record<Exclude<PreferredStudyLanguage, 'Any'>, string[]> = {
  English: ['english', 'anglais', 'en'],
  French: ['french', 'francais', 'fr'],
  German: ['german', 'deutsch', 'allemand', 'de'],
  Spanish: ['spanish', 'espanol', 'espagnol', 'es'],
  Italian: ['italian', 'italiano', 'italien', 'it'],
  Portuguese: ['portuguese', 'portugues', 'portugais', 'pt'],
  Dutch: ['dutch', 'nederlands', 'neerlandais', 'nl'],
};

const languageValueMatches = (
  value: unknown,
  preferredLanguages: PreferredStudyLanguage[],
) => {
  if (preferredLanguages.includes('Any')) return true;

  const normalized = normalizeStudyLanguageText(value);
  if (!normalized) return false;

  const tokens = new Set(normalized.split(' ').filter(Boolean));

  return preferredLanguages.some((language) => {
    if (language === 'Any') return true;

    return STUDY_LANGUAGE_ALIASES[language].some((alias) => {
      const normalizedAlias = normalizeStudyLanguageText(alias);
      return normalizedAlias.length <= 2
        ? tokens.has(normalizedAlias)
        : normalized.includes(normalizedAlias);
    });
  });
};

const getDetectedPreferredLanguages = (
  row: CatalogueProgramRow,
): Exclude<PreferredStudyLanguage, 'Any'>[] => {
  const values = [
    row.study_language,
    ...(row.offerings ?? []).map((offering) => offering.study_language),
  ];

  const detected: Exclude<PreferredStudyLanguage, 'Any'>[] = [];

  for (const language of [
    'English',
    'French',
    'German',
    'Spanish',
    'Italian',
    'Portuguese',
    'Dutch',
  ] as const) {
    if (values.some((value) => languageValueMatches(value, [language]))) {
      detected.push(language);
    }
  }

  return detected;
};

const prepareRowForPreferredLanguages = (
  row: CatalogueProgramRow,
  preferredLanguages: PreferredStudyLanguage[],
): CatalogueProgramRow | null => {
  if (preferredLanguages.includes('Any')) return row;

  const rowMatches = languageValueMatches(row.study_language, preferredLanguages);
  const offerings = row.offerings ?? [];
  const matchingOfferings = offerings.filter((offering) =>
    languageValueMatches(offering.study_language, preferredLanguages)
  );

  if (!rowMatches && matchingOfferings.length === 0) return null;

  if (matchingOfferings.length > 0) {
    return {
      ...row,
      offerings: matchingOfferings,
    };
  }

  return row;
};

const fetchUniversityPool = async (
  profile: SecureMatchProfile,
  applyAcademicFilter = true,
): Promise<UniversityRecord[]> => {
  const academicFilter = applyAcademicFilter
    ? buildAcademicOrFilter(
        profile.desiredFields,
        profile.fieldOfInterest,
      )
    : null;

  let query = supabaseAdmin
    .from('catalogue_programmes')
    .select(`
      id,
      name,
      country_code,
      matching_level,
      matching_field_text,
      field_of_study,
      study_language,
      source_url,
      primary_provider_id,
      country:catalogue_countries!catalogue_programmes_country_code_fkey(
        name
      ),
      provider:catalogue_providers!catalogue_programmes_primary_provider_id_fkey(
        name,
        city,
        website,
        admissions_url,
        tuition_numeric,
        tuition_raw,
        tuition_currency,
        tuition_url,
        tuition_details
      ),
      offerings:catalogue_offerings(
        location,
        study_language,
        tuition_numeric,
        tuition_raw,
        tuition_details,
        tuition_url,
        tuition_currency,
        application_deadline,
        application_url,
        source_url
      )
    `)
    .eq('matching_level', profile.targetLevel)
    .not('name', 'is', null);

  query = query.in('country_code', profile.targetCountryCodes);

  if (academicFilter) {
    query = query.or(academicFilter);
  }

  const { data, error } = await query.limit(1000);

  if (error) {
    console.error('[secure-match] catalogue query failed', error.message);
    throw new Error('Unable to generate university matches');
  }

  const mappedPrograms: UniversityRecord[] = [];
  const seenProgrammeKeys = new Set<string>();

  for (const rawRow of (data ?? []) as CatalogueProgramRow[]) {
    const row = prepareRowForPreferredLanguages(
      rawRow,
      profile.preferredLanguages,
    );
    if (!row) continue;

    const mapped = mapCatalogueProgram(row);
    if (!mapped) continue;

    const detectedLanguages = getDetectedPreferredLanguages(row);
    const displayLanguage =
      mapped.languageRequirement === 'Other' && detectedLanguages.length
        ? detectedLanguages[0]
        : mapped.languageRequirement;

    const programmeKey = [
      row.primary_provider_id ?? normalizeUniversityLookupKey(
        row.provider?.name ?? '',
      ),
      normalizeUniversityLookupKey(mapped.name),
      mapped.countryCode,
      mapped.degreeLevel,
    ].join('|');

    if (seenProgrammeKeys.has(programmeKey)) continue;
    seenProgrammeKeys.add(programmeKey);

    mappedPrograms.push({
      id: mappedPrograms.length + 1,
      name: mapped.name,
      universityName: getOfficialUniversityDisplayName(row.provider?.name),
      country: mapped.country,
      city: mapped.city,
      degreeLevel: mapped.degreeLevel,
      languageRequirement: displayLanguage as LanguageRequirement,
      fieldArea: mapped.fieldArea,
      requiredGrade: mapped.requiredGrade,
      tuition: mapped.tuition,
      matchingTuition: mapped.matchingTuition,
      tuitionDetails: mapped.tuitionDetails,
      tuitionLink: mapped.tuitionLink,
      deadline: mapped.deadline,
      documents: mapped.documents,
      embassy: mapped.embassy,
      applicationLink: mapped.applicationLink,
      admissionsLink: mapped.admissionsLink,
      universityWebsite: mapped.universityWebsite,
    });
  }

  return mappedPrograms;
};

const generateMatches = async (profile: SecureMatchProfile) => {
  const universityPool = await fetchUniversityPool(profile);
  return computeMatches({
    universityPool,
    targetLevel: profile.targetLevel,
    desiredFields: profile.desiredFields,
    fieldOfInterest: profile.fieldOfInterest,
    rawGrade: profile.rawGrade,
    effectiveGradeScale: profile.gradeScale,
    studentLanguage: profile.studentLanguage,
    locale: profile.locale,
  });
};

const generateAdditionalOptions = async (
  profile: SecureMatchProfile,
  mainMatches: MatchResult[],
) => {
  if (mainMatches.length < 1 || mainMatches.length > 2) {
    return [];
  }

  const universityPool = await fetchUniversityPool(profile, false);
  const candidates = computeMatches({
    universityPool,
    targetLevel: profile.targetLevel,
    desiredFields: profile.desiredFields,
    fieldOfInterest: profile.fieldOfInterest,
    rawGrade: profile.rawGrade,
    effectiveGradeScale: profile.gradeScale,
    studentLanguage: profile.studentLanguage,
    locale: profile.locale,
  });
  const mainKeys = new Set(
    mainMatches.map((match) => [
      normalizeUniversityLookupKey(match.universityName ?? match.universityWebsite ?? ''),
      normalizeUniversityLookupKey(match.name),
      match.country,
    ].join('|')),
  );
  const optionKeys = new Set<string>();

  return candidates.filter((candidate) => {
    if (
      candidate.recommendationType === 'broader' &&
      profile.preferredLanguages.includes('Any')
    ) {
      return false;
    }

    const key = [
      normalizeUniversityLookupKey(candidate.universityName ?? candidate.universityWebsite ?? ''),
      normalizeUniversityLookupKey(candidate.name),
      candidate.country,
    ].join('|');

    if (mainKeys.has(key) || optionKeys.has(key)) {
      return false;
    }

    optionKeys.add(key);
    return true;
  }).slice(0, 3);
};

const redactMatch = (match: MatchResult): MatchResult => ({
  id: match.id,
  name: '',
  country: match.country,
  city: '',
  degreeLevel: match.degreeLevel,
  languageRequirement: 'Unknown',
  fieldArea: '',
  requiredGrade: null,
  tuition: 'Not published',
  matchingTuition: 'Not published',
  tuitionDetails: null,
  tuitionLink: null,
  deadline: '',
  documents: [],
  embassy: '',
  applicationLink: null,
  admissionsLink: null,
  universityWebsite: null,
  score: match.score,
  gradeComponent: match.gradeComponent,
  languageComponent: match.languageComponent,
  fieldComponent: match.fieldComponent,
  scoreGap: match.scoreGap,
  tier: match.tier,
  recommendationType: match.recommendationType,
  rationale: '',
});

const getAdminStatus = async (req: Request) => {
  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;

  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
  if (userError || !userData.user) return false;

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .maybeSingle();

  return !profileError && profile?.role === 'admin';
};

const verifyStripePayment = async (
  sessionId: string,
  checkoutRef: string,
) => {
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (
    session.payment_status !== 'paid' ||
    session.status !== 'complete' ||
    session.amount_total !== EXPECTED_AMOUNT_TOTAL ||
    session.currency !== EXPECTED_CURRENCY ||
    session.client_reference_id !== checkoutRef
  ) {
    return false;
  }

  const lineItems = await stripe.checkout.sessions.listLineItems(
    sessionId,
    { limit: 10 },
  );

  return lineItems.data.length === 1 &&
    lineItems.data[0]?.price?.id === EXPECTED_STRIPE_PRICE_ID &&
    lineItems.data[0]?.quantity === 1;
};

Deno.serve(async (req) => {
  const corsHeaders = corsHeadersFor(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (!isAllowedOrigin(req)) {
    return jsonResponse(req, 403, { error: 'Origin not allowed' });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await req.json();
    const mode = body?.mode;
    const profile = canonicalizeProfile(body?.profile);

    if (mode !== 'preview' && mode !== 'full') {
      return jsonResponse(req, 400, { error: 'Invalid mode' });
    }

    const isAdmin = await getAdminStatus(req);

    if (mode === 'preview') {
      const matches = await generateMatches(profile);
      const verifiedOfficialLinkCount = matches.filter((match) =>
        Boolean(getResolvedOfficialUrl(match))
      ).length;

      if (isAdmin) {
        const additionalOptions = await generateAdditionalOptions(profile, matches);
        return jsonResponse(req, 200, {
          ok: true,
          access: 'admin',
          matches,
          additionalOptions,
          totalMatches: matches.length,
          verifiedOfficialLinkCount,
        });
      }

      const checkoutRef = await createCheckoutRef(profile);

      return jsonResponse(req, 200, {
        ok: true,
        access: 'preview',
        matches: matches.map(redactMatch),
        totalMatches: matches.length,
        verifiedOfficialLinkCount,
        checkout_ref: checkoutRef,
      });
    }

    if (isAdmin) {
      const matches = await generateMatches(profile);
      const additionalOptions = await generateAdditionalOptions(profile, matches);
      return jsonResponse(req, 200, {
        ok: true,
        paid: false,
        access: 'admin',
        matches,
        additionalOptions,
        totalMatches: matches.length,
        verifiedOfficialLinkCount: matches.filter((match) =>
          Boolean(getResolvedOfficialUrl(match))
        ).length,
      });
    }

    const checkoutRef = asShortString(body?.checkout_ref, 160, 'checkout_ref');
    const sessionId = asShortString(body?.session_id, 200, 'session_id');

    if (!(await verifyCheckoutRef(checkoutRef, profile))) {
      return jsonResponse(req, 403, { error: 'Report signature is invalid' });
    }

    const paid = await verifyStripePayment(sessionId, checkoutRef);
    if (!paid) {
      return jsonResponse(req, 402, { error: 'Payment could not be verified' });
    }

    const matches = await generateMatches(profile);
    const additionalOptions = await generateAdditionalOptions(profile, matches);

    return jsonResponse(req, 200, {
      ok: true,
      paid: true,
      access: 'paid',
      matches,
      additionalOptions,
      totalMatches: matches.length,
      verifiedOfficialLinkCount: matches.filter((match) =>
        Boolean(getResolvedOfficialUrl(match))
      ).length,
    });
  } catch (error) {
    console.error('[secure-match] request failed', error);
    return jsonResponse(req, 400, { error: 'Unable to process match request' });
  }
});
