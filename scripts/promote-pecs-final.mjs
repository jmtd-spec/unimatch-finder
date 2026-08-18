import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }
);

const now = new Date().toISOString();

const institutionName = 'University of Pécs';
const programName =
  'Accelerated Pharmacy-Biotechnology Degree Pathway';

const sourceUrl =
  'https://international.pte.hu/study-programs/accelerated-pharmacy-biotechnology-degree-pathway';

console.log('\n========================================');
console.log(' FINAL PÉCS PROMOTION');
console.log('========================================');

// --------------------------------------------------
// 1. COUNTRY — HUNGARY
// --------------------------------------------------

let { data: country, error: countryReadError } =
  await supabase
    .from('countries')
    .select('*')
    .eq('iso_code', 'HU')
    .maybeSingle();

if (countryReadError) throw countryReadError;

if (!country) {
  const { data, error } = await supabase
    .from('countries')
    .insert({
      id: randomUUID(),
      name: 'Hungary',
      iso_code: 'HU',
      region: 'Europe',
      region_bloc: 'EU/EEA',
    })
    .select()
    .single();

  if (error) throw error;

  country = data;
  console.log('✅ Hungary created in countries');
} else {
  console.log('↪ Hungary already exists');
}

// --------------------------------------------------
// 2. INSTITUTION
// --------------------------------------------------

let { data: institution, error: institutionReadError } =
  await supabase
    .from('institutions')
    .select('*')
    .eq('name', institutionName)
    .maybeSingle();

if (institutionReadError) throw institutionReadError;

if (!institution) {
  const { data, error } = await supabase
    .from('institutions')
    .insert({
      name: institutionName,
      country_id: country.id,
      city: 'Pécs',
      source_url: 'https://international.pte.hu/',
      last_verified_at: now,
      is_verified: true,
    })
    .select()
    .single();

  if (error) throw error;

  institution = data;
  console.log('✅ University of Pécs created');
} else {
  console.log('↪ University of Pécs already exists');
}

// --------------------------------------------------
// 3. PROGRAM
// --------------------------------------------------

let { data: program, error: programReadError } =
  await supabase
    .from('programs')
    .select('*')
    .eq('institution_id', institution.id)
    .eq('name', programName)
    .maybeSingle();

if (programReadError) throw programReadError;

const programPayload = {
  institution_id: institution.id,
  name: programName,

  degree_level: 'undergraduate',
  field_of_study: 'Pharmacy / Biotechnology',
  language: 'English',

  duration_months: 72,

  // Years 1–5. Sixth-year tuition differs and remains
  // documented on the official source page.
  tuition_amount: 8400,
  tuition_currency: 'EUR',

  next_intake_date: '2027-09-01',

  application_url: sourceUrl,
  source_url: sourceUrl,

  last_verified_at: now,
  is_verified: true,
};

if (!program) {
  const { data, error } = await supabase
    .from('programs')
    .insert(programPayload)
    .select()
    .single();

  if (error) throw error;

  program = data;
  console.log('✅ Pécs programme created');
} else {
  const { data, error } = await supabase
    .from('programs')
    .update(programPayload)
    .eq('id', program.id)
    .select()
    .single();

  if (error) throw error;

  program = data;
  console.log('✅ Existing Pécs programme updated');
}

// --------------------------------------------------
// 4. ADMISSION REQUIREMENTS
// --------------------------------------------------

const requirementsPayload = {
  program_id: program.id,

  min_grade_canonical: null,

  required_tests: {
    entrance_exam: 'Oral entrance exam interview',
    online_possible: true,
  },

  language_cert_required: {
    language: 'English',
    level: 'B2',
    certificate_required: false,
  },

  required_documents: [
    'Valid passport copy',
    'Europass CV in English',
    'High school diploma',
    'High school transcript of grades',
  ],

  source_url: sourceUrl,
  last_verified_at: now,
  confidence_score: 0.95,
  is_verified: true,
};

const {
  data: existingRequirement,
  error: requirementReadError,
} = await supabase
  .from('admission_requirements')
  .select('id')
  .eq('program_id', program.id)
  .maybeSingle();

if (requirementReadError) throw requirementReadError;

if (existingRequirement) {
  const { error } = await supabase
    .from('admission_requirements')
    .update(requirementsPayload)
    .eq('id', existingRequirement.id);

  if (error) throw error;

  console.log('✅ Admission requirements updated');
} else {
  const { error } = await supabase
    .from('admission_requirements')
    .insert(requirementsPayload);

  if (error) throw error;

  console.log('✅ Admission requirements created');
}

// --------------------------------------------------
// 5. FINAL VERIFICATION
// --------------------------------------------------

const { data: verification, error: verificationError } =
  await supabase
    .from('programs')
    .select(`
      id,
      name,
      degree_level,
      field_of_study,
      language,
      duration_months,
      tuition_amount,
      tuition_currency,
      next_intake_date,
      source_url,
      institutions (
        name,
        city,
        countries (
          name,
          iso_code
        )
      )
    `)
    .eq('id', program.id)
    .single();

if (verificationError) throw verificationError;

console.log('\n========================================');
console.log(' PRODUCTION VERIFICATION');
console.log('========================================');
console.log(JSON.stringify(verification, null, 2));

console.log('\n✅ PÉCS PROMOTION COMPLETE');
