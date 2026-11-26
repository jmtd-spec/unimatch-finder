import type { StudyDestination } from './DestinationSelector';

type Locale = 'en' | 'fr';

export const getResultsTitle = (
  destinations: StudyDestination[],
  locale: Locale,
): string => {
  const destination = destinations[0];

  if (destination === 'canada') {
    return locale === 'fr'
      ? 'Vos correspondances universitaires au Canada'
      : 'Your Canadian University Matches';
  }

  if (destination === 'all') {
    return locale === 'fr'
      ? 'Vos correspondances universitaires en Europe et au Canada'
      : 'Your University Matches in Europe and Canada';
  }

  return locale === 'fr'
    ? 'Vos correspondances universitaires européennes'
    : 'Your European University Matches';
};
