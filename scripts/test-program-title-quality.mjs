const MUST_ACCEPT = [
  'MSc Civil Engineering',
  'Mechanical Engineering, BSc',
  'Computer Science, MSc',
  'Engineering Management, MSc',
  'Master’s Programme in Software Engineering',
  'International Relations (MA)',
  'BSc in Civil Engineering',
  'Advanced Master in Privacy, Cybersecurity and Data Management (LLM)',
  'Chemical Engineering MSc',
  'Architecture MSc',
  'Data Science and Artificial Intelligence',
  'Bachelor Business Administration',
];

const MUST_REJECT = [
  'Law Support Office / Contact',
  'Law Blogs Maastricht',
  'Our Sustainability Community',
  'Science Communication Incubator',
  "BME Rector's Office Communication Directorate",
  'CENTRE OF LANGUAGES AND COMMUNICATION',
  'Other matters related to international relations: iro@put.poznan.pl',
  'What will you learn in the Mathematics, BSc program at the University of Debrecen?',
  'Is there an entrance exam for Chemistry, BSc?',
  'Key Skills for Sustainability Experts: Collaboration and Communication',
  'build a strong foundation in chemistry, physical chemistry, and biochemistry to deepen in your master’s studies.',
  'Official Awarding of Diplomas to Master Degree Students',
];

const HARD_NOISE = [
  'contact',
  'office',
  'blog',
  'community',
  'incubator',
  'directorate',
  'centre of languages',
  'center of languages',
  'what will you learn',
  'is there an entrance exam',
  'entrance exam',
  'official awarding',
  'award of diplomas',
  'key skills for',
  'other matters related to',
];

function isRealProgramTitle(value) {
  const title = String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title || title.length < 3 || title.length > 120) {
    return false;
  }

  const lower = title.toLowerCase();

  if (HARD_NOISE.some(pattern => lower.includes(pattern))) {
    return false;
  }

  if (/[?!]$/.test(title)) {
    return false;
  }

  if (/@[a-z0-9.-]+\.[a-z]{2,}/i.test(title)) {
    return false;
  }

  const words = title.split(/\s+/);

  const sentenceLike =
    words.length > 14 &&
    /\b(is|are|will|should|can|has|have|develop|build|learn|apply)\b/i.test(title);

  if (sentenceLike) {
    return false;
  }

  return true;
}

let failures = 0;

console.log('\n=== MUST ACCEPT ===');

for (const title of MUST_ACCEPT) {
  const result = isRealProgramTitle(title);
  console.log(`${result ? '✅' : '❌'} ${title}`);

  if (!result) failures++;
}

console.log('\n=== MUST REJECT ===');

for (const title of MUST_REJECT) {
  const result = isRealProgramTitle(title);
  console.log(`${!result ? '✅' : '❌'} ${title}`);

  if (result) failures++;
}

console.log('\n==============================');

if (failures === 0) {
  console.log('✅ ALL PROGRAM TITLE TESTS PASSED');
  process.exit(0);
}

console.log(`❌ FAILURES: ${failures}`);
process.exit(1);
