#!/usr/bin/env python3
"""
Network-only recheck for 112 provider website candidates.

This does NOT connect to Supabase and cannot write provider data.
For each pinned candidate it probes:
  1) the exact ROR-derived proposed URL
  2) the HTTPS origin root for the same hostname

It records redirects, content type, HTML title, first H1 and canonical link so
the resulting artifact can be reviewed before any second SAFE_WRITE batch.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import html
import ipaddress
import json
import re
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

EXPECTED = 112
TIMEOUT = 15
MAX_BYTES = 2_000_000
WORKERS = 12
REPORT_DIR = Path("scripts/data/provider-review-url-recheck")
REPORT_DIR.mkdir(parents=True, exist_ok=True)

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "facebook.com", "linkedin.com", "instagram.com",
    "twitter.com", "x.com", "youtube.com", "unirank.org", "4icu.org",
    "free-apply.com", "studyportals.com", "mastersportal.com",
    "bachelorsportal.com", "phdportal.com", "hotcoursesabroad.com",
    "radon.nauka.gov.pl", "polon.nauka.gov.pl",
}

FILEISH_RE = re.compile(
    r"\.(?:pdf|gif|jpe?g|png|svg|webp|docx?|xlsx?|pptx?|zip|rar|7z|xml|json|csv)"
    r"(?:$|[?#])",
    re.I,
)
DATED_RE = re.compile(r"/(?:19|20)\d{2}(?:/|$)")


def norm_host(url: str) -> str:
    host = (urlparse(url).hostname or "").lower().rstrip(".")
    return host.removeprefix("www.")


def same_site(a: str, b: str) -> bool:
    ha = norm_host(a)
    hb = norm_host(b)
    if not ha or not hb:
        return False
    return ha == hb or ha.endswith("." + hb) or hb.endswith("." + ha)


def safe_public_target(url: str) -> tuple[bool, str | None]:
    try:
        p = urlparse(url)
    except Exception:
        return False, "invalid_url"

    if p.scheme not in {"http", "https"} or not p.hostname:
        return False, "invalid_scheme_or_host"

    host = p.hostname.lower()
    if any(x in host for x in BLOCKED_HOST_PARTS):
        return False, "blocked_host"
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        return False, "local_host"

    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return False, "non_public_ip"
    except ValueError:
        pass

    return True, None


def compact_text(value: str | None, limit: int = 300) -> str | None:
    if not value:
        return None
    value = re.sub(r"\s+", " ", html.unescape(value)).strip()
    return value[:limit] if value else None


def extract_html_signals(body: bytes, base_url: str) -> dict:
    text = body.decode("utf-8", errors="replace")
    soup = BeautifulSoup(text, "html.parser")

    title = compact_text(soup.title.get_text(" ", strip=True) if soup.title else None)
    h1_tag = soup.find("h1")
    h1 = compact_text(h1_tag.get_text(" ", strip=True) if h1_tag else None)

    canonical = None
    for tag in soup.find_all("link"):
        rel = tag.get("rel") or []
        rel_values = [str(v).lower() for v in (rel if isinstance(rel, list) else [rel])]
        if "canonical" in rel_values and tag.get("href"):
            canonical = urljoin(base_url, str(tag["href"]).strip())
            break

    return {"title": title, "h1": h1, "canonical": canonical}


def probe(url: str, original_site: str) -> dict:
    started = time.monotonic()
    ok_target, target_reason = safe_public_target(url)
    if not ok_target:
        return {
            "requested_url": url,
            "ok": False,
            "error": target_reason,
            "elapsed_ms": 0,
        }

    headers = {
        "User-Agent": "UniMatch-provider-review-url-recheck/1.0",
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.2",
    }

    try:
        with requests.get(
            url,
            headers=headers,
            timeout=TIMEOUT,
            allow_redirects=True,
            stream=True,
        ) as response:
            chunks = []
            total = 0
            for chunk in response.iter_content(chunk_size=65536):
                if not chunk:
                    continue
                remaining = MAX_BYTES - total
                if remaining <= 0:
                    break
                chunks.append(chunk[:remaining])
                total += min(len(chunk), remaining)
                if total >= MAX_BYTES:
                    break

            body = b"".join(chunks)
            final_url = response.url
            content_type = (response.headers.get("content-type") or "").lower()
            is_html = (
                "text/html" in content_type
                or "application/xhtml+xml" in content_type
                or body[:500].lower().find(b"<html") >= 0
            )

            signals = {"title": None, "h1": None, "canonical": None}
            if is_html:
                signals = extract_html_signals(body, final_url)

            success_status = 200 <= response.status_code < 400
            final_https = urlparse(final_url).scheme.lower() == "https"
            final_same_site = same_site(original_site, final_url)
            html_sufficient = is_html and len(body) >= 500

            ok = (
                success_status
                and final_https
                and final_same_site
                and html_sufficient
            )

            return {
                "requested_url": url,
                "ok": ok,
                "status": response.status_code,
                "final_url": final_url,
                "redirect_count": len(response.history),
                "content_type": content_type or None,
                "bytes_sampled": len(body),
                "is_html": is_html,
                "final_https": final_https,
                "final_same_site": final_same_site,
                "title": signals["title"],
                "h1": signals["h1"],
                "canonical": signals["canonical"],
                "looks_like_file": bool(FILEISH_RE.search(final_url)),
                "looks_like_dated_content": bool(DATED_RE.search(urlparse(final_url).path)),
                "elapsed_ms": int((time.monotonic() - started) * 1000),
                "error": None,
            }

    except Exception as exc:
        return {
            "requested_url": url,
            "ok": False,
            "error": f"{type(exc).__name__}: {exc}",
            "elapsed_ms": int((time.monotonic() - started) * 1000),
        }


def canonical_root(url: str) -> str:
    p = urlparse(url)
    return f"https://{p.hostname}/"


def recheck_one(row: dict) -> dict:
    original = row["proposed_website"]
    root = canonical_root(original)

    original_probe = probe(original, original)
    root_probe = probe(root, original)

    if original_probe.get("ok") and root_probe.get("ok"):
        probe_status = "BOTH_LIVE"
    elif original_probe.get("ok"):
        probe_status = "ORIGINAL_LIVE_ONLY"
    elif root_probe.get("ok"):
        probe_status = "ROOT_LIVE_ONLY"
    else:
        probe_status = "NO_LIVE_HTML"

    return {
        **row,
        "root_candidate": root,
        "probe_status": probe_status,
        "original_probe": original_probe,
        "root_probe": root_probe,
        "write_approved": False,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--candidates", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    payload = json.loads(Path(args.candidates).read_text(encoding="utf-8"))
    rows = payload.get("rows")
    if not isinstance(rows, list) or len(rows) != EXPECTED:
        raise SystemExit(f"Expected exactly {EXPECTED} pinned candidates")

    ids = [row["provider_id"] for row in rows]
    if len(set(ids)) != EXPECTED:
        raise SystemExit("Candidate provider IDs are not unique")

    for row in rows:
        if row.get("ror_name_similarity") != 1.0:
            raise SystemExit(f"Non-exact ROR similarity: {row.get('provider_name')}")
        if row.get("ror_duplicate_accepted_count") != 1:
            raise SystemExit(f"Non-unique ROR match: {row.get('provider_name')}")

    started = datetime.now(timezone.utc)
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as executor:
        future_map = {executor.submit(recheck_one, row): row for row in rows}
        completed = 0
        for future in concurrent.futures.as_completed(future_map):
            row = future_map[future]
            try:
                result = future.result()
            except Exception as exc:
                result = {
                    **row,
                    "probe_status": "PROBE_EXCEPTION",
                    "probe_error": f"{type(exc).__name__}: {exc}",
                    "write_approved": False,
                }
            results.append(result)
            completed += 1
            print(
                f"[{completed}/{EXPECTED}] "
                f"{result.get('country_code')} | "
                f"{result.get('provider_name')} | "
                f"{result.get('probe_status')}"
            )

    order = {row["provider_id"]: i for i, row in enumerate(rows)}
    results.sort(key=lambda row: order[row["provider_id"]])

    counts = Counter(row.get("probe_status") for row in results)
    summary = {
        "batch": payload.get("batch"),
        "started_at": started.isoformat(),
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "candidates": EXPECTED,
        "source_counts": payload.get("source_counts"),
        "probe_status_counts": dict(sorted(counts.items())),
        "database_access": False,
        "database_writes": 0,
        "write_approved_rows": 0,
        "requests_policy": {
            "targets_per_candidate": [
                "exact ROR-derived proposed URL",
                "HTTPS root of the same hostname",
            ],
            "max_response_bytes_sampled_per_request": MAX_BYTES,
            "timeout_seconds": TIMEOUT,
        },
        "next_gate": "HUMAN_REVIEW_REQUIRED_BEFORE_ANY_SECOND_SAFE_WRITE",
    }

    (output_dir / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "url-recheck-results.json").write_text(
        json.dumps({"summary": summary, "rows": results}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    live = [r for r in results if r.get("probe_status") != "NO_LIVE_HTML"]
    failed = [r for r in results if r.get("probe_status") == "NO_LIVE_HTML"]
    (output_dir / "live-for-review.json").write_text(
        json.dumps(live, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "failed-recheck.json").write_text(
        json.dumps(failed, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== PROVIDER REVIEW URL RECHECK ===")
    print(f"Candidates:       {EXPECTED}")
    for key, value in sorted(counts.items()):
        print(f"{key:18} {value}")
    print("Database writes:  0")
    print("Write approved:   0")
    print(f"Output:           {output_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
