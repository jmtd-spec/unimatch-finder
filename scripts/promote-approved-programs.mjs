import { createClient } from '@supabase/supabase-js';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const execute = process.argv.includes('--execute');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecret = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !supabaseSecret) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SECRET_KEY');
  process.exit(1);
}

const supabase = createClient(
  supabaseUrl,
  supabaseSecret,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }
);

const approvals = JSON.parse(
  await readFile(
    resolve('scripts/data/promotion-approvals.json'),
    'utf8'
  )
);

function parseMoney(raw) {
  const text = String(raw || '');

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
    const pieces = value.split(',');

    if (pieces.at(-1)?.length === 3) {
      value = value.replace(/,/g, '');
    } else {
      value = value.replace(',', '.');
    }
  }

  const amount = Number(value);

  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  return { amount, currency };
}

function selectExactTuition(payload = {}, programHint = null) {
  const evidence = Array.isArray(payload.money_evidence)
    ? payload.money_evidence
    : [];

  const candidates = evidence
    .filter((item) => {
      if (item?.fee_type_candidate === 'tuition_candidate') {
        return true;
      }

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
      const money = parseMoney(item.raw);

      return money
        ? {
            ...money,
            raw: item.raw,
            line: item.line || '',
            context: item.context || '',
            effectiveFrom:
              Number(
                String(
                  item.effective_from_candidate || ''
                ).slice(0, 4)
              ) || null,
          }
        : null;
    })
    .filter(Boolean);

  if (!candidates.length) return null;

  const currentYear = new Date().getUTCFullYear();

  const effective = candidates
    .filter(
      (item) =>
        item.effectiveFrom &&
        item.effectiveFrom <= currentYear
    )
    .sort(
      (a, b) =>
        (b.effectiveFrom || 0) -
        (a.effectiveFrom || 0)
    );

  if (effective.length) {
    const latestYear = effective[0].effectiveFrom;

    const latest = effective.filter(
      (item) => item.effectiveFrom === latestYear
    );

    const amounts = [
      ...new Set(latest.map((item) => item.amount)),
    ];

    const currencies = [
      ...new Set(latest.map((item) => item.currency)),
    ];

    if (
      amounts.length === 1 &&
      currencies.length === 1
    ) {
      return {
        amount: amounts[0],
        currency: currencies[0],
        evidence:
          latest[0].line ||
          latest[0].context,
      };
    }
  }

  const amounts = [
    ...new Set(candidates.map((item) => item.amount)),
  ];

  const currencies = [
    ...new Set(candidates.map((item) => item.currency)),
  ];

  if (
    programHint &&
    amounts.length === 1 &&
    currencies.length === 1
  ) {
    return {
      amount: amounts[0],
      currency: currencies[0],
      evidence:
        candidates[0].line ||
        candidates[0].context,
    };
  }

  return null;
}

function detectDegreeLevel(programHint = '') {
  if (/\bBSc\b|\bBachelor\b/i.test(programHint)) {
    return 'bachelor';
  }

  if (/\bMSc\b|\bMaster\b|\bMA\b/i.test(programHint)) {
    return 'master';
  }

  if (/\bPhD\b|\bDoctoral\b/i.test(programHint)) {
    return 'phd';
  }

  return null;
}

function detectField(programHint = '') {
  return programHint
    .replace(/,\s*(BSc|MSc|MA|BA|PhD).*$/i, '')
    .replace(/\s*\(in English\)\s*/i, '')
    .trim();
}

const { data: staging, error: stagingError } =
  await supabase
    .from('scraped_data_staging')
    .select(`
      id,
      university_name,
      institution_hint,
      program_hint,
      source_url,
      source_type,
      extracted_payload,
      fetched_at,
      reviewed
    `)
    .order('fetched_at', { ascending: false });

if (stagingError) {
  console.error(
    '❌ Could not read staging:',
    stagingError.message
  );
  process.exit(1);
}

const plans = [];

for (const approval of approvals) {
  if (!approval.approved) {
    plans.push({
      institution: approval.institution,
      program: approval.program_hint,
      action: 'BLOCKED',
      reason: approval.reason || 'Not approved',
    });

    continue;
  }

  const rows = staging.filter(
    (row) =>
      row.university_name === approval.institution &&
      row.program_hint === approval.program_hint
  );

  if (!rows.length) {
    plans.push({
      institution: approval.institution,
      program: approval.program_hint,
      action: 'BLOCKED',
      reason: 'No staging evidence found',
    });

    continue;
  }

  const latest = rows[0];

  const tuition = selectExactTuition(
    latest.extracted_payload || {},
    latest.program_hint
  );

  const sourceUrl = latest.source_url;

  if (!sourceUrl) {
    plans.push({
      institution: approval.institution,
      program: approval.program_hint,
      action: 'BLOCKED',
      reason: 'Missing official source URL',
    });

    continue;
  }

  plans.push({
    institution: approval.institution,
    program: approval.program_hint,
    action: 'READY',
    field_of_study:
      approval.field_of_study ||
      detectField(approval.program_hint),

    degree_level:
      approval.degree_level ||
      detectDegreeLevel(approval.program_hint),
    tuition_amount: tuition?.amount ?? null,
    tuition_currency: tuition?.currency ?? null,
    tuition_evidence:
      tuition?.evidence ?? null,

    tuition_display:
      tuition
        ? `${tuition.amount} ${tuition.currency}`
        : 'Check university website',

    source_url: sourceUrl,
    last_verified_at:
      latest.fetched_at ||
      new Date().toISOString(),
  });
}

console.log('\n================================');
console.log(' PROMOTION PLAN');
console.log('================================\n');

for (const plan of plans) {
  console.log(JSON.stringify(plan, null, 2));
  console.log('');
}

if (!execute) {
  console.log(
    '✅ DRY RUN COMPLETE — NOTHING WRITTEN TO PRODUCTION'
  );
  console.log(
    'Use --execute only after reviewing this plan.'
  );
  process.exit(0);
}

console.log(
  '⚠️ EXECUTE MODE — promoting explicitly approved records only.'
);

for (const plan of plans) {
  if (plan.action !== 'READY') continue;

  const { data: institution, error: institutionError } =
    await supabase
      .from('institutions')
      .select('id,name')
      .eq('name', plan.institution)
      .maybeSingle();

  if (institutionError) {
    throw institutionError;
  }

  if (!institution) {
    console.error(
      `❌ Institution not found in production: ${plan.institution}`
    );
    continue;
  }

  const existingProgramQuery = await supabase
    .from('programs')
    .select('id')
    .eq('institution_id', institution.id)
    .eq('name', plan.program)
    .maybeSingle();

  if (existingProgramQuery.error) {
    throw existingProgramQuery.error;
  }

  const programPayload = {
    institution_id: institution.id,
    name: plan.program,
    field_of_study:
      plan.field_of_study || null,
    degree_level:
      plan.degree_level || null,

    tuition_amount:
      plan.tuition_amount ?? null,
    tuition_currency:
      plan.tuition_currency ?? null,

    source_url: plan.source_url,
    last_verified_at:
      plan.last_verified_at,
    is_verified: true,
  };

  let result;

  if (existingProgramQuery.data?.id) {
    result = await supabase
      .from('programs')
      .update(programPayload)
      .eq('id', existingProgramQuery.data.id)
      .select()
      .single();
  } else {
    result = await supabase
      .from('programs')
      .insert(programPayload)
      .select()
      .single();
  }

  if (result.error) {
    console.error(
      `❌ Promotion failed for ${plan.program}:`,
      result.error.message
    );
    continue;
  }

  console.log(
    `✅ Promoted: ${plan.institution} — ${plan.program}`
  );
}

console.log('\n✅ EXECUTION COMPLETE');
