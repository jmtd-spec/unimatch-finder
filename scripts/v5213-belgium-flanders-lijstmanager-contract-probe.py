#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.213 — BELGIUM FLANDERS LIJSTMANAGER.JS CONTRACT PROBE
#
# PRECONDITION:
# V5.212 =
# BELGIUM_FLANDERS_ONDERWIJSAANBOD_PATH_FOUND
#
# OFFICIAL JS EXPLICITLY DISCOVERED IN V5.212:
# https://data-onderwijs.vlaanderen.be/
# onderwijsaanbod/js/lijstmanager.js?ver=2.3.0.7
#
# PURPOSE:
# Resolve the CURRENT official request contract used by the
# Onderwijsaanbod application for:
# - ToggleNiveau()
# - ToggleIHS()
# - programme/list loading
# - AJAX/GET/POST endpoints
# - filter parameter names
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACTLY ONE JS download
# - ZERO redirects
# - ZERO endpoint follow-ups
# - ZERO API requests
# - ZERO form submissions
# - ZERO pagination
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - FWB normalized branch untouched
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://data-onderwijs.vlaanderen.be/"
    "onderwijsaanbod/js/lijstmanager.js?ver=2.3.0.7"
)

BASE_URL = (
    "https://data-onderwijs.vlaanderen.be/"
    "onderwijsaanbod/"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5213-belgium-flanders-lijstmanager-contract-probe.json"
)

MAX_BYTES = 8_000_000
MAX_CONTEXTS = 60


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


def compact(value):
    return " ".join(
        value.split()
    )


def unique(values):
    result = []
    seen = set()

    for value in values:
        if not value:
            continue

        value = value.strip()

        if value in seen:
            continue

        seen.add(value)
        result.append(value)

    return result


def extract_function_context(text, function_name):
    """
    Extract a bounded context around an explicit function name.
    Discovery only; no code execution.
    """

    contexts = []

    patterns = (
        rf"function\s+{re.escape(function_name)}\s*\(",
        rf"{re.escape(function_name)}\s*=\s*function\s*\(",
        rf"\b{re.escape(function_name)}\s*\(",
    )

    for pattern in patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            start = max(
                0,
                match.start() - 1200,
            )

            end = min(
                len(text),
                match.end() + 5000,
            )

            contexts.append(
                compact(
                    text[start:end]
                )[:7000]
            )

            if len(contexts) >= 5:
                return contexts

    return contexts


def main():
    print(
        "V5.213 — BELGIUM FLANDERS "
        "LIJSTMANAGER.JS CONTRACT PROBE"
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
    print("  form submissions:       0")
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
                "https://data-onderwijs.vlaanderen.be/"
                "onderwijsaanbod/lijst.aspx"
            ),
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    http_status = None
    content_type = None
    raw = b""
    error = None

    # ========================================================
    # ONE AND ONLY NETWORK REQUEST
    # ========================================================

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

        error = (
            f"HTTPError: {exc}"
        )

    except Exception as exc:
        error = (
            f"{type(exc).__name__}: {exc}"
        )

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

    # ========================================================
    # REQUEST / AJAX SIGNALS
    # ========================================================

    signals = {
        "ToggleNiveau": (
            "toggleniveau" in lower
        ),

        "ToggleIHS": (
            "toggleihs" in lower
        ),

        "ajax": (
            "$.ajax" in lower
            or ".ajax(" in lower
        ),

        "jquery_get": (
            "$.get(" in lower
        ),

        "jquery_getjson": (
            "$.getjson" in lower
        ),

        "jquery_post": (
            "$.post(" in lower
        ),

        "fetch": bool(
            re.search(
                r"\bfetch\s*\(",
                text,
                flags=re.I,
            )
        ),

        "xmlhttprequest": (
            "xmlhttprequest" in lower
        ),

        "aspx_text": (
            ".aspx" in lower
        ),

        "json_text": (
            ".json" in lower
        ),

        "niveau_text": (
            "niveau" in lower
        ),

        "ihs_text": (
            "ihs" in lower
        ),

        "opleiding_text": (
            "opleiding" in lower
        ),

        "instelling_text": (
            "instelling" in lower
        ),
    }

    # ========================================================
    # EXPLICIT FUNCTION CONTEXTS
    # ========================================================

    target_functions = (
        "ToggleNiveau",
        "ToggleIHS",
        "LoadList",
        "LoadLijst",
        "GetSchools",
        "GetScholen",
        "GetOpleidingen",
        "Zoek",
        "Search",
        "Refresh",
        "UpdateList",
        "UpdateLijst",
    )

    function_contexts = {}

    for function_name in (
        target_functions
    ):
        contexts = (
            extract_function_context(
                text,
                function_name,
            )
        )

        if contexts:
            function_contexts[
                function_name
            ] = contexts

    # ========================================================
    # URL / ENDPOINT CANDIDATES
    # ========================================================

    quoted = re.findall(
        r'''["']([^"'<>]{2,1600})["']''',
        text,
    )

    endpoint_candidates = []

    for value in quoted:
        value = value.strip()
        lower_value = value.lower()

        # Endpoint-like strings only.
        path_like = (
            value.startswith("/")
            or value.startswith("http://")
            or value.startswith("https://")
            or ".aspx" in lower_value
            or ".asmx" in lower_value
            or ".ashx" in lower_value
            or ".json" in lower_value
        )

        if not path_like:
            continue

        if any(
            token in lower_value
            for token in (
                "onderwijsaanbod",
                "lijst",
                "school",
                "scholen",
                "opleiding",
                "opleidingen",
                "instelling",
                "vestiging",
                "locatie",
                "search",
                "zoek",
                ".aspx",
                ".asmx",
                ".ashx",
                ".json",
            )
        ):
            endpoint_candidates.append(
                {
                    "raw": value,
                    "resolved": (
                        urljoin(
                            BASE_URL,
                            value,
                        )
                    ),
                }
            )

    # Stable dedupe.
    deduped_endpoints = []
    seen_endpoints = set()

    for item in endpoint_candidates:
        key = (
            item["raw"],
            item["resolved"],
        )

        if key in seen_endpoints:
            continue

        seen_endpoints.add(key)
        deduped_endpoints.append(
            item
        )

    endpoint_candidates = (
        deduped_endpoints
    )

    # ========================================================
    # REQUEST CONTEXTS
    # ========================================================

    contexts = []

    request_patterns = (
        r"\$\.ajax",
        r"\$\.getJSON",
        r"\$\.get\s*\(",
        r"\$\.post\s*\(",
        r"\bfetch\s*\(",
        r"XMLHttpRequest",
        r"\.aspx",
        r"\.asmx",
        r"\.ashx",
        r"ToggleNiveau",
        r"ToggleIHS",
        r"chk_niveau_",
        r"chk_ihs_",
        r"niveau",
        r"opleiding",
    )

    for pattern in request_patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            start = max(
                0,
                match.start() - 1000,
            )

            end = min(
                len(text),
                match.end() + 3000,
            )

            contexts.append(
                {
                    "signal": (
                        match.group(0)
                    ),
                    "context": compact(
                        text[
                            start:end
                        ]
                    )[:5000],
                }
            )

            if (
                len(contexts)
                >= MAX_CONTEXTS
            ):
                break

        if (
            len(contexts)
            >= MAX_CONTEXTS
        ):
            break

    # ========================================================
    # PARAMETER / KEY CANDIDATES
    # ========================================================

    parameter_candidates = []

    # JS object keys near requests and relevant filter names.
    candidate_tokens = re.findall(
        r"""
        (?:
            ["']
            ([A-Za-z0-9_\-\[\]$]{2,100})
            ["']
            \s*:
        )
        |
        (?:
            \b
            ([A-Za-z_][A-Za-z0-9_]{1,100})
            \s*:
        )
        """,
        text,
        flags=re.X,
    )

    flat_tokens = []

    for left, right in candidate_tokens:
        value = left or right

        if not value:
            continue

        lower_value = value.lower()

        if any(
            token in lower_value
            for token in (
                "niveau",
                "ihs",
                "opleiding",
                "school",
                "instelling",
                "vestiging",
                "structuur",
                "hoofdzetel",
                "filter",
                "page",
                "pagina",
                "zoek",
                "search",
            )
        ):
            flat_tokens.append(
                value
            )

    parameter_candidates = (
        unique(flat_tokens)
    )

    # ========================================================
    # ID / FILTER LITERALS
    # ========================================================

    filter_literals = {
        "niveauIds": sorted(
            set(
                re.findall(
                    r"chk_niveau_([0-9]+)",
                    text,
                    flags=re.I,
                )
            ),
            key=lambda value: int(
                value
            ),
        ),

        "ihsIds": sorted(
            set(
                re.findall(
                    r"chk_ihs_([0-9]+)",
                    text,
                    flags=re.I,
                )
            ),
            key=lambda value: int(
                value
            ),
        ),

        "explicitHigherEducationNumbers": sorted(
            set(
                value
                for value in re.findall(
                    r"\b(?:3|411|511)\b",
                    text,
                )
            ),
            key=lambda value: int(
                value
            ),
        ),
    }

    # ========================================================
    # STATUS DECISION
    # ========================================================

    strong_request_signal = (
        signals["ajax"]
        or signals["jquery_get"]
        or signals["jquery_getjson"]
        or signals["jquery_post"]
        or signals["fetch"]
        or signals["xmlhttprequest"]
    )

    if (
        strong_request_signal
        and endpoint_candidates
    ):
        status = (
            "BELGIUM_FLANDERS_LIJSTMANAGER_ENDPOINT_CONTRACT_FOUND"
        )

    elif strong_request_signal:
        status = (
            "BELGIUM_FLANDERS_LIJSTMANAGER_DYNAMIC_CONTRACT_NEEDS_REVIEW"
        )

    elif (
        signals["ToggleNiveau"]
        or signals["ToggleIHS"]
    ):
        status = (
            "BELGIUM_FLANDERS_LIJSTMANAGER_FILTER_CONTRACT_FOUND"
        )

    else:
        status = (
            "BELGIUM_FLANDERS_ALTERNATE_FAST_TRACK_BLOCKED"
        )

    report = {
        "version": "V5.213",

        "country": "Belgium",
        "countryCode": "BE",

        "community": "Flanders",

        "source": (
            "Vlaamse overheid — Onderwijsaanbod"
        ),

        "url": URL,

        "http": {
            "status": (
                http_status
            ),
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "error": error,
        },

        "signals": signals,

        "functionContexts": (
            function_contexts
        ),

        "endpointCandidates": (
            endpoint_candidates
        ),

        "parameterCandidates": (
            parameter_candidates
        ),

        "filterLiterals": (
            filter_literals
        ),

        "requestContexts": (
            contexts
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "jsDownloads": 1,
            "redirects": 0,
            "endpointFollowups": 0,
            "apiRequests": 0,
            "formSubmissions": 0,
            "pagination": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "fwbBranchTouched": False,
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
    # TERMINAL SUMMARY
    # ========================================================

    print()
    print("REQUEST SIGNALS")
    print("-" * 78)

    for key, value in (
        signals.items()
    ):
        print(
            f"{key}: {value}"
        )

    print()
    print("FUNCTION CONTEXTS")
    print("-" * 78)

    if function_contexts:
        for function_name, values in (
            function_contexts.items()
        ):
            print(
                f"{function_name}: "
                f"{len(values)} context(s)"
            )

            for index, value in enumerate(
                values[:3],
                1,
            ):
                print(
                    f"  [{index}] "
                    f"{value[:3500]}"
                )
    else:
        print("(none)")

    print()
    print("ENDPOINT CANDIDATES")
    print("-" * 78)
    print(
        f"Count: "
        f"{len(endpoint_candidates)}"
    )

    if endpoint_candidates:
        for index, item in enumerate(
            endpoint_candidates[:50],
            1,
        ):
            print(
                f"[{index}] "
                f"raw={item['raw']!r}"
            )

            print(
                "    resolved="
                f"{item['resolved']}"
            )
    else:
        print("(none)")

    print()
    print("PARAMETER CANDIDATES")
    print("-" * 78)

    if parameter_candidates:
        for value in (
            parameter_candidates
        ):
            print(value)
    else:
        print("(none)")

    print()
    print("FILTER LITERALS")
    print("-" * 78)

    print(
        "niveauIds: "
        + json.dumps(
            filter_literals[
                "niveauIds"
            ],
            ensure_ascii=False,
        )
    )

    print(
        "ihsIds: "
        + json.dumps(
            filter_literals[
                "ihsIds"
            ],
            ensure_ascii=False,
        )
    )

    print(
        "explicitHigherEducationNumbers: "
        + json.dumps(
            filter_literals[
                "explicitHigherEducationNumbers"
            ],
            ensure_ascii=False,
        )
    )

    print()
    print("REQUEST CONTEXTS")
    print("-" * 78)
    print(
        f"Count: {len(contexts)}"
    )

    for index, item in enumerate(
        contexts[:25],
        1,
    ):
        print(
            f"[{index}] "
            f"signal={item['signal']!r}"
        )

        print(
            "    "
            + item["context"][:3500]
        )

    print()
    print(
        f"Status: {status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO endpoint called.")
    print("NO API request performed.")
    print("NO form submitted.")
    print("NO programmes collected.")
    print("NO FWB dataset touched.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
