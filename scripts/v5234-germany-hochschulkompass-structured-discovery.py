#!/usr/bin/env python3

import html
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin


# ============================================================
# V5.234 — GERMANY HOCHSCHULKOMPASS STRUCTURED DISCOVERY
#
# OFFICIAL NATIONAL SOURCE:
# Hochschulkompass
# Hochschulrektorenkonferenz (HRK)
#
# TARGET:
# Nationwide degree-programme search.
#
# PURPOSE:
# Inspect ONE official search page for an explicit structured
# API / AJAX / JSON / CSV / export contract.
#
# FAST-TRACK POLICY:
# Germany is the FINAL university-country collection.
# If no credible national structured path is exposed after
# this discovery + at most one JS/endpoint probe, abandon
# further university collection work.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - ZERO redirects
# - ZERO JS downloads
# - ZERO endpoint follow-ups
# - ZERO POST requests
# - ZERO pagination
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE FR
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================


URL = (
    "https://www.hochschulkompass.de/"
    "studium/studiengangsuche/"
    "erweiterte-studiengangsuche.html"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5234-germany-hochschulkompass-structured-discovery.json"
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

        if value in seen:
            continue

        seen.add(value)
        result.append(value)

    return result


def main():
    print(
        "V5.234 — GERMANY HOCHSCHULKOMPASS "
        "STRUCTURED DISCOVERY"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  redirects:              0")
    print("  JS downloads:           0")
    print("  endpoint follow-ups:    0")
    print("  POST requests:          0")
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
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    status = None
    content_type = None
    location = None
    raw = b""
    error = None

    try:
        with opener.open(
            request,
            timeout=60,
        ) as response:
            status = response.status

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
        status = exc.code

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
            "FAIL: response exceeded hard byte limit."
        )
        return 1

    text = html.unescape(
        raw.decode(
            "utf-8",
            errors="replace",
        )
    )

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(
        f"Content-Type: {content_type}"
    )
    print(
        f"Location: {location!r}"
    )

    lower = text.lower()

    # ========================================================
    # STRUCTURED SIGNALS
    # ========================================================

    signals = {
        "fetch": (
            "fetch(" in lower
        ),
        "xhr": (
            "xmlhttprequest" in lower
        ),
        "jquery_ajax": (
            "$.ajax" in lower
            or "$.get(" in lower
            or "$.post(" in lower
        ),
        "axios": (
            "axios" in lower
        ),
        "json": (
            ".json" in lower
            or "application/json" in lower
        ),
        "csv": (
            ".csv" in lower
        ),
        "xml": (
            ".xml" in lower
        ),
        "api": (
            "/api/" in lower
            or " api " in lower
        ),
        "ajax": (
            "ajax" in lower
        ),
        "solr": (
            "solr" in lower
        ),
        "elasticsearch": (
            "elastic" in lower
        ),
        "graphql": (
            "graphql" in lower
        ),
        "download": (
            "download" in lower
            or "export" in lower
        ),
    }

    # ========================================================
    # SCRIPT SOURCES
    # ========================================================

    script_sources = []

    for value in re.findall(
        r'<script[^>]+src=["\']([^"\']+)["\']',
        text,
        flags=re.I,
    ):
        script_sources.append(
            urljoin(
                URL,
                value
            )
        )

    script_sources = unique(
        script_sources
    )

    # ========================================================
    # FORMS
    # ========================================================

    forms = []

    for match in re.finditer(
        r'<form\b([^>]*)>',
        text,
        flags=re.I | re.S,
    ):
        tag = match.group(0)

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

        action = (
            action_match.group(1)
            if action_match
            else None
        )

        method = (
            method_match.group(1)
            if method_match
            else None
        )

        forms.append({
            "action": action,
            "resolvedAction": (
                urljoin(
                    URL,
                    action
                )
                if action
                else None
            ),
            "method": method,
        })

    # ========================================================
    # URL / ENDPOINT CANDIDATES
    # ========================================================

    candidates = []

    for value in re.findall(
        r'''["']([^"']{1,800})["']''',
        text,
    ):
        low = value.lower()

        if not any(
            token in low
            for token in (
                "ajax",
                "api",
                "json",
                "csv",
                "xml",
                "search",
                "suche",
                "studiengang",
                "export",
                "download",
                "result",
                "solr",
            )
        ):
            continue

        if (
            value.startswith("/")
            or value.startswith("http://")
            or value.startswith("https://")
            or "?" in value
        ):
            candidates.append(
                urljoin(
                    URL,
                    value
                )
            )

    candidates = unique(
        candidates
    )

    # ========================================================
    # INPUT / PARAMETER NAMES
    # ========================================================

    input_names = unique(
        re.findall(
            r'<(?:input|select|textarea)\b[^>]*'
            r'name=["\']([^"\']+)["\']',
            text,
            flags=re.I,
        )
    )

    # ========================================================
    # CONTEXTS
    # ========================================================

    contexts = []

    context_signals = (
        "ajax",
        "/api/",
        "json",
        "csv",
        "solr",
        "export",
        "download",
        "studiengang",
    )

    for signal in context_signals:
        start = 0

        while len(contexts) < 30:
            index = lower.find(
                signal,
                start,
            )

            if index < 0:
                break

            left = max(
                0,
                index - 700,
            )

            right = min(
                len(text),
                index + 1200,
            )

            context = " ".join(
                text[
                    left:right
                ].split()
            )

            contexts.append({
                "signal": signal,
                "offset": index,
                "context": (
                    context[:3000]
                ),
            })

            start = (
                index
                + len(signal)
            )

    # ========================================================
    # STATUS
    # ========================================================

    useful_signal = (
        signals["fetch"]
        or signals["xhr"]
        or signals["jquery_ajax"]
        or signals["axios"]
        or signals["api"]
        or signals["ajax"]
        or signals["solr"]
        or bool(candidates)
    )

    if (
        status == 200
        and useful_signal
    ):
        result_status = (
            "GERMANY_HRK_STRUCTURED_PATH_CANDIDATE_FOUND"
        )

    elif status == 200:
        result_status = (
            "GERMANY_HRK_FAST_TRACK_NO_STRUCTURED_SIGNAL"
        )

    else:
        result_status = (
            "GERMANY_HRK_DISCOVERY_FAILED"
        )

    report = {
        "version": "V5.234",

        "country": "Germany",
        "countryCode": "DE",

        "source": {
            "producer": (
                "Hochschulrektorenkonferenz (HRK)"
            ),
            "system": (
                "Hochschulkompass"
            ),
            "url": URL,
        },

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
            "error": error,
        },

        "signals": signals,

        "scriptSources": (
            script_sources
        ),

        "forms": forms,

        "endpointCandidates": (
            candidates
        ),

        "inputNames": (
            input_names
        ),

        "contexts": contexts,

        "status": result_status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "jsDownloads": 0,
            "endpointFollowups": 0,
            "postRequests": 0,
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
    print("SCRIPT SOURCES")
    print("-" * 78)
    print(
        f"Count: {len(script_sources)}"
    )

    for value in script_sources:
        print(value)

    if not script_sources:
        print("(none)")

    print()
    print("FORMS")
    print("-" * 78)
    print(
        f"Count: {len(forms)}"
    )

    for item in forms:
        print(
            f"method={item['method']!r} | "
            f"action={item['resolvedAction']!r}"
        )

    if not forms:
        print("(none)")

    print()
    print("ENDPOINT CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(candidates)}"
    )

    for value in candidates[:50]:
        print(value)

    if not candidates:
        print("(none)")

    print()
    print("PARAMETER NAMES")
    print("-" * 78)

    for value in input_names[:100]:
        print(value)

    if not input_names:
        print("(none)")

    print()
    print("IMPORTANT CONTEXTS")
    print("-" * 78)

    for index, item in enumerate(
        contexts[:15],
        1,
    ):
        print()
        print(
            f"[{index}] signal={item['signal']!r}"
        )
        print(
            item["context"]
        )

    if not contexts:
        print("(none)")

    print()
    print(
        f"Status: {result_status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO JS downloaded.")
    print("NO endpoint followed.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
