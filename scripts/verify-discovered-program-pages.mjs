import { readFile, writeFile } from 'node:fs/promises';

const candidates = JSON.parse(
  await readFile(
    'scripts/data/classified-source-candidates.json',
    'utf8'
  )
);

const DELAY_MS = 900;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function htmlToText(html = '') {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitle(html = '') {
  const match = html.match(
    /<title[^>]*>([\s\S]*?)<\/title>/i
  );

  return match
    ? htmlToText(match[1]).slice(0, 300)
    : '';
}

function sameDomain(url, domain) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    const d = domain.toLowerCase();

    return host === d || host.endsWith(`.${d}`);
  } catch {
    return false;
  }
}

function evaluatePage(item, html, finalUrl) {
  const text = htmlToText(html).slice(0, 70000);
  const title = extractTitle(html);

  const combined =
    `${title} ${item.anchorText || ''} ${text.slice(0, 12000)}`;

  let score = 0;
  const signals = [];

  const add = (regex, points, name) => {
    if (regex.test(combined)) {
      score += points;
      signals.push(name);
    }
  };

  add(
    /\bbachelor(?:'s)?\b|\bBSc\b|\bBA\b/i,
    4,
    'bachelor'
  );

  add(
    /\bmaster(?:'s)?\b|\bMSc\b|\bMA\b/i,
    4,
    'master'
  );

  add(
    /\bprogramme\b|\bprogram\b|\bdegree\b/i,
    3,
    'programme'
  );

  add(
    /\bECTS\b|\bcredits?\b/i,
    3,
    'ects_or_credits'
  );

  add(
    /\bduration\b|\bsemesters?\b|\byears?\b/i,
    2,
    'duration'
  );

  add(
    /\btuition\b|\btuition fee\b|\bstudy fee\b/i,
    2,
    'tuition'
  );

  add(
    /\badmission requirements?\b|\bentry requirements?\b|\beligibility\b/i,
    3,
    'admission'
  );

  add(
    /\bIELTS\b|\bTOEFL\b|\bCEFR\b|\bEnglish language\b/i,
    2,
    'language'
  );

  add(
    /\bapplication deadline\b|\bdeadline\b|\bapply by\b/i,
    2,
    'deadline'
  );

  add(
    /\btaught in English\b|\bprogramme in English\b|\bprogram in English\b/i,
    3,
    'english_taught'
  );

  // Penalise obviously general/navigation pages.
  if (
    /\ball programmes\b|\ball programs\b|\bstudy overview\b|\bprogramme finder\b|\bprogram finder\b/i.test(
      `${title} ${item.anchorText || ''}`
    )
  ) {
    score -= 5;
    signals.push('general_listing_penalty');
  }

  const degreeSignal =
    signals.includes('bachelor') ||
    signals.includes('master');

  const academicSignal =
    signals.includes('ects_or_credits') ||
    signals.includes('duration') ||
    signals.includes('admission');

  let classification = 'reject';

  if (
    degreeSignal &&
    academicSignal &&
    score >= 9
  ) {
    classification = 'program';
  } else if (
    /\badmission\b|\bapplication\b|\beligibility\b/i.test(
      `${title} ${item.anchorText || ''} ${finalUrl}`
    )
  ) {
    classification = 'admissions';
  } else if (
    /\btuition\b|\bfees?\b/i.test(
      `${title} ${item.anchorText || ''} ${finalUrl}`
    )
  ) {
    classification = 'tuition';
  }

  return {
    institution: item.institution,
    countryCode: item.countryCode,
    officialDomain: item.officialDomain,

    url: finalUrl,
    discoveredFrom: item.discoveredFrom,

    anchorText: item.anchorText || null,
    pageTitle: title || null,

    classification,
    verificationScore: score,
    signals,

    verifiedDomain:
      sameDomain(finalUrl, item.officialDomain),

    status: 'content_checked_unverified',
    promotable: false,
  };
}

const verified = [];
const failures = [];

let currentInstitution = null;

for (const item of candidates) {
  if (currentInstitution !== item.institution) {
    currentInstitution = item.institution;
    console.log(`\n→ ${currentInstitution}`);
  }

  try {
    const response = await fetch(item.discoveredUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'StudyGoEuropeProgramVerifier/1.0 (studygo.europe@gmail.com)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();

    const result = evaluatePage(
      item,
      html,
      response.url
    );

    verified.push(result);

    console.log(
      `  ${result.classification.padEnd(10)} ${String(result.verificationScore).padStart(2)} | ${result.pageTitle || result.url}`
    );
  } catch (error) {
    failures.push({
      institution: item.institution,
      url: item.discoveredUrl,
      error: String(error.message || error),
    });

    console.log(
      `  ERROR      | ${item.discoveredUrl}`
    );
  }

  await sleep(DELAY_MS);
}

// URL dedupe
const deduped = new Map();

for (const row of verified) {
  const existing = deduped.get(row.url);

  if (
    !existing ||
    row.verificationScore > existing.verificationScore
  ) {
    deduped.set(row.url, row);
  }
}

const final = [...deduped.values()];

const programs = final.filter(
  row =>
    row.classification === 'program' &&
    row.verifiedDomain
);

const supporting = final.filter(
  row =>
    ['admissions', 'tuition'].includes(
      row.classification
    ) &&
    row.verifiedDomain
);

const rejected = final.filter(
  row =>
    row.classification === 'reject' ||
    !row.verifiedDomain
);

await writeFile(
  'scripts/data/verified-program-candidates.json',
  JSON.stringify(programs, null, 2) + '\n'
);

await writeFile(
  'scripts/data/verified-supporting-sources.json',
  JSON.stringify(supporting, null, 2) + '\n'
);

await writeFile(
  'scripts/data/verified-source-rejected.json',
  JSON.stringify(rejected, null, 2) + '\n'
);

await writeFile(
  'scripts/data/verified-source-failures.json',
  JSON.stringify(failures, null, 2) + '\n'
);

console.log('');
console.log('========================================');
console.log(' CONTENT VERIFICATION COMPLETE');
console.log('========================================');
console.log(`Checked:             ${candidates.length}`);
console.log(`Program candidates:  ${programs.length}`);
console.log(`Supporting sources:  ${supporting.length}`);
console.log(`Rejected:             ${rejected.length}`);
console.log(`Fetch failures:       ${failures.length}`);
console.log('');
console.log('No Supabase rows changed.');
console.log('Nothing promoted.');
