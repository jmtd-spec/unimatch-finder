#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.199 — BELGIUM FLANDERS HOGERONDERWIJSREGISTER DISCOVERY
#
# OFFICIAL SOURCE:
# Hogeronderwijsregister
# Recognised higher-education programmes in Flanders.
#
# PURPOSE:
# Discover API / JSON / CSV / XLSX / structured endpoint.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - ZERO redirects
# - ZERO JS downloads
# - ZERO API follow-ups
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

URL = "https://www.hogeronderwijsregister.be/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5199-belgium-flanders-hor-discovery.json"
)

MAX_BYTES = 5_000_000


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
        "V5.199 — BELGIUM FLANDERS "
        "HOGERONDERWIJSREGISTER DISCOVERY"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  redirects:              0")
    print("  JS downloads:           0")
    print("  API follow-ups:         0")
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
            "Accept": "text/html,*/*",
        },
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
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

    script_sources = unique(
        urljoin(URL, src)
        for src in re.findall(
            r'<script[^>]+src=["\']([^"\']+)["\']',
            text,
            flags=re.I,
        )
    )

    embedded = []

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
            embedded.append(
                urljoin(
                    URL,
                    match,
                )
            )

    embedded = unique(embedded)

    structured_candidates = [
        value
        for value in embedded
        if any(
            signal in value.lower()
            for signal in (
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
        )
    ]

    signals = {
        "fetch_call": bool(
            re.search(
                r'\bfetch\s*\(',
                text,
                flags=re.I,
            )
        ),
        "xhr": (
            "xmlhttprequest" in lower
        ),
        "axios": (
            "axios" in lower
        ),
        "jquery_ajax": (
            "$.ajax" in lower
            or "$.getjson" in lower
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
        "graphql": (
            "graphql" in lower
        ),
    }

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
                "method": method,
                "action": action,
            }
        )

    if structured_candidates:
        status = (
            "BELGIUM_FLANDERS_STRUCTURED_PATH_FOUND"
        )

    elif any(signals.values()):
        status = (
            "BELGIUM_FLANDERS_DYNAMIC_PATH_NEEDS_PROBE"
        )

    else:
        status = (
            "BELGIUM_FLANDERS_NO_STRUCTURED_SIGNAL"
        )

    report = {
        "version": "V5.199",
        "country": "Belgium",
        "countryCode": "BE",
        "community": "Flanders",
        "source": "Hogeronderwijsregister",
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
        },

        "signals": signals,
        "scriptSources": script_sources,
        "structuredCandidates": structured_candidates,
        "forms": forms,

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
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

    if structured_candidates:
        for value in structured_candidates[:50]:
            print(value)
    else:
        print("(none)")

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
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
