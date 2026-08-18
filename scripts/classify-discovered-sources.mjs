import { readFile, writeFile } from 'node:fs/promises';

const discovered = JSON.parse(
  await readFile(
    'scripts/data/discovered-program-sources.json',
    'utf8'
  )
);

function classify(item) {
  const text =
    `${item.discoveredUrl} ${item.anchorText || ''}`.toLowerCase();

  let type = 'other';
  let score = item.discoveryScore || 0;
  const reasons = [...(item.discoveryReasons || [])];

  const rejectPatterns = [
    '/news',
    '/events',
    '/event/',
    '/research',
    '/staff',
    '/contact',
    '/privacy',
    '/cookie',
    '/login',
    '/alumni',
    '/library',
    '/career',
    '/vacancies',
    '/press',
  ];

  if (rejectPatterns.some(p => text.includes(p))) {
    return {
      ...item,
      classification: 'reject',
      classificationScore: -100,
      classificationReasons: ['noise_or_non_program_page'],
    };
  }

  if (
    /\btuition\b|\bfees?\b|\bstudy costs?\b|\bcost of study\b/.test(text)
  ) {
    type = 'tuition';
    score += 6;
    reasons.push('tuition_or_fees');
  }

  if (
    /\badmission\b|\bapplication\b|\bapply\b|\bentry requirements?\b|\beligibility\b/.test(text)
  ) {
    type = type === 'tuition' ? 'admissions_or_tuition' : 'admissions';
    score += 5;
    reasons.push('admissions');
  }

  if (
    /\bbachelor\b|\bmaster\b|\bprogramme\b|\bprogram\b|\bdegree\b|\bundergraduate\b|\bgraduate\b/.test(text)
  ) {
    type = 'program';
    score += 8;
    reasons.push('program_page');
  }

  if (
    /\bin english\b|\benglish taught\b|\benglish-taught\b/.test(text)
  ) {
    score += 3;
    reasons.push('english_taught_signal');
  }

  return {
    ...item,
    classification: type,
    classificationScore: score,
    classificationReasons: [...new Set(reasons)],
  };
}

const classified = discovered.map(classify);

const keep = classified
  .filter(x => x.classification !== 'reject')
  .filter(x => x.classificationScore >= 8)
  .sort((a, b) => b.classificationScore - a.classificationScore);

const rejected = classified
  .filter(
    x =>
      x.classification === 'reject' ||
      x.classificationScore < 8
  )
  .sort((a, b) => b.classificationScore - a.classificationScore);

await writeFile(
  'scripts/data/classified-source-candidates.json',
  JSON.stringify(keep, null, 2) + '\n'
);

await writeFile(
  'scripts/data/classified-source-rejected.json',
  JSON.stringify(rejected, null, 2) + '\n'
);

const summary = {};

for (const item of keep) {
  const key =
    `${item.institution}::${item.classification}`;

  summary[key] = (summary[key] || 0) + 1;
}

console.log('');
console.log('========================================');
console.log(' SOURCE CLASSIFICATION COMPLETE');
console.log('========================================');
console.log(`Discovered: ${discovered.length}`);
console.log(`Kept:       ${keep.length}`);
console.log(`Rejected:   ${rejected.length}`);
console.log('');
console.log('No Supabase rows changed.');
console.log('Nothing verified.');
console.log('Nothing promoted.');
console.log('');

console.log('=== CLASSIFICATION SUMMARY ===');

for (const [key, count] of Object.entries(summary)) {
  console.log(`${key}: ${count}`);
}
