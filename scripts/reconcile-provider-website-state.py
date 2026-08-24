#!/usr/bin/env python3
"""
UniMatch provider website reconciliation — current production state.

Purpose
-------
Read the live Supabase catalogue_providers table and establish one clean source
of truth after website enrichment batches 1–21.

Safety
------
- READ ONLY database transaction.
- ZERO database writes.
- No network requests.
- Does not modify website, address, source_metadata, or any other field.

Reports
-------
- total provider rows
- rows with a non-empty website
- rows still missing a website
- website URL quality checks
- duplicate exact website URLs / duplicate hosts
- country-level coverage
- current provider rows with websites
- current provider rows without websites
"""

from __future__ import annotations

import json
import os
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import psycopg
from psycopg.rows import dict_row


REPORT_DIR = Path("scripts/data/provider-website-reconciliation-current")
REPORT_DIR.mkdir(parents=True, exist_ok=True)


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def inspect_url(value):
    issues = []

    if not nonempty(value):
        return {
            "url": value,
            "host": None,
            "scheme": None,
            "issues": ["missing"],
        }

    url = value.strip()

    try:
        parsed = urlparse(url)
    except Exception:
        return {
            "url": url,
            "host": None,
            "scheme": None,
            "issues": ["parse_error"],
        }

    scheme = (parsed.scheme or "").lower()
    host = (parsed.hostname or "").lower() or None

    if scheme not in {"http", "https"}:
        issues.append("invalid_scheme")

    if scheme != "https":
        issues.append("not_https")

    if not host:
        issues.append("missing_host")

    if parsed.username or parsed.password:
        issues.append("credentials_in_url")

    if parsed.fragment:
        issues.append("fragment")

    return {
        "url": url,
        "host": host,
        "scheme": scheme or None,
        "issues": issues,
    }


def main():
    db_url = os.environ.get("SUPABASE_DB_URL") or os.environ.get("DATABASE_URL")

    if not db_url:
        raise SystemExit("SUPABASE_DB_URL or DATABASE_URL is required")

    started = datetime.now(timezone.utc)

    with psycopg.connect(db_url, autocommit=False) as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("BEGIN TRANSACTION READ ONLY")

            cur.execute("""
                select
                    id::text as provider_id,
                    name as provider_name,
                    country_code,
                    website
                from public.catalogue_providers
                order by country_code, name, id
            """)
            rows = cur.fetchall()

        conn.rollback()

    total = len(rows)
    with_website = [r for r in rows if nonempty(r.get("website"))]
    missing = [r for r in rows if not nonempty(r.get("website"))]

    website_audit = []
    url_issue_counts = Counter()
    exact_url_groups = defaultdict(list)
    host_groups = defaultdict(list)
    country = defaultdict(lambda: {
        "total": 0,
        "with_website": 0,
        "missing_website": 0,
    })

    for row in rows:
        cc = row.get("country_code") or "UNKNOWN"
        country[cc]["total"] += 1

        if nonempty(row.get("website")):
            country[cc]["with_website"] += 1

            audit = inspect_url(row["website"])
            for issue in audit["issues"]:
                url_issue_counts[issue] += 1

            clean_url = row["website"].strip()
            exact_url_groups[clean_url].append(row)

            if audit["host"]:
                host_groups[audit["host"]].append(row)

            website_audit.append({
                "provider_id": row["provider_id"],
                "provider_name": row["provider_name"],
                "country_code": row["country_code"],
                "website": clean_url,
                "host": audit["host"],
                "scheme": audit["scheme"],
                "issues": audit["issues"],
            })
        else:
            country[cc]["missing_website"] += 1

    invalid_rows = [r for r in website_audit if r["issues"]]

    exact_duplicates = []
    for url, members in sorted(exact_url_groups.items()):
        if len(members) > 1:
            exact_duplicates.append({
                "website": url,
                "count": len(members),
                "providers": [
                    {
                        "provider_id": m["provider_id"],
                        "provider_name": m["provider_name"],
                        "country_code": m["country_code"],
                    }
                    for m in members
                ],
            })

    host_duplicates = []
    for host, members in sorted(host_groups.items()):
        if len(members) > 1:
            host_duplicates.append({
                "host": host,
                "count": len(members),
                "providers": [
                    {
                        "provider_id": m["provider_id"],
                        "provider_name": m["provider_name"],
                        "country_code": m["country_code"],
                        "website": m["website"].strip(),
                    }
                    for m in members
                ],
            })

    country_rows = []
    for cc, stats in sorted(country.items()):
        coverage = (
            round(stats["with_website"] / stats["total"] * 100, 2)
            if stats["total"] else 0.0
        )
        country_rows.append({
            "country_code": cc,
            **stats,
            "coverage_percent": coverage,
        })

    summary = {
        "started_at": started.isoformat(),
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "database_transaction": "READ ONLY",
        "database_writes": 0,
        "network_requests": 0,
        "provider_rows_total": total,
        "providers_with_website": len(with_website),
        "providers_missing_website": len(missing),
        "coverage_percent": round(
            len(with_website) / total * 100,
            2,
        ) if total else 0.0,
        "website_url_issue_rows": len(invalid_rows),
        "website_url_issue_counts": dict(sorted(url_issue_counts.items())),
        "duplicate_exact_website_groups": len(exact_duplicates),
        "duplicate_host_groups": len(host_duplicates),
        "expected_after_batches_1_to_21": {
            "provider_rows_total": 8172,
            "providers_with_website": 1068,
            "providers_missing_website": 7104,
        },
        "expected_state_matches": (
            total == 8172
            and len(with_website) == 1068
            and len(missing) == 7104
        ),
    }

    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    (REPORT_DIR / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    (REPORT_DIR / "providers-with-website.json").write_text(
        json.dumps(with_website, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    (REPORT_DIR / "providers-missing-website.json").write_text(
        json.dumps(missing, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    (REPORT_DIR / "website-url-audit.json").write_text(
        json.dumps(website_audit, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    (REPORT_DIR / "website-url-issues.json").write_text(
        json.dumps(invalid_rows, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    (REPORT_DIR / "duplicate-exact-websites.json").write_text(
        json.dumps(exact_duplicates, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    (REPORT_DIR / "duplicate-hosts.json").write_text(
        json.dumps(host_duplicates, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    (REPORT_DIR / "country-coverage.json").write_text(
        json.dumps(country_rows, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("=== PROVIDER WEBSITE RECONCILIATION — CURRENT STATE ===")
    print(f"Provider rows total:       {total}")
    print(f"With website:              {len(with_website)}")
    print(f"Missing website:           {len(missing)}")
    print(f"Coverage:                  {summary['coverage_percent']}%")
    print(f"URL issue rows:            {len(invalid_rows)}")
    print(f"Exact duplicate groups:    {len(exact_duplicates)}")
    print(f"Duplicate host groups:     {len(host_duplicates)}")
    print(f"Expected state matches:    {summary['expected_state_matches']}")
    print("Database transaction:      READ ONLY")
    print("Database writes:           0")
    print("Network requests:          0")
    print(f"Output:                    {REPORT_DIR}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
