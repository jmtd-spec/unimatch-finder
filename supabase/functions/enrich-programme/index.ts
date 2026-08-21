type EnrichmentRequest = {
  programmeName: string;
  universityName?: string | null;
  country?: string | null;
  sourceUrl: string;
};

type Evidence = {
  field: 'tuition' | 'deadline' | 'intake' | 'documents';
  text: string;
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

const cleanText = (value: string) =>
  value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();

const extractEvidence = (
  text: string,
  field: Evidence['field'],
  patterns: RegExp[],
): Evidence[] => {
  const results: Evidence[] = [];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const value = match[0]?.trim();

      if (!value) continue;

      if (
        results.some(
          (item) =>
            item.text.toLowerCase() ===
            value.toLowerCase(),
        )
      ) {
        continue;
      }

      results.push({
        field,
        text: value.slice(0, 500),
      });

      if (results.length >= 5) {
        return results;
      }
    }
  }

  return results;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: corsHeaders,
    });
  }

  try {
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({
          error: 'POST required',
        }),
        {
          status: 405,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        },
      );
    }

    const body =
      (await req.json()) as EnrichmentRequest;

    const programmeName =
      body.programmeName?.trim();

    const sourceUrl =
      body.sourceUrl?.trim();

    if (!programmeName || !sourceUrl) {
      return new Response(
        JSON.stringify({
          error:
            'programmeName and sourceUrl are required',
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        },
      );
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(sourceUrl);
    } catch {
      return new Response(
        JSON.stringify({
          error: 'Invalid sourceUrl',
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        },
      );
    }

    if (
      parsedUrl.protocol !== 'https:' &&
      parsedUrl.protocol !== 'http:'
    ) {
      return new Response(
        JSON.stringify({
          error: 'Unsupported URL protocol',
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        },
      );
    }

    const response = await fetch(
      parsedUrl.toString(),
      {
        redirect: 'follow',
        headers: {
          Accept:
            'text/html,application/xhtml+xml',
          'User-Agent':
            'Digital-Academy-Intelligence/1.0 programme-enrichment',
        },
      },
    );

    if (!response.ok) {
      throw new Error(
        `Official page returned HTTP ${response.status}`,
      );
    }

    const contentType =
      response.headers.get('content-type') ?? '';

    if (!contentType.includes('text/html')) {
      throw new Error(
        `Unsupported content type: ${contentType}`,
      );
    }

    const html = await response.text();

    const text = cleanText(html);

    const tuition = extractEvidence(
      text,
      'tuition',
      [
        /.{0,120}\btuition\b.{0,220}/gi,
        /.{0,120}\bstudy fees?\b.{0,220}/gi,
        /.{0,120}\btuition fees?\b.{0,220}/gi,
        /.{0,120}\bfees? per year\b.{0,220}/gi,
        /.{0,100}[€£$]\s?[\d,.]+.{0,180}/gi,
      ],
    );

    const deadline = extractEvidence(
      text,
      'deadline',
      [
        /.{0,120}\bapplication deadline\b.{0,220}/gi,
        /.{0,120}\bdeadline for applications\b.{0,220}/gi,
        /.{0,120}\bapply by\b.{0,220}/gi,
        /.{0,120}\bapplications close\b.{0,220}/gi,
      ],
    );

    const intake = extractEvidence(
      text,
      'intake',
      [
        /.{0,120}\bintake\b.{0,220}/gi,
        /.{0,120}\bstart date\b.{0,220}/gi,
        /.{0,120}\bprogramme starts?\b.{0,220}/gi,
        /.{0,120}\bsemester starts?\b.{0,220}/gi,
      ],
    );

    const documents = extractEvidence(
      text,
      'documents',
      [
        /.{0,120}\brequired documents\b.{0,300}/gi,
        /.{0,120}\bsupporting documents\b.{0,300}/gi,
        /.{0,120}\bdocuments required\b.{0,300}/gi,
        /.{0,120}\bacademic transcript\b.{0,250}/gi,
      ],
    );

    return new Response(
      JSON.stringify(
        {
          programmeName,
          universityName:
            body.universityName ?? null,
          country: body.country ?? null,

          source: {
            requestedUrl: sourceUrl,
            finalUrl: response.url,
            hostname: new URL(
              response.url,
            ).hostname,
            httpStatus: response.status,
          },

          checkedAt:
            new Date().toISOString(),

          evidence: {
            tuition,
            deadline,
            intake,
            documents,
          },

          evidenceCounts: {
            tuition: tuition.length,
            deadline: deadline.length,
            intake: intake.length,
            documents: documents.length,
          },

          // Prototype only:
          // evidence is NOT yet promoted to verified data.
          verified: false,
        },
        null,
        2,
      ),
      {
        status: 200,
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
