/**
 * UniMatch V5.35
 * FRANCE — ONISEP API/DOWNLOAD PANEL INSPECTION
 *
 * PURPOSE
 * -------
 * Inspect the HTML returned by Onisep's API/download panels and
 * extract exact URLs, code snippets and machine-readable resources.
 *
 * NO catalogue collection.
 * NO recursive crawl.
 * FR remains collection-locked.
 */

import fs from 'node:fs';

const DATASET_ID = '605344579a7d7';

const BASE =
  'https://opendata.onisep.fr';

const OUTPUT =
  'scripts/data/v5-compliance/v535-fr-onisep-panel-inspection.json';

const PANELS = {
  api:
    `${BASE}/include/ajax/ajax.paragraphe.render.php?TPL_CODE=TPL_LOD_DATA&PAR_TPL_IDENTIFIANT=${DATASET_ID}&pluginCode=api&tab=api&idtf=2&cms_mode=ON_`,

  download:
    `${BASE}/include/ajax/ajax.paragraphe.render.php?TPL_CODE=TPL_LOD_DATA&PAR_TPL_IDENTIFIANT=${DATASET_ID}&pluginCode=download&tab=download&idtf=2&cms_mode=ON_`,
};

const USER_AGENT =
  'UniMatch-V5-Compliance-Verification/1.0';

function decodeHtml(value = '') {
  return String(value)
    .replace(/&amp;/g, '&')
    .replace(/&#38;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function stripTags(value = '') {
  return decodeHtml(
    String(value)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function unique(values) {
  return [...new Set(
    values
      .map(v => String(v ?? '').trim())
      .filter(Boolean)
  )];
}

function absoluteUrl(value, base) {
  try {
    return new URL(
      decodeHtml(value),
      base
    ).href;
  } catch {
    return null;
  }
}

function extractUrls(html, base) {
  const urls = [];

  const attrRegex =
    /(?:href|src|action|data-url|data-href)\s*=\s*["']([^"']+)["']/gi;

  let match;

  while ((match = attrRegex.exec(html))) {
    const url =
      absoluteUrl(match[1], base);

    if (url) {
      urls.push(url);
    }
  }

  /*
   * Also extract literal HTTP URLs appearing inside
   * code/pre/textarea/JS strings.
   */
  const decoded =
    decodeHtml(html);

  const literalRegex =
    /https?:\/\/[^\s"'<>\\]+/gi;

  while (
    (match = literalRegex.exec(decoded))
  ) {
    urls.push(
      match[0]
        .replace(/[),.;]+$/, '')
    );
  }

  return unique(urls);
}

function scoreUrl(url) {
  const value =
    decodeURIComponent(url)
      .toLowerCase();

  let score = 0;
  const reasons = [];

  function add(points, reason) {
    score += points;
    reasons.push(reason);
  }

  if (value.includes(DATASET_ID)) {
    add(150, 'dataset-id');
  }

  if (
    value.includes('api.opendata.onisep.fr')
  ) {
    add(250, 'Onisep API host');
  }

  if (
    /\/api\//.test(value)
  ) {
    add(150, 'API path');
  }

  if (
    /\.(csv|json|xml|xlsx?|zip)(?:$|[?#])/i
      .test(value)
  ) {
    add(200, 'machine-readable extension');
  }

  if (
    /csv|json|xml|download|export|format|dataset|data/.test(value)
  ) {
    add(80, 'data/export signal');
  }

  if (
    /favicon|manifest|css|javascript|\.js(?:$|\?)/.test(value)
  ) {
    score -= 500;
    reasons.push('asset/noise');
  }

  if (
    /facebook|twitter|linkedin|youtube|instagram/.test(value)
  ) {
    score -= 500;
    reasons.push('social/noise');
  }

  return {
    url,
    score,
    reasons,
  };
}

function extractInterestingText(html) {
  const decoded =
    decodeHtml(html);

  const blocks = [];

  const blockRegex =
    /<(?:pre|code|textarea)[^>]*>([\s\S]*?)<\/(?:pre|code|textarea)>/gi;

  let match;

  while (
    (match = blockRegex.exec(decoded))
  ) {
    const text =
      stripTags(match[1]);

    if (text) {
      blocks.push(text);
    }
  }

  /*
   * Keep text lines containing API/export vocabulary.
   */
  const text =
    stripTags(decoded);

  const fragments =
    text
      .split(
        /(?<=[.!?])\s+|\s{2,}/
      )
      .filter(part =>
        /api|csv|json|xml|export|télécharg|telecharg|download|format|requête|requete|curl|http/i
          .test(part)
      )
      .slice(0, 50);

  return unique([
    ...blocks,
    ...fragments,
  ]);
}

async function fetchText(url) {
  const response =
    await fetch(url, {
      redirect: 'follow',

      headers: {
        'user-agent': USER_AGENT,
        accept:
          'text/html,application/json,text/plain,*/*;q=0.5',
      },
    });

  const text =
    await response.text();

  return {
    status:
      response.status,

    final_url:
      response.url,

    content_type:
      response.headers.get(
        'content-type'
      ) ?? '',

    text:
      text.slice(0, 2_000_000),
  };
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.35 FR ONISEP PANEL INSPECTION'
);
console.log(
  '======================================'
);

const results = [];

for (
  const [name, url] of
  Object.entries(PANELS)
) {
  console.log('');
  console.log(
    `=== ${name.toUpperCase()} PANEL ===`
  );

  const response =
    await fetchText(url);

  console.log(
    `HTTP:         ${response.status}`
  );
  console.log(
    `Content-Type: ${response.content_type}`
  );
  console.log(
    `Bytes/chars:  ${response.text.length}`
  );

  const urls =
    extractUrls(
      response.text,
      response.final_url
    )
      .map(scoreUrl)
      .filter(row =>
        row.score > 0
      )
      .sort(
        (a, b) =>
          b.score - a.score
      );

  const interestingText =
    extractInterestingText(
      response.text
    );

  console.log('');
  console.log(
    `Candidate URLs: ${urls.length}`
  );

  for (
    const row of
    urls.slice(0, 30)
  ) {
    console.log(
      `[${String(row.score).padStart(3)}] ${row.url}`
    );
  }

  console.log('');
  console.log(
    'Interesting panel text:'
  );

  if (!interestingText.length) {
    console.log(
      '  NONE'
    );
  }

  for (
    const text of
    interestingText.slice(0, 30)
  ) {
    console.log(
      `  • ${text.slice(0, 1000)}`
    );
  }

  results.push({
    panel: name,
    panel_url: url,
    http_status:
      response.status,
    content_type:
      response.content_type,
    candidate_urls:
      urls,
    interesting_text:
      interestingText,
  });
}

const allCandidates =
  results
    .flatMap(
      row =>
        row.candidate_urls
    );

const exactCandidates =
  allCandidates
    .filter(row =>
      row.score >= 200
    )
    .filter(row =>
      !/favicon|manifest/i
        .test(row.url)
    );

const report = {
  version: 'V5.35',

  generated_at:
    new Date().toISOString(),

  country_code: 'FR',
  country: 'France',

  dataset_id:
    DATASET_ID,

  human_approved:
    true,

  collection_enabled:
    false,

  panels:
    results,

  exact_candidates:
    exactCandidates,

  status:
    exactCandidates.length
      ? 'EXACT_ENDPOINT_CANDIDATES_FOUND'
      : 'EXACT_ENDPOINT_STILL_REQUIRED',
};

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    report,
    null,
    2
  )
);

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.35 RESULT'
);
console.log(
  '======================================'
);

console.log(
  `Exact candidates: ${exactCandidates.length}`
);

for (
  const row of
  exactCandidates
) {
  console.log('');
  console.log(
    `Candidate: ${row.url}`
  );
  console.log(
    `Score:     ${row.score}`
  );
  console.log(
    `Reasons:   ${row.reasons.join(', ')}`
  );
}

console.log('');
console.log(
  `Status: ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 FR COLLECTION LOCKED'
);
console.log(
  '🔒 NO PROGRAMME COLLECTION'
);
console.log(
  '🔒 NO RECURSIVE CRAWL'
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
