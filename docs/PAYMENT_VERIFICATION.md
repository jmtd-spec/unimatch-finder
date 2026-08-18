# Payment verification requirement

The frontend must not unlock premium results from a query parameter or browser redirect alone.

Current safe behaviour:

- The Stripe Payment Link can be opened from the frontend.
- A `success=true` or `unlocked=true` return parameter is treated only as a payment-return signal; it does not unlock premium content.
- The previous client-side admin/query-parameter unlock paths have been removed.

## Required production implementation

Use trusted server-side code (for example a Supabase Edge Function) and Stripe webhook/payment verification to record a paid order. The frontend should request entitlement from that trusted backend and unlock only when the backend confirms payment.

Never expose a Supabase `service_role` key or Stripe secret key in Vite/browser code.
