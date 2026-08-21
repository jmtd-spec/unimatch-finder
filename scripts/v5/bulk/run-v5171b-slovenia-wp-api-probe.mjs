import fs from 'node:fs';

const URL =
  'https://studyinslovenia.si/wp-json/';

const OUTPUT =
  'scripts/data/v5-discovery/v5171b-slovenia-wp-api-probe.json';

console.log('');
console.log('======================================');
console.log(' V5.171B SLOVENIA WP API PROBE');
console.log('======================================');

const r =
  await fetch(
    URL,
    {
      headers: {
        'User-Agent':
          'UniMatch-V5.171B/1.0',

        Accept:
          'application/json'
      }
    }
  );

const text =
  await r.text();

console.log('');
console.log('=== RESPONSE ===');
console.log(`HTTP:  ${r.status}`);
console.log(
  `Type:  ${r.headers.get('content-type') ?? ''}`
);
console.log(
  `Bytes: ${Buffer.byteLength(text)}`
);

let json = null;

try {
  json = JSON.parse(text);
} catch {}

console.log(
  `JSON:  ${json !== null}`
);

if (!r.ok || json === null) {
  throw new Error(
    'WordPress API index not usable'
  );
}

const namespaces =
  Array.isArray(json.namespaces)
    ? json.namespaces
    : [];

const routes =
  json.routes &&
  typeof json.routes === 'object'
    ? Object.keys(json.routes)
    : [];

console.log('');
console.log('=== NAMESPACES ===');

for (const x of namespaces) {
  console.log(x);
}

console.log('');
console.log('=== RELEVANT ROUTES ===');

const relevantRoutes =
  routes.filter(
    route =>
      /program|programme|study|studij|education|course|degree|faculty|university|institution/i
        .test(route)
  );

console.log(
  `Count: ${relevantRoutes.length}`
);

for (
  const route
  of relevantRoutes.slice(0, 100)
) {
  console.log(route);
}

/*
 * WP REST normally exposes post types via wp/v2/types.
 * We don't call it yet; just see whether routes suggest
 * custom programme content.
 */
const programmeRoutes =
  relevantRoutes.filter(
    route =>
      /program|programme|study|studij|course|degree/i
        .test(route)
  );

const genericWpOnly =
  programmeRoutes.length === 0;

let status;

if (programmeRoutes.length > 0) {
  status =
    'SLOVENIA_WP_PROGRAMME_ROUTE_FOUND';
} else {
  status =
    'SLOVENIA_WP_API_NO_PROGRAMME_ROUTE';
}

const report = {
  version:
    'V5.171B',

  generatedAt:
    new Date().toISOString(),

  countryCode:
    'SI',

  country:
    'Slovenia',

  url:
    URL,

  http:
    r.status,

  namespaces,

  routeCount:
    routes.length,

  relevantRoutes,

  programmeRoutes,

  genericWpOnly,

  requests:
    1,

  collection:
    false,

  pagination:
    false,

  normalization:
    false,

  approval:
    false,

  status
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
console.log('======================================');
console.log(' V5.171B RESULT');
console.log('======================================');

console.log(
  `Routes:            ${routes.length}`
);

console.log(
  `Relevant routes:   ${relevantRoutes.length}`
);

console.log(
  `Programme routes:  ${programmeRoutes.length}`
);

console.log(
  `Status:            ${status}`
);

console.log('');
console.log(
  `Created: ${OUTPUT}`
);

console.log('');
console.log('🔒 ONE WP API INDEX GET ONLY');
console.log('🔒 ZERO SECOND API REQUEST');
console.log('🔒 ZERO PAGINATION');
console.log('🔒 ZERO COLLECTION');
console.log('🔒 ZERO NORMALIZATION');
console.log('🔒 ZERO APPROVAL');
console.log('🔒 FROZEN COUNTRIES NOT TOUCHED');
console.log('🔒 Supabase NOT TOUCHED');
console.log('🔒 App.tsx NOT TOUCHED');
console.log('🔒 Matching NOT TOUCHED');
