/**
 * UniMatch V5.40
 * FRANCE — ONISEP LARGE DOWNLOAD FLOW INSPECTION
 *
 * FACTS ALREADY VERIFIED
 * ----------------------
 * Dataset: 605344579a7d7
 * Records: 28580
 *
 * Onisep's download handler first returns the record count.
 * For > 10000 rows, the portal switches to an email-based
 * download workflow.
 *
 * PURPOSE
 * -------
 * Inspect that workflow precisely:
 *
 * - form action
 * - form method
 * - input names
 * - hidden values
 * - JS downloadDataviz() implementation
 * - AJAX endpoints
 *
 * IMPORTANT
 * ---------
 * - NO email submitted
 * - NO download requested
 * - NO catalogue collection
 * - NO API retry
 * - NO bypass
 */

import fs from 'node:fs';

const DATASET_ID =
  '605344579a7d7';

const PANEL =
  `https://opendata.onisep.fr/include/ajax/ajax.paragraphe.render.php?TPL_CODE=TPL_LOD_DATA&PAR_TPL_IDENTIFIANT=${DATASET_ID}&pluginCode=download&tab=download&idtf=2&cms_mode=ON_`;

const OUTPUT =
  'scripts/data/v5-compliance/v540-fr-download-flow.json';

const USER_AGENT =
  'UniMatch-Onisep-download-flow-inspection/1.0';

function decodeHtml(value = '') {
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
  return decodeHtml(
    String(value)
      .replace(
        /<script[\s\S]*?<\/script>/gi,
        ' '
      )
      .replace(
        /<style[\s\S]*?<\/style>/gi,
        ' '
      )
      .replace(
        /<[^>]+>/g,
        ' '
      )
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function absoluteUrl(
  value,
  base
) {
  try {
    return new URL(
      decodeHtml(value),
      base
    ).href;
  } catch {
    return null;
  }
}

function extractFunctions(source) {
  const names = [
    'launchDownload',
    'downloadDataviz',
  ];

  const output = {};

  for (const name of names) {
    const start =
      source.search(
        new RegExp(
          `function\\s+${name}\\s*\\(`
        )
      );

    if (start < 0) {
      output[name] = null;
      continue;
    }

    const brace =
      source.indexOf(
        '{',
        start
      );

    if (brace < 0) {
      output[name] = null;
      continue;
    }

    let depth = 0;
    let end = -1;

    let quote = null;
    let escaped = false;

    for (
      let i = brace;
      i < source.length;
      i++
    ) {
      const ch =
        source[i];

      if (quote) {
        if (escaped) {
          escaped = false;
          continue;
        }

        if (ch === '\\') {
          escaped = true;
          continue;
        }

        if (ch === quote) {
          quote = null;
        }

        continue;
      }

      if (
        ch === "'" ||
        ch === '"' ||
        ch === '`'
      ) {
        quote = ch;
        continue;
      }

      if (ch === '{') {
        depth++;
      }

      if (ch === '}') {
        depth--;

        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }

    output[name] =
      end > start
        ? source
            .slice(
              start,
              end
            )
            .trim()
        : null;
  }

  return output;
}

function extractForms(
  html,
  base
) {
  const forms = [];

  const regex =
    /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;

  let match;

  while (
    (match = regex.exec(html))
  ) {
    const attrs =
      match[1];

    const body =
      match[2];

    const getAttr = name => {
      const attr =
        attrs.match(
          new RegExp(
            `${name}\\s*=\\s*["']([^"']*)["']`,
            'i'
          )
        );

      return attr?.[1] ??
        null;
    };

    const inputs = [];

    const inputRegex =
      /<(input|select|textarea)\b([^>]*)>/gi;

    let inputMatch;

    while (
      (inputMatch =
        inputRegex.exec(body))
    ) {
      const tag =
        inputMatch[1]
          .toLowerCase();

      const inputAttrs =
        inputMatch[2];

      const attr =
        name => {
          const result =
            inputAttrs.match(
              new RegExp(
                `${name}\\s*=\\s*["']([^"']*)["']`,
                'i'
              )
            );

          return result?.[1] ??
            null;
        };

      inputs.push({
        tag,

        type:
          attr('type'),

        name:
          attr('name'),

        id:
          attr('id'),

        value:
          attr('value'),

        required:
          /\brequired\b/i
            .test(
              inputAttrs
            ),
      });
    }

    forms.push({
      action:
        absoluteUrl(
          getAttr('action') ?? '',
          base
        ),

      raw_action:
        getAttr('action'),

      method:
        (
          getAttr('method') ??
          'GET'
        ).toUpperCase(),

      id:
        getAttr('id'),

      class:
        getAttr('class'),

      inputs,

      text:
        stripTags(body)
          .slice(
            0,
            3000
          ),
    });
  }

  return forms;
}

function extractAjaxSignals(
  source,
  base
) {
  const results = [];

  const patterns = [
    /\$\.get\s*\(\s*["']([^"']+)["']/gi,
    /\$\.post\s*\(\s*["']([^"']+)["']/gi,
    /\$\.ajax\s*\(\s*\{[\s\S]{0,1500}?url\s*:\s*["']([^"']+)["']/gi,
    /url\s*:\s*["']([^"']+\.php[^"']*)["']/gi,
  ];

  for (
    const pattern
    of patterns
  ) {
    let match;

    while (
      (match =
        pattern.exec(source))
    ) {
      const url =
        absoluteUrl(
          match[1],
          base
        );

      if (!url) continue;

      results.push(
        url
      );
    }
  }

  return [
    ...new Set(results),
  ];
}

function extractEmailSignals(
  source
) {
  const lines =
    decodeHtml(source)
      .split(/\r?\n/)
      .map(
        line =>
          line.trim()
      )
      .filter(Boolean);

  return lines
    .filter(line =>
      /email|mail|downloadDataviz|launchDownload|10000|telecharg|télécharg/i
        .test(line)
    )
    .slice(
      0,
      100
    );
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.40 FR DOWNLOAD FLOW INSPECTION'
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

const response =
  await fetch(
    PANEL,
    {
      redirect:
        'follow',

      headers: {
        'User-Agent':
          USER_AGENT,

        Accept:
          'text/html,*/*;q=0.5',
      },
    }
  );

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

const decoded =
  decodeHtml(html);

const functions =
  extractFunctions(
    decoded
  );

const forms =
  extractForms(
    decoded,
    response.url
  );

const ajaxEndpoints =
  extractAjaxSignals(
    decoded,
    response.url
  );

const emailSignals =
  extractEmailSignals(
    decoded
  );

console.log('');
console.log(
  '=== FUNCTIONS ==='
);

for (
  const [name, body]
  of Object.entries(
    functions
  )
) {
  console.log('');
  console.log(
    `--- ${name} ---`
  );

  if (!body) {
    console.log(
      'NOT FOUND'
    );

    continue;
  }

  console.log(
    body.slice(
      0,
      12000
    )
  );
}

console.log('');
console.log(
  '=== FORMS ==='
);

console.log(
  `Forms found: ${forms.length}`
);

forms.forEach(
  (
    form,
    index
  ) => {
    console.log('');
    console.log(
      `#${index + 1}`
    );

    console.log(
      `Method: ${form.method}`
    );

    console.log(
      `Action: ${
        form.action ??
        '(none)'
      }`
    );

    console.log(
      `ID: ${
        form.id ??
        '(none)'
      }`
    );

    console.log(
      `Text: ${
        form.text
      }`
    );

    console.log(
      'Inputs:'
    );

    for (
      const input
      of form.inputs
    ) {
      console.log(
        `  ${input.tag} | type=${input.type ?? '?'} | name=${input.name ?? '?'} | id=${input.id ?? '?'} | value=${input.value ?? ''} | required=${input.required}`
      );
    }
  }
);

console.log('');
console.log(
  '=== AJAX ENDPOINTS ==='
);

if (
  !ajaxEndpoints.length
) {
  console.log(
    'NONE'
  );
}

for (
  const url
  of ajaxEndpoints
) {
  console.log(
    url
  );
}

console.log('');
console.log(
  '=== EMAIL / DOWNLOAD SIGNALS ==='
);

for (
  const line
  of emailSignals
) {
  console.log(
    line.slice(
      0,
      3000
    )
  );
}

/*
 * Important:
 * do not infer permission to submit the form.
 */
const report = {
  version:
    'V5.40',

  generated_at:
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

  panel:
    PANEL,

  http_status:
    response.status,

  functions,

  forms,

  ajax_endpoints:
    ajaxEndpoints,

  email_download_signals:
    emailSignals,

  finding:
    'DATASET_OVER_DIRECT_DOWNLOAD_THRESHOLD',

  threshold_observed:
    10000,

  download_workflow:
    'EMAIL_FLOW_OBSERVED',

  /*
   * HARD SAFETY LOCKS
   */
  email_submission_performed:
    false,

  download_requested:
    false,

  programme_collection_performed:
    false,

  api_bulk_requests_paused:
    true,

  collection_enabled:
    false,

  next_status:
    'EMAIL_DOWNLOAD_WORKFLOW_REVIEW_REQUIRED',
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
  ' V5.40 RESULT'
);
console.log(
  '======================================'
);

console.log(
  'Records:              28580'
);

console.log(
  'Observed threshold:   10000'
);

console.log(
  'Workflow:             EMAIL DOWNLOAD'
);

console.log(
  `Forms found:          ${forms.length}`
);

console.log(
  `AJAX endpoints:       ${ajaxEndpoints.length}`
);

console.log(
  'Email submitted:      false'
);

console.log(
  'Download requested:   false'
);

console.log(
  'Collection enabled:   false'
);

console.log(
  'Next: EMAIL_DOWNLOAD_WORKFLOW_REVIEW_REQUIRED'
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 NO EMAIL SUBMITTED'
);

console.log(
  '🔒 NO DOWNLOAD REQUESTED'
);

console.log(
  '🔒 NO API RETRY'
);

console.log(
  '🔒 NO BYPASS'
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
