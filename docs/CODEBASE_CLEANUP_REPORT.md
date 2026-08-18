# Codebase cleanup report

## Preserved

- Existing React/Vite UI and routes.
- Existing Supabase publishable-key client.
- Normalized Supabase programme loading through `programs -> institutions -> countries` and `programs -> admission_requirements` relationships.
- Existing matching UI and local hard-coded catalogue for development use.

## Fixed / hardened

- Removed the invalid `admission_requirements.grading_scale_id` field from the live programme query because it is not part of the deployed normalized schema.
- Added mapping for `required_documents` and `next_intake_date` from their actual normalized tables/fields.
- Live programme rows are ignored unless programme, institution, and admission requirement records are all verified, source-backed, and verified within 365 days.
- Missing admission grade thresholds are no longer silently replaced with an invented default.
- The applicant grade score now compares the normalized applicant grade with the programme's verified `min_grade_canonical` threshold.
- Unknown tuition is treated neutrally rather than being silently interpreted as an expensive numeric value.
- Production local-catalog fallback is disabled by default. It remains available in development or when explicitly enabled with `VITE_ENABLE_LOCAL_FALLBACK=true`.
- Removed duplicate Supabase client file and duplicate page alias files.
- Removed the abandoned CSV-first production-import scripts and status documents.
- Added an automated-source pipeline design document.
- Removed client-side payment unlock via `?success=true`, `?unlocked=true`, `?admin=true`, and keyboard admin shortcut.
- Payment return parameters now display a verification-pending notice only; they do not unlock paid content.
- Removed fake payment-confirmed UI/reference claims.
- Removed student name/payment reference from the external QR-code URL payload.
- Updated Privacy Policy, Terms, Contact branding/contact details.
- Fixed an incomplete duplicate `<button>` token left in the PDF modal markup.

## Still required before public paid launch

1. Implement trusted server-side Stripe payment verification/entitlement (for example with a Supabase Edge Function + Stripe webhook).
2. Populate live Supabase with authoritative, verified, fresh institution/program/admission data.
3. Implement the automated source collector/change-detection pipeline described in `AUTOMATED_DATA_PIPELINE.md`.
4. Run `npm install` and `npm run build` in the Codespace, then test the live browser console/network.

## Validation performed here

All TypeScript/TSX source files were syntax-transpiled successfully with the TypeScript compiler. A full Vite build could not be run in this isolated environment because the uploaded ZIP intentionally excluded `node_modules` and outbound package installation is unavailable. Run the normal production build in the Codespace after replacing the files.
