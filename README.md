# University Data Crawler

Implements the Data Access Strategy document's compliance gate (robots.txt
check, Terms of Service scan, rate limiting) plus LLM-based structured
extraction, per the "Scraping architecture" the strategy describes.

## What it does

For each university admissions URL in seed_universities.csv:
1. Checks robots.txt — skips the page if disallowed
2. Scans the site's Terms of Service for restrictive language — skips if found
3. Fetches the page and asks Claude to extract tuition, admission notes,
   deadlines, and required documents as structured JSON (never inventing
   numbers — empty string if a field isn't clearly present)
4. Writes everything to results.csv for YOU to review
5. Optionally (--upsert flag) pushes results into a Supabase staging table —
   NOT directly into the live admission_requirements table. A human must
   review and promote each row before it reaches real students.

## Setup

```bash
pip install -r requirements.txt
cp .env.example .env
# then edit .env with your real ANTHROPIC_API_KEY and Supabase credentials
```

## Run

```bash
python scraper.py --input seed_universities.csv --output results.csv
```

Add --upsert to also push to the Supabase staging table (requires
SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env, and the
scraped_data_staging table from schema.sql to already exist).

## Important

- This only works from an environment with normal internet access (your
  Codespace or your own computer) — it can't run inside a sandboxed
  environment with restricted network access.
- Add more rows to seed_universities.csv to expand coverage — one row per
  university admissions page you want checked.
- Never skip the manual review step. Everything lands in a staging table
  specifically so nothing scraped is shown to a real student unverified.
