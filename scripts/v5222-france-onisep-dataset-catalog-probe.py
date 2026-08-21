#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.222 — FRANCE ONISEP DATASET CATALOG PROBE
#
# PRECONDITION:
# V5.221 = FRANCE_ONISEP_API_CONTRACT_FOUND
#
# OFFICIAL CATALOG URL EXPLICITLY RETURNED BY API ROOT:
# https://api.opendata.onisep.fr/api/1.0/dataset
#
# PURPOSE:
# Identify the exact official ONISEP dataset corresponding to:
#
# Idéo-Actions de formation initiale-
# Univers enseignement supérieur
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACT CATALOG ENDPOINT ONLY
# - ZERO redirects
# - ZERO dataset follow-ups
# - ZERO pagination
# - ZERO distribution downloads
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://api.opendata.onisep.fr/"
    "api/1.0/dataset"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5222-france-onisep-dataset-catalog-probe.json"
)

MAX_BYTES = 10_000_000
MAX_CANDIDATES = 50

SEARCH_TERMS = (
    "action",
    "actions",
    "formation initiale",
    "enseignement supérieur",
    "enseignement superieur",
    "univers enseignement",
    "ideo",
    "idéo",
)


class NoRedirectHandler(
    urllib.request.HTTPRedirectHandler
):
    def redirect_request(
        self,
        req,
        fp,
        code,
        msg,
        headers,
        newurl,
    ):
        return None


def flatten_strings(value):
    results = []

    if isinstance(value, str):
        results.append(value)

    elif isinstance(value, dict):
        for key, child in value.items():
            results.append(str(key))
            results.extend(
                flatten_strings(child)
            )

    elif isinstance(value, list):
        for child in value:
            results.extend(
                flatten_strings(child)
            )

    return results


def score_candidate(value):
    text = " ".join(
        flatten_strings(value)
    ).lower()

    score = 0
    matched = []

    weighted_terms = (
        ("enseignement supérieur", 6),
        ("enseignement superieur", 6),
        ("formation initiale", 5),
        ("actions de formation", 5),
        ("action de formation", 5),
        ("univers enseignement", 4),
        ("formation", 2),
        ("ideo", 1),
        ("idéo", 1),
    )

    for term, weight in weighted_terms:
        if term in text:
            score += weight
            matched.append(term)

    return score, matched


def find_candidate_objects(value, path="$"):
    candidates = []

    if isinstance(value, dict):
        score, matched = score_candidate(
            value
        )

        if score > 0:
            candidates.append(
                {
                    "path": path,
                    "score": score,
                    "matchedTerms": matched,
                    "record": value,
                }
            )

        for key, child in value.items():
            child_path = (
                f"{path}.{key}"
            )

            candidates.extend(
                find_candidate_objects(
                    child,
                    child_path,
                )
            )

    elif isinstance(value, list):
        for index, child in enumerate(
            value
        ):
            child_path = (
                f"{path}[{index}]"
            )

            candidates.extend(
                find_candidate_objects(
                    child,
                    child_path,
                )
            )

    return candidates


def extract_urls(value):
    urls = []

    if isinstance(value, str):
        if value.startswith(
            ("http://", "https://")
        ):
            urls.append(value)

    elif isinstance(value, dict):
        for child in value.values():
            urls.extend(
                extract_urls(child)
            )

    elif isinstance(value, list):
        for child in value:
            urls.extend(
                extract_urls(child)
            )

    result = []
    seen = set()

    for url in urls:
        if url in seen:
            continue

        seen.add(url)
        result.append(url)

    return result


def main():
    print(
        "V5.222 — FRANCE ONISEP "
        "DATASET CATALOG PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  target:                 dataset catalog ONLY")
    print("  redirects:              0")
    print("  dataset follow-ups:     0")
    print("  pagination:             0")
    print("  downloads:              0")
    print("  collection:             0")
    print("  normalization:          0")
    print("  approval:               0")
    print()

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": "application/json,*/*",
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    http_status = None
    content_type = None
    location = None
    raw = b""
    error = None

    try:
        with opener.open(
            request,
            timeout=60,
        ) as response:
            http_status = response.status

            content_type = response.headers.get(
                "Content-Type"
            )

            location = response.headers.get(
                "Location"
            )

            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        http_status = exc.code

        content_type = exc.headers.get(
            "Content-Type"
        )

        location = exc.headers.get(
            "Location"
        )

        try:
            raw = exc.read(
                MAX_BYTES + 1
            )

        except Exception:
            raw = b""

        error = (
            f"HTTPError: {exc}"
        )

    except Exception as exc:
        error = (
            f"{type(exc).__name__}: {exc}"
        )

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: catalog response exceeded "
            "hard byte limit."
        )
        return 1

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    payload = None
    json_valid = False

    if raw:
        try:
            payload = json.loads(
                raw.decode(
                    "utf-8",
                    errors="strict",
                )
            )

            json_valid = True

        except Exception:
            pass

    print(f"JSON valid: {json_valid}")

    top_type = (
        type(payload).__name__
        if json_valid
        else None
    )

    top_keys = (
        sorted(
            str(key)
            for key in payload.keys()
        )
        if isinstance(
            payload,
            dict,
        )
        else []
    )

    # ========================================================
    # LOCAL CANDIDATE SEARCH ONLY
    # ========================================================

    candidates = []

    if json_valid:
        candidates = (
            find_candidate_objects(
                payload
            )
        )

    candidates.sort(
        key=lambda item: (
            -item["score"],
            item["path"],
        )
    )

    # Avoid parent containers drowning out actual records.
    candidate_summary = []

    seen_records = set()

    for item in candidates:
        serialized = json.dumps(
            item["record"],
            ensure_ascii=False,
            sort_keys=True,
        )

        if serialized in seen_records:
            continue

        seen_records.add(
            serialized
        )

        candidate_summary.append(
            {
                "path": item["path"],
                "score": item["score"],
                "matchedTerms": (
                    item["matchedTerms"]
                ),
                "record": item["record"],
                "urls": extract_urls(
                    item["record"]
                ),
            }
        )

        if (
            len(candidate_summary)
            >= MAX_CANDIDATES
        ):
            break

    strong_candidates = [
        item
        for item
        in candidate_summary
        if item["score"] >= 5
    ]

    if (
        http_status == 200
        and json_valid
        and strong_candidates
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_DATASET_CANDIDATE_FOUND"
        )

    elif (
        http_status == 200
        and json_valid
    ):
        status = (
            "FRANCE_ONISEP_CATALOG_NO_STRONG_HIGHERED_MATCH"
        )

    else:
        status = (
            "FRANCE_ONISEP_DATASET_CATALOG_PROBE_FAILED"
        )

    report = {
        "version": "V5.222",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "system": (
                "ONISEP Open Data API"
            ),
        },

        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "location": location,
            "error": error,
        },

        "json": {
            "valid": json_valid,
            "topType": top_type,
            "topKeys": top_keys,
        },

        "candidateCount": (
            len(candidate_summary)
        ),

        "strongCandidateCount": (
            len(strong_candidates)
        ),

        "candidates": (
            candidate_summary
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "datasetFollowups": 0,
            "pagination": 0,
            "downloads": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
        },
    }

    OUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT_PATH.write_text(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    print()
    print("STRUCTURE")
    print("-" * 78)
    print(
        f"Top type: {top_type}"
    )
    print(
        "Top keys: "
        + (
            ", ".join(top_keys)
            if top_keys
            else "(none)"
        )
    )

    print()
    print("CANDIDATES")
    print("-" * 78)
    print(
        f"Candidates: {len(candidate_summary)}"
    )
    print(
        f"Strong candidates: {len(strong_candidates)}"
    )

    if candidate_summary:
        for index, item in enumerate(
            candidate_summary[:20],
            1,
        ):
            print()
            print(
                f"[{index}] "
                f"score={item['score']} | "
                f"path={item['path']}"
            )

            print(
                "    matched="
                + ", ".join(
                    item[
                        "matchedTerms"
                    ]
                )
            )

            print(
                "    "
                + json.dumps(
                    item["record"],
                    ensure_ascii=False,
                    separators=(",", ":"),
                )[:8000]
            )

            if item["urls"]:
                print(
                    "    URLs:"
                )

                for url in (
                    item["urls"][:20]
                ):
                    print(
                        f"      {url}"
                    )

    else:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO dataset candidate followed.")
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
