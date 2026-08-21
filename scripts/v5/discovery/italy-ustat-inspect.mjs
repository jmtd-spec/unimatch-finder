/**
 * UniMatch V5.10
 * Italy MUR/USTAT endpoint inspection
 *
 * Discovery only.
 * No university crawling.
 * No bulk programme collection.
 */

const TARGETS = [
  'https://ustat.mur.gov.it/opendata/',
  'https://dati-ustat.mur.gov.it/',
];

console.log('');
console.log('======================================');
console.log(' V5.10 ITALY USTAT ENDPOINT INSPECTION');
console.log('======================================');

for (const target of TARGETS) {
  console.log('');
  console.log(`=== ${target} ===`);

  try {
    const response = await fetch(target, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'UniMatch official-open-data-discovery/1.0',
        Accept:
          'text/html,application/json;q=0.9,*/*;q=0.8',
      },
    });

    console.log(`HTTP: ${response.status}`);
    console.log(`Final URL: ${response.url}`);
    console.log(
      `Content-Type: ${
        response.headers.get('content-type') ?? ''
      }`
    );

    const text = await response.text();

    console.log(
      `Response bytes: ${Buffer.byteLength(text)}`
    );

    /*
     * Search the returned document for URLs,
     * filenames and API-ish references.
     *
     * We DO NOT follow them.
     */

    const patterns = [
      /https?:\/\/[^"'<>\\\s]+/gi,
      /[^"'<>\\\s]+\.(?:csv|json|zip|xlsx|xls|xml)(?:\?[^"'<>\\\s]*)?/gi,
      /(?:api|dataset|download|resource|catalog)[^"'<>\\\s]*/gi,
    ];

    const discoveries = new Set();

    for (const pattern of patterns) {
      for (
        const match of text.matchAll(pattern)
      ) {
        let value =
          String(match[0] ?? '')
            .replace(/&amp;/g, '&')
            .replace(/[),;]+$/, '')
            .trim();

        if (!value) continue;

        discoveries.add(value);
      }
    }

    const interesting =
      [...discoveries].filter(value =>
        /csv|json|zip|xlsx|xls|xml|api|dataset|download|resource|catalog|corso|corsi|didatt|student|laure|offerta/i.test(
          value
        )
      );

    console.log('');
    console.log(
      `Interesting references: ${interesting.length}`
    );

    for (
      const value of interesting.slice(0, 100)
    ) {
      console.log(`• ${value}`);
    }

    /*
     * JS bundles can reveal which official API
     * the portal itself uses.
     *
     * List them, but DO NOT fetch them yet.
     */

    const scripts = [
      ...text.matchAll(
        /<script[^>]+src=["']([^"']+)["']/gi
      ),
    ]
      .map(match => match[1])
      .filter(Boolean)
      .map(src => {
        try {
          return new URL(
            src,
            response.url
          ).href;
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    console.log('');
    console.log(
      `JS bundles exposed: ${scripts.length}`
    );

    for (const script of scripts) {
      console.log(`• ${script}`);
    }

  } catch (error) {
    console.log(
      `ERROR: ${error.message}`
    );
  }
}

console.log('');
console.log('======================================');
console.log(' INSPECTION COMPLETE');
console.log('======================================');

console.log(
  '🔒 No discovered endpoint followed'
);
console.log(
  '🔒 No bulk dataset downloaded'
);
console.log(
  '🔒 No university websites accessed'
);
console.log(
  '🔒 Registry untouched'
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
