# Payment verification and Stripe configuration

The frontend must not unlock premium results from a query parameter or browser redirect alone.

Current safe behaviour:

- The frontend opens the configured Stripe Payment Link using `VITE_STRIPE_PAYMENT_LINK`.
- A payment-return signal is not sufficient to unlock premium content. The `secure-match` Supabase Edge Function verifies that the Stripe session is paid and complete, matches the signed report reference, and contains exactly one line item with the configured price ID, amount, and EUR currency.
- Premium access is provided only after successful server-side verification.

## Current one-time report price

- Stripe product: `prod_V5HeQ2Apwha1pv`
- One-time price: `€37.00 EUR`
- Stripe Price ID: `price_1UfsBll8xZcYEZAojYFzecQh`
- Payment Link: `https://buy.stripe.com/9B628reQUbaO3Gc3s48N202`
- Reference price `€99.00 EUR` is display-only and is not used for checkout or payment verification.

Configure these values:

- **Vercel project environment:** `VITE_STRIPE_PAYMENT_LINK=https://buy.stripe.com/9B628reQUbaO3Gc3s48N202`
- **Supabase Edge Function secrets for `secure-match`:** `STRIPE_PRICE_ID=price_1UfsBll8xZcYEZAojYFzecQh` and `STRIPE_AMOUNT_TOTAL=3700`
- Keep the existing `STRIPE_SECRET_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` configured as Supabase Edge Function secrets. Do not expose them through Vercel `VITE_*` variables or browser code.

After changing Vercel environment values, redeploy the frontend. After changing Supabase function secrets, redeploy the `secure-match` Edge Function so the new values are loaded.
