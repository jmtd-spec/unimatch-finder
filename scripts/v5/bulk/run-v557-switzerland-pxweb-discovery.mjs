/**
 * UniMatch V5.57
 * SWITZERLAND — PXWEB STRUCTURE DISCOVERY
 *
 * PURPOSE
 * -------
 * Traverse ONLY the official BFS PxWeb metadata hierarchy
 * until higher-education-related tables are identified.
 *
 * NO data query.
 * NO table download.
 * NO programme collection.
 * NO approval.
 */

import fs from 'node:fs';

const ROOT =
  'https://www.pxweb.bfs.admin.ch/api/v1/en/';

const OUTPUT =
  'scripts/data/v5-discovery/v557-switzerland-pxweb-discovery.json';

const USER_AGENT =
  'UniMatch-V5.57-PxWeb-discovery/1.0';

const MAX_DEPTH = 4;

const KEYWORDS = [
  'higher education',
  'university',
  'universities',
  'tertiary',
  'study',
  'studies',
  'degree',
  'programme',
  'program',
  'field of study',
  'students',
  'graduates',
];

async function getJson(url) {
  const response =
    await fetch(url, {
      redirect: 'follow',

      headers: {
        'User-Agent':
          USER_AGENT,

        Accept:
          'application/json',
      },
    });

  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} for ${url}`
    );
  }

  const type =
    response.headers.get(
      'content-type'
    ) ?? '';

  if (
    !/application\/json/i.test(type)
  ) {
    throw new Error(
      `Expected JSON, got ${type}`
    );
  }

  return await response.json();
}

function clean(value = '') {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function textOf(node) {
  return clean(
    [
      node?.id,
      node?.text,
      node?.title,
      node?.label,
      node?.name,
    ]
      .filter(Boolean)
      .join(' ')
  );
}

function scoreNode(node) {
  const text =
    textOf(node).toLowerCase();

  let score = 0;
  const matches = [];

  for (
    const keyword
    of KEYWORDS
  ) {
    if (
      text.includes(
        keyword.toLowerCase()
      )
    ) {
      score += 100;
      matches.push(keyword);
    }
  }

  return {
    score,
    matches,
  };
}

function childUrl(base, id) {
  const encoded =
    encodeURIComponent(
      String(id)
    );

  return base.endsWith('/')
    ? `${base}${encoded}/`
    : `${base}/${encoded}/`;
}

console.log('');
console.log(
  '======================================'
);
console.log(
  ' V5.57 SWITZERLAND PXWEB DISCOVERY'
);
console.log(
  '======================================'
);

console.log(`Root: ${ROOT}`);

const queue = [
  {
    url: ROOT,
    depth: 0,
    path: [],
  },
];

const visited =
  new Set();

const discovered = [];

while (queue.length) {
  const current =
    queue.shift();

  if (
    visited.has(current.url)
  ) {
    continue;
  }

  visited.add(
    current.url
  );

  console.log('');
  console.log(
    `Depth ${current.depth}: ${current.url}`
  );

  let json;

  try {
    json =
      await getJson(
        current.url
      );
  } catch (error) {
    console.log(
      `  ERROR: ${error.message}`
    );

    continue;
  }

  if (!Array.isArray(json)) {
    console.log(
      '  Non-list JSON node'
    );

    continue;
  }

  console.log(
    `  Children: ${json.length}`
  );

  for (const node of json) {
    const info =
      scoreNode(node);

    const entry = {
      depth:
        current.depth,

      parent_url:
        current.url,

      path:
        current.path,

      node,

      text:
        textOf(node),

      keyword_score:
        info.score,

      keyword_matches:
        info.matches,
    };

    discovered.push(entry);

    if (
      info.score > 0
    ) {
      console.log(
        `  [${info.score}] ${entry.text}`
      );
    }

    const type =
      String(
        node?.type ?? ''
      ).toLowerCase();

    const id =
      node?.id;

    if (
      current.depth <
        MAX_DEPTH &&
      id &&
      (
        type === 'l' ||
        type === 'folder' ||
        type === 'directory' ||
        type === 'database' ||
        !type
      )
    ) {
      queue.push({
        url:
          childUrl(
            current.url,
            id
          ),

        depth:
          current.depth + 1,

        path: [
          ...current.path,
          entry.text,
        ],
      });
    }
  }
}

const relevant =
  discovered
    .filter(
      row =>
        row.keyword_score > 0
    )
    .sort(
      (a, b) =>
        b.keyword_score -
        a.keyword_score
    );

console.log('');
console.log(
  '======================================'
);
console.log(
  ' RELEVANT NODES'
);
console.log(
  '======================================'
);

for (
  const row
  of relevant.slice(
    0,
    100
  )
) {
  console.log('');
  console.log(
    `[${row.keyword_score}] ${row.text}`
  );

  console.log(
    `Parent: ${row.parent_url}`
  );

  console.log(
    `Type:   ${row.node?.type ?? '?'}`
  );

  console.log(
    `ID:     ${row.node?.id ?? '?'}`
  );

  console.log(
    `Match:  ${row.keyword_matches.join(', ')}`
  );
}

const report = {
  version:
    'V5.57',

  generated_at:
    new Date()
      .toISOString(),

  countryCode:
    'CH',

  country:
    'Switzerland',

  root:
    ROOT,

  visited_nodes:
    visited.size,

  discovered_nodes:
    discovered.length,

  relevant_nodes:
    relevant,

  status:
    relevant.length
      ? 'HIGHER_EDUCATION_METADATA_FOUND'
      : 'DEEPER_DISCOVERY_REQUIRED',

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
  ' V5.57 RESULT'
);
console.log(
  '======================================'
);

console.log(
  `Visited API nodes: ${visited.size}`
);

console.log(
  `Relevant nodes:    ${relevant.length}`
);

console.log(
  `Status:            ${report.status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log(
  '🔒 METADATA NAVIGATION ONLY'
);

console.log(
  '🔒 NO TABLE DATA QUERY'
);

console.log(
  '🔒 NO PROGRAMME COLLECTION'
);

console.log(
  '🔒 NO APPROVAL'
);

console.log(
  '🔒 PL/IT/NL FROZEN'
);

console.log(
  '🔒 FR/SI DEFERRED'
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
