#!/usr/bin/env python3

import json
import re
import sys
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.181 — GREECE FAST-TRACK DISCOVERY
#
# OFFICIAL TARGET:
# https://studies.minedu.gov.gr/programs/
#
# PURPOSE:
# Detect structured/API signals behind the official national
# programme finder.
#
# HARD GATES:
# - EXACTLY ONE HTTP request max
# - ZERO JS downloads
# - ZERO API follow-up requests
# - ZERO pagination
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - ZERO production dataset writes
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = "https://studies.minedu.gov.gr/programs/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5181-greece-fast-track-discovery.json"
)

MAX_BYTES = 5_000_000

PATTERNS = [
    r'https?://[^"\'<>\s]+',
    r'["\']([^"\']*(?:api|json|graphql|ajax|program)[^"\']*)["\']',
]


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
        # Redirect would create a second request.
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
    print("V5.181 — GREECE FAST-TRACK DISCOVERY")
    print("=" * 76)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP requests max:       1")
    print("  JS downloads:            0")
    print("  API follow-ups:          0")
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
            "Accept": "text/html,*/*",
        },
    )

    try:
        with opener.open(
            request,
            timeout=30,
        ) as response:
            status = response.status
            content_type = response.headers.get(
                "Content-Type"
            )
            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )
        raw = exc.read(
            MAX_BYTES + 1
        )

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

    # --------------------------------------------------------
    # Script sources
    # --------------------------------------------------------

    script_srcs = unique(
        urljoin(URL, match)
        for match in re.findall(
            r'<script[^>]+src=["\']([^"\']+)["\']',
            text,
            flags=re.I,
        )
    )

    # --------------------------------------------------------
    # Link / embedded URL candidates
    # --------------------------------------------------------

    raw_candidates = []

    for pattern in PATTERNS:
        for match in re.findall(
            pattern,
            text,
            flags=re.I,
        ):
            if isinstance(match, tuple):
                raw_candidates.extend(match)
            else:
                raw_candidates.append(match)

    candidates = []

    for value in unique(raw_candidates):
        lower = value.lower()

        if any(
            signal in lower
            for signal in (
                "/api/",
                "api.",
                "graphql",
                ".json",
                "ajax",
                "wp-json",
                "program",
            )
        ):
            candidates.append(value)

    # --------------------------------------------------------
    # Framework / data signals
    # --------------------------------------------------------

    signals = {
        "next_data": (
            "__NEXT_DATA__" in text
        ),
        "nuxt": (
            "__NUXT__" in text
            or "/_nuxt/" in text
        ),
        "wordpress": (
            "wp-content" in text
            or "wp-json" in text
        ),
        "graphql": (
            "graphql" in text.lower()
        ),
        "axios": (
            "axios" in text.lower()
        ),
        "fetch_call": bool(
            re.search(
                r'\bfetch\s*\(',
                text,
                flags=re.I,
            )
        ),
        "xhr": (
            "XMLHttpRequest" in text
        ),
        "jquery_ajax": (
            "$.ajax" in text
            or "$.getJSON" in text
        ),
        "rest_api_text": (
            "rest api" in text.lower()
        ),
    }

    # --------------------------------------------------------
    # Forms
    # --------------------------------------------------------

    forms = []

    for tag in re.findall(
        r'<form\b[^>]*>',
        text,
        flags=re.I,
    ):
        action_match = re.search(
            r'action=["\']([^"\']*)["\']',
            tag,
            flags=re.I,
        )

        method_match = re.search(
            r'method=["\']([^"\']*)["\']',
            tag,
            flags=re.I,
        )

        forms.append(
            {
                "action": (
                    action_match.group(1)
                    if action_match
                    else None
                ),
                "method": (
                    method_match.group(1)
                    if method_match
                    else None
                ),
                "tag": tag[:500],
            }
        )

    strong_signal = (
        bool(candidates)
        or signals["next_data"]
        or signals["nuxt"]
        or signals["graphql"]
        or signals["fetch_call"]
        or signals["xhr"]
        or signals["jquery_ajax"]
    )

    status_label = (
        "GREECE_STRUCTURED_PATH_NEEDS_PROBE"
        if strong_signal
        else
        "GREECE_FAST_TRACK_NO_DIRECT_STRUCTURED_SIGNAL"
    )

    report = {
        "version": "V5.181",
        "country": "Greece",
        "countryCode": "GR",
        "url": URL,
        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
        },
        "scriptSources": script_srcs,
        "candidateEndpoints": candidates,
        "signals": signals,
        "forms": forms,
        "status": status_label,
        "constraints": {
            "httpRequests": 1,
            "jsDownloads": 0,
            "apiFollowups": 0,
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

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")

    print()
    print("STRUCTURED SIGNALS")
    print("-" * 76)

    for key, value in signals.items():
        print(f"{key}: {value}")

    print()
    print("SCRIPT SOURCES")
    print("-" * 76)
    print(f"Count: {len(script_srcs)}")

    for src in script_srcs[:30]:
        print(src)

    print()
    print("ENDPOINT CANDIDATES")
    print("-" * 76)
    print(f"Count: {len(candidates)}")

    for candidate in candidates[:50]:
        print(candidate)

    print()
    print("FORMS")
    print("-" * 76)
    print(f"Count: {len(forms)}")

    for item in forms[:20]:
        print(
            f"method={item['method']!r} | "
            f"action={item['action']!r}"
        )

    print()
    print(f"Status: {status_label}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO JS downloaded.")
    print("NO API endpoint called.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
