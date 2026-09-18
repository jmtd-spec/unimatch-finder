import { computeMatches, type UniversityRecord } from './matchingCore.ts';

const assert = (condition: boolean, message: string) => {
  if (!condition) throw new Error(message);
};

const programme = (
  id: number,
  name: string,
  fieldArea: string,
  degreeLevel: 'undergraduate' | 'postgraduate' = 'undergraduate',
): UniversityRecord => ({
  id,
  name,
  universityName: 'Test University',
  country: 'Canada',
  city: 'Test City',
  degreeLevel,
  languageRequirement: 'English',
  fieldArea,
  requiredGrade: null,
  tuition: '10000',
  deadline: 'Open',
  documents: [],
  embassy: '',
  applicationLink: `https://example.edu/programmes/${id}`,
  universityWebsite: 'https://example.edu',
});

const run = (
  pool: UniversityRecord[],
  fieldOfInterest: string,
  desiredFields: string[] = [],
  rawGrade = '14/20',
  effectiveGradeScale: 'waec' | 'gce' | 'bac' = 'bac',
) => computeMatches({
  universityPool: pool,
  targetLevel: 'undergraduate',
  desiredFields,
  fieldOfInterest,
  rawGrade,
  effectiveGradeScale,
  studentLanguage: 'English',
  locale: 'en',
});

Deno.test('computeMatches returns only explicit Direct Related Broader pathways', () => {
  const matches = run([
    programme(1, 'Chemistry', 'Chemistry'),
    programme(2, 'Biochemistry', 'Biochemistry'),
    programme(3, 'Biology', 'Biology'),
    programme(4, 'History', 'History'),
  ], 'Chemistry');

  assert(matches.length === 3, `expected 3 academic matches, got ${matches.length}`);
  assert(matches.some((m) => m.id === 1 && m.recommendationType === 'exact'), 'Chemistry must be Direct/exact');
  assert(matches.some((m) => m.id === 2 && m.recommendationType === 'related'), 'Biochemistry must be Related');
  assert(matches.some((m) => m.id === 3 && m.recommendationType === 'broader'), 'Biology must be Broader');
  assert(!matches.some((m) => m.id === 4), 'Unknown History must not be filler');
});

Deno.test('undergraduate matching rejects pre-master titles even if catalogue level is wrong', () => {
  const matches = run([
    programme(1, 'Pre-master Molecular Sciences: Chemistry of Life', 'Chemistry'),
    programme(2, 'Chemistry', 'Chemistry'),
  ], 'Chemistry');

  assert(matches.length === 1 && matches[0].id === 2, 'pre-master must be excluded from undergraduate results');
});

Deno.test('Medicine rejects technical medicine keyword false positives', () => {
  const matches = run([
    programme(1, 'Doctor of Medicine', 'Medicine'),
    programme(2, 'Biomedical Sciences', 'Biomedical Sciences'),
    programme(3, 'Telemedicine', 'Medicine'),
    programme(4, 'Software Design in Medicine', 'Medicine'),
    programme(5, 'Electronic Systems in Industry and Medicine', 'Medicine'),
  ], 'Medicine');

  assert(matches.some((m) => m.id === 1 && m.recommendationType === 'exact'), 'Medicine degree must remain Direct');
  assert(matches.some((m) => m.id === 2 && m.recommendationType === 'related'), 'Biomedical Sciences must remain Related');
  assert(!matches.some((m) => [3, 4, 5].includes(m.id)), 'technical medicine keyword false positives must be excluded');
});

Deno.test('matching does not pad a small relevant pool to 20', () => {
  const matches = run([
    programme(1, 'Chemistry', 'Chemistry'),
    programme(2, 'Biochemistry', 'Biochemistry'),
    programme(3, 'History', 'History'),
    programme(4, 'Journalism', 'Journalism'),
  ], 'Chemistry');

  assert(matches.length === 2, `expected only 2 relevant matches, got ${matches.length}`);
});


Deno.test('verified allOf prerequisites gate subject-by-subject WAEC profiles', () => {
  const chemistry = {
    ...programme(10, 'Chemistry', 'Chemistry'),
    requiredSubjects: ['English', 'Mathematics', 'Chemistry'],
    prerequisiteStatus: 'verified' as const,
    prerequisiteRules: { allOf: ['English', 'Mathematics', 'Chemistry'], groups: [] },
  };

  const eligible = run([chemistry], 'Chemistry', [], 'English:B2; Mathematics:B3; Chemistry:B2; Physics:C4', 'waec');
  const missingChemistry = run([chemistry], 'Chemistry', [], 'English:B2; Mathematics:B3; Biology:B2; Physics:C4', 'waec');

  assert(eligible.length === 1, 'verified allOf subjects should pass when all are present');
  assert(missingChemistry.length === 0, 'verified allOf subjects must reject a missing required subject');
});

Deno.test('verified prerequisite groups enforce minCount without requiring every option', () => {
  const physicalScience = {
    ...programme(11, 'Chemistry', 'Chemistry'),
    requiredSubjects: ['English', 'Mathematics'],
    prerequisiteStatus: 'verified' as const,
    prerequisiteRules: {
      allOf: ['English', 'Mathematics'],
      groups: [{ subjects: ['Biology', 'Chemistry', 'Physics'], minCount: 2 }],
    },
  };

  const twoSciences = run([physicalScience], 'Chemistry', [], 'English:B2; Mathematics:B3; Chemistry:B2; Physics:C4', 'waec');
  const oneScience = run([physicalScience], 'Chemistry', [], 'English:B2; Mathematics:B3; Chemistry:B2', 'waec');

  assert(twoSciences.length === 1, 'two subjects from the alternative science group should satisfy minCount=2');
  assert(oneScience.length === 0, 'one subject from the alternative science group must fail minCount=2');
});

Deno.test('verified programme prerequisites do not hard-gate Bac averages without subject evidence', () => {
  const chemistry = {
    ...programme(12, 'Chemistry', 'Chemistry'),
    requiredSubjects: ['English', 'Mathematics', 'Chemistry'],
    prerequisiteStatus: 'verified' as const,
    prerequisiteRules: { allOf: ['English', 'Mathematics', 'Chemistry'], groups: [] },
  };

  const matches = run([chemistry], 'Chemistry', [], '12.5/20', 'bac');
  assert(matches.length === 1, 'Bac average alone must not be treated as proof that a required subject is missing');
});


Deno.test('qualification-scoped prerequisite rules do not leak across exam systems', () => {
  const chemistry = {
    ...programme(13, 'Chemistry', 'Chemistry'),
    requiredSubjects: ['English', 'Mathematics', 'Chemistry'],
    prerequisiteStatus: 'verified' as const,
    prerequisiteRules: {
      allOf: ['English', 'Mathematics', 'Chemistry'],
      groups: [],
      appliesTo: { qualificationScales: ['gce' as const] },
    },
  };

  const waecWithoutChemistry = run(
    [chemistry],
    'Chemistry',
    [],
    'English:B2; Mathematics:B3; Biology:B2; Physics:C4',
    'waec',
  );
  const gceWithoutChemistry = run(
    [chemistry],
    'Chemistry',
    [],
    'English:B; Mathematics:B; Biology:B; Physics:C',
    'gce',
  );

  assert(waecWithoutChemistry.length === 1, 'GCE-scoped rules must not hard-gate a WAEC applicant');
  assert(gceWithoutChemistry.length === 0, 'GCE-scoped rules must gate a GCE applicant when a required subject is missing');
});


Deno.test('country-scoped prerequisite rules apply only to the intended applicant country', () => {
  const chemistry = {
    ...programme(14, 'Chemistry', 'Chemistry'),
    requiredSubjects: ['English', 'Mathematics', 'Chemistry'],
    prerequisiteStatus: 'verified' as const,
    prerequisiteRules: {
      allOf: ['English', 'Mathematics', 'Chemistry'],
      groups: [],
      appliesTo: {
        qualificationScales: ['gce' as const],
        applicantCountryCodes: ['CM'],
      },
    },
  };

  const base = {
    universityPool: [chemistry],
    targetLevel: 'undergraduate' as const,
    desiredFields: [],
    fieldOfInterest: 'Chemistry',
    rawGrade: 'English:B; Mathematics:B; Biology:B; Physics:C',
    effectiveGradeScale: 'gce' as const,
    studentLanguage: 'English' as const,
    locale: 'en' as const,
  };

  const cameroon = computeMatches({ ...base, applicantCountryCode: 'CM' });
  const ghana = computeMatches({ ...base, applicantCountryCode: 'GH' });

  assert(cameroon.length === 0, 'CM-scoped rule must reject a Cameroon GCE profile missing Chemistry');
  assert(ghana.length === 1, 'CM-scoped rule must not leak to a Ghana GCE profile');
});


Deno.test('Cameroon Bac Chemistry keeps direct related broader and rejects graduate leakage', () => {
  const pool = [
    programme(20, 'Chemistry', 'Chemistry'),
    programme(21, 'Biochemistry', 'Biochemistry'),
    programme(22, 'Biology', 'Biology'),
    { ...programme(23, 'Pre-master Molecular Sciences: Chemistry of Life', 'Chemistry'), degreeLevel: 'undergraduate' as const },
  ];

  const matches = computeMatches({
    universityPool: pool,
    targetLevel: 'undergraduate',
    desiredFields: ['Chemistry'],
    fieldOfInterest: 'Chemistry',
    rawGrade: '12.5/20',
    effectiveGradeScale: 'bac',
    studentLanguage: 'French',
    locale: 'fr',
    applicantCountryCode: 'CM',
  });

  assert(matches.some((match) => match.name === 'Chemistry' && match.recommendationType === 'exact'), 'Cameroon Bac smoke assertion failed');
  assert(matches.some((match) => match.name === 'Biochemistry' && match.recommendationType === 'related'), 'Cameroon Bac smoke assertion failed');
  assert(matches.some((match) => match.name === 'Biology' && match.recommendationType === 'broader'), 'Cameroon Bac smoke assertion failed');
  assert(!matches.some((match) => match.name.includes('Pre-master')), 'Cameroon Bac smoke assertion failed');
});

Deno.test('Cameroon Bac Medicine rejects technical medicine false positives', () => {
  const pool = [
    programme(30, 'Medicine', 'Medicine'),
    programme(31, 'Biomedical Sciences', 'Biomedical Sciences'),
    programme(32, 'Health Sciences', 'Health Sciences'),
    programme(33, 'Telemedicine', 'Medicine'),
    programme(34, 'Software design in medicine', 'Medicine'),
    programme(35, 'Electronic systems in industry and medicine', 'Medicine'),
  ];

  const matches = computeMatches({
    universityPool: pool,
    targetLevel: 'undergraduate',
    desiredFields: ['Medicine', 'Biomedical Sciences', 'Health Sciences'],
    fieldOfInterest: 'Medicine',
    rawGrade: '12.5/20',
    effectiveGradeScale: 'bac',
    studentLanguage: 'French',
    locale: 'fr',
    applicantCountryCode: 'CM',
  });

  assert(matches.some((match) => match.name === 'Medicine'), 'Cameroon Bac smoke assertion failed');
  assert(matches.some((match) => match.name === 'Biomedical Sciences'), 'Cameroon Bac smoke assertion failed');
  assert(matches.some((match) => match.name === 'Health Sciences'), 'Cameroon Bac smoke assertion failed');
  assert(!matches.some((match) => /telemedicine|software design|electronic systems/i.test(match.name)), 'Cameroon Bac smoke assertion failed');
});
