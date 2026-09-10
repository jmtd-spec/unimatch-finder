export const PREFERRED_STUDY_LANGUAGE_OPTIONS = [
  { value: 'Any', en: 'Any language', fr: 'Toutes les langues' },
  { value: 'English', en: 'English', fr: 'Anglais' },
  { value: 'French', en: 'French', fr: 'Français' },
  { value: 'German', en: 'German', fr: 'Allemand' },
  { value: 'Spanish', en: 'Spanish', fr: 'Espagnol' },
  { value: 'Italian', en: 'Italian', fr: 'Italien' },
  { value: 'Portuguese', en: 'Portuguese', fr: 'Portugais' },
  { value: 'Dutch', en: 'Dutch', fr: 'Néerlandais' },
] as const;

export type PreferredStudyLanguage =
  (typeof PREFERRED_STUDY_LANGUAGE_OPTIONS)[number]['value'];

export const MAX_PREFERRED_STUDY_LANGUAGES = 3;
export const PREFERRED_STUDY_LANGUAGES_EVENT = 'unimatch:preferred-study-languages';

const STORAGE_KEY = 'unimatch_preferred_study_languages';
const DEFAULT_LANGUAGES: PreferredStudyLanguage[] = ['Any'];
const ALLOWED_LANGUAGES = new Set<PreferredStudyLanguage>(
  PREFERRED_STUDY_LANGUAGE_OPTIONS.map((option) => option.value),
);

const normalizePreferredStudyLanguages = (
  values: unknown,
): PreferredStudyLanguage[] => {
  if (!Array.isArray(values)) return [...DEFAULT_LANGUAGES];

  const unique = [...new Set(
    values.filter(
      (value): value is PreferredStudyLanguage =>
        typeof value === 'string' &&
        ALLOWED_LANGUAGES.has(value as PreferredStudyLanguage),
    ),
  )];

  if (unique.includes('Any')) return ['Any'];

  const specific = unique
    .filter((value) => value !== 'Any')
    .slice(0, MAX_PREFERRED_STUDY_LANGUAGES);

  return specific.length ? specific : [...DEFAULT_LANGUAGES];
};

export const readPreferredStudyLanguages = (): PreferredStudyLanguage[] => {
  if (typeof window === 'undefined') return [...DEFAULT_LANGUAGES];

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return [...DEFAULT_LANGUAGES];
    return normalizePreferredStudyLanguages(JSON.parse(stored));
  } catch {
    return [...DEFAULT_LANGUAGES];
  }
};

export const writePreferredStudyLanguages = (
  values: PreferredStudyLanguage[],
) => {
  const normalized = normalizePreferredStudyLanguages(values);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // A blocked localStorage must not prevent the matching flow.
    }

    window.dispatchEvent(
      new CustomEvent<PreferredStudyLanguage[]>(PREFERRED_STUDY_LANGUAGES_EVENT, {
        detail: normalized,
      }),
    );
  }

  return normalized;
};

const nativeFetch = globalThis.fetch.bind(globalThis);

const getRequestUrl = (input: RequestInfo | URL) =>
  input instanceof Request ? input.url : String(input);

const augmentSecureMatchBody = (bodyText: string) => {
  try {
    const body = JSON.parse(bodyText) as Record<string, unknown>;
    const profile = body.profile;

    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
      return bodyText;
    }

    body.profile = {
      ...(profile as Record<string, unknown>),
      preferredLanguages: readPreferredStudyLanguages(),
    };

    return JSON.stringify(body);
  } catch {
    return bodyText;
  }
};

export const preferredLanguageFetch: typeof fetch = async (
  input,
  init,
) => {
  const url = getRequestUrl(input);

  if (!url.includes('/functions/v1/secure-match')) {
    return nativeFetch(input, init);
  }

  if (input instanceof Request) {
    const request = new Request(input, init);

    if (request.method === 'GET' || request.method === 'HEAD') {
      return nativeFetch(request);
    }

    const bodyText = await request.clone().text();
    if (!bodyText) return nativeFetch(request);

    const augmentedBody = augmentSecureMatchBody(bodyText);
    if (augmentedBody === bodyText) return nativeFetch(request);

    return nativeFetch(
      new Request(request, {
        body: augmentedBody,
      }),
    );
  }

  if (typeof init?.body !== 'string') {
    return nativeFetch(input, init);
  }

  return nativeFetch(input, {
    ...init,
    body: augmentSecureMatchBody(init.body),
  });
};
