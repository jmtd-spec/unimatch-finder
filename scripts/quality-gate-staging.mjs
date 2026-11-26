import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecret = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !supabaseSecret) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SECRET_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseSecret, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

function status(value, evidence, { rejectPatterns = [] } = {}) {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    evidence === null ||
    evidence === undefined ||
    evidence === ''
  ) {
    return 'missing';
  }

  const text = String(evidence);

  if (rejectPatterns.some((pattern) => pattern.test(text))) {
    return 'needs_review';
  }

  return 'verified_candidate';
}

function tuitionStatus(row) {
  if (
    !row.tuition_amount_min ||
    !row.tuition_amount_max ||
    !row.tuition_currency ||
    !row.tuition_evidence
  ) {
    return 'missing';
  }

  if (
    row.tuition_evidence === 'AMBIGUOUS_REQUIRES_REVIEW' ||
    row.tuition_evidence === 'AMBIGUOUS_MULTIPLE_CURRENCIES'
  ) {
    return 'needs_review';
  }

  if (
    row.tuition_amount_min !== row.tuition_amount_max &&
    !/(?:-|–|—|to)/i.test(row.tuition_evidence)
  ) {
    return 'needs_review';
  }

  return 'verified_candidate';
}

function languageStatus(row) {
  if (!row.language_cert_required) return 'missing';

  const text = row.language_cert_required;

  if (
    /\bIELTS\b|\bTOEFL\b|\bB2\b|\bCEFR\b|English proficiency|Adequate English language skills|English language certificate/i.test(text)
  ) {
    return 'verified_candidate';
  }

  return 'needs_review';
}

function deadlineStatus(row) {
  if (!row.application_deadline) return 'missing';

  const text = row.application_deadline;

  if (
    /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/i.test(text) ||
    /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}\b/i.test(text)
  ) {
    return 'verified_candidate';
  }

  return 'needs_review';
}

function intakeStatus(row) {
  if (!row.next_intake) return 'missing';

  if (
    /\bJanuary|February|March|April|May|June|July|August|September|October|November|December\b/i.test(
      row.next_intake
    )
  ) {
    return 'verified_candidate';
  }

  return 'needs_review';
}

function documentsStatus(row) {
  if (!row.required_documents) return 'missing';

  const docs = row.required_documents
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

  return docs.length >= 2 ? 'verified_candidate' : 'needs_review';
}

function admissionStatus(row) {
  if (!row.min_grade_note) return 'missing';

  const text = row.min_grade_note;

  const noisyFeePatterns = [
    /application fee/i,
    /registration fee/i,
    /entrance exam fee/i,
    /payment instruction/i,
    /\bEUR\b.*fee/i,
    /\bUSD\b.*fee/i,
  ];

  if (noisyFeePatterns.some((pattern) => pattern.test(text))) {
    return 'needs_review';
  }

  if (
    /admission requirements|eligibility criteria|entrance exam|minimum score|minimum grade|secondary school|bachelor|master/i.test(
      text
    )
  ) {
    return 'verified_candidate';
  }

  return 'needs_review';
}

const { data, error } = await supabase
  .from('scraped_data_staging')
  .select(`
    id,
    university_name,
    source_url,
    source_type,
    program_hint,
    status,
    extracted_payload,
    tuition_details,
    tuition_url,
    admissions_url,
    reviewed,
    fetched_at
  `)
  .eq('reviewed', false)
  .order('fetched_at', { ascending: true });

if (error) {
  console.error('❌ Could not read staging data:', error.message);
  process.exit(1);
}

// Import normalizer by executing it as data source is awkward,
// so recreate only the already-tested normalization logic here
// from extracted payload.

function parseRawMoney(raw) {
  const text = String(raw || '').trim();

  let currency = null;
  if (/€|\bEUR\b/i.test(text)) currency = 'EUR';
  else if (/£|\bGBP\b/i.test(text)) currency = 'GBP';
  else if (/\$|\bUSD\b/i.test(text)) currency = 'USD';

  const match = text.match(/[\d][\d,.]*/);
  if (!match || !currency) return null;

  let value = match[0];

  if (value.includes(',') && value.includes('.')) {
    value = value.replace(/,/g, '');
  } else if (value.includes(',')) {
    const parts = value.split(',');
    if (parts.at(-1)?.length === 3) {
      value = value.replace(/,/g, '');
    } else {
      value = value.replace(',', '.');
    }
  }

  const amount = Number(value);

  if (!Number.isFinite(amount) || amount <= 0) return null;

  return { amount, currency };
}

function academicYearStart(value) {
  const match = String(value || '').match(/^(\d{4})\//);
  return match ? Number(match[1]) : null;
}

function normalizeTuition(payload = {}, programHint = null) {
  const evidence = Array.isArray(payload.money_evidence)
    ? payload.money_evidence
    : [];

  const now = new Date();
  const currentAcademicYearStart =
    now.getUTCMonth() >= 6
      ? now.getUTCFullYear()
      : now.getUTCFullYear() - 1;

  const candidates = evidence
    .filter((item) => {
      if (item?.fee_type_candidate === 'tuition_candidate') return true;

      if (
        programHint &&
        item?.fee_type_candidate === 'unknown' &&
        item?.effective_from_candidate &&
        /\b(?:students?\s+)?(?:registering|registered|enrolling|enrolled)\s+(?:from|since)\b/i.test(
          item.line || item.context || ''
        )
      ) {
        return true;
      }

      return false;
    })
    .map((item) => {
      const money = parseRawMoney(item.raw);
      if (!money) return null;

      return {
        ...money,
        effectiveFrom: academicYearStart(item.effective_from_candidate),
        line: item.line || '',
        context: item.context || '',
      };
    })
    .filter(Boolean);

  if (!candidates.length) {
    return {
      tuition_amount_min: null,
      tuition_amount_max: null,
      tuition_currency: null,
      tuition_evidence: null,
    };
  }

  const currencies = [...new Set(candidates.map((x) => x.currency))];

  if (currencies.length !== 1) {
    return {
      tuition_amount_min: null,
      tuition_amount_max: null,
      tuition_currency: null,
      tuition_evidence: 'AMBIGUOUS_MULTIPLE_CURRENCIES',
    };
  }

  const effective = candidates
    .filter(
      (x) =>
        x.effectiveFrom &&
        x.effectiveFrom <= currentAcademicYearStart
    )
    .sort((a, b) => b.effectiveFrom - a.effectiveFrom);

  if (effective.length) {
    const newest = effective[0].effectiveFrom;
    const current = effective.filter((x) => x.effectiveFrom === newest);
    const amounts = [...new Set(current.map((x) => x.amount))];

    if (amounts.length === 1) {
      return {
        tuition_amount_min: String(amounts[0]),
        tuition_amount_max: String(amounts[0]),
        tuition_currency: currencies[0],
        tuition_evidence: current[0].line || current[0].context,
      };
    }
  }

  const amounts = [...new Set(candidates.map((x) => x.amount))];

  if (programHint && amounts.length === 1) {
    return {
      tuition_amount_min: String(amounts[0]),
      tuition_amount_max: String(amounts[0]),
      tuition_currency: currencies[0],
      tuition_evidence: candidates[0].line || candidates[0].context,
    };
  }

  return {
    tuition_amount_min: null,
    tuition_amount_max: null,
    tuition_currency: null,
    tuition_evidence: 'AMBIGUOUS_REQUIRES_REVIEW',
  };
}

function normalizeDocuments(payload = {}) {
  const evidence = Array.isArray(payload.document_evidence)
    ? payload.document_evidence
    : [];

  const docs = evidence.length
    ? [...new Set(evidence.map((x) => x.document).filter(Boolean))]
    : [...new Set(payload.document_candidates || [])];

  return docs.length ? docs.join(', ') : null;
}

function normalizeLanguage(payload = {}) {
  const evidence = Array.isArray(payload.language_evidence)
    ? payload.language_evidence
    : [];

  const values = evidence.length
    ? [...new Set(evidence.map((x) => x.raw).filter(Boolean))]
    : [...new Set(payload.language_candidates || [])];

  if (values.length) {
    return values.join(' | ');
  }

  const context = String(payload.language_context || '');

  if (/adequate english language skills/i.test(context)) {
    return 'Adequate English language skills required';
  }

  if (/certificate.*english language|english language.*certificate/i.test(context)) {
    return 'English language certificate required';
  }

  return null;
}

function normalizeDeadline(payload = {}) {
  const evidence = Array.isArray(payload.date_evidence)
    ? payload.date_evidence.filter(
        (x) => x.date_type_candidate === 'application_deadline'
      )
    : [];

  if (!evidence.length) return null;

  const finalApplication = evidence.find((x) =>
    /deadline for final application|final application/i.test(
      `${x.line || ''} ${x.context || ''}`
    )
  );

  if (finalApplication?.raw) {
    return finalApplication.raw;
  }

  const values = [...new Set(evidence.map((x) => x.raw).filter(Boolean))];

  return values.length === 1 ? values[0] : null;
}

function normalizeIntake(payload = {}) {
  const evidence = Array.isArray(payload.intake_evidence)
    ? payload.intake_evidence
    : [];

  const text = evidence
    .map((x) => `${x.line || ''} ${x.context || ''}`)
    .join(' ');

  const months = [
    ...text.matchAll(
      /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/gi
    ),
  ].map((m) => m[1][0].toUpperCase() + m[1].slice(1).toLowerCase());

  const unique = [...new Set(months)];

  return unique.length === 1 ? unique[0] : null;
}

function normalizeAdmission(payload = {}) {
  const evidence = Array.isArray(payload.admission_evidence)
    ? payload.admission_evidence
    : [];

  if (!evidence.length) return null;

  const useful = evidence
    .map((x) => x.line || x.context)
    .filter(Boolean)
    .filter((text) =>
      !/application fee|registration fee|payment instruction|\b55 EURO\b|\bRSD\b/i.test(text)
    );

  if (!useful.length) return null;

  return [...new Set(useful)]
    .slice(0, 3)
    .join(' | ');
}

// First keep only the newest fetch for each source URL.
const latestBySource = new Map();

for (const row of data) {
  const key = row.source_url;
  const existing = latestBySource.get(key);

  if (
    !existing ||
    new Date(row.fetched_at).getTime() >
      new Date(existing.fetched_at).getTime()
  ) {
    latestBySource.set(key, row);
  }
}

// Then consolidate multiple official sources belonging to the same
// institution + programme into one evidence bundle.
const grouped = new Map();

for (const row of latestBySource.values()) {
  const key = `${row.university_name}::${row.program_hint || '__GENERAL__'}`;

  if (!grouped.has(key)) {
    grouped.set(key, {
      ...row,
      source_urls: [],
      payloads: [],
    });
  }

  const group = grouped.get(key);

  group.source_urls.push(row.source_url);
  group.payloads.push(row.extracted_payload || {});

  if (
    new Date(row.fetched_at).getTime() >
    new Date(group.fetched_at).getTime()
  ) {
    group.fetched_at = row.fetched_at;
  }
}

function mergePayloads(payloads) {
  const merged = {};

  const arrayFields = [
    'money_evidence',
    'tuition_candidates',
    'date_candidates',
    'date_evidence',
    'language_candidates',
    'language_evidence',
    'document_candidates',
    'document_evidence',
    'admission_evidence',
    'intake_evidence',
  ];

  for (const field of arrayFields) {
    merged[field] = [];

    for (const payload of payloads) {
      if (Array.isArray(payload?.[field])) {
        merged[field].push(...payload[field]);
      }
    }
  }

  // Remove duplicate scalar candidate values.
  for (const field of [
    'tuition_candidates',
    'date_candidates',
    'language_candidates',
    'document_candidates',
  ]) {
    merged[field] = [...new Set(merged[field])];
  }

  merged.tuition_context = payloads
    .map(p => p?.tuition_context)
    .filter(Boolean)
    .join('\n---\n');

  merged.deadline_context = payloads
    .map(p => p?.deadline_context)
    .filter(Boolean)
    .join('\n---\n');

  merged.admission_context = payloads
    .map(p => p?.admission_context)
    .filter(Boolean)
    .join('\n---\n');

  merged.language_context = payloads
    .map(p => p?.language_context)
    .filter(Boolean)
    .join('\n---\n');

  return merged;
}

const rows = [...grouped.values()].map(row => ({
  ...row,
  source_url: row.source_urls.join(' | '),
  extracted_payload: mergePayloads(row.payloads),
}));

console.log(`\nQUALITY GATE — latest sources only: ${rows.length}\n`);

for (const row of rows) {
  const payload = row.extracted_payload || {};
  const tuition = normalizeTuition(payload, row.program_hint);
  const requiredDocuments = normalizeDocuments(payload);
  const language = normalizeLanguage(payload);
  const deadline = normalizeDeadline(payload);
  const intake = normalizeIntake(payload);
  const admission = normalizeAdmission(payload);

  const result = {
    university_name: row.university_name,
    program_hint: row.program_hint,
    source_url: row.source_url,
    tuition_details:
      row.tuition_details ||
      payload.tuition_details ||
      payload.tuition_context ||
      null,
    official_links: {
      tuition_url: row.tuition_url || payload.tuition_url || null,
      admissions_url: row.admissions_url || payload.admissions_url || null,
    },

    tuition: {
      value:
        tuition.tuition_amount_min &&
        tuition.tuition_amount_min === tuition.tuition_amount_max
          ? `${tuition.tuition_amount_min} ${tuition.tuition_currency}`
          : null,
      evidence: tuition.tuition_evidence,
      status: tuitionStatus(tuition),
    },

    language: {
      value: language,
      status: languageStatus({
        language_cert_required: language,
      }),
    },

    deadline: {
      value: deadline,
      status: deadlineStatus({
        application_deadline: deadline,
      }),
    },

    intake: {
      value: intake,
      status: intakeStatus({
        next_intake: intake,
      }),
    },

    documents: {
      value: requiredDocuments,
      status: documentsStatus({
        required_documents: requiredDocuments,
      }),
    },

    admission: {
      value: admission,
      status: admissionStatus({
        min_grade_note: admission,
      }),
    },
  };

  const statuses = [
    result.tuition.status,
    result.language.status,
    result.deadline.status,
    result.intake.status,
    result.documents.status,
    result.admission.status,
  ];

  const verifiedCount = statuses.filter(
    (x) => x === 'verified_candidate'
  ).length;

  const reviewCount = statuses.filter(
    (x) => x === 'needs_review'
  ).length;

  result.overall_status =
    reviewCount > 0
      ? 'needs_review'
      : verifiedCount >= 3
      ? 'candidate_ready_for_promotion_review'
      : 'insufficient_verified_data';

  console.log('----------------------------------------');
  console.log(JSON.stringify(result, null, 2));
}

console.log('\n✅ QUALITY GATE COMPLETE');
console.log('No Supabase rows were changed.');
console.log('Nothing was promoted to production.');
