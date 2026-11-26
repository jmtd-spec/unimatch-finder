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

function parseMoney(candidate) {
  if (!candidate) return null;

  const text = String(candidate).trim();

  let currency = null;
  if (/€|\bEUR\b/i.test(text)) currency = 'EUR';
  else if (/£|\bGBP\b/i.test(text)) currency = 'GBP';
  else if (/\$|\bUSD\b/i.test(text)) currency = 'USD';

  const match = text.match(/[\d][\d,.]*/);
  if (!match) return null;

  let valueText = match[0];

  if (valueText.includes(',') && valueText.includes('.')) {
    valueText = valueText.replace(/,/g, '');
  } else if (valueText.includes(',')) {
    const pieces = valueText.split(',');
    if (pieces.at(-1)?.length === 3) {
      valueText = valueText.replace(/,/g, '');
    } else {
      valueText = valueText.replace(',', '.');
    }
  }

  const amount = Number(valueText);
  if (!Number.isFinite(amount) || amount < 0) return null;

  return { amount, currency };
}

function normalizeTuition(payload = {}, options = {}) {
  const { programHint = null } = options;

  const evidence = Array.isArray(payload.money_evidence)
    ? payload.money_evidence
    : [];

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

    return {
      amount,
      currency,
    };
  }

  function academicYearStart(value) {
    const match = String(value || '').match(/^(\d{4})\//);
    return match ? Number(match[1]) : null;
  }

  const now = new Date();

  // Jul-Dec 2026 => academic year 2026/27
  // Jan-Jun 2027 => still academic year 2026/27
  const currentAcademicYearStart =
    now.getUTCMonth() >= 6
      ? now.getUTCFullYear()
      : now.getUTCFullYear() - 1;

  const tuitionCandidates = evidence
    .filter((item) => {
      if (item?.fee_type_candidate === 'tuition_candidate') {
        return true;
      }

      // Some official programme pages list tuition by cohort on lines such as:
      // "7,000 EUR for students registering from 2023/2024 academic year"
      // without repeating the heading "Tuition fee".
      //
      // Accept this only on a programme-specific source and only when:
      // - an effective academic year was extracted
      // - the wording explicitly refers to students registering/enrolling
      // - it has not already been classified as another fee type.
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
        effectiveFrom:
          academicYearStart(item.effective_from_candidate),
        academicYears: item.academic_years || [],
        line: item.line || '',
        context: item.context || '',
        raw: item.raw,
      };
    })
    .filter(Boolean);

  if (!tuitionCandidates.length) {
    return {
      tuition_amount_min: null,
      tuition_amount_max: null,
      tuition_currency: null,
      tuition_evidence: null,
    };
  }

  // Never mix currencies.
  const currencies = [
    ...new Set(tuitionCandidates.map((item) => item.currency)),
  ];

  if (currencies.length !== 1) {
    return {
      tuition_amount_min: null,
      tuition_amount_max: null,
      tuition_currency: null,
      tuition_evidence: 'AMBIGUOUS_MULTIPLE_CURRENCIES',
    };
  }

  // Priority 1:
  // explicit "from YYYY/YYYY" rules still applicable today.
  const effectiveCandidates = tuitionCandidates
    .filter(
      (item) =>
        item.effectiveFrom &&
        item.effectiveFrom <= currentAcademicYearStart
    )
    .sort((a, b) => b.effectiveFrom - a.effectiveFrom);

  if (effectiveCandidates.length) {
    const newestYear = effectiveCandidates[0].effectiveFrom;

    const newest = effectiveCandidates.filter(
      (item) => item.effectiveFrom === newestYear
    );

    const uniqueAmounts = [
      ...new Set(newest.map((item) => item.amount)),
    ];

    if (uniqueAmounts.length === 1) {
      const amount = uniqueAmounts[0];

      return {
        tuition_amount_min: String(amount),
        tuition_amount_max: String(amount),
        tuition_currency: currencies[0],
        tuition_evidence: newest[0].line || newest[0].context,
      };
    }
  }

  // Priority 2:
  // a programme-specific official page with ONE exact tuition amount.
  const uniqueAmounts = [
    ...new Set(tuitionCandidates.map((item) => item.amount)),
  ];

  if (programHint && uniqueAmounts.length === 1) {
    const amount = uniqueAmounts[0];

    return {
      tuition_amount_min: String(amount),
      tuition_amount_max: String(amount),
      tuition_currency: currencies[0],
      tuition_evidence:
        tuitionCandidates[0].line ||
        tuitionCandidates[0].context,
    };
  }

  // Priority 3:
  // explicit tuition range on one line.
  for (const item of tuitionCandidates) {
    const range = item.line.match(
      /([\d][\d,.]*)\s*(?:-|–|—|to)\s*([\d][\d,.]*)\s*(EUR|USD|GBP)\b/i
    );

    if (range && programHint) {
      const first = parseRawMoney(`${range[1]} ${range[3]}`);
      const second = parseRawMoney(`${range[2]} ${range[3]}`);

      if (
        first &&
        second &&
        first.currency === second.currency
      ) {
        return {
          tuition_amount_min: String(
            Math.min(first.amount, second.amount)
          ),
          tuition_amount_max: String(
            Math.max(first.amount, second.amount)
          ),
          tuition_currency: first.currency,
          tuition_evidence: item.line,
        };
      }
    }
  }

  // Anything ambiguous stays OUT of production matching.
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
    ? [...new Set(evidence.map((item) => item.document).filter(Boolean))]
    : [...new Set(payload.document_candidates || [])];

  return docs.length ? docs.join(', ') : null;
}

function normalizeLanguage(payload = {}) {
  const evidence = Array.isArray(payload.language_evidence)
    ? payload.language_evidence
    : [];

  const values = evidence.length
    ? [...new Set(evidence.map((item) => item.raw).filter(Boolean))]
    : [...new Set(payload.language_candidates || [])];

  return values.length ? values.join(' | ') : null;
}

function normalizeDeadline(payload = {}) {
  const evidence = Array.isArray(payload.date_evidence)
    ? payload.date_evidence.filter(
        (item) => item.date_type_candidate === 'application_deadline'
      )
    : [];

  const values = [...new Set(evidence.map((item) => item.raw).filter(Boolean))];

  // Fail closed: only normalize when one exact deadline is unambiguous.
  return values.length === 1 ? values[0] : null;
}

function normalizeIntake(payload = {}) {
  const evidence = Array.isArray(payload.intake_evidence)
    ? payload.intake_evidence
    : [];

  const combined = evidence
    .map((item) => `${item.line || ''} ${item.context || ''}`)
    .join(' ');

  const months = [
    ...combined.matchAll(
      /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/gi
    ),
  ].map((m) => m[1][0].toUpperCase() + m[1].slice(1).toLowerCase());

  const unique = [...new Set(months)];

  return unique.length === 1 ? unique[0] : null;
}

function normalizeAdmissionEvidence(payload = {}) {
  const evidence = Array.isArray(payload.admission_evidence)
    ? payload.admission_evidence
    : [];

  if (!evidence.length) return null;

  // Keep evidence for later structured admission parsing.
  // Do NOT invent a grade or score yet.
  return evidence
    .map((item) => item.line || item.context)
    .filter(Boolean)
    .slice(0, 3)
    .join(' | ') || null;
}

function buildCandidate(row) {
  const payload = row.extracted_payload || {};
  const tuition = normalizeTuition(payload, {
    programHint: row.program_hint,
  });

  return {
    id: row.id,
    university_name: row.university_name,
    source_type: row.source_type,
    program_hint: row.program_hint,
    source_url: row.source_url,

    ...tuition,
    tuition_details:
      row.tuition_details ||
      payload.tuition_details ||
      payload.tuition_context ||
      null,
    tuition_url:
      row.tuition_url ||
      payload.tuition_url ||
      null,
    admissions_url:
      row.admissions_url ||
      payload.admissions_url ||
      null,

    required_documents: normalizeDocuments(payload),
    language_cert_required: normalizeLanguage(payload),

    application_deadline: normalizeDeadline(payload),
    next_intake: normalizeIntake(payload),

    // Admission evidence is retained, but grades are not invented.
    min_grade_note: normalizeAdmissionEvidence(payload),

    review_status: 'normalized_candidate_only',
    reviewed: false,
  };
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
  .in('status', ['fetched_unreviewed', 'changed_unreviewed', 'unchanged'])
  .order('fetched_at', { ascending: true });

if (error) {
  console.error('❌ Could not read staging data:', error.message);
  process.exit(1);
}

console.log(`\nFound ${data.length} unreviewed staging records.\n`);

for (const row of data) {
  const candidate = buildCandidate(row);

  console.log('----------------------------------------');
  console.log(candidate.university_name);
  console.log(candidate.program_hint || '(general source)');
  console.log(candidate.source_url);
  console.log('');
  console.log(JSON.stringify(candidate, null, 2));
}

console.log('\n✅ NORMALIZATION PREVIEW COMPLETE');
console.log('No database rows were changed.');
console.log('No production data was promoted.');
