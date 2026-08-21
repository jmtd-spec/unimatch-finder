#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.200 — BELGIUM FLANDERS MAIN.JS ENDPOINT PROBE
#
# VALIDATED BY V5.199:
# Official Hogeronderwijsregister Angular application.
#
# APPROVED TARGET:
# https://www.hogeronderwijsregister.be/
# main.50433d97b3cf3d33527c.bundle.js
#
# PURPOSE:
# Discover official API / JSON / REST endpoint references.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACTLY ONE JS download
# - ZERO redirects
# - ZERO endpoint follow-ups
# - ZERO API requests
# - ZERO pagination
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://www.hogeronderwijsregister.be/"
    "main.50433d97b3cf3d33527c.bundle.js"
)

BASE_URL = "https://www.hogeronderwijsregister.be/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5200-belgium-flanders-mainjs-endpoint-probe.json"
)

MAX_BYTES = 15_000_000

INTERESTING_TERMS = (
    "/api/",
    "api/",
    "http://",
    "https://",
    ".json",
    "opleiding",
    "opleidingen",
    "instelling",
    "instellingen",
    "education",
    "programme",
    "programmes",
    "search",
    "rest",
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


def compact(value):
    return " ".join(
        value.split()
    )


def main():
    print(
        "V5.200 — BELGIUM FLANDERS "
        "MAIN.JS ENDPOINT PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  JS downloads:           1")
    print("  redirects:              0")
    print("  endpoint follow-ups:    0")
    print("  API requests:           0")
    print("  pagination:             0")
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
            "Accept": (
                "application/javascript,"
                "text/javascript,*/*"
            ),
        },
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    try:
        with opener.open(
            request,
            timeout=45,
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

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: JS exceeded hard safety limit."
        )
        return 1

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    lower = text.lower()

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")

    # --------------------------------------------------------
    # General structured request signals
    # --------------------------------------------------------

    signals = {
        "http_client": (
            "httpclient" in lower
        ),
        "http_get": bool(
            re.search(
                r"\.get\s*\(",
                text,
                flags=re.I,
            )
        ),
        "http_post": bool(
            re.search(
                r"\.post\s*\(",
                text,
                flags=re.I,
            )
        ),
        "api_text": (
            "/api/" in lower
            or "api/" in lower
        ),
        "json_text": (
            ".json" in lower
            or "application/json" in lower
        ),
        "opleiding_text": (
            "opleiding" in lower
        ),
        "instelling_text": (
            "instelling" in lower
        ),
        "search_text": (
            "search" in lower
            or "zoeken" in lower
        ),
    }

    # --------------------------------------------------------
    # Extract quoted strings that look endpoint/path-like
    # --------------------------------------------------------

    quoted = re.findall(
        r'''["']([^"'<>]{2,1000})["']''',
        text,
    )

    candidate_strings = []

    for value in quoted:
        value = value.strip()
        value_lower = value.lower()

        if not any(
            term in value_lower
            for term in INTERESTING_TERMS
        ):
            continue

        if value_lower.endswith(
            (
                ".css",
                ".png",
                ".jpg",
                ".jpeg",
                ".svg",
                ".woff",
                ".woff2",
                ".ttf",
            )
        ):
            continue

        candidate_strings.append(value)

    candidate_strings = unique(
        candidate_strings
    )

    # --------------------------------------------------------
    # Strong endpoint candidates
    # --------------------------------------------------------

    endpoint_candidates = []

    for value in candidate_strings:
        lower_value = value.lower()

        looks_path_like = (
            value.startswith("/")
            or value.startswith("http://")
            or value.startswith("https://")
        )

        structured_signal = any(
            token in lower_value
            for token in (
                "/api/",
                "api/",
                ".json",
                "/rest/",
                "opleidingen",
                "opleiding",
                "instellingen",
                "instelling",
            )
        )

        if looks_path_like and structured_signal:
            endpoint_candidates.append(
                {
                    "raw": value,
                    "resolved": urljoin(
                        BASE_URL,
                        value,
                    ),
                }
            )

    # dedupe
    seen = set()
    deduped = []

    for item in endpoint_candidates:
        key = (
            item["raw"],
            item["resolved"],
        )

        if key not in seen:
            seen.add(key)
            deduped.append(item)

    endpoint_candidates = deduped

    # --------------------------------------------------------
    # Context around API / opleiding / HttpClient signals
    # --------------------------------------------------------

    contexts = []

    patterns = (
        r"/api/",
        r"api/",
        r"HttpClient",
        r"opleidingen",
        r"opleiding",
        r"instellingen",
        r"instelling",
        r"\.get\s*\(",
        r"\.post\s*\(",
    )

    for pattern in patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            start = max(
                0,
                match.start() - 500,
            )

            end = min(
                len(text),
                match.end() + 1200,
            )

            context = compact(
                text[start:end]
            )

            contexts.append(
                {
                    "signal": match.group(0),
                    "context": context[:2500],
                }
            )

            if len(contexts) >= 30:
                break

        if len(contexts) >= 30:
            break

    if endpoint_candidates:
        status = (
            "BELGIUM_FLANDERS_API_CANDIDATE_FOUND"
        )
    elif signals["api_text"]:
        status = (
            "BELGIUM_FLANDERS_API_PATH_NEEDS_REVIEW"
        )
    else:
        status = (
            "BELGIUM_FLANDERS_FAST_TRACK_ABANDONED"
        )

    report = {
        "version": "V5.200",
        "country": "Belgium",
        "countryCode": "BE",
        "community": "Flanders",
        "source": "Hogeronderwijsregister",
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
        },

        "signals": signals,

        "endpointCandidates": (
            endpoint_candidates
        ),

        "candidateStrings": (
            candidate_strings[:100]
        ),

        "contexts": contexts,

        "status": status,

        "constraints": {
            "httpGets": 1,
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

    print()
    print("STRUCTURED SIGNALS")
    print("-" * 78)

    for key, value in signals.items():
        print(
            f"{key}: {value}"
        )

    print()
    print("ENDPOINT CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(endpoint_candidates)}"
    )

    if endpoint_candidates:
        for index, item in enumerate(
            endpoint_candidates[:50],
            1,
        ):
            print(
                f"[{index}] raw={item['raw']!r}"
            )
            print(
                f"    resolved={item['resolved']}"
            )
    else:
        print("(none)")

    print()
    print("API / PROGRAMME CONTEXTS")
    print("-" * 78)
    print(
        f"Count: {len(contexts)}"
    )

    for index, item in enumerate(
        contexts[:20],
        1,
    ):
        print(
            f"[{index}] "
            f"signal={item['signal']!r}"
        )
        print(
            "    "
            + item["context"][:1800]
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
