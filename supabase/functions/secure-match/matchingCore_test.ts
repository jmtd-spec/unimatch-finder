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
) => computeMatches({
  universityPool: pool,
  targetLevel: 'undergraduate',
  desiredFields,
  fieldOfInterest,
  rawGrade: '14/20',
  effectiveGradeScale: 'bac',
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
