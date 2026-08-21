import fs from 'node:fs';

const PIPELINE_REPORT =
  'scripts/data/v5-bulk/country-run-report.json';

const OUTPUT =
  'scripts/data/v5-discovery/v520-bulk-source-candidates.json';

const report = JSON.parse(
  fs.readFileSync(
    PIPELINE_REPORT,
    'utf8'
  )
);

/*
 * IMPORTANT
 * =========
 *
 * These are DISCOVERY CANDIDATES only.
 *
 * Nothing below means:
 *   - legally approved
 *   - human approved
 *   - collection approved
 *   - endpoint verified
 *
 * The next compliance stage must verify:
 *   licence
 *   terms
 *   commercial reuse
 *   automation permission
 *   exact resource/API endpoint
 *
 * No collection happens in this script.
 */

const CANDIDATES = {
  AT: {
    source_name:
      'BMFWF / data.gv.at Studiengänge',

    organization:
      'Federal Ministry / Austrian Open Data',

    candidate_url:
      'https://www.data.gv.at/datasets/ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1',

    source_scope:
      'National study programme dataset',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_OPEN_DATA',

    notes:
      'Official Austrian open-data dataset describing degree programmes.',
  },

  BG: {
    source_name:
      'Bulgarian Ministry of Education — Higher Education Data',

    organization:
      'Ministry of Education and Science',

    candidate_url:
      'https://www.mon.bg/',

    source_scope:
      'Higher education institutions / specialties / admissions',

    expected_coverage:
      'REVIEW_REQUIRED',

    source_type_candidate:
      'OFFICIAL_GOVERNMENT',

    notes:
      'Official ministry identified. Exact comprehensive programme dataset still requires endpoint discovery.',
  },

  HR: {
    source_name:
      'Croatia National Higher Education Application System',

    organization:
      'Ministry of Science, Education and Youth / Central Applications Office',

    candidate_url:
      'https://gov.hr/en/electronic-application-to-study-programmes/1088',

    source_scope:
      'National study programmes and admissions',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_GOVERNMENT_PORTAL',

    notes:
      'National electronic study-programme application system. Exact machine-readable endpoint still requires discovery.',
  },

  CZ: {
    source_name:
      'Register of Higher Education Institutions and Study Programmes',

    organization:
      'Ministry of Education, Youth and Sports',

    candidate_url:
      'https://portal.gov.cz/sluzby-vs/nahlizeni-do-registru-vysokych-skol-a-uskutecnovanych-studijnich-programu-S47199',

    source_scope:
      'National university and study programme register',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_REGISTER',

    notes:
      'Government portal confirms public register of institutions and programmes.',
  },

  DK: {
    source_name:
      'Study in Denmark / Danish Higher Education',

    organization:
      'Danish Agency for Higher Education and Science',

    candidate_url:
      'https://studyindenmark.dk/',

    source_scope:
      'Higher education programmes',

    expected_coverage:
      'MEDIUM_HIGH',

    source_type_candidate:
      'OFFICIAL_PORTAL',

    notes:
      'Official gateway for international higher education. Need machine-readable catalogue/API discovery.',
  },

  EE: {
    source_name:
      'Estonian Education Information System / Study in Estonia',

    organization:
      'Ministry of Education and Research / Education and Youth Board',

    candidate_url:
      'https://www.studyinestonia.ee/',

    source_scope:
      'Higher education programmes',

    expected_coverage:
      'REVIEW_REQUIRED',

    source_type_candidate:
      'OFFICIAL_PORTAL',

    notes:
      'Official national higher-education guide. Comprehensive EHIS programme endpoint still needs verification.',
  },

  FI: {
    source_name:
      'Studyinfo / Opintopolku',

    organization:
      'Finnish National Agency for Education',

    candidate_url:
      'https://opintopolku.fi/konfo/en/',

    source_scope:
      'National degrees and study options',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_NATIONAL_DATABASE',

    notes:
      'Institutions maintain their programme information in the official Studyinfo service.',
  },

  GR: {
    source_name:
      'Study in Greece National Program Finder',

    organization:
      'Greek Ministry of Education / Study in Greece',

    candidate_url:
      'https://studies.minedu.gov.gr/',

    source_scope:
      'Bachelor and Master programmes',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_NATIONAL_DATABASE',

    notes:
      'Official national programme finder for Greek universities.',
  },

  IS: {
    source_name:
      'Iceland Higher Education Official Catalogue Candidate',

    organization:
      'Government of Iceland',

    candidate_url:
      'https://www.government.is/topics/education/',

    source_scope:
      'Higher education institutions and programmes',

    expected_coverage:
      'DISCOVERY_REQUIRED',

    source_type_candidate:
      'OFFICIAL_GOVERNMENT',

    notes:
      'Government source family identified; exact national programme database still requires discovery.',
  },

  LV: {
    source_name:
      'VIIS Education Programme Register',

    organization:
      'Ministry of Education and Science',

    candidate_url:
      'https://www.viis.gov.lv/en/registri/izglitibas_programmas',

    source_scope:
      'Education programme register including higher education',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_REGISTER',

    notes:
      'Public VIIS programme register supports higher-education programme searches.',
  },

  LI: {
    source_name:
      'Liechtenstein Higher Education Register Candidate',

    organization:
      'Office of Education — Liechtenstein National Administration',

    candidate_url:
      'https://www.llv.li/en/national-administration/office-of-education/educational-areas/education-schools/higher-education',

    source_scope:
      'Recognised higher education institutions',

    expected_coverage:
      'LOW_MEDIUM',

    source_type_candidate:
      'OFFICIAL_GOVERNMENT',

    notes:
      'Official source identifies recognised institutions; programme-level catalogue may require institution-level official sources.',
  },

  LT: {
    source_name:
      'Register of Studies, Training Programmes and Qualifications',

    organization:
      'Ministry of Education, Science and Sports',

    candidate_url:
      'https://duomenys.stat.gov.lt/en/studiju-mokymo-programu-ir-kvalifikaciju-registras-valdytojas-lietuvos-respublikos-svietimo-mokslo-ir-sporto-ministerija/',

    source_scope:
      'National study programmes and qualifications',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_OPEN_DATA_REGISTER',

    notes:
      'Official register exposes programme-related tables and identifiers.',
  },

  LU: {
    source_name:
      'MengStudien / Luxembourg Higher Education',

    organization:
      'Luxembourg Government / Ministry of Research and Higher Education',

    candidate_url:
      'https://mengstudien.public.lu/',

    source_scope:
      'National higher education opportunities',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_PORTAL',

    notes:
      'Luxembourg government directs students to MengStudien for available programmes and admissions information.',
  },

  MT: {
    source_name:
      'Malta Qualifications Database',

    organization:
      'Malta Further and Higher Education Authority',

    candidate_url:
      'https://mfhea.mt/the-malta-qualifications-database/',

    source_scope:
      'Accredited programmes and licensed providers',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_REGISTER',

    notes:
      'Official publicly accessible national register of accredited programmes and providers.',
  },

  NO: {
    source_name:
      'DBH — Database for Statistics on Higher Education',

    organization:
      'Norwegian Directorate for Higher Education and Skills',

    candidate_url:
      'https://dbh.hkdir.no/',

    source_scope:
      'National tertiary education database',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_OPEN_DATA_API',

    notes:
      'Government open-data catalogue describes DBH as an open API covering tertiary education.',
  },

  RO: {
    source_name:
      'Study in Romania National Programme Finder',

    organization:
      'Romanian Government / Ministry of Education',

    candidate_url:
      'https://studyinromania.gov.ro/choose-program',

    source_scope:
      'National higher education programme search',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_NATIONAL_PORTAL',

    notes:
      'Government-backed national programme finder. Ministry also publishes annual official bachelor/master nomenclatures.',
  },

  SK: {
    source_name:
      'Slovak Higher Education Study Programme Dataset',

    organization:
      'Ministry of Education, Research, Development and Youth',

    candidate_url:
      'https://www.minedu.sk/46121-sk/vysoke-skoly/',

    source_scope:
      'Opening study programmes at higher education institutions',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_DATASET',

    notes:
      'Ministry page explicitly lists a dataset of study programmes opening at higher education institutions.',
  },

  SI: {
    source_name:
      'Slovenia Higher Education Enrolment Programme Register',

    organization:
      'Government of Slovenia',

    candidate_url:
      'https://www.gov.si/zbirke/javne-objave/razpis-za-vpis-v-dodiplomske-in-enovite-magistrske-studijske-programe-v-studijskem-letu-2025-2026/razpisi-za-vpis-v-visokosolske-studijske-programe-v-studijskem-letu-20252026/',

    source_scope:
      'Current higher education programmes by institution and level',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_REGISTER',

    notes:
      'Government search lists higher education institutions, programme levels and study programmes.',
  },

  SE: {
    source_name:
      'UHR / Antagning Higher Education Catalogue',

    organization:
      'Swedish Council for Higher Education',

    candidate_url:
      'https://www.uhr.se/studier-och-antagning/',

    source_scope:
      'University and higher education programmes',

    expected_coverage:
      'HIGH',

    source_type_candidate:
      'OFFICIAL_NATIONAL_PORTAL',

    notes:
      'UHR is responsible for national admissions and study information. Exact bulk/API endpoint requires discovery.',
  },
};


/*
 * ---------------------------------------------------------
 * ONLY countries currently in SOURCE_DISCOVERY_REQUIRED
 * ---------------------------------------------------------
 */

const discoveryCountries =
  (report.results ?? [])
    .filter(
      row =>
        row.status ===
        'SOURCE_DISCOVERY_REQUIRED'
    );

const output = [];

for (const country of discoveryCountries) {
  const candidate =
    CANDIDATES[country.countryCode];

  if (!candidate) {
    output.push({
      country_code:
        country.countryCode,

      country:
        country.country,

      discovery_status:
        'NO_CANDIDATE_YET',

      candidates:
        [],
    });

    continue;
  }

  output.push({
    country_code:
      country.countryCode,

    country:
      country.country,

    discovery_status:
      'CANDIDATE_IDENTIFIED',

    candidates: [
      {
        ...candidate,

        /*
         * CRITICAL COMPLIANCE DEFAULTS
         */
        endpoint_verified:
          false,

        licence_checked:
          false,

        terms_checked:
          false,

        robots_checked:
          false,

        commercial_reuse:
          'UNKNOWN',

        automated_access:
          'UNKNOWN',

        compliance_status:
          'REVIEW_REQUIRED',

        human_approved:
          false,

        collection_enabled:
          false,

        discovered_at:
          new Date().toISOString(),
      },
    ],
  });
}


fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      version:
        'V5.20',

      generated_at:
        new Date().toISOString(),

      policy: {
        discovery_only:
          true,

        network_collection:
          false,

        automatic_approval:
          false,

        human_approval_required:
          true,

        compliance_review_required:
          true,
      },

      countries:
        output,
    },
    null,
    2
  ) + '\n'
);


console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.20 BULK SOURCE DISCOVERY'
);
console.log(
  '======================================'
);

console.log(
  `Countries requiring discovery: ${discoveryCountries.length}`
);

console.log(
  `Candidates identified: ${
    output.filter(
      row =>
        row.discovery_status ===
        'CANDIDATE_IDENTIFIED'
    ).length
  }`
);

console.log(
  `Still missing candidate: ${
    output.filter(
      row =>
        row.discovery_status ===
        'NO_CANDIDATE_YET'
    ).length
  }`
);

console.log('');
console.log(
  '=== DISCOVERY RESULTS ==='
);

for (const row of output) {
  const candidate =
    row.candidates[0];

  console.log('');

  console.log(
    `${row.country_code} | ${row.country}`
  );

  console.log(
    `  status: ${row.discovery_status}`
  );

  if (candidate) {
    console.log(
      `  source: ${candidate.source_name}`
    );

    console.log(
      `  type:   ${candidate.source_type_candidate}`
    );

    console.log(
      `  scope:  ${candidate.source_scope}`
    );

    console.log(
      `  url:    ${candidate.candidate_url}`
    );

    console.log(
      `  compliance: ${candidate.compliance_status}`
    );

    console.log(
      `  approved:   ${candidate.human_approved}`
    );
  }
}

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 Discovery registry only'
);
console.log(
  '🔒 NO programme collection'
);
console.log(
  '🔒 NO automatic approval'
);
console.log(
  '🔒 NO source marked compliant'
);
console.log(
  '🔒 PL/IT untouched'
);
console.log(
  '🔒 Supabase untouched'
);
console.log(
  '🔒 App.tsx untouched'
);
console.log(
  '🔒 Matching untouched'
);
