"""
University Matching Platform — Compliance-Gated Crawler
==========================================================

Implements the Data Access Strategy document, Section 4 (Automated
Compliance Gate) and the "Scraping architecture" discussed for Tier 3
sources. This script does NOT touch any university page without first
checking robots.txt and scanning for restrictive Terms of Service
language — any domain that fails either check is skipped and logged,
never scraped anyway.

WORKFLOW
--------
1. Read a seed list of university admissions pages (seed_universities.csv)
2. For each URL: check robots.txt -> check ToS -> fetch page text
3. Send the page text to Claude to extract structured fields (tuition,
   admission requirements, deadlines, documents) as JSON
4. Write results to output.csv for human review (nothing is auto-published
   to the live database — see confidence_score / last_verified_at below)
5. Optionally upsert into Supabase, but ALWAYS with confidence_score set
   low and requires a human to review before it's shown to real students

REQUIREMENTS
------------
pip install requests beautifulsoup4 anthropic python-dotenv

ENVIRONMENT VARIABLES (.env file, see .env.example)
----------------------------------------------------
ANTHROPIC_API_KEY=...
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...   # server-side only, NEVER in frontend code

USAGE
-----
python scraper.py --input seed_universities.csv --output results.csv
python scraper.py --input seed_universities.csv --output results.csv --upsert
"""

import argparse
import csv
import json
import time
import urllib.robotparser
from dataclasses import dataclass, asdict
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv
import os

load_dotenv()

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY")
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

USER_AGENT = (
    "UniversityMatchBot/1.0 "
    "(+mailto:contact@yourdomain.example; research/matching purposes)"
)

RESTRICTED_PHRASES = [
    "no automated access",
    "no automated queries",
    "no scraping",
    "no data mining",
    "no crawling",
    "prohibited from using any robot",
    "prohibited from using any automated",
    "may not use any robot",
]

REQUEST_DELAY_SECONDS = 3  # conservative, regardless of what robots.txt allows


@dataclass
class CrawlResult:
    university_name: str
    source_url: str
    status: str  # "ok" | "blocked_robots" | "blocked_tos" | "fetch_error" | "extract_error"
    tuition_amount_min: str = ""
    tuition_amount_max: str = ""
    tuition_currency: str = ""
    tuition_details: str = ""
    tuition_url: str = ""
    admissions_url: str = ""
    min_grade_note: str = ""
    required_documents: str = ""
    application_deadline: str = ""
    next_intake: str = ""
    language_cert_required: str = ""
    confidence_note: str = ""


def check_robots_allowed(url: str) -> bool:
    """Return True only if robots.txt explicitly allows fetching this URL
    for our user agent. Fails closed: any error or disallow -> False."""
    parsed = urlparse(url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    rp = urllib.robotparser.RobotFileParser()
    rp.set_url(robots_url)
    try:
        rp.read()
    except Exception:
        # If robots.txt can't be read, be conservative and skip.
        return False
    return rp.can_fetch(USER_AGENT, url)


def check_tos_allows_scraping(base_url: str) -> bool:
    """Best-effort scan of a site's Terms of Service / Terms of Use page
    for language that restricts automated access. If no ToS page is found,
    this does NOT block (absence of a ToS page is not itself a restriction),
    but any restrictive phrase found DOES block."""
    parsed = urlparse(base_url)
    candidates = [
        f"{parsed.scheme}://{parsed.netloc}/terms",
        f"{parsed.scheme}://{parsed.netloc}/terms-of-use",
        f"{parsed.scheme}://{parsed.netloc}/terms-of-service",
        f"{parsed.scheme}://{parsed.netloc}/legal",
    ]
    for tos_url in candidates:
        try:
            resp = requests.get(tos_url, headers={"User-Agent": USER_AGENT}, timeout=8)
            if resp.status_code != 200:
                continue
            text = BeautifulSoup(resp.text, "html.parser").get_text(" ").lower()
            for phrase in RESTRICTED_PHRASES:
                if phrase in text:
                    return False
        except Exception:
            continue
    return True


def fetch_page_text(url: str) -> tuple[str, str] | None:
    try:
        resp = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=12)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "nav", "footer"]):
            tag.decompose()
        text = soup.get_text("\n")
        # Trim aggressively; admissions pages are usually not enormous,
        # and we don't want to blow the extraction prompt's budget.
        return text[:15000], resp.text
    except Exception:
        return None


def extract_official_fee_and_admissions_links(html: str, page_url: str) -> tuple[str, str]:
    page = urlparse(page_url)
    page_host = (page.hostname or "").lower()
    tuition_url = ""
    admissions_url = ""

    soup = BeautifulSoup(html, "html.parser")
    for anchor in soup.find_all("a", href=True):
        href = str(anchor.get("href", "")).strip()
        if not href:
            continue

        candidate = urljoin(page_url, href)
        parsed = urlparse(candidate)
        host = (parsed.hostname or "").lower()
        if parsed.scheme != "https" or not host or parsed.username or parsed.password or not (
            host == page_host or host.endswith(f".{page_host}")
        ):
            continue

        label = f"{anchor.get_text(' ', strip=True)} {parsed.path}".lower()
        if not tuition_url and any(
            term in label
            for term in ("tuition", "fee", "fees", "cost", "frais de scolarité", "droits d'inscription")
        ):
            tuition_url = candidate
        if not admissions_url and any(
            term in label
            for term in ("how to apply", "application procedure", "admission", "apply", "procédure d'admission", "candidater")
        ):
            admissions_url = candidate
        if tuition_url and admissions_url:
            break

    return tuition_url, admissions_url


EXTRACTION_SYSTEM_PROMPT = """You extract structured admissions data from
university web page text. Respond with ONLY a JSON object, no preamble, no
markdown fences. If a field is not clearly present in the text, use an
empty string for it — never guess or invent a number. Schema:

{
  "tuition_amount_min": "",
  "tuition_amount_max": "",
  "tuition_currency": "",
  "tuition_details": "A concise verbatim quote from the official page explaining fee audience, preparatory/non-EU charges, payment splits, and fee period; do not paraphrase",
  "min_grade_note": "",
  "required_documents": "",
  "application_deadline": "",
  "next_intake": "",
  "language_cert_required": ""
}"""


def extract_fields_with_claude(page_text: str) -> dict | None:
    if not ANTHROPIC_API_KEY:
        raise RuntimeError("ANTHROPIC_API_KEY not set")
    try:
        import anthropic

        client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)
        message = client.messages.create(
            model="claude-sonnet-5",
            max_tokens=500,
            system=EXTRACTION_SYSTEM_PROMPT,
            messages=[{"role": "user", "content": page_text}],
        )
        raw = message.content[0].text.strip()
        return json.loads(raw)
    except Exception as e:
        print(f"  extraction error: {e}")
        return None


def crawl_one(university_name: str, url: str) -> CrawlResult:
    print(f"Checking {university_name} ({url})")

    if not check_robots_allowed(url):
        print("  blocked by robots.txt — skipping")
        return CrawlResult(university_name, url, status="blocked_robots")

    if not check_tos_allows_scraping(url):
        print("  blocked by Terms of Service language — skipping")
        return CrawlResult(university_name, url, status="blocked_tos")

    text = fetch_page_text(url)
    if text is None:
        print("  fetch failed")
        return CrawlResult(university_name, url, status="fetch_error")

    page_text, page_html = text
    fields = extract_fields_with_claude(page_text)
    if fields is None:
        return CrawlResult(university_name, url, status="extract_error")

    tuition_url, admissions_url = extract_official_fee_and_admissions_links(page_html, url)
    return CrawlResult(
        university_name=university_name,
        source_url=url,
        status="ok",
        tuition_amount_min=fields.get("tuition_amount_min", ""),
        tuition_amount_max=fields.get("tuition_amount_max", ""),
        tuition_currency=fields.get("tuition_currency", ""),
        tuition_details=fields.get("tuition_details", ""),
        tuition_url=tuition_url,
        admissions_url=admissions_url,
        min_grade_note=fields.get("min_grade_note", ""),
        required_documents=fields.get("required_documents", ""),
        application_deadline=fields.get("application_deadline", ""),
        next_intake=fields.get("next_intake", ""),
        language_cert_required=fields.get("language_cert_required", ""),
        confidence_note="LOW CONFIDENCE — extracted automatically, needs human verification before publishing",
    )


def upsert_to_supabase(results: list[CrawlResult]):
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set")
    # NOTE: this is intentionally left as a manual review step rather than
    # a direct write into admission_requirements. Results are written to
    # a staging table so a human confirms before anything reaches students.
    headers = {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates",
    }
    ok_results = [r for r in results if r.status == "ok"]
    resp = requests.post(
        f"{SUPABASE_URL}/rest/v1/scraped_data_staging",
        headers=headers,
        json=[asdict(r) for r in ok_results],
        timeout=15,
    )
    print(f"Supabase upsert status: {resp.status_code}")
    if resp.status_code >= 300:
        print(resp.text)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="seed_universities.csv")
    parser.add_argument("--output", default="results.csv")
    parser.add_argument("--upsert", action="store_true", help="also push results to Supabase staging table")
    args = parser.parse_args()

    with open(args.input, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    results = []
    for row in rows:
        result = crawl_one(row["university_name"], row["url"])
        results.append(result)
        time.sleep(REQUEST_DELAY_SECONDS)

    with open(args.output, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(asdict(results[0]).keys()))
        writer.writeheader()
        for r in results:
            writer.writerow(asdict(r))

    print(f"\nDone. {len(results)} pages processed. Results written to {args.output}")
    print("Review results.csv manually before entering anything into the live database.")

    if args.upsert:
        upsert_to_supabase(results)


if __name__ == "__main__":
    main()
