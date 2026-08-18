export type FieldPathway = {
  direct: string[];
  related: string[];
  management: string[];
  excluded: string[];
};

export const FIELD_PATHWAYS: Record<string, FieldPathway> = {
  'civil engineering': {
    direct: [
      'civil engineering',
      'structural engineering',
      'geotechnical engineering',
      'transportation engineering',
      'construction engineering',
      'infrastructure engineering',
      'water engineering',
      'environmental engineering',
    ],
    related: [
      'sustainable construction',
      'urban infrastructure',
      'building engineering',
      'construction technology',
      'urban planning',
    ],
    management: [
      'engineering management',
      'construction management',
      'project management',
      'infrastructure management',
      'operations management',
      'technology management',
      'sustainability management',
      'supply chain management',
      'industrial management',
      'business management',
      'management',
    ],
    excluded: [
      'language',
      'linguistics',
      'literature',
      'history',
      'philosophy',
      'theology',
      'clinical psychology',
      'law',
      'medicine',
      'dentistry',
      'pharmacy',
    ],
  },

  'mechanical engineering': {
    direct: [
      'mechanical engineering',
      'manufacturing engineering',
      'mechatronics',
      'automotive engineering',
      'industrial engineering',
      'energy engineering',
    ],
    related: [
      'production engineering',
      'robotics',
      'automation',
      'materials engineering',
      'renewable energy',
    ],
    management: [
      'engineering management',
      'project management',
      'operations management',
      'technology management',
      'industrial management',
      'manufacturing management',
      'supply chain management',
      'quality management',
      'business management',
      'management',
    ],
    excluded: [
      'language',
      'linguistics',
      'literature',
      'history',
      'theology',
      'clinical psychology',
      'law',
    ],
  },

  'electrical engineering': {
    direct: [
      'electrical engineering',
      'electronic engineering',
      'power engineering',
      'telecommunications engineering',
      'automation engineering',
      'control engineering',
    ],
    related: [
      'embedded systems',
      'renewable energy',
      'robotics',
      'smart systems',
    ],
    management: [
      'engineering management',
      'project management',
      'technology management',
      'operations management',
      'energy management',
      'industrial management',
      'business management',
      'management',
    ],
    excluded: [
      'language',
      'linguistics',
      'literature',
      'history',
      'theology',
      'clinical psychology',
      'law',
    ],
  },

  'computer science': {
    direct: [
      'computer science',
      'software engineering',
      'information technology',
      'artificial intelligence',
      'data science',
      'cybersecurity',
    ],
    related: [
      'information systems',
      'business analytics',
      'digital transformation',
      'computational science',
    ],
    management: [
      'technology management',
      'information systems management',
      'it management',
      'project management',
      'digital business',
      'innovation management',
      'business analytics',
      'business management',
      'management',
    ],
    excluded: [
      'language',
      'literature',
      'history',
      'theology',
      'clinical psychology',
      'medicine',
      'dentistry',
    ],
  },

  'chemical engineering': {
    direct: [
      'chemical engineering',
      'process engineering',
      'biochemical engineering',
      'materials engineering',
    ],
    related: [
      'biotechnology',
      'environmental engineering',
      'energy engineering',
      'food engineering',
    ],
    management: [
      'engineering management',
      'project management',
      'operations management',
      'industrial management',
      'quality management',
      'supply chain management',
      'sustainability management',
      'technology management',
      'business management',
      'management',
    ],
    excluded: [
      'language',
      'linguistics',
      'literature',
      'history',
      'theology',
      'clinical psychology',
      'law',
    ],
  },

  architecture: {
    direct: [
      'architecture',
      'architectural engineering',
      'urban design',
    ],
    related: [
      'urban planning',
      'sustainable construction',
      'building engineering',
      'real estate',
    ],
    management: [
      'construction management',
      'project management',
      'real estate management',
      'urban management',
      'sustainability management',
      'infrastructure management',
      'business management',
      'management',
    ],
    excluded: [
      'language',
      'linguistics',
      'literature',
      'clinical psychology',
      'medicine',
      'dentistry',
    ],
  },
};

const normalize = (value: string) =>
  value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const containsField = (value: string, options: string[]) => {
  const normalized = normalize(value);

  return options.some((option) =>
    normalized.includes(normalize(option))
  );
};

export type PathwayMatch =
  | 'direct'
  | 'related'
  | 'management'
  | 'excluded'
  | 'unknown';

export function getPathwayMatch(
  previousField: string,
  candidateField: string,
): PathwayMatch {
  const previous = normalize(previousField);

  const entry = Object.entries(FIELD_PATHWAYS).find(
    ([key]) =>
      previous.includes(normalize(key)) ||
      normalize(key).includes(previous),
  );

  if (!entry) return 'unknown';

  const pathway = entry[1];

  // Explicit exclusions always win.
  if (containsField(candidateField, pathway.excluded)) {
    return 'excluded';
  }

  if (containsField(candidateField, pathway.direct)) {
    return 'direct';
  }

  if (containsField(candidateField, pathway.related)) {
    return 'related';
  }

  if (containsField(candidateField, pathway.management)) {
    return 'management';
  }

  return 'unknown';
}

export function getPathwayScore(
  previousField: string,
  candidateField: string,
) {
  switch (getPathwayMatch(previousField, candidateField)) {
    case 'direct':
      return 100;

    case 'related':
      return 88;

    case 'management':
      return 78;

    case 'excluded':
      return 0;

    default:
      return 45;
  }
}
