#!/usr/bin/env python3
"""
Bulk-enrich catalogue_providers.website and catalogue_providers.address.

Hard rules:
- NEVER updates provider names.
- NEVER touches programmes, offerings, matching, scoring, ranking or tiers.
- Existing non-empty website/address values are NEVER overwritten.
- Website accepted only from a strict ROR chosen match:
  exact country, education org type, strong name similarity.
- Street address accepted only from structured PostalAddress/<address>
  data found on the accepted official university website.
"""

from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlparse

import psycopg
import requests
from bs4 import BeautifulSoup
from psycopg.rows import dict_row

ROR_API = "https://api.ror.org/v2/organizations"
MIN_NAME_SIMILARITY = 0.78
ROR_DELAY_SECONDS = 0.35
TIMEOUT = 20
MAX_CONTACT_PAGES = 4

REPORT_DIR = Path("scripts/data/provider-web-enrichment")
REPORT_DIR.mkdir(parents=True, exist_ok=True)

BLOCKED = {
    "wikipedia.org", "facebook.com", "linkedin.com", "instagram.com",
    "twitter.com", "x.com", "youtube.com", "unirank.org", "4icu.org",
    "free-apply.com", "studyportals.com", "mastersportal.com",
    "bachelorsportal.com", "phdportal.com", "hotcoursesabroad.com",
    "radon.nauka.gov.pl", "polon.nauka.gov.pl",
}

CONTACT_HINTS = (
    "contact", "kontakt", "contacts", "contatti", "contacto",
    "contactos", "impressum", "imprint",
)


def norm(value: str | None) -> str:
    if not value:
        return ""
    value = unicodedata.normalize("NFD", value)
    value = "".join(c for c in value if unicodedata.category(c) != "Mn")
    value = value.casefold().replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def sim(a: str, b: str) -> float:
    return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()


def valid_url(url: str | None) -> bool:
    if not url:
        return False
    p = urlparse(url)
    if p.scheme not in {"http", "https"} or not p.hostname:
        return False
    host = p.hostname.lower()
    return not any(x in host for x in BLOCKED)


def org_names(org: dict[str, Any]) -> list[str]:
    return [
        x["value"].strip()
        for x in (org.get("names") or [])
        if isinstance(x.get("value"), str) and x["value"].strip()
    ]


def country_codes(org: dict[str, Any]) -> set[str]:
    out = set()
    for loc in org.get("locations") or []:
        d = loc.get("geonames_details") or {}
        code = d.get("country_code")
        if isinstance(code, str):
            out.add(code.upper())
    return out


def official_website(org: dict[str, Any]) -> str | None:
    for link in org.get("links") or []:
        if link.get("type") == "website" and valid_url(link.get("value")):
            return link["value"].strip()
    return None


def choose_ror(session, row, client_id):
    affiliation = ", ".join(
        x for x in [
            row["name"], row.get("city"),
            row.get("country_name") or row["country_code"]
        ] if x
    )
    headers = {
        "User-Agent": "UniMatch-DAI-provider-enrichment/1.0",
        "Accept": "application/json",
    }
    if client_id:
        headers["Client-Id"] = client_id

    r = session.get(
        ROR_API,
        params={"affiliation": affiliation},
        headers=headers,
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    items = r.json().get("items") or []
    chosen = next((x for x in items if x.get("chosen") is True), None)

    diag = {"affiliation": affiliation}
    if not chosen:
        diag["reason"] = "no_chosen_match"
        return None, diag

    org = chosen.get("organization") or {}
    if org.get("status") != "active":
        diag["reason"] = "inactive"
        return None, diag

    types = {str(x).lower() for x in (org.get("types") or [])}
    if "education" not in types:
        diag["reason"] = "not_education"
        return None, diag

    if row["country_code"].upper() not in country_codes(org):
        diag["reason"] = "country_mismatch"
        return None, diag

    names = org_names(org)
    best = max((sim(row["name"], n) for n in names), default=0.0)
    diag["name_similarity"] = round(best, 4)
    if best < MIN_NAME_SIMILARITY:
        diag["reason"] = "name_similarity_low"
        return None, diag

    website = official_website(org)
    if not website:
        diag["reason"] = "no_ror_website"
        return None, diag

    diag.update({
        "reason": "accepted",
        "ror_id": org.get("id"),
        "website": website,
    })
    return org, diag


def address_text(value):
    if isinstance(value, str):
        value = re.sub(r"\s+", " ", value).strip()
        return value if len(value) >= 8 else None
    if not isinstance(value, dict):
        return None
    vals = [
        value.get("streetAddress"), value.get("postalCode"),
        value.get("addressLocality"), value.get("addressRegion"),
        value.get("addressCountry"),
    ]
    parts = []
    for v in vals:
        if isinstance(v, str):
            v = re.sub(r"\s+", " ", v).strip()
            if v and v not in parts:
                parts.append(v)
    return ", ".join(parts) if len(parts) >= 2 else None


def walk_json(v):
    if isinstance(v, dict):
        yield v
        for x in v.values():
            yield from walk_json(x)
    elif isinstance(v, list):
        for x in v:
            yield from walk_json(x)


def extract_address(html: str) -> str | None:
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup.find_all("script", attrs={"type": "application/ld+json"}):
        raw = tag.string or tag.get_text(" ", strip=True)
        if not raw:
            continue
        try:
            payload = json.loads(raw)
        except Exception:
            continue
        for node in walk_json(payload):
            addr = address_text(node.get("address"))
            if addr:
                return addr

    for tag in soup.find_all("address"):
        value = re.sub(r"\s+", " ", tag.get_text(" ", strip=True)).strip()
        if 8 <= len(value) <= 350:
            return value
    return None


def same_site(a: str, b: str) -> bool:
    ha = (urlparse(a).hostname or "").lower().removeprefix("www.")
    hb = (urlparse(b).hostname or "").lower().removeprefix("www.")
    return ha == hb or ha.endswith("." + hb) or hb.endswith("." + ha)


def address_from_official_site(session, website):
    headers = {"User-Agent": "UniMatch-DAI-provider-enrichment/1.0"}
    try:
        r = session.get(website, headers=headers, timeout=TIMEOUT, allow_redirects=True)
        r.raise_for_status()
    except Exception:
        return None, website

    final_url = r.url
    addr = extract_address(r.text)
    if addr:
        return addr, final_url

    soup = BeautifulSoup(r.text, "html.parser")
    pages = []
    for a in soup.find_all("a", href=True):
        hay = norm(str(a.get("href")) + " " + a.get_text(" ", strip=True))
        if not any(h in hay for h in CONTACT_HINTS):
            continue
        u = urljoin(final_url, str(a["href"]))
        if same_site(final_url, u) and u not in pages:
            pages.append(u)
        if len(pages) >= MAX_CONTACT_PAGES:
            break

    for u in pages:
        try:
            rr = session.get(u, headers=headers, timeout=TIMEOUT, allow_redirects=True)
            rr.raise_for_status()
        except Exception:
            continue
        if not same_site(final_url, rr.url):
            continue
        addr = extract_address(rr.text)
        if addr:
            return addr, final_url

    return None, final_url


def ensure_columns(conn):
    with conn.cursor() as cur:
        cur.execute("""
            alter table public.catalogue_providers
              add column if not exists website text,
              add column if not exists address text,
              add column if not exists source_metadata jsonb
                not null default '{}'::jsonb
        """)
    conn.commit()


def load_rows(conn, limit):
    sql = """
        select
          p.id::text as id,
          p.name,
          p.country_code,
          p.city,
          p.website,
          p.address,
          c.name as country_name
        from public.catalogue_providers p
        left join public.catalogue_countries c
          on c.code = p.country_code
        where p.name is not null
          and btrim(p.name) <> ''
          and (
            p.website is null or btrim(p.website) = ''
            or p.address is null or btrim(p.address) = ''
          )
        order by p.country_code, p.name, p.id
    """
    params = ()
    if limit:
        sql += " limit %s"
        params = (limit,)
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, params)
        return cur.fetchall()


def write_row(conn, row, website, address, metadata):
    with conn.cursor() as cur:
        cur.execute("""
            update public.catalogue_providers
            set
              website = case
                when website is null or btrim(website) = '' then %s
                else website
              end,
              address = case
                when address is null or btrim(address) = '' then %s
                else address
              end,
              source_metadata =
                coalesce(source_metadata, '{}'::jsonb)
                || jsonb_build_object(
                    'officialWebEnrichment',
                    %s::jsonb
                )
            where id = %s::uuid
        """, (
            website,
            address,
            json.dumps(metadata, ensure_ascii=False),
            row["id"],
        ))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--limit", type=int)
    args = ap.parse_args()

    db_url = os.environ.get("SUPABASE_DB_URL") or os.environ.get("DATABASE_URL")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL or DATABASE_URL is required")

    client_id = os.environ.get("ROR_CLIENT_ID")
    session = requests.Session()
    started = datetime.now(timezone.utc)
    report = {
        "mode": "write" if args.write else "dry-run",
        "started_at": started.isoformat(),
        "rows": [],
        "summary": {
            "candidates": 0, "accepted": 0, "website_found": 0,
            "address_found": 0, "written": 0, "skipped": 0, "errors": 0,
        },
    }

    with psycopg.connect(db_url) as conn:
        ensure_columns(conn)
        rows = load_rows(conn, args.limit)
        report["summary"]["candidates"] = len(rows)

        for i, row in enumerate(rows, 1):
            item = {
                "provider_id": row["id"],
                "provider_name": row["name"],
                "country_code": row["country_code"],
                "city": row.get("city"),
                "existing_website": row.get("website"),
                "existing_address": row.get("address"),
            }
            try:
                org, diag = choose_ror(session, row, client_id)
                item["ror"] = diag
                if not org:
                    report["summary"]["skipped"] += 1
                    report["rows"].append(item)
                    time.sleep(ROR_DELAY_SECONDS)
                    continue

                report["summary"]["accepted"] += 1
                website = official_website(org)
                if website:
                    report["summary"]["website_found"] += 1

                address = None
                final_website = website
                if website and not row.get("address"):
                    address, final_website = address_from_official_site(session, website)
                    if address:
                        report["summary"]["address_found"] += 1

                if final_website and valid_url(final_website):
                    website = final_website

                metadata = {
                    "source": "ROR v2 + official university website",
                    "ror_id": org.get("id"),
                    "verified_at": datetime.now(timezone.utc).isoformat(),
                    "website_source": "ROR links[type=website]",
                    "address_source":
                        "official website structured PostalAddress"
                        if address else None,
                    "provider_name_changed": False,
                    "country_code": row["country_code"],
                }

                proposed_website = None if row.get("website") else website
                proposed_address = None if row.get("address") else address
                item["proposed_website"] = proposed_website
                item["proposed_address"] = proposed_address
                item["metadata"] = metadata

                if args.write and (proposed_website or proposed_address):
                    write_row(conn, row, proposed_website, proposed_address, metadata)
                    conn.commit()
                    report["summary"]["written"] += 1

            except Exception as exc:
                conn.rollback()
                item["error"] = f"{type(exc).__name__}: {exc}"
                report["summary"]["errors"] += 1

            report["rows"].append(item)
            print(f"[{i}/{len(rows)}] {row['country_code']} | {row['name']}")
            time.sleep(ROR_DELAY_SECONDS)

    report["finished_at"] = datetime.now(timezone.utc).isoformat()
    stamp = started.strftime("%Y%m%dT%H%M%SZ")
    out = REPORT_DIR / f"provider-web-enrichment-{stamp}.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report["summary"], indent=2))
    print(f"Report: {out}")


if __name__ == "__main__":
    main()
