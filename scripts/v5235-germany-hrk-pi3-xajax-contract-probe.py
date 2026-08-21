#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path


# ============================================================
# V5.235 — GERMANY HRK PI3 / XAJAX CONTRACT PROBE
#
# PRECONDITION:
# V5.234 =
# GERMANY_HRK_STRUCTURED_PATH_CANDIDATE_FOUND
#
# EXPLICIT JS DISCOVERED BY V5.234:
# https://www.hochschulkompass.de/
# typo3conf/ext/sz_hrksearch/Resources/Public/JavaScript/pi3.js
#
# V5.234 ALSO PROVED:
# - xajaxRequestUri =
#   /studium/studiengangsuche/erweiterte-studiengangsuche.html
# - tx_szhrksearch_pi1getCount()
# - xajax.call("getCount", arguments, 1)
#
# PURPOSE:
# Inspect ONE explicit HRK JavaScript file for:
# - search submission contract
# - xajax payload construction
# - result/pagination contract
# - bulk/export clues
# - explicit endpoint/action names
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACTLY ONE JS download
# - ZERO redirects
# - ZERO POST requests
# - ZERO Xajax calls
# - ZERO endpoint follow-ups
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
    "typo3conf/ext/sz_hrksearch/"
    "Resources/Public/JavaScript/pi3.js"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5235-germany-hrk-pi3-xajax-contract-probe.json"
)

MAX_BYTES = 3_000_000
CONTEXT_RADIUS = 1800
MAX_CONTEXTS = 50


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


def contexts_for(text, signal):
    lower = text.lower()
    needle = signal.lower()

    results = []
    start = 0

    while len(results) < 10:
        index = lower.find(
            needle,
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
            index + CONTEXT_RADIUS,
        )

        results.append({
            "signal": signal,
            "offset": index,
            "context": " ".join(
                text[left:right].split()
            )[:5000],
        })

        start = (
            index
            + len(needle)
        )

    return results


def main():
    print(
        "V5.235 — GERMANY HRK "
        "PI3 / XAJAX CONTRACT PROBE"
    )
    print("=" * 78)

    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  JS downloads:           1")
    print("  redirects:              0")
    print("  POST requests:          0")
    print("  Xajax calls:            0")
    print("  endpoint follow-ups:    0")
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
            "Referer": (
                "https://www.hochschulkompass.de/"
                "studium/studiengangsuche/"
                "erweiterte-studiengangsuche.html"
            ),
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
            "FAIL: JS response exceeded hard byte limit."
        )
        return 1

    text = raw.decode(
        "utf-8",
        errors="replace",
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
    # SIGNALS
    # ========================================================

    signals = {
        "xajax": (
            "xajax" in lower
        ),
        "getCount": (
            "getcount" in lower
        ),
        "search": (
            "search" in lower
        ),
        "studiengang": (
            "studiengang" in lower
        ),
        "pagination": (
            "page" in lower
            or "pagination" in lower
        ),
        "ajax": (
            "ajax" in lower
        ),
        "post": (
            "post" in lower
        ),
        "export": (
            "export" in lower
        ),
        "download": (
            "download" in lower
        ),
        "csv": (
            "csv" in lower
        ),
        "json": (
            "json" in lower
        ),
        "xml": (
            "xml" in lower
        ),
    }

    # ========================================================
    # XAJAX FUNCTION / CALL CANDIDATES
    # ========================================================

    xajax_calls = unique(
        re.findall(
            r'xajax\.call\s*\(\s*["\']([^"\']+)["\']',
            text,
            flags=re.I,
        )
    )

    function_names = unique(
        re.findall(
            r'function\s+([A-Za-z0-9_$]+)\s*\(',
            text,
            flags=re.I,
        )
    )

    # ========================================================
    # SEARCH PARAMETER REFERENCES
    # ========================================================

    parameter_refs = unique(
        re.findall(
            r'tx_szhrksearch_pi1'
            r'\[[A-Za-z0-9_\[\]-]+\]',
            text,
            flags=re.I,
        )
    )

    # Also collect quoted names used through selectors.
    selector_names = unique(
        re.findall(
            r'''["']([^"']*tx_szhrksearch_pi1[^"']*)["']''',
            text,
            flags=re.I,
        )
    )

    # ========================================================
    # URL / ACTION CANDIDATES
    # ========================================================

    url_candidates = []

    for value in re.findall(
        r'''["']([^"']{1,1000})["']''',
        text,
    ):
        low = value.lower()

        if not any(
            token in low
            for token in (
                "studiengang",
                "search",
                "suche",
                "ajax",
                "xajax",
                "export",
                "download",
                "csv",
                "json",
                "xml",
                "page",
            )
        ):
            continue

        if (
            value.startswith("/")
            or value.startswith("http://")
            or value.startswith("https://")
            or "?" in value
        ):
            url_candidates.append(
                value
            )

    url_candidates = unique(
        url_candidates
    )

    # ========================================================
    # CALL / REQUEST CONSTRUCTION CLUES
    # ========================================================

    request_clues = []

    clue_patterns = (
        r'\.serialize\s*\(',
        r'serializeArray\s*\(',
        r'\.submit\s*\(',
        r'\.post\s*\(',
        r'\.ajax\s*\(',
        r'XMLHttpRequest',
        r'xajax\.call',
        r'getCount',
        r'tx_szhrksearch_pi1',
    )

    for pattern in clue_patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            left = max(
                0,
                match.start() - 1000,
            )

            right = min(
                len(text),
                match.end() + 2200,
            )

            request_clues.append(
                " ".join(
                    text[
                        left:right
                    ].split()
                )[:4500]
            )

    request_clues = unique(
        request_clues
    )

    # ========================================================
    # IMPORTANT CONTEXTS
    # ========================================================

    contexts = []

    for signal in (
        "getCount",
        "xajax.call",
        "serialize",
        "submit",
        "search",
        "result",
        "page",
        "export",
        "download",
        "csv",
    ):
        contexts.extend(
            contexts_for(
                text,
                signal,
            )
        )

        if len(
            contexts
        ) >= MAX_CONTEXTS:
            break

    contexts = contexts[
        :MAX_CONTEXTS
    ]

    # ========================================================
    # DECISION
    # ========================================================

    explicit_contract = bool(
        xajax_calls
        or request_clues
    )

    bulk_signal = (
        signals["export"]
        or signals["download"]
        or signals["csv"]
    )

    if (
        status == 200
        and explicit_contract
    ):
        result_status = (
            "GERMANY_HRK_XAJAX_CONTRACT_FOUND"
        )

    elif (
        status == 200
        and bulk_signal
    ):
        result_status = (
            "GERMANY_HRK_BULK_SIGNAL_FOUND"
        )

    elif status == 200:
        result_status = (
            "GERMANY_HRK_PI3_NO_ACTIONABLE_CONTRACT"
        )

    else:
        result_status = (
            "GERMANY_HRK_PI3_PROBE_FAILED"
        )

    report = {
        "version": "V5.235",

        "country": "Germany",
        "countryCode": "DE",

        "source": {
            "producer": (
                "Hochschulrektorenkonferenz (HRK)"
            ),
            "system": (
                "Hochschulkompass"
            ),
            "javascript": URL,
        },

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
            "error": error,
        },

        "signals": signals,

        "xajaxCalls": (
            xajax_calls
        ),

        "functionNames": (
            function_names
        ),

        "parameterReferences": (
            parameter_refs
        ),

        "selectorNames": (
            selector_names
        ),

        "urlCandidates": (
            url_candidates
        ),

        "requestClues": (
            request_clues
        ),

        "contexts": contexts,

        "status": (
            result_status
        ),

        "constraints": {
            "httpGets": 1,
            "jsDownloads": 1,
            "redirects": 0,
            "postRequests": 0,
            "xajaxCalls": 0,
            "endpointFollowups": 0,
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

    # ========================================================
    # TERMINAL
    # ========================================================

    print()
    print("CONTRACT SIGNALS")
    print("-" * 78)

    for key, value in signals.items():
        print(
            f"{key}: {value}"
        )

    print()
    print("XAJAX CALLS")
    print("-" * 78)

    print(
        f"Count: {len(xajax_calls)}"
    )

    for value in xajax_calls:
        print(value)

    if not xajax_calls:
        print("(none)")

    print()
    print("FUNCTIONS")
    print("-" * 78)

    for value in function_names[:100]:
        print(value)

    if not function_names:
        print("(none)")

    print()
    print("PARAMETER REFERENCES")
    print("-" * 78)

    for value in parameter_refs[:100]:
        print(value)

    if not parameter_refs:
        print("(none)")

    print()
    print("URL CANDIDATES")
    print("-" * 78)

    for value in url_candidates[:50]:
        print(value)

    if not url_candidates:
        print("(none)")

    print()
    print("REQUEST CLUES")
    print("-" * 78)

    for index, value in enumerate(
        request_clues[:20],
        1,
    ):
        print()
        print(
            f"[{index}]"
        )
        print(value)

    if not request_clues:
        print("(none)")

    print()
    print("IMPORTANT CONTEXTS")
    print("-" * 78)

    for index, item in enumerate(
        contexts[:20],
        1,
    ):
        print()
        print(
            f"[{index}] "
            f"signal={item['signal']!r}"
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
    print("NO Xajax call performed.")
    print("NO POST performed.")
    print("NO endpoint followed.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
