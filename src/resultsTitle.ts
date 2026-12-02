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
      ? 'Vos correspondances universitaires en Europe et en Amérique du Nord'
      : 'Your University Matches in Europe and North America';
  }

  if (destination === 'north-america') {
    return locale === 'fr'
      ? 'Vos correspondances universitaires en Amérique du Nord'
      : 'Your North American University Matches';
  }

  if (destination === 'eu') {
    return locale === 'fr'
      ? 'Vos correspondances universitaires européennes'
      : 'Your European University Matches';
  }

  return locale === 'fr'
    ? 'Vos correspondances universitaires'
    : 'Your University Matches';
};
