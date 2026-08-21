/**
 * UniMatch V5.59
 * PORTUGAL — DGES FORM SCHEMA
 *
 * PURPOSE
 * -------
 * Inspect the GET search form and extract:
 * - field names
 * - labels
 * - select options
 * - checkbox/radio values
 *
 * NO programme collection.
 * NO recursive crawl.
 */

import fs from 'node:fs';

const URL =
  'https://www.dges.gov.pt/pt/pesquisa_cursos_instituicoes';

const OUTPUT =
  'scripts/data/v5-discovery/v559-portugal-form-schema.json';

function clean(value = '') {
  return String(value ?? '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const response =
  await fetch(URL, {
    redirect: 'follow',
    headers: {
      'User-Agent':
        'UniMatch-V5.59-DGES-form-schema/1.0',
      Accept:
        'text/html,*/*;q=0.5',
    },
  });

if (!response.ok) {
  throw new Error(
    `DGES HTTP ${response.status}`
  );
}

const html =
  await response.text();

/*
 * Find GET form containing filter_0.
 */
const formMatches =
  [...html.matchAll(
    /<form\b([^>]*)>([\s\S]*?)<\/form>/gi
  )];

const target =
  formMatches.find(
    match =>
      /filter_0/i.test(match[2] ?? '')
  );

if (!target) {
  throw new Error(
    'DGES search form not found'
  );
}

const body =
  target[2] ?? '';

const fields = [];

/*
 * SELECT fields
 */
for (
  const match of
  body.matchAll(
    /<select\b([^>]*)>([\s\S]*?)<\/select>/gi
  )
) {
  const attrs =
    match[1] ?? '';

  const selectBody =
    match[2] ?? '';

  const name =
    attrs.match(
      /\bname=["']([^"']+)["']/i
    )?.[1];

  if (!name) {
    continue;
  }

  const id =
    attrs.match(
      /\bid=["']([^"']+)["']/i
    )?.[1] ?? null;

  const options = [];

  for (
    const option of
    selectBody.matchAll(
      /<option\b([^>]*)>([\s\S]*?)<\/option>/gi
    )
  ) {
    const optionAttrs =
      option[1] ?? '';

    const value =
      optionAttrs.match(
        /\bvalue=["']([^"']*)["']/i
      )?.[1] ?? '';

    options.push({
      value,
      label:
        clean(option[2]),
      selected:
        /\bselected\b/i
          .test(optionAttrs),
    });
  }

  fields.push({
    tag: 'select',
    name,
    id,
    options,
  });
}

/*
 * INPUT fields
 */
for (
  const match of
  body.matchAll(
    /<input\b([^>]*)>/gi
  )
) {
  const attrs =
    match[1] ?? '';

  const name =
    attrs.match(
      /\bname=["']([^"']+)["']/i
    )?.[1];

  if (!name) {
    continue;
  }

  const type =
    attrs.match(
      /\btype=["']([^"']+)["']/i
    )?.[1] ?? 'text';

  const value =
    attrs.match(
      /\bvalue=["']([^"']*)["']/i
    )?.[1] ?? '';

  const id =
    attrs.match(
      /\bid=["']([^"']+)["']/i
    )?.[1] ?? null;

  fields.push({
    tag: 'input',
    type,
    name,
    id,
    value,
    checked:
      /\bchecked\b/i
        .test(attrs),
  });
}

/*
 * Labels
 */
const labels = {};

for (
  const match of
  body.matchAll(
    /<label\b([^>]*)>([\s\S]*?)<\/label>/gi
  )
) {
  const attrs =
    match[1] ?? '';

  const forId =
    attrs.match(
      /\bfor=["']([^"']+)["']/i
    )?.[1];

  if (forId) {
    labels[forId] =
      clean(match[2]);
  }
}

for (const field of fields) {
  field.label =
    field.id
      ? labels[field.id] ?? null
      : null;
}

const filters =
  fields.filter(
    row =>
      /^filter_/i.test(
        row.name
      )
  );

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.59 PORTUGAL FORM SCHEMA'
);
console.log(
  '======================================'
);

console.log(
  `Filter fields: ${filters.length}`
);

for (const field of filters) {
  console.log('');
  console.log(
    `${field.name}`
  );

  console.log(
    `  type: ${field.tag}${field.type ? `/${field.type}` : ''}`
  );

  console.log(
    `  label: ${field.label ?? '?'}`
  );

  if (
    Array.isArray(
      field.options
    )
  ) {
    console.log(
      `  options: ${field.options.length}`
    );

    for (
      const option
      of field.options.slice(
        0,
        30
      )
    ) {
      console.log(
        `    ${JSON.stringify(option.value)} | ${option.label}`
      );
    }
  } else {
    console.log(
      `  value: ${JSON.stringify(field.value)}`
    );
  }
}

const report = {
  version:
    'V5.59',

  generated_at:
    new Date().toISOString(),

  countryCode:
    'PT',

  country:
    'Portugal',

  source_url:
    URL,

  filters,

  labels,

  status:
    filters.length
      ? 'DGES_FILTER_SCHEMA_MAPPED'
      : 'DGES_FILTER_SCHEMA_UNRESOLVED',

  programme_collection:
    false,

  automatic_approval:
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
  ' V5.59 RESULT'
);
console.log(
  '======================================'
);

console.log(
  `Status: ${report.status}`
);

console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 FORM INSPECTION ONLY'
);
console.log(
  '🔒 NO PROGRAMME COLLECTION'
);
console.log(
  '🔒 NO AUTOMATIC APPROVAL'
);
console.log(
  '🔒 PL/IT/NL FROZEN'
);
console.log(
  '🔒 FR/SI/CH DEFERRED'
);
console.log(
  '🔒 DE BLOCKED'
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
