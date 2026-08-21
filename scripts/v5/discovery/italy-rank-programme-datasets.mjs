import fs from 'node:fs';

const INPUT =
  'scripts/data/v5-discovery/italy-ckan-programme-candidates.json';

const OUTPUT =
  'scripts/data/v5-discovery/italy-programme-dataset-shortlist.json';

const data = JSON.parse(
  fs.readFileSync(INPUT, 'utf8')
);

const datasets = data.datasets ?? [];

function clean(value = '') {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resourceText(resource) {
  return clean([
    resource.name,
    resource.description,
    resource.format,
    resource.url,
  ].join(' '));
}

function analyse(dataset) {
  const datasetText = clean([
    dataset.title,
    dataset.name,
    dataset.notes,
    ...(dataset.tags ?? []),
  ].join(' '));

  const resources =
    dataset.resources ?? [];

  const resourceBlob =
    resources
      .map(resourceText)
      .join(' ');

  const text =
    `${datasetText} ${resourceBlob}`.toLowerCase();

  let score = 0;
  const reasons = [];

  const positive = [
    [
      /\bcorsi? di studio\b/i,
      150,
      'corsi di studio',
    ],
    [
      /\bofferta formativa\b/i,
      140,
      'offerta formativa',
    ],
    [
      /\banagrafe.*corsi\b/i,
      130,
      'anagrafe corsi',
    ],
    [
      /\bcorsi? universitari\b/i,
      120,
      'corsi universitari',
    ],
    [
      /\bclasse di laurea\b|\bclassi di laurea\b/i,
      90,
      'classe di laurea',
    ],
    [
      /\bdenominazione.*corso\b/i,
      80,
      'denominazione corso',
    ],
    [
      /\btipo di laurea\b/i,
      70,
      'tipo di laurea',
    ],
    [
      /\blaurea magistrale\b/i,
      50,
      'laurea magistrale',
    ],
    [
      /\blaurea triennale\b/i,
      50,
      'laurea triennale',
    ],
    [
      /\bateneo\b|\batenei\b/i,
      15,
      'ateneo',
    ],
  ];

  for (const [pattern, points, reason] of positive) {
    if (pattern.test(text)) {
      score += points;
      reasons.push(`+${points} ${reason}`);
    }
  }

  /*
   * Statistical datasets may mention courses without
   * actually being a programme registry.
   */
  const negative = [
    [
      /\biscritti\b|\bimmatricolati\b/i,
      -45,
      'student statistics',
    ],
    [
      /\blaureati\b/i,
      -35,
      'graduate statistics',
    ],
    [
      /\bnumero interventi\b|\bspesa interventi\b/i,
      -100,
      'financial/intervention statistics',
    ],
    [
      /\bborse di studio\b|\bdsu\b/i,
      -80,
      'student support statistics',
    ],
    [
      /\bpersonale universitario\b/i,
      -100,
      'staff statistics',
    ],
  ];

  for (const [pattern, points, reason] of negative) {
    if (pattern.test(text)) {
      score += points;
      reasons.push(`${points} ${reason}`);
    }
  }

  const downloadable =
    resources.filter(resource =>
      /^(CSV|JSON|XLSX|XLS|ZIP|XML)$/i.test(
        clean(resource.format)
      ) ||
      /\.(csv|json|xlsx?|zip|xml)(?:$|\?)/i.test(
        clean(resource.url)
      )
    );

  if (downloadable.length) {
    score += 20;
    reasons.push(
      `+20 downloadable resources (${downloadable.length})`
    );
  }

  return {
    score,
    title: dataset.title ?? '',
    name: dataset.name ?? '',
    organization: dataset.organization ?? '',
    notes: clean(dataset.notes),
    tags: dataset.tags ?? [],
    reasons,
    resources,
    downloadable_resources: downloadable,
  };
}

const ranked =
  datasets
    .map(analyse)
    .sort((a, b) =>
      b.score - a.score ||
      a.title.localeCompare(b.title)
    );

const shortlist =
  ranked.filter(row => row.score >= 70);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify(
    {
      metadata: {
        source: INPUT,
        analysed_at:
          new Date().toISOString(),
        network_used: false,
        datasets_analysed: datasets.length,
        shortlist_count: shortlist.length,
      },
      shortlist,
    },
    null,
    2
  )
);

console.log('');
console.log('======================================');
console.log(' V5.12 ITALY PROGRAMME DATASET RANKING');
console.log('======================================');

console.log(`Datasets analysed: ${datasets.length}`);
console.log(`Shortlisted:       ${shortlist.length}`);

console.log('');
console.log('=== TOP 20 PROGRAMME CANDIDATES ===');

for (const row of ranked.slice(0, 20)) {
  console.log('');
  console.log(
    `[SCORE ${row.score}] ${row.title}`
  );

  console.log(
    `Dataset name: ${row.name}`
  );

  console.log(
    `Reasons: ${row.reasons.join(' | ') || 'none'}`
  );

  console.log(
    `Resources: ${row.resources.length}`
  );

  for (
    const resource of
      row.downloadable_resources.slice(0, 15)
  ) {
    console.log(
      `  • ${resource.format || '?'} | ${resource.name || '(unnamed)'}`
    );
    console.log(
      `    ${resource.url}`
    );
  }
}

console.log('');
console.log('=== HIGH-CONFIDENCE PROGRAMME DATASETS ===');

const high =
  shortlist.filter(row => row.score >= 150);

if (!high.length) {
  console.log('None');
} else {
  for (const row of high) {
    console.log(
      `• [${row.score}] ${row.title} | ${row.name}`
    );
  }
}

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 Existing CKAN metadata only');
console.log('🔒 Network NOT USED');
console.log('🔒 Resource files NOT downloaded');
console.log('🔒 Registry NOT modified');
console.log('🔒 Supabase untouched');
console.log('🔒 App.tsx untouched');
console.log('🔒 Matching untouched');
