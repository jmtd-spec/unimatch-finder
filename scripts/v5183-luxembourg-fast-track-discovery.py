#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.183 — LUXEMBOURG FAST-TRACK DISCOVERY
#
# OFFICIAL TARGET:
# https://mengstudien.public.lu/fr/etudier-luxembourg/
# recherche-formations.html
#
# PURPOSE:
# Detect a direct structured/bulk path for Luxembourg
# higher-education programmes.
#
# HARD GATES:
# - EXACTLY ONE HTTP request max
# - ZERO redirects
# - ZERO JS downloads
# - ZERO API follow-ups
# - ZERO PDF downloads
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
    "https://mengstudien.public.lu/fr/"
    "etudier-luxembourg/recherche-formations.html"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5183-luxembourg-fast-track-discovery.json"
)

MAX_BYTES = 5_000_000

INTERESTING_TOKENS = (
    "/api/",
    "api.",
    "graphql",
    ".json",
    ".csv",
    ".xlsx",
    ".xls",
    ".xml",
    ".zip",
    "downloadurl",
    "accessurl",
    "ajax",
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
        "V5.183 — LUXEMBOURG FAST-TRACK DISCOVERY"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP requests max:       1")
    print("  redirects:               0")
    print("  JS downloads:            0")
    print("  API follow-ups:          0")
    print("  PDF downloads:           0")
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

    # --------------------------------------------------------
    # Script sources — discovery only, NO downloads
    # --------------------------------------------------------

    script_sources = unique(
        urljoin(URL, src)
        for src in re.findall(
            r'<script[^>]+src=["\']([^"\']+)["\']',
            text,
            flags=re.I,
        )
    )

    # --------------------------------------------------------
    # href/src/action/data URLs
    # --------------------------------------------------------

    embedded_urls = []

    for pattern in (
        r'href=["\']([^"\']+)["\']',
        r'src=["\']([^"\']+)["\']',
        r'action=["\']([^"\']+)["\']',
        r'url\s*[:=]\s*["\']([^"\']+)["\']',
        r'endpoint\s*[:=]\s*["\']([^"\']+)["\']',
    ):
        for match in re.findall(
            pattern,
            text,
            flags=re.I,
        ):
            embedded_urls.append(
                urljoin(URL, match)
            )

    embedded_urls = unique(
        embedded_urls
    )

    # --------------------------------------------------------
    # Interesting candidates
    # --------------------------------------------------------

    candidates = []

    for value in embedded_urls:
        lower = value.lower()

        if any(
            token in lower
            for token in INTERESTING_TOKENS
        ):
            candidates.append(value)

    candidates = unique(candidates)

    structured_candidates = [
        value
        for value in candidates
        if any(
            token in value.lower()
            for token in (
                "/api/",
                "api.",
                "graphql",
                ".json",
                ".csv",
                ".xlsx",
                ".xls",
                ".xml",
                ".zip",
            )
        )
    ]

    # --------------------------------------------------------
    # Inline-code signals
    # --------------------------------------------------------

    signals = {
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
        "axios": (
            "axios" in text.lower()
        ),
        "jquery_ajax": (
            "$.ajax" in text
            or "$.getJSON" in text
            or "$.get(" in text
        ),
        "graphql": (
            "graphql" in text.lower()
        ),
        "json_text": (
            "application/json" in text.lower()
            or ".json" in text.lower()
        ),
        "csv_text": (
            ".csv" in text.lower()
        ),
        "xlsx_text": (
            ".xlsx" in text.lower()
            or ".xls" in text.lower()
        ),
        "api_text": (
            "/api/" in text.lower()
            or "api." in text.lower()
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
        action = None
        method = None

        m = re.search(
            r'action=["\']([^"\']*)["\']',
            tag,
            flags=re.I,
        )

        if m:
            action = urljoin(
                URL,
                m.group(1),
            )

        m = re.search(
            r'method=["\']([^"\']*)["\']',
            tag,
            flags=re.I,
        )

        if m:
            method = m.group(1)

        forms.append(
            {
                "action": action,
                "method": method,
            }
        )

    # --------------------------------------------------------
    # Decision
    # --------------------------------------------------------

    if structured_candidates:
        status = (
            "LUXEMBOURG_STRUCTURED_PATH_NEEDS_PROBE"
        )

    elif any(signals.values()):
        status = (
            "LUXEMBOURG_DYNAMIC_PATH_NEEDS_REVIEW"
        )

    else:
        status = (
            "LUXEMBOURG_FAST_TRACK_NO_STRUCTURED_SIGNAL"
        )

    report = {
        "version": "V5.183",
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
        "scriptSources": script_sources,
        "candidateUrls": candidates,
        "structuredCandidates": (
            structured_candidates
        ),
        "forms": forms,
        "status": status,
        "constraints": {
            "httpRequests": 1,
            "redirects": 0,
            "jsDownloads": 0,
            "apiFollowups": 0,
            "pdfDownloads": 0,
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
    print("SCRIPT SOURCES")
    print("-" * 78)
    print(f"Count: {len(script_sources)}")

    for value in script_sources[:30]:
        print(value)

    print()
    print("STRUCTURED CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(structured_candidates)}"
    )

    for value in structured_candidates[:50]:
        print(value)

    print()
    print("OTHER CANDIDATES")
    print("-" * 78)
    print(f"Count: {len(candidates)}")

    for value in candidates[:50]:
        if value not in structured_candidates:
            print(value)

    print()
    print("FORMS")
    print("-" * 78)
    print(f"Count: {len(forms)}")

    for item in forms[:20]:
        print(
            f"method={item['method']!r} | "
            f"action={item['action']!r}"
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO JS downloaded.")
    print("NO API endpoint called.")
    print("NO PDF downloaded.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
