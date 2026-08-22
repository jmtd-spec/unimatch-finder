#!/usr/bin/env python3
"""
Classify a provider web-enrichment dry-run into:
- SAFE_AUTO: conservative website-only candidates
- REVIEW: accepted matches that need human review
- REJECT: no accepted ROR match from the enrichment run

This script NEVER writes to the repository dataset and NEVER promotes addresses.
It only produces review artifacts.
"""

from __future__ import annotations

import argparse
import csv
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlparse


SUSPICIOUS_FILE_RE = re.compile(
    r"\.(?:pdf|gif|jpe?g|png|svg|webp|docx?|xlsx?|pptx?|zip|rar|7z|xml|json|csv)"
    r"(?:$|[?#])",
    re.IGNORECASE,
)
DATED_PATH_RE = re.compile(r"/(?:19|20)\d{2}(?:/|$)")


def find_input_json(input_dir: Path) -> Path:
    candidates = sorted(input_dir.rglob("provider-web-enrichment-*.json"))
    if not candidates:
        candidates = sorted(input_dir.rglob("*.json"))
    if not candidates:
        raise FileNotFoundError(f"No JSON report found under {input_dir}")
    if len(candidates) > 1:
        # Prefer the largest enrichment report if the artifact contains extras.
        candidates.sort(key=lambda p: p.stat().st_size, reverse=True)
    return candidates[0]


def url_checks(url: str | None) -> tuple[bool, list[str], dict]:
    reasons: list[str] = []
    details = {
        "scheme": None,
        "host": None,
        "path_depth": None,
        "has_query": False,
        "has_fragment": False,
    }

    if not url or not isinstance(url, str):
        return False, ["missing_proposed_website"], details

    try:
        parsed = urlparse(url)
    except Exception:
        return False, ["invalid_url"], details

    details["scheme"] = parsed.scheme.lower()
    details["host"] = parsed.hostname
    details["has_query"] = bool(parsed.query)
    details["has_fragment"] = bool(parsed.fragment)
    segments = [segment for segment in parsed.path.split("/") if segment]
    details["path_depth"] = len(segments)

    if parsed.scheme.lower() != "https":
        reasons.append("website_not_https")
    if not parsed.hostname:
        reasons.append("website_missing_hostname")
    if parsed.username or parsed.password:
        reasons.append("website_contains_credentials")
    if parsed.query:
        reasons.append("website_has_query")
    if parsed.fragment:
        reasons.append("website_has_fragment")
    if len(segments) > 1:
        reasons.append("website_path_too_deep")
    if SUSPICIOUS_FILE_RE.search(url):
        reasons.append("website_looks_like_file")
    if DATED_PATH_RE.search(parsed.path):
        reasons.append("website_looks_like_dated_content")

    return len(reasons) == 0, reasons, details


def classify_rows(rows: list[dict]) -> list[dict]:
    accepted_rows = [
        row for row in rows
        if row.get("ror", {}).get("reason") == "accepted"
    ]
    ror_counts = Counter(
        row.get("ror", {}).get("ror_id")
        for row in accepted_rows
        if row.get("ror", {}).get("ror_id")
    )

    classified: list[dict] = []

    for row in rows:
        ror = row.get("ror") or {}
        ror_reason = ror.get("reason")
        similarity = ror.get("name_similarity")
        ror_id = ror.get("ror_id")
        proposed_website = row.get("proposed_website")

        classification_reasons: list[str] = []
        url_safe, url_reasons, url_details = url_checks(proposed_website)

        if ror_reason != "accepted":
            classification = "REJECT"
            classification_reasons.append(f"ror_{ror_reason or 'not_accepted'}")
        else:
            if similarity != 1.0:
                classification_reasons.append("name_similarity_not_exact")

            if not ror_id:
                classification_reasons.append("missing_ror_id")
            elif ror_counts[ror_id] != 1:
                classification_reasons.append(
                    f"ror_shared_by_{ror_counts[ror_id]}_accepted_rows"
                )

            classification_reasons.extend(url_reasons)

            safe = (
                similarity == 1.0
                and bool(ror_id)
                and ror_counts[ror_id] == 1
                and url_safe
            )

            classification = "SAFE_AUTO" if safe else "REVIEW"

        classified.append({
            "classification": classification,
            "classification_reasons": classification_reasons,
            "provider_id": row.get("provider_id"),
            "provider_name": row.get("provider_name"),
            "country_code": row.get("country_code"),
            "city": row.get("city"),
            "existing_website": row.get("existing_website"),
            "existing_address": row.get("existing_address"),
            "proposed_website": proposed_website,
            # Kept for audit only. This workflow never promotes addresses.
            "proposed_address_audit_only": row.get("proposed_address"),
            "ror_id": ror_id,
            "ror_name_similarity": similarity,
            "ror_affiliation": ror.get("affiliation"),
            "ror_reason": ror_reason,
            "ror_duplicate_accepted_count": ror_counts.get(ror_id, 0) if ror_id else 0,
            "url_checks": url_details,
            "metadata": row.get("metadata"),
        })

    return classified


def write_json(path: Path, data) -> None:
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def write_csv(path: Path, rows: list[dict]) -> None:
    fields = [
        "classification",
        "provider_id",
        "provider_name",
        "country_code",
        "city",
        "proposed_website",
        "ror_id",
        "ror_name_similarity",
        "ror_duplicate_accepted_count",
        "classification_reasons",
    ]
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for row in rows:
            item = {key: row.get(key) for key in fields}
            item["classification_reasons"] = ";".join(
                row.get("classification_reasons") or []
            )
            writer.writerow(item)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-dir", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    input_dir = Path(args.input_dir)
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    input_json = find_input_json(input_dir)
    report = json.loads(input_json.read_text(encoding="utf-8"))
    rows = report.get("rows")
    if not isinstance(rows, list):
        raise ValueError("Input report does not contain a rows[] array")

    classified = classify_rows(rows)

    buckets = {
        name: [row for row in classified if row["classification"] == name]
        for name in ("SAFE_AUTO", "REVIEW", "REJECT")
    }

    counts = {name: len(items) for name, items in buckets.items()}
    accepted_input = sum(
        1 for row in rows if row.get("ror", {}).get("reason") == "accepted"
    )

    by_country = {}
    for bucket_name, items in buckets.items():
        country_counter = Counter(row.get("country_code") or "UNKNOWN" for row in items)
        by_country[bucket_name] = dict(sorted(country_counter.items()))

    review_reason_counts = Counter()
    for row in buckets["REVIEW"]:
        review_reason_counts.update(row.get("classification_reasons") or [])

    summary = {
        "source_report": input_json.name,
        "source_mode": report.get("mode"),
        "source_started_at": report.get("started_at"),
        "source_finished_at": report.get("finished_at"),
        "input_rows": len(rows),
        "input_accepted": accepted_input,
        "classification": counts,
        "safe_auto_policy": {
            "website_only": True,
            "addresses_promoted": False,
            "requirements": [
                "ROR reason == accepted",
                "ROR name_similarity == 1.0",
                "ROR id occurs exactly once among accepted rows",
                "proposed website uses HTTPS",
                "website has a hostname",
                "website has no query or fragment",
                "website path has at most one non-empty segment",
                "website does not look like a downloadable file",
                "website path does not look like dated article content",
            ],
        },
        "by_country": by_country,
        "review_reason_counts": dict(review_reason_counts.most_common()),
        "locks": {
            "repository_dataset_written": False,
            "addresses_written": False,
            "network_probes_to_university_sites": False,
            "frozen_country_datasets_modified": False,
            "supabase_modified": False,
            "app_tsx_modified": False,
            "matching_modified": False,
        },
    }

    # Full audit report.
    write_json(
        output_dir / "provider-web-enrichment-classification.json",
        {
            "summary": summary,
            "rows": classified,
        },
    )

    # SAFE_AUTO deliberately contains only fields needed for a later website-only write gate.
    safe_auto_compact = [
        {
            "provider_id": row["provider_id"],
            "provider_name": row["provider_name"],
            "country_code": row["country_code"],
            "proposed_website": row["proposed_website"],
            "ror_id": row["ror_id"],
            "ror_name_similarity": row["ror_name_similarity"],
            "classification": "SAFE_AUTO",
            "address_action": "IGNORE",
        }
        for row in buckets["SAFE_AUTO"]
    ]
    write_json(output_dir / "safe-auto-websites.json", safe_auto_compact)
    write_json(output_dir / "review.json", buckets["REVIEW"])
    write_json(output_dir / "reject.json", buckets["REJECT"])
    write_json(output_dir / "summary.json", summary)

    write_csv(output_dir / "safe-auto-websites.csv", buckets["SAFE_AUTO"])
    write_csv(output_dir / "review.csv", buckets["REVIEW"])

    print("=== PROVIDER WEB ENRICHMENT CLASSIFICATION ===")
    print(f"Source:      {input_json}")
    print(f"Input rows:  {len(rows)}")
    print(f"Accepted:    {accepted_input}")
    print(f"SAFE_AUTO:   {counts['SAFE_AUTO']}")
    print(f"REVIEW:      {counts['REVIEW']}")
    print(f"REJECT:      {counts['REJECT']}")
    print("Addresses:   audit only / never promoted")
    print(f"Output:      {output_dir}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
