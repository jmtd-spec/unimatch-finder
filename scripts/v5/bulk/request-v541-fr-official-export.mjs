/**
 * UniMatch V5.41
 * FRANCE — OFFICIAL ONISEP EMAIL EXPORT REQUEST
 *
 * Official workflow discovered in V5.40:
 * - dataset has 28,580 rows
 * - Onisep switches to email export above 10,000 rows
 * - TELMAIL is submitted through the official download link
 *
 * SAFETY
 * ------
 * Nothing is submitted unless BOTH are present:
 *
 *   UNIMATCH_FR_EXPORT_EMAIL
 *   UNIMATCH_REQUEST_FR_EXPORT=YES
 *
 * This script:
 * - does NOT bypass Onisep's threshold
 * - does NOT retry the paginated API
 * - requests the official JSON export only
 * - does NOT touch Supabase/App.tsx/Matching
 */

import fs from 'node:fs';

const FLOW =
  'scripts/data/v5-compliance/v540-fr-download-flow.json';

const DISCOVERY =
  'scripts/data/v5-compliance/v538-fr-official-download-discovery.json';

const OUTPUT =
  'scripts/data/v5-compliance/v541-fr-export-request.json';

const DATASET_ID =
  '605344579a7d7';

const email =
  String(
    process.env.UNIMATCH_FR_EXPORT_EMAIL ?? ''
  ).trim();

const approved =
  process.env.UNIMATCH_REQUEST_FR_EXPORT === 'YES';

const flow =
  JSON.parse(
    fs.readFileSync(
      FLOW,
      'utf8'
    )
  );

const discovery =
  JSON.parse(
    fs.readFileSync(
      DISCOVERY,
      'utf8'
    )
  );

if (
  flow.dataset_id !== DATASET_ID ||
  flow.download_workflow !== 'EMAIL_FLOW_OBSERVED'
) {
  throw new Error(
    'V5.40 official email workflow not verified'
  );
}

const candidates =
  discovery.direct_format_candidates ?? [];

/*
 * Use the actual Onisep download handler, not the HTML panel.
 */
const jsonCandidate =
  candidates.find(
    row =>
      row.format === 'JSON' &&
      row.url.includes(
        'ajax.tpl_lodDataDownload.php'
      )
  );

if (!jsonCandidate) {
  throw new Error(
    'Official JSON download handler not found'
  );
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.41 FR OFFICIAL EXPORT REQUEST'
);
console.log(
  '======================================'
);

console.log(
  `Dataset: ${DATASET_ID}`
);

console.log(
  'Records: 28580'
);

console.log(
  'Format:  JSON'
);

console.log(
  `Handler: ${jsonCandidate.url}`
);

console.log('');
console.log(
  'Official workflow: EMAIL EXPORT'
);

if (
  !email ||
  !approved
) {
  console.log('');
  console.log(
    '======================================'
  );
  console.log(
    ' EXPLICIT ACTION REQUIRED'
  );
  console.log(
    '======================================'
  );

  console.log('');
  console.log(
    'No export request has been submitted.'
  );

  console.log('');
  console.log(
    'Run with:'
  );

  console.log('');
  console.log(
    "UNIMATCH_FR_EXPORT_EMAIL='YOUR_EMAIL' \\"
  );

  console.log(
    'UNIMATCH_REQUEST_FR_EXPORT=YES \\'
  );

  console.log(
    'node scripts/v5/bulk/request-v541-fr-official-export.mjs'
  );

  console.log('');
  console.log(
    '🔒 No email transmitted'
  );

  console.log(
    '🔒 No export requested'
  );

  console.log(
    '🔒 No API retry'
  );

  process.exitCode = 0;
} else {

  /*
   * Basic email sanity check.
   * We deliberately do not log the full address.
   */
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/
      .test(email)
  ) {
    throw new Error(
      'Invalid export email address'
    );
  }

  const requestUrl =
    new URL(
      jsonCandidate.url
    );

  requestUrl.searchParams.set(
    'email',
    email
  );

  console.log('');
  console.log(
    'Explicit request: YES'
  );

  console.log(
    `Email: ${email.replace(
      /^(.{2}).*(@.*)$/,
      '$1***$2'
    )}`
  );

  console.log('');
  console.log(
    'Submitting ONE official Onisep export request...'
  );

  const response =
    await fetch(
      requestUrl.href,
      {
        redirect:
          'follow',

        headers: {
          'User-Agent':
            'UniMatch-Onisep-official-export/1.0',

          Accept:
            'application/json,text/plain,*/*;q=0.5',
        },
      }
    );

  const body =
    await response.text();

  console.log('');
  console.log(
    `HTTP: ${response.status}`
  );

  console.log(
    `Content-Type: ${
      response.headers.get(
        'content-type'
      ) ?? '?'
    }`
  );

  console.log(
    `Response: ${body.slice(0, 2000)}`
  );

  if (!response.ok) {
    throw new Error(
      `Onisep export request failed: HTTP ${response.status}`
    );
  }

  const report = {
    version:
      'V5.41',

    requested_at:
      new Date()
        .toISOString(),

    countryCode:
      'FR',

    country:
      'France',

    dataset_id:
      DATASET_ID,

    records:
      28580,

    format:
      'JSON',

    workflow:
      'OFFICIAL_EMAIL_EXPORT',

    handler:
      jsonCandidate.url,

    /*
     * Never persist the user's complete email in the audit.
     */
    email_supplied:
      true,

    email_redacted:
      email.replace(
        /^(.{2}).*(@.*)$/,
        '$1***$2'
      ),

    http_status:
      response.status,

    response_content_type:
      response.headers.get(
        'content-type'
      ) ?? '',

    response_preview:
      body.slice(
        0,
        2000
      ),

    export_requested:
      true,

    catalogue_downloaded:
      false,

    next_status:
      'WAITING_FOR_ONISEP_EXPORT_EMAIL',
  };

  fs.writeFileSync(
    OUTPUT,
    JSON.stringify(
      report,
      null,
      2
    ) + '\n'
  );

  console.log('');
  console.log(
    '======================================'
  );
  console.log(
    ' V5.41 RESULT'
  );
  console.log(
    '======================================'
  );

  console.log(
    '✅ Official Onisep export requested'
  );

  console.log(
    '⏳ Waiting for Onisep download email'
  );

  console.log(
    '🔒 No API bypass'
  );

  console.log(
    '🔒 Catalogue not downloaded yet'
  );

  console.log('');
  console.log(
    `Created: ${OUTPUT}`
  );
}

console.log('');
console.log(
  '=== FINAL SAFETY ==='
);

console.log(
  'PL: FROZEN'
);

console.log(
  'IT: FROZEN'
);

console.log(
  'NL: FROZEN'
);

console.log(
  'Supabase: NOT TOUCHED'
);

console.log(
  'App.tsx: NOT TOUCHED'
);

console.log(
  'Matching: NOT TOUCHED'
);
