#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.186 — SPAIN QEDU DOWNLOAD DISCOVERY
#
# OFFICIAL SOURCE:
# Ministerio de Ciencia, Innovación y Universidades
#
# QEDU:
# Qué Estudiar y Dónde en la Universidad
#
# Official documentation confirms:
# - national coverage
# - Grado / Máster / Doctorado
# - public + private universities
# - data from RUCT + SIIU
# - XLSX / CSV download capability
#
# PURPOSE:
# Discover the exact official bulk/export mechanism.
#
# HARD GATES:
# - EXACTLY ONE HTTP request max
# - ZERO redirects
# - ZERO export/download requests
# - ZERO API follow-ups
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

URL = "https://www.ciencia.gob.es/qedu/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5186-spain-qedu-download-discovery.json"
)

MAX_BYTES = 5_000_000

DOWNLOAD_SIGNALS = (
    ".csv",
    ".xlsx",
    ".xls",
    "csv",
    "excel",
    "xlsx",
    "export",
    "download",
    "descarga",
)

API_SIGNALS = (
    "/api/",
    "api.",
    "rest/",
    "graphql",
    "json",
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
        "V5.186 — SPAIN QEDU DOWNLOAD DISCOVERY"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP requests max:       1")
    print("  redirects:               0")
    print("  export downloads:        0")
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

    # --------------------------------------------------------
    # Script sources — discovery only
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
    # Embedded href/src/action/data values
    # --------------------------------------------------------

    embedded = []

    patterns = (
        r'href=["\']([^"\']+)["\']',
        r'src=["\']([^"\']+)["\']',
        r'action=["\']([^"\']+)["\']',
        r'data-[a-z0-9_-]+=["\']([^"\']+)["\']',
        r'url\s*[:=]\s*["\']([^"\']+)["\']',
    )

    for pattern in patterns:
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

    # --------------------------------------------------------
    # Download/export candidates
    # --------------------------------------------------------

    download_candidates = []

    for value in embedded:
        candidate_lower = value.lower()

        if any(
            signal in candidate_lower
            for signal in DOWNLOAD_SIGNALS
        ):
            download_candidates.append(value)

    download_candidates = unique(
        download_candidates
    )

    # --------------------------------------------------------
    # API candidates
    # --------------------------------------------------------

    api_candidates = []

    for value in embedded:
        candidate_lower = value.lower()

        if any(
            signal in candidate_lower
            for signal in API_SIGNALS
        ):
            api_candidates.append(value)

    api_candidates = unique(
        api_candidates
    )

    # --------------------------------------------------------
    # Inline signals
    # --------------------------------------------------------

    signals = {
        "csv_text": (
            "csv" in lower
        ),
        "xlsx_text": (
            "xlsx" in lower
            or "excel" in lower
        ),
        "download_text": (
            "download" in lower
            or "descarga" in lower
        ),
        "export_text": (
            "export" in lower
        ),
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
    }

    # --------------------------------------------------------
    # Context around download/export terms
    # --------------------------------------------------------

    contexts = []

    for pattern in (
        r'csv',
        r'xlsx',
        r'excel',
        r'download',
        r'descarga',
        r'export',
    ):
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            start = max(
                0,
                match.start() - 400,
            )

            end = min(
                len(text),
                match.end() + 700,
            )

            snippet = " ".join(
                text[start:end].split()
            )

            if snippet:
                contexts.append(
                    {
                        "signal": match.group(0),
                        "snippet": snippet[:1500],
                    }
                )

            if len(contexts) >= 30:
                break

        if len(contexts) >= 30:
            break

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

        match = re.search(
            r'action=["\']([^"\']*)["\']',
            tag,
            flags=re.I,
        )

        if match:
            action = urljoin(
                URL,
                match.group(1),
            )

        match = re.search(
            r'method=["\']([^"\']*)["\']',
            tag,
            flags=re.I,
        )

        if match:
            method = match.group(1)

        forms.append(
            {
                "action": action,
                "method": method,
            }
        )

    # --------------------------------------------------------
    # Decision
    # --------------------------------------------------------

    if download_candidates:
        status = (
            "SPAIN_QEDU_DOWNLOAD_PATH_FOUND"
        )

    elif api_candidates or any(
        signals[key]
        for key in (
            "fetch_call",
            "xhr",
            "axios",
            "jquery_ajax",
            "api_text",
        )
    ):
        status = (
            "SPAIN_QEDU_DYNAMIC_PATH_NEEDS_PROBE"
        )

    else:
        status = (
            "SPAIN_QEDU_DOWNLOAD_PATH_NEEDS_REVIEW"
        )

    report = {
        "version": "V5.186",
        "country": "Spain",
        "countryCode": "ES",
        "source": "QEDU",
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
        },

        "signals": signals,
        "scriptSources": script_sources,
        "downloadCandidates": (
            download_candidates
        ),
        "apiCandidates": api_candidates,
        "contexts": contexts,
        "forms": forms,

        "status": status,

        "constraints": {
            "httpRequests": 1,
            "redirects": 0,
            "exportDownloads": 0,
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
    print("DOWNLOAD / API SIGNALS")
    print("-" * 78)

    for key, value in signals.items():
        print(f"{key}: {value}")

    print()
    print("SCRIPT SOURCES")
    print("-" * 78)
    print(
        f"Count: {len(script_sources)}"
    )

    for value in script_sources[:30]:
        print(value)

    print()
    print("DOWNLOAD CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(download_candidates)}"
    )

    if download_candidates:
        for value in download_candidates:
            print(value)
    else:
        print("(none)")

    print()
    print("API CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(api_candidates)}"
    )

    if api_candidates:
        for value in api_candidates:
            print(value)
    else:
        print("(none)")

    print()
    print("DOWNLOAD CONTEXTS")
    print("-" * 78)
    print(f"Count: {len(contexts)}")

    for index, item in enumerate(
        contexts[:15],
        1,
    ):
        print(
            f"[{index}] "
            f"signal={item['signal']!r}"
        )
        print(
            "    "
            + item["snippet"][:1000]
        )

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
    print("NO export downloaded.")
    print("NO API endpoint followed.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
