import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const registryPath = resolve(__dirname, 'data/source-registry.json');
const registry = JSON.parse(await readFile(registryPath, 'utf8'));

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
const only = onlyArg ? onlyArg.split('=')[1] : null;
const maxRawText = 120_000;
const perDomainDelayMs = 1600;
const userAgent = 'StudyGoEuropeDataVerifier/1.0 (+https://studygo.europe; contact: studygo.europe@gmail.com)';

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseSecret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!dryRun && (!supabaseUrl || !supabaseSecret)) {
  console.error('Missing server-side Supabase credentials.');
  console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in the shell/.env used by this Node script.');
  console.error('Never put SUPABASE_SECRET_KEY in browser code or a VITE_* variable.');
  process.exit(1);
}

const supabase = dryRun
  ? null
  : createClient(supabaseUrl, supabaseSecret, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

const lastFetchByOrigin = new Map();

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

async function rateLimit(url) {
  const origin = new URL(url).origin;
  const last = lastFetchByOrigin.get(origin) || 0;
  const wait = Math.max(0, perDomainDelayMs - (Date.now() - last));
  if (wait) await sleep(wait);
  lastFetchByOrigin.set(origin, Date.now());
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function htmlToText(html) {
  const withoutNoise = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  return decodeEntities(withoutNoise.replace(/<[^>]+>/g, '\n'))
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractTitle(html) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? htmlToText(match[1]).slice(0, 500) : null;
}

function nearby(text, keyword, radius = 240) {
  const lower = text.toLowerCase();
  const index = lower.indexOf(keyword.toLowerCase());
  if (index < 0) return null;
  return text.slice(Math.max(0, index - radius), Math.min(text.length, index + keyword.length + radius));
}

function extractCandidateFacts(text) {
  const moneyRegex =
    /(?:EUR|USD|GBP|€|£|\$)\s?[\d,.]+|[\d,.]+\s?(?:EUR|USD|GBP)\b/gi;

  const moneyMatches = [...text.matchAll(moneyRegex)].slice(0, 80);

  function lineAround(index, rawLength) {
    const lineStart = text.lastIndexOf('\n', index);
    const lineEnd = text.indexOf('\n', index + rawLength);

    const start = lineStart === -1 ? 0 : lineStart + 1;
    const end = lineEnd === -1 ? text.length : lineEnd;

    return text.slice(start, end).replace(/\s+/g, ' ').trim();
  }

  function previousLine(index) {
    const currentStart = text.lastIndexOf('\n', index);
    if (currentStart <= 0) return '';

    const previousStart = text.lastIndexOf('\n', currentStart - 1);

    return text
      .slice(previousStart === -1 ? 0 : previousStart + 1, currentStart)
      .replace(/\s+/g, ' ')
      .trim();
  }

  function nextLine(index, rawLength) {
    const currentEnd = text.indexOf('\n', index + rawLength);
    if (currentEnd === -1) return '';

    const nextEnd = text.indexOf('\n', currentEnd + 1);

    return text
      .slice(currentEnd + 1, nextEnd === -1 ? text.length : nextEnd)
      .replace(/\s+/g, ' ')
      .trim();
  }

  function classifyFee(line, context) {
    const direct = line.toLowerCase();
    const nearbyText = context.toLowerCase();

    if (/\bapplication fee\b/.test(direct)) {
      return 'application_fee';
    }

    if (/\bregistration fee\b/.test(direct)) {
      return 'registration_fee';
    }

    if (/\bpreparatory\b|\bpreparation course\b|\bcourse fee\b/.test(direct)) {
      return 'preparatory_course_fee';
    }

    if (/\bentrance fee\b|\badmission fee\b|\bentrance procedure fee\b|\bexamination fee\b|\bexam fee\b/.test(direct)) {
      return 'entrance_or_admission_fee';
    }

    if (/\bdeposit\b/.test(direct)) {
      return 'deposit';
    }

    if (/\btax(?:es)?\b/.test(direct)) {
      return 'tax';
    }

    if (/\binsurance\b/.test(direct)) {
      return 'insurance';
    }

    if (/\btuition fee\b|\btuition\b/.test(direct)) {
      return 'tuition_candidate';
    }

    // Useful for layouts where "TUITION FEE" is a heading
    // and the amount appears on the next line.
    if (
      /\btuition fee\b/.test(nearbyText) &&
      !/\bapplication fee\b|\bregistration fee\b|\bpreparatory\b|\bcourse fee\b|\bentrance fee\b|\btax(?:es)?\b/.test(direct)
    ) {
      return 'tuition_candidate';
    }

    return 'unknown';
  }

  const moneyEvidence = moneyMatches.map((match, order) => {
    const raw = match[0];
    const index = match.index ?? 0;

    const line = lineAround(index, raw.length);
    const before = previousLine(index);
    const after = nextLine(index, raw.length);

    const context = [before, line, after]
      .filter(Boolean)
      .join(' | ')
      .replace(/\s+/g, ' ')
      .trim();

    const feeType = classifyFee(line, context);

    const academicYears = [
      ...line.matchAll(/\b(20\d{2})\/(?:20)?(\d{2,4})\b/g),
    ].map((m) => m[0]);

    const effectiveFrom =
      line.match(
        /\b(?:from|since|registering from|registered from|enrolled from)\s+(20\d{2}\/(?:20)?\d{2,4})\b/i
      )?.[1] || null;

    return {
      raw,
      fee_type_candidate: feeType,
      academic_years: [...new Set(academicYears)],
      effective_from_candidate: effectiveFrom,
      line,
      context,
      source_order: order,
    };
  });

  const dates = [
    ...text.matchAll(
      /\b(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2})(?:,?\s+\d{4})?\b/gi
    ),
  ]
    .map((m) => m[0])
    .slice(0, 30);

  const language = [
    ...text.matchAll(
      /\b(?:IELTS\s*[:=]?\s*\d(?:\.\d)?|TOEFL[^\n]{0,40}\d{2,3}|CEFR\s*[ABC][12]|\b[ABC][12]\s+level\b|English proficiency[^\n]{0,140})/gi
    ),
  ]
    .map((m) => m[0].trim())
    .slice(0, 30);

  const evidenceForValue = (rawValue, kind) => {
    const raw = String(rawValue || '').trim();
    const index = text.toLowerCase().indexOf(raw.toLowerCase());

    if (index < 0) {
      return {
        raw,
        kind,
        line: '',
        context: '',
      };
    }

    const radius = 240;

    const lineStart = text.lastIndexOf('\n', index);
    const lineEnd = text.indexOf('\n', index + raw.length);

    const line = text
      .slice(
        lineStart < 0 ? 0 : lineStart + 1,
        lineEnd < 0 ? text.length : lineEnd
      )
      .replace(/\s+/g, ' ')
      .trim();

    const context = text
      .slice(
        Math.max(0, index - radius),
        Math.min(text.length, index + raw.length + radius)
      )
      .replace(/\s+/g, ' ')
      .trim();

    return {
      raw,
      kind,
      line,
      context,
    };
  };

  const dateEvidence = [...new Set(dates)].map((raw) => {
    const evidence = evidenceForValue(raw, 'date');
    const scope = `${evidence.line} ${evidence.context}`.toLowerCase();

    let dateType = 'unknown';

    if (
      /\bdeadline\b|\bapplication deadline\b|\bapply by\b|\bapplications? close\b/.test(scope)
    ) {
      dateType = 'application_deadline';
    } else if (
      /\bintake\b|\bstarts?\b|\bsemester\b|\bacademic year\b/.test(scope)
    ) {
      dateType = 'intake_or_start';
    }

    return {
      ...evidence,
      date_type_candidate: dateType,
    };
  });

  const languageEvidence = [...new Set(language)].map((raw) => {
    const evidence = evidenceForValue(raw, 'language');

    return {
      ...evidence,
      requirement_type_candidate: 'language_requirement',
    };
  });

  const documentTerms = [
    'passport',
    'transcript',
    'diploma',
    'motivation letter',
    'recommendation letter',
    'birth certificate',
    'cv',
    'curriculum vitae',
    'language certificate',
    'proof of english',
  ];

  const documentEvidence = documentTerms
    .filter((term) => text.toLowerCase().includes(term))
    .map((term) => {
      const evidence = evidenceForValue(term, 'document');

      return {
        document: term,
        ...evidence,
      };
    });

  const documents = [
    ...new Set(documentEvidence.map((item) => item.document)),
  ];

  const admissionKeywords = [
    'admission requirements',
    'entry requirements',
    'academic requirements',
    'eligibility',
    'minimum grade',
    'minimum score',
    'entrance examination',
    'entrance exam',
  ];

  const admissionEvidence = admissionKeywords
    .filter((keyword) => text.toLowerCase().includes(keyword))
    .map((keyword) => ({
      keyword,
      ...evidenceForValue(keyword, 'admission'),
    }));

  const intakeKeywords = [
    'next intake',
    'intake',
    'starts in',
    'starting in',
    'semester starts',
    'academic year starts',
  ];

  const intakeEvidence = intakeKeywords
    .filter((keyword) => text.toLowerCase().includes(keyword))
    .map((keyword) => ({
      keyword,
      ...evidenceForValue(keyword, 'intake'),
    }));

  return {
    tuition_candidates: [
      ...new Set(moneyMatches.map((m) => m[0])),
    ],

    money_evidence: moneyEvidence,

    tuition_context: moneyEvidence
      .filter((item) => item.fee_type_candidate === 'tuition_candidate')
      .map((item) => `${item.raw} :: ${item.context}`)
      .join('\n---\n')
      .slice(0, 10000),

    date_candidates: [...new Set(dates)],
    date_evidence: dateEvidence,

    language_candidates: [...new Set(language)],
    language_evidence: languageEvidence,

    document_candidates: documents,
    document_evidence: documentEvidence,

    admission_evidence: admissionEvidence,
    intake_evidence: intakeEvidence,

    deadline_context: nearby(text, 'deadline'),
    admission_context: nearby(text, 'admission'),
    language_context: nearby(text, 'language'),
  };
}

function parseRobots(robotsText, pathname) {
  const lines = robotsText.split(/\r?\n/);
  let applies = false;
  const disallows = [];
  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const [rawKey, ...rest] = line.split(':');
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(':').trim();
    if (key === 'user-agent') {
      applies = value === '*' || value.toLowerCase().includes('studygoweb');
    } else if (applies && key === 'disallow' && value) {
      disallows.push(value);
    }
  }
  return !disallows.some((rule) => pathname.startsWith(rule));
}

async function robotsAllowed(targetUrl) {
  const url = new URL(targetUrl);
  const robotsUrl = `${url.origin}/robots.txt`;
  try {
    await rateLimit(robotsUrl);
    const res = await fetch(robotsUrl, { headers: { 'User-Agent': userAgent }, redirect: 'follow' });
    if (!res.ok) return true;
    return parseRobots(await res.text(), url.pathname);
  } catch {
    return true;
  }
}

async function fetchPage(entry) {
  const allowed = await robotsAllowed(entry.url);
  if (!allowed) {
    return { ok: false, robotsAllowed: false, status: 0, error: 'Blocked by robots.txt' };
  }

  await rateLimit(entry.url);
  const res = await fetch(entry.url, {
    headers: {
      'User-Agent': userAgent,
      Accept: 'text/html,application/xhtml+xml',
    },
    redirect: 'follow',
  });

  const html = await res.text();
  const text = htmlToText(html).slice(0, maxRawText);
  const hash = createHash('sha256').update(text).digest('hex');

  return {
    ok: res.ok,
    robotsAllowed: true,
    status: res.status,
    finalUrl: res.url,
    pageTitle: extractTitle(html),
    rawText: text,
    contentHash: hash,
    extracted: extractCandidateFacts(text),
    error: res.ok ? null : `HTTP ${res.status}`,
  };
}

async function latestHash(sourceUrl) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('scraped_data_staging')
    .select('content_hash')
    .eq('source_url', sourceUrl)
    .not('content_hash', 'is', null)
    .order('fetched_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.content_hash || null;
}

async function stage(entry, fetched) {
  const now = new Date().toISOString();
  const previousHash = fetched.contentHash ? await latestHash(entry.url) : null;
  const changed = Boolean(previousHash && fetched.contentHash && previousHash !== fetched.contentHash);
  const unchanged = Boolean(previousHash && fetched.contentHash && previousHash === fetched.contentHash);

  const row = {
    university_name: entry.institution,
    source_url: entry.url,
    status: fetched.ok ? (unchanged ? 'unchanged' : changed ? 'changed_unreviewed' : 'fetched_unreviewed') : 'fetch_error',
    source_type: entry.sourceType,
    institution_hint: entry.institution,
    program_hint: entry.programHint || null,
    page_title: fetched.pageTitle || null,
    http_status: fetched.status || null,
    robots_allowed: fetched.robotsAllowed,
    content_hash: fetched.contentHash || null,
    raw_text: fetched.rawText || null,
    extracted_payload: fetched.extracted || {},
    fetched_at: now,
    error_message: fetched.error || null,
    confidence_note: 'Machine-collected candidate evidence only. Not production-verified.',
    reviewed: false,
  };

  if (dryRun) {
    console.log(JSON.stringify({ id: entry.id, ...row, raw_text: row.raw_text?.slice(0, 500) }, null, 2));
    return;
  }

  const { error } = await supabase.from('scraped_data_staging').insert(row);
  if (error) throw error;
}

const selected = only ? registry.filter((entry) => entry.id === only || entry.institution.toLowerCase().includes(only.toLowerCase())) : registry;
if (!selected.length) {
  console.error(`No source matched --only=${only}`);
  process.exit(1);
}

let failures = 0;
for (const entry of selected) {
  console.log(`\n→ ${entry.id}: ${entry.url}`);
  try {
    const fetched = await fetchPage(entry);
    console.log(`  HTTP ${fetched.status || '-'} | robots=${fetched.robotsAllowed} | hash=${fetched.contentHash?.slice(0, 12) || '-'}`);
    await stage(entry, fetched);
    if (!fetched.ok) failures += 1;
  } catch (error) {
    failures += 1;
    console.error(`  ERROR: ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`\nCollector finished. sources=${selected.length}, failures=${failures}, dryRun=${dryRun}`);
if (failures) process.exitCode = 2;
