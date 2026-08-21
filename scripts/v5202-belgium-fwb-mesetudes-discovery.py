#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.202 — BELGIUM FWB MESETUDES STRUCTURED DISCOVERY
#
# OFFICIAL SOURCE:
# mesetudes.be
# Portail officiel de l'enseignement supérieur
# Fédération Wallonie-Bruxelles / ARES
#
# PURPOSE:
# Discover API / JSON / CSV / XLSX / structured programme
# data paths before any collection.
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

URL = "https://mesetudes.be/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5202-belgium-fwb-mesetudes-discovery.json"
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
        "V5.202 — BELGIUM FWB "
        "MESETUDES STRUCTURED DISCOVERY"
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

    # --------------------------------------------------------
    # Script sources — discovery only.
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
    # Embedded URLs / paths.
    # --------------------------------------------------------

    embedded = []

    patterns = (
        r'href=["\']([^"\']+)["\']',
        r'src=["\']([^"\']+)["\']',
        r'action=["\']([^"\']+)["\']',
        r'data-[a-z0-9_-]+=["\']([^"\']+)["\']',
        r'url\s*[:=]\s*["\']([^"\']+)["\']',
        r'endpoint\s*[:=]\s*["\']([^"\']+)["\']',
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
    # Structured candidate detection.
    # --------------------------------------------------------

    structured_candidates = []

    for value in embedded:
        value_lower = value.lower()

        if any(
            token in value_lower
            for token in (
                "/api/",
                "api.",
                "/rest/",
                "graphql",
                ".json",
                ".csv",
                ".xlsx",
                ".xls",
                ".xml",
                ".zip",
                "formation",
                "formations",
                "programme",
                "programmes",
                "etude",
                "etudes",
                "cursus",
            )
        ):
            structured_candidates.append(
                value
            )

    structured_candidates = unique(
        structured_candidates
    )

    # --------------------------------------------------------
    # Inline dynamic signals.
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
            "xmlhttprequest"
            in lower
        ),

        "axios": (
            "axios"
            in lower
        ),

        "jquery_ajax": (
            "$.ajax" in lower
            or "$.getjson" in lower
            or "$.post" in lower
        ),

        "api_text": (
            "/api/" in lower
            or "api." in lower
        ),

        "json_text": (
            ".json" in lower
            or "application/json"
            in lower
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

        "formation_text": (
            "formation" in lower
            or "cursus" in lower
        ),
    }

    # --------------------------------------------------------
    # Forms.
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
                "method": method,
                "action": action,
            }
        )

    # --------------------------------------------------------
    # Programme-related contexts.
    # --------------------------------------------------------

    contexts = []

    for pattern in (
        r"formation",
        r"formations",
        r"programme",
        r"cursus",
        r"/api/",
        r"\.json",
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
                match.end() + 900,
            )

            snippet = " ".join(
                text[
                    start:end
                ].split()
            )

            contexts.append(
                {
                    "signal": (
                        match.group(0)
                    ),
                    "context": (
                        snippet[:1800]
                    ),
                }
            )

            if len(contexts) >= 30:
                break

        if len(contexts) >= 30:
            break

    if structured_candidates:
        status = (
            "BELGIUM_FWB_STRUCTURED_PATH_NEEDS_PROBE"
        )

    elif any(
        signals.values()
    ):
        status = (
            "BELGIUM_FWB_DYNAMIC_PATH_NEEDS_REVIEW"
        )

    else:
        status = (
            "BELGIUM_FWB_NO_STRUCTURED_SIGNAL"
        )

    report = {
        "version": "V5.202",
        "country": "Belgium",
        "countryCode": "BE",
        "community": (
            "Federation Wallonie-Bruxelles"
        ),
        "source": "mesetudes.be",
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "truncated": truncated,
        },

        "signals": signals,

        "scriptSources": (
            script_sources
        ),

        "structuredCandidates": (
            structured_candidates
        ),

        "forms": forms,

        "contexts": contexts,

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
    print(
        f"Content-Type: {content_type}"
    )

    print()
    print("STRUCTURED SIGNALS")
    print("-" * 78)

    for key, value in (
        signals.items()
    ):
        print(
            f"{key}: {value}"
        )

    print()
    print("SCRIPT SOURCES")
    print("-" * 78)
    print(
        f"Count: {len(script_sources)}"
    )

    for value in (
        script_sources[:30]
    ):
        print(value)

    print()
    print("STRUCTURED CANDIDATES")
    print("-" * 78)
    print(
        "Count: "
        f"{len(structured_candidates)}"
    )

    if structured_candidates:
        for value in (
            structured_candidates[:50]
        ):
            print(value)
    else:
        print("(none)")

    print()
    print("FORMS")
    print("-" * 78)
    print(
        f"Count: {len(forms)}"
    )

    for item in forms[:20]:
        print(
            f"method={item['method']!r} | "
            f"action={item['action']!r}"
        )

    print()
    print("PROGRAMME CONTEXTS")
    print("-" * 78)
    print(
        f"Count: {len(contexts)}"
    )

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
            + item["context"][:1200]
        )

    print()
    print(
        f"Status: {status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO JS downloaded.")
    print("NO API endpoint called.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
