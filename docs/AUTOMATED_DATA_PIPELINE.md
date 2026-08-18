# Automated production-data pipeline

CSV is not the production source of truth for this project. Fast-changing facts such as tuition, admission requirements, programme availability, application URLs, and intake dates should be refreshed from authoritative sources.

## Target flow

`authoritative source -> collector -> scraped_data_staging -> normalizer -> validator -> change detector -> verified production tables -> matching engine`

## Production rules

- Prefer official university programme/admissions pages, official university websites, government higher-education registers, and recognised public education datasets.
- Never publish a fact solely because an AI model extracted or inferred it.
- Keep `source_url`, `last_verified_at`, and `is_verified` for publication-critical facts.
- Do not automatically overwrite previously verified values when a source changes. Stage the candidate change and validate it first.
- Do not delete valid production data because a fetch temporarily fails. Mark it for re-verification instead.
- Do not bypass authentication, CAPTCHAs, robots restrictions, or other access controls.
- Grade conversions require an authoritative, source-backed rule. Do not create universal mathematical equivalencies.
- Embassy/visa information must come from official government, embassy, or consular sources.

## Publication gate

The frontend only maps live Supabase programme records when the programme, institution, and admission requirement are all marked verified, have source URLs, and have verification timestamps no older than 365 days. Unverified or stale rows are ignored.

The hard-coded university catalogue is development-only unless `VITE_ENABLE_LOCAL_FALLBACK=true` is explicitly set. Keep this flag false in production.

## Next implementation phase

1. Build a source registry of approved institution domains and authoritative datasets.
2. Build a rate-limited collector that writes raw candidate facts to `scraped_data_staging` only.
3. Add structured provenance/change metadata to staging if needed.
4. Build deterministic normalisation into the existing foreign-key schema.
5. Build validation and deduplication before promotion.
6. Add a scheduled refresh job with retry/backoff and change detection.
7. Pilot on three institutions before scaling.
