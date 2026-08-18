import Stripe from 'npm:stripe@^22'

const stripe = new Stripe(
  Deno.env.get('STRIPE_SECRET_KEY')!
)

Deno.serve(async (req) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Content-Type': 'application/json',
  }

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers })
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers }
    )
  }

  try {
    const { session_id, client_reference_id } = await req.json()

    if (
      !session_id ||
      typeof session_id !== 'string' ||
      !client_reference_id ||
      typeof client_reference_id !== 'string'
    ) {
      return new Response(
        JSON.stringify({ error: 'Missing session_id' }),
        { status: 400, headers }
      )
    }

    const session = await stripe.checkout.sessions.retrieve(session_id)

    const paid =
      session.payment_status === 'paid' &&
      session.status === 'complete' &&
      session.amount_total === 9900 &&
      session.currency === 'eur' &&
      session.client_reference_id === client_reference_id

    return new Response(
      JSON.stringify({
        paid,
        payment_status: session.payment_status,
        status: session.status,
        amount_total: session.amount_total,
        currency: session.currency,
        client_reference_id: session.client_reference_id,
      }),
      { status: 200, headers }
    )
  } catch (error) {
    console.error('Stripe verification failed', error)

    return new Response(
      JSON.stringify({ error: 'Unable to verify payment' }),
      { status: 400, headers }
    )
  }
})
