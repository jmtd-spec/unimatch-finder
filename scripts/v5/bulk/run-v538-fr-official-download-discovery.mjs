/**
 * UniMatch V5.38
 * FRANCE — ONISEP OFFICIAL DOWNLOAD DISCOVERY
 *
 * IMPORTANT FINDING
 * -----------------
 * V5.36 proved the exact API works with a small verification request.
 * Immediately afterwards repeated bulk requests returned HTTP 403.
 *
 * Therefore we DO NOT assume "page size" is the cause.
 * This may be rate limiting / WAF behaviour.
 *
 * Instead of hammering the API, discover the official downloadable
 * CSV/JSON/XML resources exposed by the already-approved Onisep dataset.
 *
 * THIS SCRIPT:
 * - fetches ONLY the official Onisep download panel
 * - performs NO bulk programme collection
 * - performs NO recursive crawl
 * - does NOT enable a new collection method automatically
 * - leaves FR locked
 */

import fs from 'node:fs';

const DATASET_ID =
  '605344579a7d7';

const PANEL =
  `https://opendata.onisep.fr/include/ajax/ajax.paragraphe.render.php?TPL_CODE=TPL_LOD_DATA&PAR_TPL_IDENTIFIANT=${DATASET_ID}&pluginCode=download&tab=download&idtf=2&cms_mode=ON_`;

const OUTPUT =
  'scripts/data/v5-compliance/v538-fr-official-download-discovery.json';

const USER_AGENT =
  'UniMatch-Onisep-compliance-discovery/1.0';

function decode(value = '') {
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&#38;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ');
}

function stripTags(value = '') {
  return decode(
    String(value)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function absolute(value, base) {
  try {
    return new URL(
      decode(value),
      base
    ).href;
  } catch {
    return null;
  }
}

function unique(values) {
  return [
    ...new Set(
      values.filter(Boolean)
    ),
  ];
}

function extractCandidates(
  html,
  base
) {
  const candidates = [];

  /*
   * href / src / action / data-* URLs
   */
  const attrRegex =
    /(?:href|src|action|data-url|data-href|data-download|data-file)\s*=\s*["']([^"']+)["']/gi;

  let match;

  while (
    (match =
      attrRegex.exec(html))
  ) {
    const url =
      absolute(
        match[1],
        base
      );

    if (url) {
      candidates.push(url);
    }
  }

  /*
   * Literal URLs inside JS / code.
   */
  const decoded =
    decode(html);

  const literalRegex =
    /https?:\/\/[^\s"'<>\\]+/gi;

  while (
    (match =
      literalRegex.exec(decoded))
  ) {
    candidates.push(
      match[0]
        .replace(
          /[),.;]+$/,
          ''
        )
    );
  }

  /*
   * Relative paths mentioning export/download.
   */
  const pathRegex =
    /["']([^"']*(?:download|export|telecharg|csv|json|xml|xlsx?|ods)[^"']*)["']/gi;

  while (
    (match =
      pathRegex.exec(decoded))
  ) {
    const url =
      absolute(
        match[1],
        base
      );

    if (url) {
      candidates.push(url);
    }
  }

  return unique(
    candidates
  );
}

function classify(url) {
  const text =
    decodeURIComponent(
      url
    ).toLowerCase();

  let format =
    'UNKNOWN';

  if (
    /\.csv(?:$|[?#])/i.test(text) ||
    /(?:format|type|extension)[=_-]?csv/i.test(text)
  ) {
    format = 'CSV';
  }

  else if (
    /\.json(?:$|[?#])/i.test(text) ||
    /(?:format|type|extension)[=_-]?json/i.test(text)
  ) {
    format = 'JSON';
  }

  else if (
    /\.xml(?:$|[?#])/i.test(text) ||
    /(?:format|type|extension)[=_-]?xml/i.test(text)
  ) {
    format = 'XML';
  }

  else if (
    /\.xlsx?(?:$|[?#])/i.test(text) ||
    /(?:format|type|extension)[=_-]?xlsx?/i.test(text)
  ) {
    format = 'EXCEL';
  }

  else if (
    /\.ods(?:$|[?#])/i.test(text)
  ) {
    format = 'ODS';
  }

  else if (
    /\.zip(?:$|[?#])/i.test(text)
  ) {
    format = 'ZIP';
  }

  let score = 0;
  const reasons = [];

  const add = (
    points,
    reason
  ) => {
    score += points;
    reasons.push(
      `+${points} ${reason}`
    );
  };

  if (
    text.includes(
      DATASET_ID
    )
  ) {
    add(
      150,
      'exact dataset id'
    );
  }

  if (
    /download|telecharg|télécharg|export/.test(
      text
    )
  ) {
    add(
      120,
      'download/export'
    );
  }

  if (
    format !== 'UNKNOWN'
  ) {
    add(
      150,
      format
    );
  }

  if (
    text.includes(
      'opendata.onisep.fr'
    )
  ) {
    add(
      30,
      'official Onisep host'
    );
  }

  if (
    /favicon|manifest|css|\.js(?:$|[?#])/.test(
      text
    )
  ) {
    score -= 500;
    reasons.push(
      '-500 asset/noise'
    );
  }

  if (
    /facebook|twitter|linkedin|youtube|instagram/.test(
      text
    )
  ) {
    score -= 500;
    reasons.push(
      '-500 social/noise'
    );
  }

  return {
    url,
    format,
    score,
    reasons,
  };
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.38 FR OFFICIAL DOWNLOAD DISCOVERY'
);
console.log(
  '======================================'
);

console.log(
  `Dataset: ${DATASET_ID}`
);

console.log(
  `Panel:   ${PANEL}`
);

let response;

try {
  response =
    await fetch(
      PANEL,
      {
        redirect:
          'follow',

        headers: {
          'User-Agent':
            USER_AGENT,

          Accept:
            'text/html,text/plain,*/*;q=0.5',
        },
      }
    );
} catch (error) {
  console.log('');
  console.log(
    '❌ DOWNLOAD PANEL REQUEST FAILED'
  );

  console.log(
    error?.message ??
    String(error)
  );

  process.exitCode = 0;
}

if (response) {
  const html =
    await response.text();

  console.log('');
  console.log(
    `HTTP:         ${response.status}`
  );

  console.log(
    `Content-Type: ${
      response.headers.get(
        'content-type'
      ) ?? '?'
    }`
  );

  console.log(
    `Characters:   ${html.length}`
  );

  const candidates =
    extractCandidates(
      html,
      response.url
    )
      .map(
        classify
      )
      .filter(
        row =>
          row.score > 0
      )
      .sort(
        (a, b) =>
          b.score -
          a.score
      );

  const direct =
    candidates.filter(
      row =>
        row.format !==
        'UNKNOWN'
    );

  console.log('');
  console.log(
    `Candidates:       ${candidates.length}`
  );

  console.log(
    `Format candidates:${direct.length}`
  );

  console.log('');
  console.log(
    '=== DIRECT FORMAT CANDIDATES ==='
  );

  if (!direct.length) {
    console.log(
      'NONE'
    );
  }

  for (
    const row of
    direct.slice(0, 30)
  ) {
    console.log('');
    console.log(
      `[${row.score}] ${row.format}`
    );

    console.log(
      row.url
    );

    console.log(
      `  ${row.reasons.join(' | ')}`
    );
  }

  console.log('');
  console.log(
    '=== ALL HIGH-SCORE CANDIDATES ==='
  );

  for (
    const row of
    candidates
      .filter(
        row =>
          row.score >= 150
      )
      .slice(0, 40)
  ) {
    console.log('');
    console.log(
      `[${row.score}] ${row.format}`
    );

    console.log(
      row.url
    );
  }

  console.log('');
  console.log(
    '=== PANEL TEXT ==='
  );

  const text =
    stripTags(html);

  /*
   * Show only relevant fragments.
   */
  const fragments =
    text
      .split(
        /(?<=[.!?:])\s+/
      )
      .filter(
        part =>
          /csv|json|xml|excel|openoffice|télécharg|telecharg|download|export/i
            .test(part)
      )
      .slice(0, 30);

  if (!fragments.length) {
    console.log(
      'No download text extracted'
    );
  }

  for (
    const part of fragments
  ) {
    console.log(
      `• ${part.slice(0, 1500)}`
    );
  }

  /*
   * Do NOT mark collection enabled.
   *
   * We only stage the official download candidate for
   * exact human review.
   */
  const preferred =
    direct.find(
      row =>
        row.format ===
        'JSON'
    ) ??
    direct.find(
      row =>
        row.format ===
        'CSV'
    ) ??
    direct[0] ??
    null;

  const report = {
    version:
      'V5.38',

    generated_at:
      new Date()
        .toISOString(),

    countryCode:
      'FR',

    country:
      'France',

    dataset_id:
      DATASET_ID,

    dataset_name:
      'Idéo-Actions de formation initiale-Univers enseignement supérieur',

    human_approved_api:
      true,

    api_status:
      'TEMPORARILY_BLOCKED_BY_HTTP_403_DURING_REPEATED_COLLECTION_REQUESTS',

    api_collection_enabled:
      false,

    download_panel:
      PANEL,

    download_panel_http:
      response.status,

    candidates,

    direct_format_candidates:
      direct,

    preferred_candidate:
      preferred,

    download_method_status:
      preferred
        ? 'OFFICIAL_DOWNLOAD_CANDIDATE_FOUND'
        : 'OFFICIAL_DOWNLOAD_ENDPOINT_STILL_REQUIRED',

    /*
     * HARD LOCK:
     * changing API -> DOWNLOAD requires exact resource review.
     */
    download_human_approved:
      false,

    download_collection_enabled:
      false,

    programme_collection_performed:
      false,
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
    ' V5.38 RESULT'
  );
  console.log(
    '======================================'
  );

  console.log(
    `Preferred format: ${
      preferred?.format ??
      'NONE'
    }`
  );

  console.log(
    `Preferred URL: ${
      preferred?.url ??
      'NOT FOUND'
    }`
  );

  console.log(
    `Download status: ${report.download_method_status}`
  );

  console.log(
    'Download approved: false'
  );

  console.log(
    'Collection enabled: false'
  );

  console.log('');
  console.log(
    `Created: ${OUTPUT}`
  );

  console.log('');
  console.log(
    '🔒 API BULK REQUESTS PAUSED'
  );

  console.log(
    '🔒 NO MORE PAGE-SIZE PROBING'
  );

  console.log(
    '🔒 DOWNLOAD NOT YET APPROVED'
  );

  console.log(
    '🔒 NO PROGRAMME COLLECTION'
  );

  console.log(
    '🔒 PL/IT/NL FROZEN'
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
}
