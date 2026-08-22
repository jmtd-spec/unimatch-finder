type RequestBody = {
  programmeName: string;
  sourceUrl: string;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

const cleanText = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/\s+/g, ' ')
    .trim();

const MONTH =
  '(?:January|February|March|April|May|June|July|August|September|October|November|December)';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({ error: 'POST required' }),
        {
          status: 405,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        },
      );
    }

    const body: RequestBody = await req.json();
    const url = new URL(body.sourceUrl);

    const response = await fetch(url.toString(), {
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = (await response.text()).slice(0, 200000);
    const text = cleanText(html).slice(0, 100000);

    const deadlines: Array<{
      startDateText: string;
      deadlineText: string;
    }> = [];

    const deadlineRegex = new RegExp(
      `application period[^:]{0,80}:?\\s*(${MONTH}\\s+\\d{1,2})\\s*[–-]\\s*(${MONTH}\\s+\\d{1,2})`,
      'gi',
    );

    for (const match of text.matchAll(deadlineRegex)) {
      if (
        !deadlines.some(
          (item) =>
            item.startDateText === match[1] &&
            item.deadlineText === match[2],
        )
      ) {
        deadlines.push({
          startDateText: match[1],
          deadlineText: match[2],
        });
      }
    }

    const intakes: Array<{
      label: string;
      startMonth: string;
    }> = [];

    const winter = text.match(
      new RegExp(
        `winter semester[^.]{0,250}?starts?\\s+(?:in\\s+)?(${MONTH})`,
        'i',
      ),
    );

    if (winter?.[1]) {
      intakes.push({
        label: 'Winter semester',
        startMonth: winter[1],
      });
    }

    const summer = text.match(
      new RegExp(
        `summer semester[^.]{0,250}?starts?\\s+(?:in\\s+)?(${MONTH})`,
        'i',
      ),
    );

    if (summer?.[1]) {
      intakes.push({
        label: 'Summer semester',
        startMonth: summer[1],
      });
    }

    const languageMatch = text.match(
      /Teaching Language:\s*(English|German|French|Italian|Spanish|Dutch|Polish|Czech|Hungarian|Romanian|Bulgarian|Croatian|Slovenian|Portuguese|Swedish|Danish|Norwegian|Finnish|Estonian|Lithuanian|Latvian)(?:\s*\/\s*(English|German|French|Italian|Spanish|Dutch|Polish|Czech|Hungarian|Romanian|Bulgarian|Croatian|Slovenian|Portuguese|Swedish|Danish|Norwegian|Finnish|Estonian|Lithuanian|Latvian))?/i,
    );

    const teachingLanguage =
      languageMatch
        ? languageMatch[2]
          ? `${languageMatch[1]} / ${languageMatch[2]}`
          : languageMatch[1]
        : null;

    const durationMatch = text.match(
      /Standard Period of Study:\s*(\d+\s+semesters?|\d+\s+years?|\d+\s+months?)/i,
    );

    const programmeDuration =
      durationMatch?.[1] ?? null;

    // Some programme pages expose the summer application
    // period with slightly different wording.
    const summerDeadlineMatch = text.match(
      new RegExp(
        `summer semester[^.]{0,180}?(${MONTH}\\s+\\d{1,2})\\s*[–-]\\s*(${MONTH}\\s+\\d{1,2})`,
        'i',
      ),
    );

    if (
      summerDeadlineMatch?.[1] &&
      summerDeadlineMatch?.[2] &&
      !deadlines.some(
        (item) =>
          item.startDateText === summerDeadlineMatch[1] &&
          item.deadlineText === summerDeadlineMatch[2],
      )
    ) {
      deadlines.push({
        startDateText: summerDeadlineMatch[1],
        deadlineText: summerDeadlineMatch[2],
      });
    }

    return new Response(
      JSON.stringify({
        programmeName: body.programmeName,
        sourceUrl: response.url,
        checkedAt: new Date().toISOString(),
        structured: {
          deadlines,
          intakes,
          teachingLanguage,
          programmeDuration,
          applicationLink: response.url,
        },
      }),
      {
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      },
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        error:
          error instanceof Error
            ? error.message
            : String(error),
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      },
    );
  }
});