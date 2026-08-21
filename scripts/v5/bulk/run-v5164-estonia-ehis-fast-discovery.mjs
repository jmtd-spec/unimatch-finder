import fs from 'node:fs';

const SOURCES = [
  'https://www.ehis.ee/',
  'https://enda.ehis.ee/avalik/avalik/oppekava/OppekavaOtsi.faces'
];

const OUTPUT =
  'scripts/data/v5-discovery/v5164-estonia-ehis-fast-discovery.json';

console.log('');
console.log('======================================');
console.log(' V5.164 ESTONIA EHIS FAST DISCOVERY');
console.log('======================================');

const findings = [];

for (const url of SOURCES) {
  console.log('');
  console.log(`=== GET ${url} ===`);

  try {
    const r = await fetch(url, {
      headers: {
        'User-Agent': 'UniMatch-V5.164/1.0',
        'Accept': 'text/html,application/xhtml+xml,*/*'
      },
      redirect: 'follow'
    });

    const text = await r.text();

    console.log(`HTTP:  ${r.status}`);
    console.log(`Final: ${r.url}`);
    console.log(`Type:  ${r.headers.get('content-type') ?? ''}`);
    console.log(`Bytes: ${Buffer.byteLength(text)}`);

    const urls = [
      ...text.matchAll(
        /(?:https?:\/\/|\/)[^"'<> \t\r\n]+/gi
      )
    ]
      .map(x => x[0])
      .map(x =>
        x
          .replace(/&amp;/gi, '&')
          .replace(/&#38;/g, '&')
      );

    const relevant = [
      ...new Set(
        urls.filter(x =>
          /oppekava|avaand|csv|json|xml|api|export|download/i.test(x)
        )
      )
    ];

    console.log('');
    console.log('=== DATA/EXPORT SIGNALS ===');

    if (!relevant.length) {
      console.log('NONE');
    } else {
      for (const x of relevant.slice(0, 100)) {
        console.log(x);
      }
    }

    const formActions = [
      ...text.matchAll(
        /<form[^>]+action=["']([^"']+)["']/gi
      )
    ].map(x => x[1]);

    console.log('');
    console.log('=== FORM ACTIONS ===');

    if (!formActions.length) {
      console.log('NONE');
    } else {
      for (const x of [...new Set(formActions)]) {
        console.log(x);
      }
    }

    const inputs = [
      ...text.matchAll(
        /<(?:input|select)[^>]+(?:name|id)=["']([^"']+)["'][^>]*>/gi
      )
    ].map(x => x[1]);

    const curriculumInputs =
      [...new Set(
        inputs.filter(x =>
          /oppekava|kood|nimetus|aste|tase|kool|asutus/i.test(x)
        )
      )];

    console.log('');
    console.log('=== CURRICULUM INPUT SIGNALS ===');

    if (!curriculumInputs.length) {
      console.log('NONE');
    } else {
      for (const x of curriculumInputs.slice(0, 100)) {
        console.log(x);
      }
    }

    findings.push({
      requestedUrl: url,
      finalUrl: r.url,
      http: r.status,
      contentType: r.headers.get('content-type'),
      bytes: Buffer.byteLength(text),
      relevantUrls: relevant,
      formActions: [...new Set(formActions)],
      curriculumInputs
    });

  } catch (error) {
    console.log(`ERROR: ${error.message}`);

    findings.push({
      requestedUrl: url,
      error: error.message
    });
  }
}

const healthy =
  findings.filter(x => x.http === 200).length;

const exportSignals =
  findings.flatMap(x => x.relevantUrls ?? [])
    .filter(x =>
      /csv|json|xml|api|export|download|avaand/i.test(x)
    );

const curriculumSignals =
  findings.reduce(
    (n, x) =>
      n +
      (x.curriculumInputs?.length ?? 0),
    0
  );

let status =
  'ESTONIA_FAST_TRACK_NEEDS_REVIEW';

if (
  healthy > 0 &&
  (exportSignals.length > 0 || curriculumSignals > 0)
) {
  status =
    'ESTONIA_EHIS_DATA_PATH_FOUND';
}

fs.mkdirSync(
  'scripts/data/v5-discovery',
  { recursive: true }
);

fs.writeFileSync(
  OUTPUT,
  JSON.stringify({
    version: 'V5.164',
    generatedAt: new Date().toISOString(),
    countryCode: 'EE',
    country: 'Estonia',
    officialSource: 'EHIS',
    findings,
    healthySources: healthy,
    exportSignals: [...new Set(exportSignals)],
    curriculumSignals,
    collectionExecuted: false,
    paginationExecuted: false,
    normalizationExecuted: false,
    approvalExecuted: false,
    status
  }, null, 2) + '\n'
);

console.log('');
console.log('======================================');
console.log(' V5.164 RESULT');
console.log('======================================');

console.log(`Healthy sources:     ${healthy}`);
console.log(`Export/API signals:  ${exportSignals.length}`);
console.log(`Curriculum signals:  ${curriculumSignals}`);
console.log(`Status:              ${status}`);

console.log('');
console.log(`Created: ${OUTPUT}`);

console.log('');
console.log('🔒 TWO OFFICIAL EHIS GETS MAX');
console.log('🔒 ZERO SEARCH EXECUTION');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO PROGRAMME COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU/LT FROZEN');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
