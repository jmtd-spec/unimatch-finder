export type FieldPathway = {
  direct: string[];
  related: string[];
  management: string[];
  excluded: string[];
};

export const FIELD_PATHWAYS: Record<string, FieldPathway> = {
  finance: {
    direct: [
      'finance',
      'banking and finance',
      'financial management',
      'investment management',
      'accounting and finance',
    ],
    related: [
      'economics',
      'accounting',
      'risk management',
      'business analytics',
    ],
    management: [
      'business administration',
      'international business',
    ],
    excluded: [
      'marketing',
      'human resources',
      'operations management',
      'technology management',
      'computer science',
      'engineering',
      'psychology',
      'biology',
    ],
  },


  'chemistry': {
    direct: ['chemistry','applied chemistry','chemical sciences','pharmaceutical chemistry'],
    related: ['biochemistry','pharmaceutical sciences','materials science','food science','environmental science'],
    management: ['biology','biomedical sciences','health sciences','nutrition and dietetics'],
    excluded: ['law','marketing','finance','accounting','political science','architecture'],
  },

  'biology': {
    direct: ['biology','biological sciences','life sciences'],
    related: ['biochemistry','biomedical sciences','bioinformatics','biotechnology','environmental science'],
    management: ['health sciences','food science','nutrition and dietetics','pharmaceutical sciences'],
    excluded: ['law','marketing','finance','accounting','architecture'],
  },

  'physics': {
    direct: ['physics','applied physics','mathematical physics'],
    related: ['mathematics and physics','engineering physics','materials science','astronomy'],
    management: ['mathematics','electrical engineering','mechanical engineering','computer science'],
    excluded: ['law','marketing','finance','nursing'],
  },

  'mathematics': {
    direct: ['mathematics','applied mathematics','statistics','actuarial science'],
    related: ['data science','mathematics and computer science','mathematics and physics','economics'],
    management: ['computer science','artificial intelligence','finance'],
    excluded: ['nursing','medicine','pharmacy','law'],
  },

  'biomedical engineering': {
    direct: ['biomedical engineering','medical engineering','biomaterials'],
    related: ['biomedical sciences','bioinformatics','biotechnology','health technology'],
    management: ['health sciences','computer science','electrical engineering','mechanical engineering'],
    excluded: ['law','marketing','finance','accounting'],
  },

  'public health': {
    direct: ['public health','population health','population and global health'],
    related: ['health sciences','global health','epidemiology','community health'],
    management: ['nursing','nutrition and dietetics','kinesiology','biomedical sciences'],
    excluded: ['law','finance','accounting','architecture'],
  },

  'medicine': {
    direct: ['medicine','mdcm','doctor of medicine'],
    related: ['biomedical sciences','health sciences','biology','biochemistry'],
    management: ['pharmaceutical sciences','public health','kinesiology'],
    excluded: ['law','marketing','finance','accounting','architecture','software engineering','information technology','electrical engineering','computer engineering'],
  },

  'pharmacy': {
    direct: ['pharmacy','pharmd','doctor of pharmacy'],
    related: ['pharmaceutical sciences','pharmaceutical chemistry','biopharmaceutical sciences'],
    management: ['chemistry','biochemistry','biology','health sciences'],
    excluded: ['law','marketing','finance','accounting','architecture'],
  },

  'nursing': {
    direct: ['nursing','sciences infirmieres'],
    related: ['health sciences','public health','community health'],
    management: ['nutrition and dietetics','kinesiology','biomedical sciences'],
    excluded: ['law','marketing','finance','accounting','architecture'],
  },


  'economics': {
    direct: ['economics','mathematical economics','financial economics','econometrics'],
    related: ['finance','data science','statistics','business analytics','political economy'],
    management: ['business administration','international business','public policy','political science'],
    excluded: ['nursing','medicine','pharmacy','architecture'],
  },

  'accounting': {
    direct: ['accounting','accounting and finance','financial accounting','professional accountancy'],
    related: ['finance','financial management','business analytics','risk management'],
    management: ['business administration','management','international business'],
    excluded: ['medicine','nursing','biology','architecture'],
  },

  'business administration': {
    direct: ['business administration','business management','management'],
    related: ['international business','marketing','finance','accounting','human resources','operations management','business analytics'],
    management: ['economics','information systems and management','business technology management'],
    excluded: ['medicine','nursing','pharmacy'],
  },

  'psychology': {
    direct: ['psychology','psychological science'],
    related: ['psychology and sociology','behavioural science','cognitive science','neuroscience'],
    management: ['health sciences','social sciences','education','public health'],
    excluded: ['engineering','accounting','architecture'],
  },

  'law': {
    direct: ['law','legal studies','licence en droit'],
    related: ['international law','human rights','public policy','political science'],
    management: ['international relations','political science','business administration'],
    excluded: ['medicine','nursing','pharmacy','engineering'],
  },

  'international relations': {
    direct: ['international relations','international studies','global studies','international affairs'],
    related: ['political science','international law','public policy','global development'],
    management: ['economics','law','political science'],
    excluded: ['medicine','nursing','pharmacy','engineering'],
  },

  'political science': {
    direct: ['political science','politics','public affairs'],
    related: ['international relations','public policy','political economy','international law'],
    management: ['economics','law','international studies'],
    excluded: ['medicine','nursing','pharmacy','engineering'],
  },

  'education': {
    direct: ['education','teacher education','teaching'],
    related: ['teaching english as second language','teaching french as second language','educational studies'],
    management: ['psychology','social sciences','language studies'],
    excluded: ['medicine','pharmacy','engineering','accounting'],
  },

  'environmental science': {
    direct: ['environmental science','environmental studies','climate and environmental change'],
    related: ['geography','earth sciences','sustainability','environmental management','ecology'],
    management: ['biology','chemistry','public policy','environment and business'],
    excluded: ['medicine','accounting','law'],
  },

  'artificial intelligence': {
    direct: ['artificial intelligence','machine learning'],
    related: ['computer science','data science','software engineering','robotics'],
    management: ['mathematics','statistics','information technology'],
    excluded: ['medicine','nursing','law'],
  },

  'data science': {
    direct: ['data science','statistics and data science','geospatial data science'],
    related: ['statistics','computer science','artificial intelligence','business analytics'],
    management: ['mathematics','economics','information systems'],
    excluded: ['medicine','nursing','law'],
  },

  'cybersecurity': {
    direct: ['cybersecurity','computer security','information security','security sub-plan'],
    related: ['computer science','information technology','software engineering','network security'],
    management: ['information systems','technology management'],
    excluded: ['medicine','nursing','pharmacy'],
  },

  'software engineering': {
    direct: ['software engineering','software development','software systems engineering'],
    related: ['computer science','information technology','computer engineering','web development','mobile computing'],
    management: ['artificial intelligence','data science','cybersecurity','information systems'],
    excluded: ['medicine','nursing','pharmacy','law','architecture'],
  },

  'information technology': {
    direct: ['information technology','information systems','it systems','computing technology'],
    related: ['computer science','cybersecurity','software engineering','networking','cloud computing'],
    management: ['technology management','information systems management','business technology management','digital transformation'],
    excluded: ['medicine','nursing','pharmacy','law'],
  },

  'marketing': {
    direct: ['marketing','marketing communications','digital marketing','international marketing'],
    related: ['business administration','consumer behaviour','communications','e commerce'],
    management: ['management','international business','business analytics'],
    excluded: ['medicine','nursing','pharmacy','engineering'],
  },

  'management': {
    direct: ['management','business management','management science'],
    related: ['business administration','international business','human resources management','operations management','project management'],
    management: ['marketing','finance','accounting','business technology management','supply chain management'],
    excluded: ['medicine','nursing','pharmacy'],
  },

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
  const normalized = ` ${normalize(value)} `;

  // Match complete normalized phrases, not arbitrary substrings.
  // Example: "chemistry" must not make "biochemistry" Direct.
  return options.some((option) =>
    normalized.includes(` ${normalize(option)} `)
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


export type DesiredFieldOption = {
  value: string;
  labelFr: string;
};

export const DESIRED_FIELD_OPTIONS: Record<string, DesiredFieldOption[]> = {
  'Civil Engineering': [
    { value: 'Civil Engineering', labelFr: 'Génie civil' },
    { value: 'Structural Engineering', labelFr: 'Génie des structures' },
    { value: 'Geotechnical Engineering', labelFr: 'Génie géotechnique' },
    { value: 'Transportation Engineering', labelFr: 'Génie des transports' },
    { value: 'Construction Engineering', labelFr: 'Génie de la construction' },
    { value: 'Infrastructure Engineering', labelFr: 'Génie des infrastructures' },
    { value: 'Water Engineering', labelFr: 'Génie de l’eau' },
    { value: 'Environmental Engineering', labelFr: 'Génie environnemental' },
    { value: 'Sustainable Construction', labelFr: 'Construction durable' },
    { value: 'Urban Infrastructure', labelFr: 'Infrastructures urbaines' },
    { value: 'Building Engineering', labelFr: 'Génie du bâtiment' },
    { value: 'Construction Management', labelFr: 'Gestion de la construction' },
    { value: 'Project Management', labelFr: 'Gestion de projet' },
    { value: 'Urban Planning', labelFr: 'Urbanisme' },
  ],

  'Mechanical Engineering': [
    { value: 'Mechanical Engineering', labelFr: 'Génie mécanique' },
    { value: 'Manufacturing Engineering', labelFr: 'Génie manufacturier' },
    { value: 'Mechatronics', labelFr: 'Mécatronique' },
    { value: 'Automotive Engineering', labelFr: 'Génie automobile' },
    { value: 'Industrial Engineering', labelFr: 'Génie industriel' },
    { value: 'Energy Engineering', labelFr: 'Génie énergétique' },
    { value: 'Production Engineering', labelFr: 'Génie de production' },
    { value: 'Robotics', labelFr: 'Robotique' },
    { value: 'Automation', labelFr: 'Automatisation' },
    { value: 'Materials Engineering', labelFr: 'Génie des matériaux' },
    { value: 'Renewable Energy', labelFr: 'Énergies renouvelables' },
    { value: 'Engineering Management', labelFr: 'Gestion de l’ingénierie' },
    { value: 'Project Management', labelFr: 'Gestion de projet' },
    { value: 'Operations Management', labelFr: 'Gestion des opérations' },
  ],

  'Electrical Engineering': [
    { value: 'Electrical Engineering', labelFr: 'Génie électrique' },
    { value: 'Electronic Engineering', labelFr: 'Génie électronique' },
    { value: 'Power Engineering', labelFr: 'Génie de puissance' },
    { value: 'Telecommunications Engineering', labelFr: 'Génie des télécommunications' },
    { value: 'Automation Engineering', labelFr: 'Génie de l’automatisation' },
    { value: 'Control Engineering', labelFr: 'Génie du contrôle' },
    { value: 'Embedded Systems', labelFr: 'Systèmes embarqués' },
    { value: 'Renewable Energy', labelFr: 'Énergies renouvelables' },
    { value: 'Robotics', labelFr: 'Robotique' },
    { value: 'Smart Systems', labelFr: 'Systèmes intelligents' },
    { value: 'Energy Management', labelFr: 'Gestion de l’énergie' },
    { value: 'Engineering Management', labelFr: 'Gestion de l’ingénierie' },
  ],

  'Chemical Engineering': [
    { value: 'Chemical Engineering', labelFr: 'Génie chimique' },
    { value: 'Process Engineering', labelFr: 'Génie des procédés' },
    { value: 'Biochemical Engineering', labelFr: 'Génie biochimique' },
    { value: 'Materials Engineering', labelFr: 'Génie des matériaux' },
    { value: 'Biotechnology', labelFr: 'Biotechnologie' },
    { value: 'Environmental Engineering', labelFr: 'Génie environnemental' },
    { value: 'Energy Engineering', labelFr: 'Génie énergétique' },
    { value: 'Food Engineering', labelFr: 'Génie alimentaire' },
    { value: 'Sustainability Management', labelFr: 'Gestion du développement durable' },
    { value: 'Quality Management', labelFr: 'Gestion de la qualité' },
  ],

  'Biomedical Engineering': [
    { value: 'Biomedical Engineering', labelFr: 'Génie biomédical' },
    { value: 'Medical Engineering', labelFr: 'Génie médical' },
    { value: 'Biotechnology', labelFr: 'Biotechnologie' },
    { value: 'Bioinformatics', labelFr: 'Bio-informatique' },
    { value: 'Medical Technology', labelFr: 'Technologies médicales' },
    { value: 'Biomaterials', labelFr: 'Biomatériaux' },
    { value: 'Health Technology', labelFr: 'Technologies de la santé' },
  ],

  'Computer Science': [
    { value: 'Computer Science', labelFr: 'Informatique' },
    { value: 'Software Engineering', labelFr: 'Génie logiciel' },
    { value: 'Artificial Intelligence', labelFr: 'Intelligence artificielle' },
    { value: 'Data Science', labelFr: 'Science des données' },
    { value: 'Cybersecurity', labelFr: 'Cybersécurité' },
    { value: 'Information Technology', labelFr: 'Technologies de l’information' },
    { value: 'Information Systems', labelFr: 'Systèmes d’information' },
    { value: 'Machine Learning', labelFr: 'Apprentissage automatique' },
    { value: 'Business Analytics', labelFr: 'Analyse de données d’affaires' },
    { value: 'Computational Science', labelFr: 'Science computationnelle' },
    { value: 'Digital Transformation', labelFr: 'Transformation numérique' },
    { value: 'Technology Management', labelFr: 'Gestion des technologies' },
    { value: 'IT Management', labelFr: 'Gestion informatique' },
  ],

  'Artificial Intelligence': [
    { value: 'Artificial Intelligence', labelFr: 'Intelligence artificielle' },
    { value: 'Machine Learning', labelFr: 'Apprentissage automatique' },
    { value: 'Data Science', labelFr: 'Science des données' },
    { value: 'Computer Science', labelFr: 'Informatique' },
    { value: 'Robotics', labelFr: 'Robotique' },
    { value: 'Intelligent Systems', labelFr: 'Systèmes intelligents' },
    { value: 'Computer Vision', labelFr: 'Vision par ordinateur' },
    { value: 'Natural Language Processing', labelFr: 'Traitement automatique du langage' },
    { value: 'Data Analytics', labelFr: 'Analyse de données' },
  ],

  'Data Science': [
    { value: 'Data Science', labelFr: 'Science des données' },
    { value: 'Data Analytics', labelFr: 'Analyse de données' },
    { value: 'Business Analytics', labelFr: 'Analyse de données d’affaires' },
    { value: 'Artificial Intelligence', labelFr: 'Intelligence artificielle' },
    { value: 'Machine Learning', labelFr: 'Apprentissage automatique' },
    { value: 'Statistics and Data Science', labelFr: 'Statistiques et science des données' },
    { value: 'Data Engineering', labelFr: 'Ingénierie des données' },
    { value: 'Computer Science', labelFr: 'Informatique' },
    { value: 'Applied Data Science', labelFr: 'Science des données appliquée' },
  ],

  'Cybersecurity': [
    { value: 'Cybersecurity', labelFr: 'Cybersécurité' },
    { value: 'Information Security', labelFr: 'Sécurité de l’information' },
    { value: 'Network Security', labelFr: 'Sécurité des réseaux' },
    { value: 'Computer Science', labelFr: 'Informatique' },
    { value: 'Information Technology', labelFr: 'Technologies de l’information' },
    { value: 'Digital Forensics', labelFr: 'Informatique légale' },
    { value: 'Security Engineering', labelFr: 'Ingénierie de la sécurité' },
  ],

  'Software Engineering': [
    { value: 'Software Engineering', labelFr: 'Génie logiciel' },
    { value: 'Computer Science', labelFr: 'Informatique' },
    { value: 'Information Technology', labelFr: 'Technologies de l’information' },
    { value: 'Web Engineering', labelFr: 'Ingénierie web' },
    { value: 'Cloud Computing', labelFr: 'Informatique en nuage' },
    { value: 'Artificial Intelligence', labelFr: 'Intelligence artificielle' },
    { value: 'Cybersecurity', labelFr: 'Cybersécurité' },
    { value: 'Information Systems', labelFr: 'Systèmes d’information' },
  ],

  'Information Technology': [
    { value: 'Information Technology', labelFr: 'Technologies de l’information' },
    { value: 'Computer Science', labelFr: 'Informatique' },
    { value: 'Information Systems', labelFr: 'Systèmes d’information' },
    { value: 'Cybersecurity', labelFr: 'Cybersécurité' },
    { value: 'Cloud Computing', labelFr: 'Informatique en nuage' },
    { value: 'Software Engineering', labelFr: 'Génie logiciel' },
    { value: 'IT Management', labelFr: 'Gestion informatique' },
    { value: 'Digital Transformation', labelFr: 'Transformation numérique' },
  ],

  'Architecture': [
    { value: 'Architecture', labelFr: 'Architecture' },
    { value: 'Architectural Engineering', labelFr: 'Génie architectural' },
    { value: 'Urban Design', labelFr: 'Design urbain' },
    { value: 'Urban Planning', labelFr: 'Urbanisme' },
    { value: 'Sustainable Construction', labelFr: 'Construction durable' },
    { value: 'Building Engineering', labelFr: 'Génie du bâtiment' },
    { value: 'Construction Management', labelFr: 'Gestion de la construction' },
    { value: 'Real Estate', labelFr: 'Immobilier' },
    { value: 'Sustainability Management', labelFr: 'Gestion du développement durable' },
  ],

  'Environmental Science': [
    { value: 'Environmental Science', labelFr: 'Sciences de l’environnement' },
    { value: 'Environmental Engineering', labelFr: 'Génie environnemental' },
    { value: 'Sustainability', labelFr: 'Développement durable' },
    { value: 'Climate Science', labelFr: 'Sciences du climat' },
    { value: 'Renewable Energy', labelFr: 'Énergies renouvelables' },
    { value: 'Environmental Management', labelFr: 'Gestion environnementale' },
    { value: 'Water Management', labelFr: 'Gestion de l’eau' },
    { value: 'Natural Resource Management', labelFr: 'Gestion des ressources naturelles' },
  ],

  'Business Administration': [
    { value: 'Business Administration', labelFr: 'Administration des affaires' },
    { value: 'Management', labelFr: 'Gestion' },
    { value: 'International Business', labelFr: 'Commerce international' },
    { value: 'Finance', labelFr: 'Finance' },
    { value: 'Marketing', labelFr: 'Marketing' },
    { value: 'Entrepreneurship', labelFr: 'Entrepreneuriat' },
    { value: 'Project Management', labelFr: 'Gestion de projet' },
    { value: 'Human Resource Management', labelFr: 'Gestion des ressources humaines' },
    { value: 'Supply Chain Management', labelFr: 'Gestion de la chaîne logistique' },
    { value: 'Business Analytics', labelFr: 'Analyse de données d’affaires' },
  ],

  'Finance': [
    { value: 'Finance', labelFr: 'Finance' },
    { value: 'Banking and Finance', labelFr: 'Banque et finance' },
    { value: 'Financial Management', labelFr: 'Gestion financière' },
    { value: 'Investment Management', labelFr: 'Gestion des investissements' },
    { value: 'Economics', labelFr: 'Économie' },
    { value: 'Accounting and Finance', labelFr: 'Comptabilité et finance' },
    { value: 'Risk Management', labelFr: 'Gestion des risques' },
    { value: 'Business Analytics', labelFr: 'Analyse de données d’affaires' },
    { value: 'International Business', labelFr: 'Commerce international' },
  ],

  'Economics': [
    { value: 'Economics', labelFr: 'Économie' },
    { value: 'Applied Economics', labelFr: 'Économie appliquée' },
    { value: 'International Economics', labelFr: 'Économie internationale' },
    { value: 'Finance', labelFr: 'Finance' },
    { value: 'Development Economics', labelFr: 'Économie du développement' },
    { value: 'Economic Policy', labelFr: 'Politique économique' },
    { value: 'Business Economics', labelFr: 'Économie d’entreprise' },
    { value: 'Data Analytics', labelFr: 'Analyse de données' },
  ],

  'Accounting': [
    { value: 'Accounting', labelFr: 'Comptabilité' },
    { value: 'Accounting and Finance', labelFr: 'Comptabilité et finance' },
    { value: 'Auditing', labelFr: 'Audit' },
    { value: 'Finance', labelFr: 'Finance' },
    { value: 'Financial Management', labelFr: 'Gestion financière' },
    { value: 'Taxation', labelFr: 'Fiscalité' },
    { value: 'Business Administration', labelFr: 'Administration des affaires' },
  ],

  'Marketing': [
    { value: 'Marketing', labelFr: 'Marketing' },
    { value: 'Digital Marketing', labelFr: 'Marketing numérique' },
    { value: 'International Marketing', labelFr: 'Marketing international' },
    { value: 'Brand Management', labelFr: 'Gestion de marque' },
    { value: 'Business Administration', labelFr: 'Administration des affaires' },
    { value: 'Digital Business', labelFr: 'Commerce numérique' },
    { value: 'Consumer Behaviour', labelFr: 'Comportement du consommateur' },
  ],

  'Management': [
    { value: 'Management', labelFr: 'Gestion' },
    { value: 'Business Administration', labelFr: 'Administration des affaires' },
    { value: 'International Management', labelFr: 'Gestion internationale' },
    { value: 'Project Management', labelFr: 'Gestion de projet' },
    { value: 'Operations Management', labelFr: 'Gestion des opérations' },
    { value: 'Human Resource Management', labelFr: 'Gestion des ressources humaines' },
    { value: 'Supply Chain Management', labelFr: 'Gestion de la chaîne logistique' },
    { value: 'Innovation Management', labelFr: 'Gestion de l’innovation' },
  ],

  'Medicine': [
    { value: 'Medicine', labelFr: 'Médecine' },
    { value: 'Medical Sciences', labelFr: 'Sciences médicales' },
    { value: 'Public Health', labelFr: 'Santé publique' },
    { value: 'Clinical Research', labelFr: 'Recherche clinique' },
    { value: 'Biomedical Sciences', labelFr: 'Sciences biomédicales' },
    { value: 'Health Sciences', labelFr: 'Sciences de la santé' },
  ],

  'Nursing': [
    { value: 'Nursing', labelFr: 'Sciences infirmières' },
    { value: 'Advanced Nursing', labelFr: 'Pratique infirmière avancée' },
    { value: 'Public Health', labelFr: 'Santé publique' },
    { value: 'Healthcare Management', labelFr: 'Gestion des services de santé' },
    { value: 'Health Sciences', labelFr: 'Sciences de la santé' },
    { value: 'Community Health', labelFr: 'Santé communautaire' },
  ],

  'Pharmacy': [
    { value: 'Pharmacy', labelFr: 'Pharmacie' },
    { value: 'Pharmaceutical Sciences', labelFr: 'Sciences pharmaceutiques' },
    { value: 'Drug Development', labelFr: 'Développement des médicaments' },
    { value: 'Clinical Pharmacy', labelFr: 'Pharmacie clinique' },
    { value: 'Biotechnology', labelFr: 'Biotechnologie' },
    { value: 'Medicinal Chemistry', labelFr: 'Chimie médicinale' },
  ],

  'Public Health': [
    { value: 'Public Health', labelFr: 'Santé publique' },
    { value: 'Global Health', labelFr: 'Santé mondiale' },
    { value: 'Epidemiology', labelFr: 'Épidémiologie' },
    { value: 'Health Promotion', labelFr: 'Promotion de la santé' },
    { value: 'Healthcare Management', labelFr: 'Gestion des services de santé' },
    { value: 'Community Health', labelFr: 'Santé communautaire' },
    { value: 'Health Policy', labelFr: 'Politique de santé' },
  ],

  'Psychology': [
    { value: 'Psychology', labelFr: 'Psychologie' },
    { value: 'Applied Psychology', labelFr: 'Psychologie appliquée' },
    { value: 'Organisational Psychology', labelFr: 'Psychologie organisationnelle' },
    { value: 'Educational Psychology', labelFr: 'Psychologie de l’éducation' },
    { value: 'Cognitive Science', labelFr: 'Sciences cognitives' },
    { value: 'Behavioural Science', labelFr: 'Sciences du comportement' },
  ],

  'Law': [
    { value: 'Law', labelFr: 'Droit' },
    { value: 'International Law', labelFr: 'Droit international' },
    { value: 'European Law', labelFr: 'Droit européen' },
    { value: 'Business Law', labelFr: 'Droit des affaires' },
    { value: 'Human Rights Law', labelFr: 'Droit des droits humains' },
    { value: 'Commercial Law', labelFr: 'Droit commercial' },
  ],

  'International Relations': [
    { value: 'International Relations', labelFr: 'Relations internationales' },
    { value: 'International Affairs', labelFr: 'Affaires internationales' },
    { value: 'European Studies', labelFr: 'Études européennes' },
    { value: 'Diplomacy', labelFr: 'Diplomatie' },
    { value: 'Political Science', labelFr: 'Science politique' },
    { value: 'Global Studies', labelFr: 'Études mondiales' },
  ],

  'Political Science': [
    { value: 'Political Science', labelFr: 'Science politique' },
    { value: 'Public Policy', labelFr: 'Politiques publiques' },
    { value: 'International Relations', labelFr: 'Relations internationales' },
    { value: 'European Studies', labelFr: 'Études européennes' },
    { value: 'Governance', labelFr: 'Gouvernance' },
    { value: 'Public Administration', labelFr: 'Administration publique' },
  ],

  'Education': [
    { value: 'Education', labelFr: 'Éducation' },
    { value: 'Educational Leadership', labelFr: 'Leadership éducatif' },
    { value: 'Curriculum and Instruction', labelFr: 'Programmes et pédagogie' },
    { value: 'Educational Psychology', labelFr: 'Psychologie de l’éducation' },
    { value: 'Higher Education', labelFr: 'Enseignement supérieur' },
    { value: 'International Education', labelFr: 'Éducation internationale' },
  ],

  'Biology': [
    { value: 'Biology', labelFr: 'Biologie' },
    { value: 'Molecular Biology', labelFr: 'Biologie moléculaire' },
    { value: 'Biotechnology', labelFr: 'Biotechnologie' },
    { value: 'Genetics', labelFr: 'Génétique' },
    { value: 'Microbiology', labelFr: 'Microbiologie' },
    { value: 'Biomedical Sciences', labelFr: 'Sciences biomédicales' },
    { value: 'Environmental Biology', labelFr: 'Biologie environnementale' },
  ],

  'Chemistry': [
    { value: 'Chemistry', labelFr: 'Chimie' },
    { value: 'Applied Chemistry', labelFr: 'Chimie appliquée' },
    { value: 'Analytical Chemistry', labelFr: 'Chimie analytique' },
    { value: 'Materials Chemistry', labelFr: 'Chimie des matériaux' },
    { value: 'Medicinal Chemistry', labelFr: 'Chimie médicinale' },
    { value: 'Chemical Engineering', labelFr: 'Génie chimique' },
  ],

  'Physics': [
    { value: 'Physics', labelFr: 'Physique' },
    { value: 'Applied Physics', labelFr: 'Physique appliquée' },
    { value: 'Engineering Physics', labelFr: 'Physique de l’ingénieur' },
    { value: 'Astrophysics', labelFr: 'Astrophysique' },
    { value: 'Materials Science', labelFr: 'Science des matériaux' },
    { value: 'Energy Science', labelFr: 'Sciences de l’énergie' },
  ],

  'Mathematics': [
    { value: 'Mathematics', labelFr: 'Mathématiques' },
    { value: 'Applied Mathematics', labelFr: 'Mathématiques appliquées' },
    { value: 'Statistics', labelFr: 'Statistiques' },
    { value: 'Data Science', labelFr: 'Science des données' },
    { value: 'Financial Mathematics', labelFr: 'Mathématiques financières' },
    { value: 'Computational Mathematics', labelFr: 'Mathématiques computationnelles' },
    { value: 'Actuarial Science', labelFr: 'Sciences actuarielles' },
  ],
};

export function getDesiredFieldOptions(
  previousField: string,
): DesiredFieldOption[] {
  return DESIRED_FIELD_OPTIONS[previousField] ?? [];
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
