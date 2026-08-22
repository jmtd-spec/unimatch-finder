#!/usr/bin/env python3
"""
Audit 384 provider↔ROR identity REVIEW rows.

This workflow is audit-only:
- NO Supabase/database access
- NO database writes
- NO university-site probing
- current ROR v2 metadata only
- one cached request per unique pinned ROR ID

It re-evaluates provider identity against all current ROR names/aliases/acronyms,
country, organization type, status and city/location metadata. Collision groups
are evaluated as groups so one ROR cannot silently be assigned to several
different providers.

Nothing in this workflow is write-approved.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import difflib
import json
import os
import re
import time
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import requests


EXPECTED = 384
ROR_API = "https://api.ror.org/v2/organizations"
TIMEOUT = 15
WORKERS = 6
MAX_RETRIES = 3


def norm(value: str | None) -> str:
    if not value:
        return ""
    value = unicodedata.normalize("NFD", value)
    value = "".join(c for c in value if unicodedata.category(c) != "Mn")
    value = value.casefold().replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def sim(a: str | None, b: str | None) -> float:
    return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()


def token_jaccard(a: str | None, b: str | None) -> float:
    aa = set(norm(a).split())
    bb = set(norm(b).split())
    if not aa or not bb:
        return 0.0
    return len(aa & bb) / len(aa | bb)


def current_names(org: dict[str, Any]) -> list[dict]:
    out = []
    seen = set()

    for item in org.get("names") or []:
        value = item.get("value")
        if not isinstance(value, str) or not value.strip():
            continue
        value = value.strip()
        key = norm(value)
        if not key or key in seen:
            continue
        seen.add(key)
        out.append({
            "value": value,
            "types": item.get("types") or [],
            "lang": item.get("lang"),
        })

    return out


def country_codes(org: dict[str, Any]) -> set[str]:
    out = set()
    for loc in org.get("locations") or []:
        details = loc.get("geonames_details") or {}
        code = details.get("country_code")
        if isinstance(code, str) and code.strip():
            out.add(code.strip().upper())
    return out


def current_cities(org: dict[str, Any]) -> list[str]:
    out = []
    seen = set()

    for loc in org.get("locations") or []:
        details = loc.get("geonames_details") or {}
        for key in ("name", "ascii_name"):
            value = details.get(key)
            if isinstance(value, str) and value.strip():
                value = value.strip()
                n = norm(value)
                if n and n not in seen:
                    seen.add(n)
                    out.append(value)

    return out


def current_websites(org: dict[str, Any]) -> list[str]:
    out = []
    for link in org.get("links") or []:
        if link.get("type") == "website" and isinstance(link.get("value"), str):
            value = link["value"].strip()
            if value and value not in out:
                out.append(value)
    return out


def fetch_ror(ror_id: str, client_id: str | None) -> dict:
    suffix = str(ror_id).rstrip("/").split("/")[-1]
    url = f"{ROR_API}/{suffix}"

    headers = {
        "User-Agent": "UniMatch-ROR-identity-audit/1.0",
        "Accept": "application/json",
    }
    if client_id:
        headers["Client-Id"] = client_id

    last_error = None

    for attempt in range(1, MAX_RETRIES + 1):
        try:
            response = requests.get(url, headers=headers, timeout=TIMEOUT)

            if response.status_code in {429, 500, 502, 503, 504} and attempt < MAX_RETRIES:
                time.sleep(attempt * 1.0)
                continue

            response.raise_for_status()
            org = response.json()

            return {
                "ok": True,
                "request_url": url,
                "status": response.status_code,
                "org": org,
                "error": None,
            }

        except Exception as exc:
            last_error = f"{type(exc).__name__}: {exc}"
            if attempt < MAX_RETRIES:
                time.sleep(attempt * 1.0)

    return {
        "ok": False,
        "request_url": url,
        "status": None,
        "org": None,
        "error": last_error,
    }


def evaluate_row(row: dict, refresh: dict) -> dict:
    base = {
        **row,
        "current_ror_fetch_ok": refresh.get("ok", False),
        "write_approved": False,
    }

    if not refresh.get("ok"):
        return {
            **base,
            "audit_class": "ROR_REFRESH_FAILED",
            "ror_refresh_error": refresh.get("error"),
        }

    org = refresh["org"]
    names = current_names(org)
    codes = country_codes(org)
    cities = current_cities(org)
    websites = current_websites(org)
    types = {str(x).lower() for x in (org.get("types") or [])}

    scored_names = []
    for name in names:
        score = sim(row["provider_name"], name["value"])
        jac = token_jaccard(row["provider_name"], name["value"])
        scored_names.append({
            **name,
            "similarity": round(score, 4),
            "token_jaccard": round(jac, 4),
            "normalized_exact": norm(row["provider_name"]) == norm(name["value"]),
        })

    scored_names.sort(
        key=lambda item: (
            item["normalized_exact"],
            item["similarity"],
            item["token_jaccard"],
        ),
        reverse=True,
    )

    best = scored_names[0] if scored_names else {
        "value": None,
        "types": [],
        "lang": None,
        "similarity": 0.0,
        "token_jaccard": 0.0,
        "normalized_exact": False,
    }

    city = row.get("city")
    city_match = bool(
        city
        and any(norm(city) == norm(current_city) for current_city in cities)
    )

    active = org.get("status") == "active"
    education = "education" in types
    country_match = row["country_code"].upper() in codes

    return {
        **base,
        "current_ror_id": org.get("id"),
        "current_ror_status": org.get("status"),
        "current_ror_types": sorted(types),
        "current_ror_country_codes": sorted(codes),
        "current_ror_cities": cities,
        "current_ror_websites": websites,
        "current_ror_domains": org.get("domains") or [],
        "current_ror_names": scored_names,
        "best_current_name": best["value"],
        "best_current_name_types": best["types"],
        "current_name_similarity": best["similarity"],
        "current_name_token_jaccard": best["token_jaccard"],
        "current_name_exact_normalized": best["normalized_exact"],
        "city_exact_current_ror": city_match,
        "metadata_gate": {
            "active": active,
            "education": education,
            "country_match": country_match,
        },
        # provisional only; collision-aware class is assigned later
        "audit_class": "PENDING_COLLISION_EVALUATION",
    }


def collision_aware_classification(rows: list[dict]) -> None:
    groups = defaultdict(list)
    for row in rows:
        groups[row.get("ror_id")].append(row)

    for ror_id, group in groups.items():
        if not ror_id:
            for row in group:
                row["audit_class"] = "MISSING_ROR_ID"
            continue

        # ROR refresh failure / metadata conflict wins over name logic.
        for row in group:
            if not row.get("current_ror_fetch_ok"):
                row["audit_class"] = "ROR_REFRESH_FAILED"
                continue

            gate = row.get("metadata_gate") or {}
            if not (
                gate.get("active")
                and gate.get("education")
                and gate.get("country_match")
            ):
                row["audit_class"] = "ROR_METADATA_CONFLICT"

        eligible = [
            row for row in group
            if row.get("audit_class") == "PENDING_COLLISION_EVALUATION"
        ]

        if not eligible:
            continue

        group_size = len(group)

        if group_size == 1:
            row = eligible[0]
            score = float(row.get("current_name_similarity") or 0)
            exact = bool(row.get("current_name_exact_normalized"))
            city = bool(row.get("city_exact_current_ror"))

            if exact:
                row["audit_class"] = "UNIQUE_EXACT_CURRENT_ROR_NAME"
            elif score >= 0.95:
                row["audit_class"] = "UNIQUE_VERY_HIGH_CURRENT_NAME"
            elif score >= 0.90 and city:
                row["audit_class"] = "UNIQUE_HIGH_NAME_WITH_CITY"
            elif score >= 0.90:
                row["audit_class"] = "UNIQUE_HIGH_CURRENT_NAME"
            elif score >= 0.80 and city:
                row["audit_class"] = "UNIQUE_MEDIUM_NAME_WITH_CITY"
            elif score >= 0.80:
                row["audit_class"] = "UNIQUE_MEDIUM_CURRENT_NAME"
            else:
                row["audit_class"] = "UNIQUE_LOW_CURRENT_NAME"

            row["collision_group_size"] = 1
            continue

        # Collision group: multiple provider rows currently point at one ROR.
        for row in eligible:
            row["collision_group_size"] = group_size

        exact_rows = [
            row for row in eligible
            if row.get("current_name_exact_normalized")
        ]

        if len(exact_rows) == 1:
            winner_id = exact_rows[0]["provider_id"]
            for row in eligible:
                if row["provider_id"] == winner_id:
                    row["audit_class"] = "COLLISION_SINGLE_EXACT_NAME_CANDIDATE"
                else:
                    row["audit_class"] = "COLLISION_OTHER_ROW_AGAINST_EXACT_NAME"
            continue

        if len(exact_rows) > 1:
            for row in eligible:
                row["audit_class"] = "COLLISION_MULTIPLE_EXACT_CURRENT_NAMES"
            continue

        ranked = sorted(
            eligible,
            key=lambda row: (
                float(row.get("current_name_similarity") or 0),
                float(row.get("current_name_token_jaccard") or 0),
                bool(row.get("city_exact_current_ror")),
            ),
            reverse=True,
        )

        leader = ranked[0]
        runner_up = ranked[1] if len(ranked) > 1 else None
        leader_score = float(leader.get("current_name_similarity") or 0)
        runner_score = float(runner_up.get("current_name_similarity") or 0) if runner_up else 0.0
        margin = leader_score - runner_score

        if leader_score >= 0.92 and margin >= 0.12:
            for row in eligible:
                if row["provider_id"] == leader["provider_id"]:
                    row["audit_class"] = "COLLISION_CLEAR_SIMILARITY_LEADER_CANDIDATE"
                    row["collision_similarity_margin"] = round(margin, 4)
                else:
                    row["audit_class"] = "COLLISION_NONLEADER_ROW"
                    row["collision_similarity_margin"] = round(margin, 4)
        else:
            for row in eligible:
                row["audit_class"] = "COLLISION_UNRESOLVED"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--candidates", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    payload = json.loads(Path(args.candidates).read_text(encoding="utf-8"))
    rows = payload.get("rows")

    if not isinstance(rows, list) or len(rows) != EXPECTED:
        raise SystemExit(f"Expected exactly {EXPECTED} candidates")

    ids = [row["provider_id"] for row in rows]
    if len(set(ids)) != EXPECTED:
        raise SystemExit("Duplicate provider IDs in candidate file")

    unique_ror_ids = sorted({
        row["ror_id"] for row in rows
        if isinstance(row.get("ror_id"), str) and row["ror_id"]
    })

    client_id = os.environ.get("ROR_CLIENT_ID")
    refresh_cache = {}

    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as executor:
        futures = {
            executor.submit(fetch_ror, ror_id, client_id): ror_id
            for ror_id in unique_ror_ids
        }

        completed = 0
        for future in concurrent.futures.as_completed(futures):
            ror_id = futures[future]
            try:
                refresh_cache[ror_id] = future.result()
            except Exception as exc:
                refresh_cache[ror_id] = {
                    "ok": False,
                    "org": None,
                    "error": f"{type(exc).__name__}: {exc}",
                }

            completed += 1
            print(f"[ROR {completed}/{len(unique_ror_ids)}] {ror_id}")

    evaluated = []
    for index, row in enumerate(rows, 1):
        refresh = refresh_cache.get(row.get("ror_id")) or {
            "ok": False,
            "error": "missing_refresh_cache_entry",
        }
        result = evaluate_row(row, refresh)
        evaluated.append(result)
        print(
            f"[ROW {index}/{EXPECTED}] "
            f"{row['country_code']} | {row['provider_name']}"
        )

    collision_aware_classification(evaluated)

    counts = Counter(row.get("audit_class") for row in evaluated)

    strong_unique_classes = {
        "UNIQUE_EXACT_CURRENT_ROR_NAME",
        "UNIQUE_VERY_HIGH_CURRENT_NAME",
        "UNIQUE_HIGH_NAME_WITH_CITY",
    }
    collision_candidate_classes = {
        "COLLISION_SINGLE_EXACT_NAME_CANDIDATE",
        "COLLISION_CLEAR_SIMILARITY_LEADER_CANDIDATE",
    }

    unique_strong = [
        row for row in evaluated
        if row.get("audit_class") in strong_unique_classes
    ]
    collision_candidates = [
        row for row in evaluated
        if row.get("audit_class") in collision_candidate_classes
    ]
    remaining = [
        row for row in evaluated
        if row not in unique_strong and row not in collision_candidates
    ]

    summary = {
        "batch": payload.get("batch"),
        "candidates": EXPECTED,
        "unique_ror_ids": len(unique_ror_ids),
        "ror_refresh_ok": sum(1 for result in refresh_cache.values() if result.get("ok")),
        "ror_refresh_failed": sum(1 for result in refresh_cache.values() if not result.get("ok")),
        "audit_class_counts": dict(sorted(counts.items())),
        "unique_strong_candidates": len(unique_strong),
        "collision_winner_candidates": len(collision_candidates),
        "database_access": False,
        "database_writes": 0,
        "university_site_requests": 0,
        "write_approved_rows": 0,
        "next_gate": "ARTIFACT_AUDIT_REQUIRED_BEFORE_ANY_SITE_PROBE_OR_SAFE_WRITE",
    }

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    (output_dir / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "ror-identity-audit-results.json").write_text(
        json.dumps(
            {"summary": summary, "rows": evaluated},
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )
    (output_dir / "unique-strong-candidates.json").write_text(
        json.dumps(unique_strong, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "collision-winner-candidates.json").write_text(
        json.dumps(collision_candidates, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "still-review.json").write_text(
        json.dumps(remaining, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== AUDIT 384 PROVIDER ROR IDENTITIES ===")
    print(f"Candidates:                 {EXPECTED}")
    print(f"Unique ROR IDs:             {len(unique_ror_ids)}")
    print(f"ROR refresh OK:             {summary['ror_refresh_ok']}")
    print(f"ROR refresh failed:         {summary['ror_refresh_failed']}")
    print(f"Unique strong candidates:   {len(unique_strong)}")
    print(f"Collision winner candidates:{len(collision_candidates)}")
    print("Database access:            False")
    print("Database writes:            0")
    print("University-site requests:   0")
    print("Write approved:             0")
    print("")
    print("Audit classes:")
    for key, value in sorted(counts.items()):
        print(f"  {key}: {value}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
