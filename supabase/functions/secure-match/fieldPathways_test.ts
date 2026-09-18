import {
  getPathwayMatch,
  getPathwayScore,
} from './fieldPathways.ts';

const assertEquals = (actual: unknown, expected: unknown, message: string) => {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`);
  }
};

Deno.test('Chemistry pathway keeps direct related broader distinct', () => {
  assertEquals(getPathwayMatch('Chemistry', 'BSc Chemistry'), 'direct', 'chemistry direct');
  assertEquals(getPathwayMatch('Chemistry', 'BSc Biochemistry'), 'related', 'biochemistry related');
  assertEquals(getPathwayMatch('Chemistry', 'BSc Biology'), 'management', 'biology broader');
  assertEquals(getPathwayMatch('Chemistry', 'Bachelor of Law'), 'excluded', 'law excluded');
  assertEquals(getPathwayMatch('Chemistry', 'History'), 'unknown', 'history unknown');
});

Deno.test('Medicine rejects technical keyword false pathways at matrix level', () => {
  assertEquals(getPathwayMatch('Medicine', 'Doctor of Medicine'), 'direct', 'medicine direct');
  assertEquals(getPathwayMatch('Medicine', 'Biomedical Sciences'), 'related', 'biomedical related');
  assertEquals(getPathwayMatch('Medicine', 'Public Health'), 'management', 'public health broader');
  assertEquals(getPathwayMatch('Medicine', 'Software Engineering'), 'excluded', 'software excluded');
});

Deno.test('AI, law and economics preserve academic pathway ordering', () => {
  assertEquals(getPathwayMatch('Artificial Intelligence', 'Artificial Intelligence'), 'direct', 'AI direct');
  assertEquals(getPathwayMatch('Artificial Intelligence', 'Computer Science'), 'related', 'CS related to AI');
  assertEquals(getPathwayMatch('Law', 'International Law'), 'direct', 'international law direct');
  assertEquals(getPathwayMatch('Economics', 'Finance'), 'related', 'finance related to economics');
  assertEquals(getPathwayMatch('Economics', 'Business Administration'), 'management', 'business broader for economics');
});

Deno.test('pathway scores visibly separate academic proximity', () => {
  assertEquals(getPathwayScore('Chemistry', 'Chemistry'), 100, 'direct score');
  assertEquals(getPathwayScore('Chemistry', 'Biochemistry'), 88, 'related score');
  assertEquals(getPathwayScore('Chemistry', 'Biology'), 78, 'broader score');
  assertEquals(getPathwayScore('Chemistry', 'Law'), 0, 'excluded score');
  assertEquals(getPathwayScore('Chemistry', 'History'), 45, 'unknown score');
});
