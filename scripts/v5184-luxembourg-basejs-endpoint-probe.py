#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.184 — LUXEMBOURG SINGLE JS ENDPOINT PROBE
#
# FINAL LUXEMBOURG FAST-TRACK PROBE.
#
# APPROVED TARGET FROM V5.183:
# https://mengstudien.public.lu/etc.clientlibs/
# mengstudien/clientlibs/base.js
#
# HARD GATES:
# - EXACTLY ONE HTTP request max
# - EXACTLY ONE JS download
# - ZERO redirects
# - ZERO endpoint follow-up
# - ZERO API requests
# - ZERO pagination
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://mengstudien.public.lu/etc.clientlibs/"
    "mengstudien/clientlibs/base.js"
)

BASE_URL = "https://mengstudien.public.lu/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5184-luxembourg-basejs-endpoint-probe.json"
)

MAX_BYTES = 5_000_000

INTERESTING_SIGNALS = (
    "/api/",
    "api.",
    ".json",
    ".csv",
    ".xlsx",
    ".xls",
    ".xml",
    ".zip",
    "graphql",
    "fetch(",
    "xmlhttprequest",
    "$.ajax",
    "$.getjson",
    "axios",
    "formation",
    "formations",
    "programme",
    "programmes",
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


def unique(values):
    seen = set()
    result = []

    for value in values:
        if not value:
            continue

        value = value.strip()

        if value not in seen:
            seen.add(value)
            result.append(value)

    return result


def main():
    print(
        "V5.184 — LUXEMBOURG SINGLE JS ENDPOINT PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP requests max:       1")
    print("  JS downloads:            1")
    print("  redirects:               0")
    print("  endpoint follow-ups:     0")
    print("  API requests:            0")
    print("  pagination:              0")
    print("  collection:              0")
    print("  normalization:           0")
    print("  approval:                0")
    print()

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": (
                "application/javascript,"
                "text/javascript,*/*"
            ),
        },
    )

    try:
        with opener.open(
            request,
            timeout=30,
        ) as response:
            http_status = response.status
            content_type = response.headers.get(
                "Content-Type"
            )
            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        http_status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )

        try:
            raw = exc.read(
                MAX_BYTES + 1
            )
        except Exception:
            raw = b""

    except Exception as exc:
        print(
            "FAIL: request error: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    truncated = len(raw) > MAX_BYTES

    if truncated:
        raw = raw[:MAX_BYTES]

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    lower = text.lower()

    signals = {
        "fetch_call": (
            "fetch(" in lower
            or "fetch (" in lower
        ),
        "xhr": (
            "xmlhttprequest" in lower
        ),
        "jquery_ajax": (
            "$.ajax" in lower
            or "$.getjson" in lower
            or "$.get(" in lower
        ),
        "axios": (
            "axios" in lower
        ),
        "graphql": (
            "graphql" in lower
        ),
        "api_text": (
            "/api/" in lower
            or "api." in lower
        ),
        "json_text": (
            ".json" in lower
            or "application/json" in lower
        ),
        "csv_text": (
            ".csv" in lower
        ),
        "xlsx_text": (
            ".xlsx" in lower
            or ".xls" in lower
        ),
        "programme_text": (
            "programme" in lower
            or "formation" in lower
        ),
    }

    # --------------------------------------------------------
    # Extract quoted strings that look URL/path-like.
    # --------------------------------------------------------

    quoted = []

    for match in re.findall(
        r'["\']([^"\']{2,500})["\']',
        text,
    ):
        candidate = match.strip()
        candidate_lower = candidate.lower()

        if any(
            signal in candidate_lower
            for signal in INTERESTING_SIGNALS
        ):
            quoted.append(candidate)

    quoted = unique(quoted)

    # --------------------------------------------------------
    # Endpoint candidates
    # --------------------------------------------------------

    endpoint_candidates = []

    for candidate in quoted:
        lower_candidate = candidate.lower()

        if any(
            token in lower_candidate
            for token in (
                "/api/",
                "api.",
                ".json",
                ".csv",
                ".xlsx",
                ".xls",
                ".xml",
                ".zip",
                "graphql",
            )
        ):
            if (
                candidate.startswith("/")
                or candidate.startswith("http://")
                or candidate.startswith("https://")
            ):
                endpoint_candidates.append(
                    urljoin(
                        BASE_URL,
                        candidate,
                    )
                )

    endpoint_candidates = unique(
        endpoint_candidates
    )

    # --------------------------------------------------------
    # Context snippets around dynamic request signals.
    # Local text inspection only.
    # --------------------------------------------------------

    contexts = []

    request_patterns = (
        r'fetch\s*\(',
        r'XMLHttpRequest',
        r'\$\.ajax',
        r'\$\.getJSON',
        r'axios',
        r'/api/',
        r'\.json',
    )

    for pattern in request_patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            start = max(
                0,
                match.start() - 250,
            )
            end = min(
                len(text),
                match.end() + 500,
            )

            snippet = text[start:end]

            contexts.append(
                {
                    "signal": match.group(0),
                    "snippet": snippet,
                }
            )

            if len(contexts) >= 20:
                break

        if len(contexts) >= 20:
            break

    # --------------------------------------------------------
    # Decision
    # --------------------------------------------------------

    if endpoint_candidates:
        status = (
            "LUXEMBOURG_STRUCTURED_ENDPOINT_FOUND"
        )
    else:
        status = (
            "LUXEMBOURG_FAST_TRACK_ABANDONED"
        )

    report = {
        "version": "V5.184",
        "country": "Luxembourg",
        "countryCode": "LU",
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
        },

        "signals": signals,

        "endpointCandidates": (
            endpoint_candidates
        ),

        "interestingQuotedStrings": (
            quoted[:100]
        ),

        "requestContexts": contexts,

        "status": status,

        "constraints": {
            "httpRequests": 1,
            "jsDownloads": 1,
            "redirects": 0,
            "endpointFollowups": 0,
            "apiRequests": 0,
            "pagination": 0,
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

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")

    print()
    print("STRUCTURED SIGNALS")
    print("-" * 78)

    for key, value in signals.items():
        print(f"{key}: {value}")

    print()
    print("ENDPOINT CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(endpoint_candidates)}"
    )

    if endpoint_candidates:
        for value in endpoint_candidates:
            print(value)
    else:
        print("(none)")

    print()
    print("REQUEST CONTEXTS")
    print("-" * 78)
    print(f"Count: {len(contexts)}")

    for index, item in enumerate(
        contexts[:10],
        1,
    ):
        compact = " ".join(
            item["snippet"].split()
        )

        print(
            f"[{index}] signal={item['signal']!r}"
        )
        print(
            f"    {compact[:700]}"
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO endpoint called.")
    print("NO API request performed.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
