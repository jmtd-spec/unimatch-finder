#!/usr/bin/env python3

import json
import re
import sys
from pathlib import Path


# ============================================================
# V5.215 — BELGIUM FLANDERS EDUCATION CONTRACT OFFLINE AUDIT
#
# PURPOSE:
# Recover the complete API contract surrounding the previously
# discovered /api/education signal WITHOUT any network request.
#
# We specifically want to determine whether the application
# uses:
# - an API base URL / alternate host
# - environment configuration
# - /api/education with additional path components
# - query parameters
# - headers
# - programme detail endpoints
# - institution / education joins
#
# HARD GATES:
# - ZERO network
# - ZERO HTTP requests
# - ZERO collection
# - ZERO pagination
# - ZERO normalization
# - ZERO approval
# - ZERO source modification
# - ZERO FWB modification
# - ZERO frozen-country modification
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

SEARCH_ROOTS = [
    Path("scripts/data/v5-discovery"),
    Path("scripts/data/v5-raw"),
    Path("scripts/data/v5-staging"),
    Path("scripts"),
]

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5215-belgium-flanders-education-contract-offline-audit.json"
)

TARGET_SIGNALS = [
    "/api/education",
    "api/education",
    "education?",
    "education/",
    "baseUrl",
    "baseURL",
    "apiUrl",
    "apiURL",
    "environment",
    "institution",
    "organisation",
    "organization",
]

TEXT_SUFFIXES = {
    ".js",
    ".txt",
    ".json",
    ".html",
    ".htm",
}

CONTEXT_RADIUS = 1800
MAX_CONTEXTS_PER_SIGNAL = 30


def candidate_files():
    seen = set()

    for root in SEARCH_ROOTS:
        if not root.exists():
            continue

        if root.is_file():
            paths = [root]
        else:
            try:
                paths = root.rglob("*")
            except Exception:
                continue

        for path in paths:
            try:
                if not path.is_file():
                    continue

                if path.suffix.lower() not in TEXT_SUFFIXES:
                    continue

                resolved = path.resolve()

                if resolved in seen:
                    continue

                seen.add(resolved)

                yield path

            except Exception:
                continue


def read_text(path):
    try:
        return path.read_text(
            encoding="utf-8",
            errors="replace",
        )
    except Exception:
        return None


def contexts_for(text, signal):
    results = []

    lower_text = text.lower()
    lower_signal = signal.lower()

    start = 0

    while True:
        index = lower_text.find(
            lower_signal,
            start,
        )

        if index < 0:
            break

        left = max(
            0,
            index - CONTEXT_RADIUS,
        )

        right = min(
            len(text),
            index
            + len(signal)
            + CONTEXT_RADIUS,
        )

        results.append({
            "offset": index,
            "context": text[left:right],
        })

        if len(results) >= MAX_CONTEXTS_PER_SIGNAL:
            break

        start = index + len(signal)

    return results


def extract_urls(text):
    patterns = [
        r'https?://[A-Za-z0-9._~:/?#\[\]@!$&\'()*+,;=%-]+',
        r'["\'](/api/[A-Za-z0-9._~/?#=&%-]+)["\']',
    ]

    found = set()

    for pattern in patterns:
        for match in re.findall(
            pattern,
            text,
            flags=re.I,
        ):
            if isinstance(match, tuple):
                value = "".join(match)
            else:
                value = match

            value = value.rstrip(
                "\"'),;]}"
            )

            if value:
                found.add(value)

    return sorted(found)


def main():
    print(
        "V5.215 — BELGIUM FLANDERS "
        "EDUCATION CONTRACT OFFLINE AUDIT"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  HTTP requests:          0")
    print("  collection:             0")
    print("  pagination:             0")
    print("  normalization:          0")
    print("  approval:               0")
    print("  source modification:    0")
    print("  FWB modification:       0")
    print("  frozen countries:       untouched")

    files_scanned = 0
    files_with_education = []
    signal_results = []
    all_urls = set()

    for path in candidate_files():
        text = read_text(path)

        if text is None:
            continue

        files_scanned += 1

        lower = text.lower()

        if (
            "/api/education" not in lower
            and "api/education" not in lower
        ):
            continue

        files_with_education.append(
            str(path)
        )

        all_urls.update(
            extract_urls(text)
        )

        for signal in TARGET_SIGNALS:
            contexts = contexts_for(
                text,
                signal,
            )

            if not contexts:
                continue

            signal_results.append({
                "file": str(path),
                "signal": signal,
                "matches": len(contexts),
                "contexts": contexts,
            })

    # --------------------------------------------------------
    # Candidate API URLs found specifically inside contexts
    # --------------------------------------------------------

    context_urls = set()

    for result in signal_results:
        for item in result["contexts"]:
            context_urls.update(
                extract_urls(
                    item["context"]
                )
            )

    education_urls = sorted(
        url
        for url in (
            all_urls | context_urls
        )
        if (
            "education" in url.lower()
            or "/api/" in url.lower()
        )
    )

    # --------------------------------------------------------
    # Classification
    # --------------------------------------------------------

    absolute_api_candidates = [
        value
        for value in education_urls
        if (
            value.startswith("http://")
            or value.startswith("https://")
        )
        and (
            "/api/" in value.lower()
            or "education" in value.lower()
        )
    ]

    relative_api_candidates = [
        value
        for value in education_urls
        if value.startswith("/api/")
    ]

    if absolute_api_candidates:
        status = (
            "BELGIUM_FLANDERS_ABSOLUTE_API_CONTRACT_FOUND"
        )
    elif files_with_education:
        status = (
            "BELGIUM_FLANDERS_RELATIVE_API_CONTRACT_NEEDS_CONTEXT_REVIEW"
        )
    else:
        status = (
            "BELGIUM_FLANDERS_LOCAL_API_CONTRACT_NOT_FOUND"
        )

    report = {
        "version": "V5.215",
        "country": "Belgium",
        "countryCode": "BE",
        "community": "Flanders",

        "filesScanned": files_scanned,

        "filesWithEducationApi": (
            files_with_education
        ),

        "signalResults": (
            signal_results
        ),

        "educationApiUrls": (
            education_urls
        ),

        "absoluteApiCandidates": (
            absolute_api_candidates
        ),

        "relativeApiCandidates": (
            relative_api_candidates
        ),

        "status": status,

        "constraints": {
            "networkRequests": 0,
            "httpRequests": 0,
            "collection": 0,
            "pagination": 0,
            "normalization": 0,
            "approval": 0,
            "sourceModification": 0,
            "fwbModification": 0,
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
    print("LOCAL FILES")
    print("-" * 78)
    print(
        f"Files scanned: {files_scanned}"
    )
    print(
        "Files containing /api/education: "
        f"{len(files_with_education)}"
    )

    for path in files_with_education:
        print(path)

    print()
    print("API URL CANDIDATES")
    print("-" * 78)

    if education_urls:
        for value in education_urls:
            print(value)
    else:
        print("(none)")

    print()
    print("ABSOLUTE API CANDIDATES")
    print("-" * 78)

    if absolute_api_candidates:
        for value in absolute_api_candidates:
            print(value)
    else:
        print("(none)")

    print()
    print("CONTRACT CONTEXTS")
    print("-" * 78)

    context_number = 0

    for result in signal_results:
        # Print contexts useful for resolving the API contract,
        # but avoid flooding terminal with generic occurrences.
        if result["signal"].lower() not in {
            "/api/education",
            "api/education",
            "baseurl",
            "apiurl",
            "environment",
        }:
            continue

        for item in result["contexts"]:
            context_number += 1

            print()
            print(
                f"[{context_number}] "
                f"file={result['file']}"
            )
            print(
                f"signal={result['signal']!r} "
                f"offset={item['offset']}"
            )
            print(
                item["context"]
            )

    if context_number == 0:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO network request performed.")
    print("NO endpoint called.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO FWB dataset modified.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
