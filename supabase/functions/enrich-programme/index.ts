type EnrichmentRequest = {
  programmeName: string;
  universityName?: string | null;
  country?: string | null;
  sourceUrl: string;
  universityAdmissionsUrl?: string | null;
  universityTuitionUrl?: string | null;
};

type EvidenceField =
  | 'tuition'
  | 'deadline'
  | 'intake'
  | 'documents';

type Evidence = {
  field: EvidenceField;
  text: string;
  sourceUrl: string;
};

type StructuredTuition = {
  raw: string;
  details: string;
  amount: number | null;
  currency: string | null;
  academicYear: string | null;
  audience:
    | 'EU'
    | 'Non-EU'
    | 'International'
    | 'General'
    | null;
  period:
    | 'semester'
    | 'year'
    | null;
  sourceUrl: string;
} | null;

type StructuredDeadline = {
  label: string;
  startDateText: string | null;
  deadlineText: string;
  sourceUrl: string;
};

type StructuredIntake = {
  label: string;
  startMonth: string;
  sourceUrl: string;
};

type StructuredDocument = {
  name: string;
  sourceUrl: string;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

//
// Prototype registry.
//
// Later this moves to Supabase and will contain the official
// domains for all approved institutions/providers.
//
const approvedRootDomains = [
  'uni-stuttgart.de',
];

const isApprovedHostname = (
  hostname: string,
) => {
  const host = hostname
    .toLowerCase()
    .replace(/\.$/, '');

  return approvedRootDomains.some(
    (root) =>
      host === root ||
      host.endsWith(`.${root}`),
  );
};

const decodeHtml = (value: string) =>
  value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&euro;/gi, '€')
    .replace(/&pound;/gi, '£');

const cleanText = (html: string) =>
  decodeHtml(
    html
      .replace(
        /<script[\s\S]*?<\/script>/gi,
        ' ',
      )
      .replace(
        /<style[\s\S]*?<\/style>/gi,
        ' ',
      )
      .replace(
        /<noscript[\s\S]*?<\/noscript>/gi,
        ' ',
      )
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();

const fetchOfficialPage = async (
  url: string,
) => {
  const response = await fetch(
    url,
    {
      redirect: 'follow',
      headers: {
        Accept:
          'text/html,application/xhtml+xml',
        'User-Agent':
          'Digital-Academy-Intelligence/1.0 programme-enrichment',
      },
      signal:
        AbortSignal.timeout(12000),
    },
  );

  if (!response.ok) {
    throw new Error(
      `Official page returned HTTP ${response.status}`,
    );
  }

  const finalUrl =
    new URL(response.url);

  if (
    !isApprovedHostname(
      finalUrl.hostname,
    )
  ) {
    throw new Error(
      `Redirected outside approved official domain: ${finalUrl.hostname}`,
    );
  }

  const contentType =
    response.headers.get(
      'content-type',
    ) ?? '';

  if (
    !contentType.includes(
      'text/html',
    )
  ) {
    throw new Error(
      `Unsupported content type: ${contentType}`,
    );
  }

  const html =
    await response.text();

  return {
    html,
    text: cleanText(html),
    finalUrl: response.url,
    status: response.status,
  };
};

//
// LINK DISCOVERY
//
// Stronger emphasis on:
// - fees
// - admission requirements
// - application documents
// - international applicants
//
const discoverRelevantLinks = (
  html: string,
  baseUrl: string,
) => {
  const urls = new Map<
    string,
    {
      url: string;
      score: number;
    }
  >();

  const hrefPattern =
    /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  const keywords: Array<
    [RegExp, number]
  > = [
    [
      /\btuition\b|\bfees?\b|\bcosts?\b|\bfinanc|frais de scolarité|droits d'inscription/gi,
      8,
    ],
    [
      /\badmission requirements?\b|\bentry requirements?\b|procédure d'admission/gi,
      8,
    ],
    [
      /\brequired documents?\b|\bsupporting documents?\b|\bapplication documents?\b/gi,
      9,
    ],
    [
      /\bapplication\b|\badmission\b|\bapply\b|how to apply|comment candidater/gi,
      5,
    ],
    [
      /\binternational applicants?\b|\binternational students?\b/gi,
      5,
    ],
    [
      /\bqualification\b|\brequirements?\b/gi,
      4,
    ],
    [
      /\bdeadline\b|\bdates?\b|\bsemester\b/gi,
      4,
    ],
    [
      /\benrollment\b|\benrolment\b/gi,
      3,
    ],
  ];

  for (
    const match of
      html.matchAll(
        hrefPattern,
      )
  ) {
    const href =
      match[1]?.trim();

    if (!href) continue;

    const anchorText =
      cleanText(
        match[2] ?? '',
      );

    let url: URL;

    try {
      url = new URL(
        decodeHtml(href),
        baseUrl,
      );
    } catch {
      continue;
    }

    if (
      url.protocol !== 'https:'
    ) {
      continue;
    }

    if (
      !isApprovedHostname(
        url.hostname,
      )
      || url.username
      || url.password
    ) {
      continue;
    }

    url.hash = '';

    const searchable =
      `${anchorText} ${url.pathname}`
        .toLowerCase();

    let score = 0;

    for (
      const [pattern, weight]
      of keywords
    ) {
      pattern.lastIndex = 0;

      if (
        pattern.test(
          searchable,
        )
      ) {
        score += weight;
      }
    }

    if (score === 0) {
      continue;
    }

    const existing =
      urls.get(
        url.toString(),
      );

    if (
      !existing ||
      score > existing.score
    ) {
      urls.set(
        url.toString(),
        {
          url:
            url.toString(),
          score,
        },
      );
    }
  }

  return [
    ...urls.values(),
  ]
    .sort(
      (a, b) =>
        b.score -
        a.score,
    )
    .slice(0, 10)
    .map(
      (item) =>
        item.url,
    );
};

const discoverFeeAndAdmissionsLinks = (
  html: string,
  baseUrl: string,
) => {
  const links: {
    admissionsUrl: string | null;
    tuitionUrl: string | null;
  } = {
    admissionsUrl: null,
    tuitionUrl: null,
  };
  const hrefPattern =
    /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  for (const match of html.matchAll(hrefPattern)) {
    const href = match[1]?.trim();
    if (!href) continue;

    let url: URL;
    try {
      url = new URL(decodeHtml(href), baseUrl);
    } catch {
      continue;
    }

    if (
      url.protocol !== 'https:' ||
      !isApprovedHostname(url.hostname) ||
      url.username ||
      url.password
    ) {
      continue;
    }

    url.hash = '';
    const searchable = `${cleanText(match[2] ?? '')} ${url.pathname}`.toLowerCase();
    if (
      !links.tuitionUrl &&
      /\btuition\b|\bfees?\b|\bcosts?\b|\bfrais de scolarité\b|\bdroits d'inscription\b/.test(searchable)
    ) {
      links.tuitionUrl = url.toString();
    }
    if (
      !links.admissionsUrl &&
      /\bhow to apply\b|\bapplication procedure\b|\badmissions?\b|\bapply\b|\bprocédure d'admission\b|\bcandidater\b/.test(searchable)
    ) {
      links.admissionsUrl = url.toString();
    }
  }

  return links;
};

const normalizeApprovedOfficialUrl = (
  value: string | null | undefined,
  sourceHostname: string,
) => {
  if (!value?.trim()) return null;

  try {
    const trimmed = value.trim();
    const candidate = /^[a-z][a-z\d+.-]*:/i.test(trimmed)
      ? trimmed
      : `https://${trimmed.replace(/^\/\//, '')}`;
    const url = new URL(candidate);
    if (
      url.protocol !== 'https:' ||
      !isApprovedHostname(url.hostname) ||
      !isApprovedHostname(sourceHostname) ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
};

const extractEvidence = (
  text: string,
  sourceUrl: string,
  field: EvidenceField,
  patterns: RegExp[],
): Evidence[] => {
  const results: Evidence[] = [];

  for (
    const pattern of patterns
  ) {
    pattern.lastIndex = 0;

    for (
      const match of
        text.matchAll(pattern)
    ) {
      const value =
        match[0]
          ?.replace(
            /\s+/g,
            ' ',
          )
          .trim();

      if (!value) {
        continue;
      }

      if (
        results.some(
          (item) =>
            item.text
              .toLowerCase() ===
            value
              .toLowerCase(),
        )
      ) {
        continue;
      }

      results.push({
        field,
        text:
          value.slice(
            0,
            700,
          ),
        sourceUrl,
      });

      if (
        results.length >= 8
      ) {
        return results;
      }
    }
  }

  return results;
};

const patternsByField: Record<
  EvidenceField,
  RegExp[]
> = {
  tuition: [
    /.{0,180}\btuition fees?\b.{0,350}/gi,
    /.{0,180}\bstudy fees?\b.{0,350}/gi,
    /.{0,180}\bsemester fees?\b.{0,350}/gi,
    /.{0,180}\bfees? for international students?\b.{0,350}/gi,
    /.{0,180}\bfrais de scolarité\b.{0,350}/gi,
    /.{0,180}\bdroits d'inscription\b.{0,350}/gi,
    /.{0,160}[€£$]\s?[\d,.]+.{0,280}/gi,
    /.{0,160}[\d,.]+\s?(?:EUR|euros?|GBP|USD|CAD|CHF)\b.{0,280}/gi,
  ],

  deadline: [
    /.{0,180}\bapplication deadlines?\b.{0,420}/gi,
    /.{0,180}\bapplication periods?\b.{0,420}/gi,
    /.{0,180}\bdeadline for applications?\b.{0,420}/gi,
    /.{0,180}\bapply by\b.{0,350}/gi,
    /.{0,180}\bapplications? close\b.{0,350}/gi,
  ],

  intake: [
    /.{0,180}\bintakes?\b.{0,350}/gi,
    /.{0,180}\bstart dates?\b.{0,350}/gi,
    /.{0,180}\bsemester starts?\b.{0,350}/gi,
    /.{0,180}\bwinter semester\b.{0,350}/gi,
    /.{0,180}\bsummer semester\b.{0,350}/gi,
  ],

  documents: [
    /.{0,180}\brequired documents?\b.{0,500}/gi,
    /.{0,180}\bsupporting documents?\b.{0,500}/gi,
    /.{0,180}\bapplication documents?\b.{0,500}/gi,
    /.{0,180}\bdocuments? required\b.{0,500}/gi,
    /.{0,180}\bacademic transcripts?\b.{0,420}/gi,
    /.{0,180}\bdegree certificates?\b.{0,420}/gi,
    /.{0,180}\bproof of english\b.{0,420}/gi,
    /.{0,180}\blanguage certificate\b.{0,420}/gi,
    /.{0,180}\bcurriculum vitae\b.{0,420}/gi,
    /.{0,180}\bmotivation letter\b.{0,420}/gi,
    /.{0,180}\bpassport\b.{0,420}/gi,
  ],
};

const collectEvidence = (
  text: string,
  sourceUrl: string,
) => ({
  tuition:
    extractEvidence(
      text,
      sourceUrl,
      'tuition',
      patternsByField.tuition,
    ),

  deadline:
    extractEvidence(
      text,
      sourceUrl,
      'deadline',
      patternsByField.deadline,
    ),

  intake:
    extractEvidence(
      text,
      sourceUrl,
      'intake',
      patternsByField.intake,
    ),

  documents:
    extractEvidence(
      text,
      sourceUrl,
      'documents',
      patternsByField.documents,
    ),
});

//
// ==========================================================
// STRUCTURED TUITION
// ==========================================================
//
// Evidence alone is NOT enough.
//
// We require:
// - a monetary amount
// - a recognized currency
//
const parseStructuredTuition = (
  evidence: Evidence[],
): StructuredTuition => {
  const normalizeAmount = (
    raw: string,
  ) => {
    const value = Number(
      raw
        .replace(
          /\.(?=\d{3}\b)/g,
          '',
        )
        .replace(
          /,(?=\d{3}\b)/g,
          '',
        )
        .replace(',', '.'),
    );

    return Number.isFinite(value)
      ? value
      : null;
  };

  const parseAmountAndCurrency = (text: string) => {
    const match = text.match(
      /(?:€|£|\$|EUR|EURO|EUROS|GBP|USD|CAD|CHF)\s*([\d.,]+)|([\d.,]+)\s*(€|£|\$|EUR|EURO|EUROS|GBP|USD|CAD|CHF)/i,
    );
    if (!match) return null;

    const rawAmount = match[1] ?? match[2];
    const rawCurrency = (match[3] ?? match[0].replace(/[\d.,\s]/g, '')).toUpperCase();
    if (!rawAmount) return null;

    const currency =
      rawCurrency === '€' || rawCurrency.startsWith('EUR') ? 'EUR' :
      rawCurrency === '£' || rawCurrency === 'GBP' ? 'GBP' :
      rawCurrency === '$' || rawCurrency === 'USD' ? 'USD' :
      rawCurrency === 'CAD' ? 'CAD' :
      rawCurrency === 'CHF' ? 'CHF' : null;
    const amount = normalizeAmount(rawAmount);

    return amount != null && currency ? { amount, currency } : null;
  };

  const detectAudience = (
    text: string,
  ):
    | 'EU'
    | 'Non-EU'
    | 'International'
    | 'General' => {
    const lower =
      text.toLowerCase();

    if (
      /\bnon[- ]?eu\b|\bnon[- ]?eea\b/.test(
        lower,
      )
      || /\bhors (?:l['’]?)?ue\b|\bnon[- ]?européen/.test(lower)
    ) {
      return 'Non-EU';
    }

    if (
      /\binternational students?\b/.test(
        lower,
      )
      || /\bétudiants? internationaux?\b/.test(lower)
    ) {
      return 'International';
    }

    if (
      /\beu students?\b|\beea students?\b/.test(
        lower,
      )
      || /\bétudiants? (?:de l['’]?)?ue\b/.test(lower)
    ) {
      return 'EU';
    }

    return 'General';
  };

  //
  // PASS 1:
  // Require the monetary value to occur close to
  // an explicit "tuition fee" phrase.
  //
  // Examples:
  // "tuition fee ... 1,500 EUR"
  // "tuition fee of EUR 1500"
  //
  for (const item of evidence) {
    const text = item.text;

    const patterns = [
      /\b(?:tuition fees?|frais de scolarité|droits d'inscription)\b[^.]{0,180}?(?:(?:€|£|\$|EUR|EURO|EUROS|GBP|USD|CAD|CHF)\s?[\d,.]+|[\d,.]+\s?(?:€|£|\$|EUR|EURO|EUROS|GBP|USD|CAD|CHF))|(?:€|£|\$|EUR|EURO|EUROS|GBP|USD|CAD|CHF)\s?[\d,.]+[^.]{0,180}?\b(?:tuition fees?|frais de scolarité|droits d'inscription)\b|[\d,.]+\s?(?:€|£|\$|EUR|EURO|EUROS|GBP|USD|CAD|CHF)[^.]{0,180}?\b(?:tuition fees?|frais de scolarité|droits d'inscription)\b/i,
    ];

    for (const pattern of patterns) {
      if (!pattern.test(text)) continue;
      pattern.lastIndex = 0;
      const parsed = parseAmountAndCurrency(text);

      if (
        !parsed ||
        parsed.amount < 0
      ) {
        continue;
      }

      const lower = text.toLowerCase();

      const period =
        /\bper semester\b|\beach semester\b|\bpar semestre\b/.test(
          lower,
        )
          ? 'semester'
          : /\bper year\b|\bper academic year\b|\bannually\b|\bpar an\b|\bpar année\b/.test(
              lower,
            )
            ? 'year'
            : null;

      const yearMatch =
        text.match(
          /\b(20\d{2})\s*[\/–-]\s*(20\d{2}|\d{2})\b/,
        );

      return {
        raw: item.text,
        details: item.text,
        amount: parsed.amount,
        currency: parsed.currency,
        academicYear:
          yearMatch
            ? `${yearMatch[1]}/${yearMatch[2]}`
            : null,
        audience:
          detectAudience(text),
        period,
        sourceUrl:
          item.sourceUrl,
      };
    }
  }

  //
  // PASS 2:
  // Conservative fallback.
  //
  // Do NOT accept semester contribution,
  // living costs, transport, rent, etc.
  //
  for (const item of evidence) {
    const lower =
      item.text.toLowerCase();

    if (!/\btuition\b|\bfrais de scolarité\b|\bdroits d'inscription\b/.test(lower)) {
      continue;
    }

    if (
      /\bsemester contribution\b/.test(
        lower,
      ) &&
      !/\btuition fee\b/.test(
        lower,
      )
    ) {
      continue;
    }

    const parsed = parseAmountAndCurrency(item.text);

    if (
      !parsed ||
      parsed.amount < 0
    ) {
      continue;
    }

    return {
      raw: item.text,
      details: item.text,
      amount: parsed.amount,
      currency: parsed.currency,
      academicYear: null,
      audience:
        detectAudience(
          item.text,
        ),
      period:
        /\bper semester\b|\bpar semestre\b/.test(
          lower,
        )
          ? 'semester'
          : /\bper year\b|\bpar an\b|\bpar année\b/.test(
              lower,
            )
            ? 'year'
            : null,
      sourceUrl:
        item.sourceUrl,
    };
  }

  return null;
};

//
// ==========================================================
// STRUCTURED DEADLINES
// ==========================================================
//

const MONTH =
  '(?:January|February|March|April|May|June|July|August|September|October|November|December)';

const parseStructuredDeadlines = (
  evidence: Evidence[],
): StructuredDeadline[] => {
  const results:
    StructuredDeadline[] = [];

  const seen =
    new Set<string>();

  for (
    const item of evidence
  ) {
    const text =
      item.text;

    const semesterPatterns = [
      {
        label:
          'Winter semester',
        regex:
          new RegExp(
            `(?:winter semester[^.]{0,250}?)(?:application period[^:]{0,40}:?\\s*)(${MONTH}\\s+\\d{1,2})\\s*[–-]\\s*(${MONTH}\\s+\\d{1,2})`,
            'i',
          ),
      },
      {
        label:
          'Summer semester',
        regex:
          new RegExp(
            `(?:summer semester[^.]{0,250}?)(?:application period[^:]{0,40}:?\\s*)(${MONTH}\\s+\\d{1,2})\\s*[–-]\\s*(${MONTH}\\s+\\d{1,2})`,
            'i',
          ),
      },
    ];

    for (
      const {
        label,
        regex,
      } of semesterPatterns
    ) {
      const match =
        text.match(regex);

      if (!match) {
        continue;
      }

      const start =
        match[1] ?? null;

      const deadline =
        match[2];

      const key =
        `${label}|${deadline}`;

      if (
        seen.has(key)
      ) {
        continue;
      }

      seen.add(key);

      results.push({
        label,
        startDateText:
          start,
        deadlineText:
          deadline,
        sourceUrl:
          item.sourceUrl,
      });
    }
  }

  //
  // Generic fallback:
  // find date ranges even if semester context has
  // slightly different page wording.
  //
  if (
    results.length === 0
  ) {
    const rangeRegex =
      new RegExp(
        `(${MONTH}\\s+\\d{1,2})\\s*[–-]\\s*(${MONTH}\\s+\\d{1,2})`,
        'gi',
      );

    for (
      const item of evidence
    ) {
      for (
        const match of
          item.text.matchAll(
            rangeRegex,
          )
      ) {
        const start =
          match[1];

        const deadline =
          match[2];

        const key =
          `${start}|${deadline}`;

        if (
          seen.has(key)
        ) {
          continue;
        }

        seen.add(key);

        results.push({
          label:
            'Application period',
          startDateText:
            start,
          deadlineText:
            deadline,
          sourceUrl:
            item.sourceUrl,
        });
      }
    }
  }

  return results
    .slice(0, 6);
};

//
// ==========================================================
// STRUCTURED INTAKES
// ==========================================================
//

const parseStructuredIntakes = (
  evidence: Evidence[],
): StructuredIntake[] => {
  const results:
    StructuredIntake[] = [];

  const seen =
    new Set<string>();

  for (
    const item of evidence
  ) {
    const text =
      item.text;

    const winter =
      text.match(
        new RegExp(
          `winter semester[^.]{0,300}?starts?\\s+(?:in\\s+)?(${MONTH})`,
          'i',
        ),
      );

    if (
      winter?.[1]
    ) {
      const key =
        `winter|${winter[1]}`;

      if (
        !seen.has(key)
      ) {
        seen.add(key);

        results.push({
          label:
            'Winter semester',
          startMonth:
            winter[1],
          sourceUrl:
            item.sourceUrl,
        });
      }
    }

    const summer =
      text.match(
        new RegExp(
          `summer semester[^.]{0,300}?starts?\\s+(?:in\\s+)?(${MONTH})`,
          'i',
        ),
      );

    if (
      summer?.[1]
    ) {
      const key =
        `summer|${summer[1]}`;

      if (
        !seen.has(key)
      ) {
        seen.add(key);

        results.push({
          label:
            'Summer semester',
          startMonth:
            summer[1],
          sourceUrl:
            item.sourceUrl,
        });
      }
    }
  }

  return results;
};

//
// ==========================================================
// STRUCTURED DOCUMENTS
// ==========================================================
//
// These canonical names are only returned when the
// official page text explicitly mentions the item.
//
const documentMatchers: Array<
  {
    name: string;
    regex: RegExp;
  }
> = [
  {
    name:
      'Academic transcript',
    regex:
      /\bacademic transcripts?\b|\btranscript of records\b/i,
  },
  {
    name:
      'Degree certificate',
    regex:
      /\bdegree certificates?\b|\bgraduation certificate\b/i,
  },
  {
    name:
      'Curriculum vitae (CV)',
    regex:
      /\bcurriculum vitae\b|\bCV\b/i,
  },
  {
    name:
      'Motivation letter',
    regex:
      /\bmotivation letter\b|\bletter of motivation\b/i,
  },
  {
    name:
      'Passport',
    regex:
      /\bpassport\b/i,
  },
  {
    name:
      'Proof of English',
    regex:
      /\bproof of english\b|\benglish language certificate\b|\blanguage certificate\b/i,
  },
  {
    name:
      'Recommendation letter',
    regex:
      /\brecommendation letters?\b|\breference letters?\b/i,
  },
];

const parseStructuredDocuments = (
  evidence: Evidence[],
): StructuredDocument[] => {
  const results:
    StructuredDocument[] = [];

  const seen =
    new Set<string>();

  for (
    const item of evidence
  ) {
    for (
      const matcher of
        documentMatchers
    ) {
      if (
        !matcher.regex.test(
          item.text,
        )
      ) {
        continue;
      }

      if (
        seen.has(
          matcher.name,
        )
      ) {
        continue;
      }

      seen.add(
        matcher.name,
      );

      results.push({
        name:
          matcher.name,
        sourceUrl:
          item.sourceUrl,
      });
    }
  }

  return results;
};

Deno.serve(
  async (req) => {
    if (
      req.method === 'OPTIONS'
    ) {
      return new Response(
        'ok',
        {
          headers:
            corsHeaders,
        },
      );
    }

    try {
      if (
        req.method !== 'POST'
      ) {
        return new Response(
          JSON.stringify({
            error:
              'POST required',
          }),
          {
            status: 405,
            headers: {
              ...corsHeaders,
              'Content-Type':
                'application/json',
            },
          },
        );
      }

      const body: EnrichmentRequest =
        await req.json();

      const programmeName =
        body.programmeName
          ?.trim();

      const sourceUrl =
        body.sourceUrl
          ?.trim();

      if (
        !programmeName ||
        !sourceUrl
      ) {
        return new Response(
          JSON.stringify({
            error:
              'programmeName and sourceUrl are required',
          }),
          {
            status: 400,
            headers: {
              ...corsHeaders,
              'Content-Type':
                'application/json',
            },
          },
        );
      }

      let parsedUrl: URL;

      try {
        parsedUrl =
          new URL(
            sourceUrl,
          );
      } catch {
        return new Response(
          JSON.stringify({
            error:
              'Invalid sourceUrl',
          }),
          {
            status: 400,
            headers: {
              ...corsHeaders,
              'Content-Type':
                'application/json',
            },
          },
        );
      }

      if (
        parsedUrl.protocol !==
        'https:'
      ) {
        return new Response(
          JSON.stringify({
            error:
              'Only HTTPS official sources are allowed',
          }),
          {
            status: 400,
            headers: {
              ...corsHeaders,
              'Content-Type':
                'application/json',
            },
          },
        );
      }

      if (
        !isApprovedHostname(
          parsedUrl.hostname,
        )
      ) {
        return new Response(
          JSON.stringify({
            error:
              'Source hostname is not approved for live enrichment',
            hostname:
              parsedUrl.hostname,
          }),
          {
            status: 400,
            headers: {
              ...corsHeaders,
              'Content-Type':
                'application/json',
            },
          },
        );
      }

      const programmePage =
        await fetchOfficialPage(
          parsedUrl.toString(),
        );

      const discoveredLinks =
        discoverFeeAndAdmissionsLinks(
          programmePage.html,
          programmePage.finalUrl,
        );
      const pagesChecked =
        [
          programmePage.finalUrl,
        ];

      const aggregate =
        collectEvidence(
          programmePage.text,
          programmePage.finalUrl,
        );

      const relatedUrls =
        discoverRelevantLinks(
          programmePage.html,
          programmePage.finalUrl,
        )
          .filter(
            (url) =>
              url !==
              programmePage.finalUrl,
          )
          .slice(0, 7);

      //
      // Fetch at most 6 additional official pages.
      //
      for (
        const url of
          relatedUrls.slice(
            0,
            6,
          )
      ) {
        try {
          const page =
            await fetchOfficialPage(
              url,
            );

          if (
            pagesChecked.includes(
              page.finalUrl,
            )
          ) {
            continue;
          }

          pagesChecked.push(
            page.finalUrl,
          );

          const pageLinks =
            discoverFeeAndAdmissionsLinks(
              page.html,
              page.finalUrl,
            );
          discoveredLinks.admissionsUrl ??=
            pageLinks.admissionsUrl;
          discoveredLinks.tuitionUrl ??=
            pageLinks.tuitionUrl;

          const evidence =
            collectEvidence(
              page.text,
              page.finalUrl,
            );

          for (
            const field of [
              'tuition',
              'deadline',
              'intake',
              'documents',
            ] as EvidenceField[]
          ) {
            for (
              const item of
                evidence[field]
            ) {
              const duplicate =
                aggregate[field]
                  .some(
                    (
                      existing,
                    ) =>
                      existing.text
                        .toLowerCase() ===
                      item.text
                        .toLowerCase(),
                  );

              if (
                duplicate
              ) {
                continue;
              }

              aggregate[
                field
              ].push(
                item,
              );

              if (
                aggregate[
                  field
                ].length > 10
              ) {
                aggregate[
                  field
                ] =
                  aggregate[
                    field
                  ].slice(
                    0,
                    10,
                  );
              }
            }
          }
        } catch (
          error
        ) {
          console.warn(
            'Related page enrichment failed',
            {
              url,
              error:
                error
                  instanceof Error
                  ? error.message
                  : String(
                      error,
                    ),
            },
          );
        }
      }

      //
      // STRUCTURED / VERIFIED CANDIDATES
      //
      const structuredTuition =
        parseStructuredTuition(
          aggregate.tuition,
        );
      const admissionsUrl =
        discoveredLinks.admissionsUrl ??
        normalizeApprovedOfficialUrl(
          body.universityAdmissionsUrl,
          parsedUrl.hostname,
        ) ??
        programmePage.finalUrl;
      const tuitionUrl =
        discoveredLinks.tuitionUrl ??
        structuredTuition?.sourceUrl ??
        normalizeApprovedOfficialUrl(
          body.universityTuitionUrl,
          parsedUrl.hostname,
        );

      const structuredDeadlines =
        parseStructuredDeadlines(
          aggregate.deadline,
        );

      const structuredIntakes =
        parseStructuredIntakes(
          aggregate.intake,
        );

      const structuredDocuments =
        parseStructuredDocuments(
          aggregate.documents,
        );

      const structured = {
        tuition:
          structuredTuition,
        tuitionDetails:
          aggregate.tuition.map((item) => ({
            text: item.text,
            sourceUrl: item.sourceUrl,
          })),

        deadlines:
          structuredDeadlines,

        intakes:
          structuredIntakes,

        requiredDocuments:
          structuredDocuments,
      };

      //
      // Per-field verification.
      //
      // A field is verified only when a structured value
      // has been extracted from an approved official source.
      //
      const verification = {
        tuition:
          structuredTuition !=
          null,
        tuitionDetails:
          aggregate.tuition.length > 0,

        deadlines:
          structuredDeadlines
            .length > 0,

        intakes:
          structuredIntakes
            .length > 0,

        requiredDocuments:
          structuredDocuments
            .length > 0,
      };

      return new Response(
        JSON.stringify(
          {
            programmeName,

            universityName:
              body.universityName ??
              null,

            country:
              body.country ??
              null,

            source: {
              requestedUrl:
                sourceUrl,

              finalUrl:
                programmePage
                  .finalUrl,

              hostname:
                new URL(
                  programmePage
                    .finalUrl,
                ).hostname,

              httpStatus:
                programmePage
                  .status,
            },

            checkedAt:
              new Date()
                .toISOString(),

            pagesChecked,
            links: {
              admissionsUrl,
              tuitionUrl,
            },

            evidence:
              aggregate,

            evidenceCounts: {
              tuition:
                aggregate
                  .tuition
                  .length,

              deadline:
                aggregate
                  .deadline
                  .length,

              intake:
                aggregate
                  .intake
                  .length,

              documents:
                aggregate
                  .documents
                  .length,
            },

            structured,

            verification,

            //
            // Whole enrichment is "verified" only if at
            // least one useful field was actually structured.
            //
            verified:
              Object.values(
                verification,
              ).some(Boolean),
          },
          null,
          2,
        ),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type':
              'application/json',
          },
        },
      );
    } catch (
      error
    ) {
      return new Response(
        JSON.stringify({
          error:
            error
              instanceof Error
              ? error.message
              : String(error),
        }),
        {
          status: 500,
          headers: {
            ...corsHeaders,
            'Content-Type':
              'application/json',
          },
        },
      );
    }
  },
);
