import assert from 'node:assert/strict';
import { computeMatches } from '../supabase/functions/secure-match/matchingCore.ts';

const canadaPrograms = [
  ['Baccalaureat en informatique', 'Universite de Montreal', 'Computer Science', 'French'],
  ['Baccalaureat en mathematiques et informatique', 'Universite de Montreal', 'Computer Science', 'French'],
  ['Baccalaureat en informatique', 'Universite Laval', 'Computer Science', 'French'],
  ['Baccalaureat en genie logiciel', 'Universite Laval', 'Software Engineering', 'French'],
  ['B.Sc. specialise informatique', 'Universite d Ottawa', 'Computer Science', 'English/French'],
  ['B.Sc.A. genie logiciel', 'Universite d Ottawa', 'Software Engineering', 'English/French'],
  ['Baccalaureat en informatique', 'Universite de Sherbrooke', 'Computer Science', 'French'],
  ['Baccalaureat en administration des affaires', 'Universite Laval', 'Business Administration', 'French'],
  ['Baccalaureat specialise en sciences commerciales', 'Universite d Ottawa', 'Business Administration', 'English/French'],
].map(([name, universityName, fieldArea, languageRequirement], index) => ({
  id: index + 1,
  name,
  universityName,
  country: 'Canada',
  city: 'Canada',
  degreeLevel: 'undergraduate',
  languageRequirement,
  fieldArea,
  requiredGrade: null,
  tuition: 'Not published',
  deadline: '',
  documents: [],
  embassy: '',
  applicationLink: `https://example.edu/programme/${index + 1}`,
  universityWebsite: null,
}));

const run = ({ fieldOfInterest, desiredFields }) => computeMatches({
  universityPool: canadaPrograms,
  targetLevel: 'undergraduate',
  desiredFields,
  fieldOfInterest,
  rawGrade: '14/20',
  effectiveGradeScale: 'bac',
  studentLanguage: 'French',
  locale: 'fr',
});

const management = run({
  fieldOfInterest: 'Management',
  desiredFields: ['Management', 'Business Administration', 'Operations Management'],
});

assert.equal(management.length, 2, 'Management must return only the two Business programmes');
assert.ok(management.every((match) => match.fieldArea === 'Business Administration'));
assert.ok(management.every((match) => match.recommendationType === 'exact'));

const computerScience = run({
  fieldOfInterest: 'Computer Science',
  desiredFields: ['Computer Science', 'Software Engineering'],
});

assert.equal(computerScience.length, 7, 'Computer Science must return the seven IT/software programmes');
assert.ok(computerScience.every((match) => ['Computer Science', 'Software Engineering'].includes(match.fieldArea)));
assert.ok(computerScience.every((match) => match.recommendationType === 'exact'));
assert.ok(computerScience.every((match) => match.fieldArea !== 'Business Administration'));

console.log(`Canada matching engine validation passed: Management=${management.length}, Computer Science=${computerScience.length}`);
