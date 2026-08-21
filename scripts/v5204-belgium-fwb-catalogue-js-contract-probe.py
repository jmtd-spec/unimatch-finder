#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.204 — BELGIUM FWB CATALOGUE JS CONTRACT PROBE
#
# PRECONDITION:
# V5.203 discovered:
# - TYPO3 Solr catalogue
# - tx_solr[q]
# - data-suggest="/catalogue?type=7384"
# - catalogue results rendered server-side
#
# APPROVED TARGET:
# EXACTLY ONE catalogue-specific merged JS:
#
# https://mesetudes.be/typo3temp/assets/compressed/
# merged-b8d49e8cb434dca074a79634a8f6e187-
# 372e69b3007fa17e835898b8d53b9e3e.js?1700226854
#
# PURPOSE:
# Resolve explicit request/search/pagination contracts only.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACTLY ONE JS download
# - ZERO redirects
# - ZERO endpoint follow-ups
# - ZERO catalogue requests
# - ZERO Solr query submissions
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
    "https://mesetudes.be/"
    "typo3temp/assets/compressed/"
    "merged-b8d49e8cb434dca074a79634a8f6e187-"
    "372e69b3007fa17e835898b8d53b9e3e.js"
    "?1700226854"
)

BASE_URL = "https://mesetudes.be/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5204-belgium-fwb-catalogue-js-contract-probe.json"
)

MAX_BYTES = 10_000_000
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
        if value is None:
            continue

        value = value.strip()

        if not value:
            continue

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
        "V5.204 — BELGIUM FWB "
        "CATALOGUE JS CONTRACT PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  JS downloads:           1")
    print("  redirects:              0")
    print("  endpoint follow-ups:    0")
    print("  catalogue requests:     0")
    print("  Solr submissions:       0")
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
        method="GET",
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
    # Exact known signals from V5.203.
    # --------------------------------------------------------

    signals = {
        "type_7384": (
            "7384" in text
        ),

        "tx_solr": (
            "tx_solr" in lower
        ),

        "data_suggest": (
            "data-suggest" in lower
        ),

        "suggest": (
            "suggest" in lower
        ),

        "ajax": (
            "$.ajax" in lower
            or ".ajax(" in lower
        ),

        "jquery_get": (
            "$.get" in lower
        ),

        "jquery_getjson": (
            "$.getjson" in lower
        ),

        "fetch": bool(
            re.search(
                r"\bfetch\s*\(",
                text,
                flags=re.I,
            )
        ),

        "catalogue": (
            "catalogue" in lower
        ),

        "pagination": (
            "pagination" in lower
            or "page=" in lower
        ),
    }

    # --------------------------------------------------------
    # Extract URL/path-like strings.
    # --------------------------------------------------------

    quoted = re.findall(
        r'''["']([^"'<>]{2,1500})["']''',
        text,
    )

    candidates = []

    for value in quoted:
        value = value.strip()
        value_lower = value.lower()

        interesting = (
            "7384" in value_lower
            or "tx_solr" in value_lower
            or "suggest" in value_lower
            or "catalogue" in value_lower
            or "recherche" in value_lower
            or "ajax" in value_lower
        )

        if not interesting:
            continue

        if (
            value.startswith("/")
            or value.startswith("http://")
            or value.startswith("https://")
            or "type=" in value_lower
        ):
            candidates.append(
                {
                    "raw": value,
                    "resolved": (
                        urljoin(
                            BASE_URL,
                            value,
                        )
                        if (
                            value.startswith("/")
                            or value.startswith("http")
                        )
                        else None
                    ),
                }
            )

    seen = set()
    deduped = []

    for item in candidates:
        key = (
            item["raw"],
            item["resolved"],
        )

        if key not in seen:
            seen.add(key)
            deduped.append(item)

    candidates = deduped

    # --------------------------------------------------------
    # Extract request-like snippets.
    # --------------------------------------------------------

    contexts = []

    patterns = (
        r"7384",
        r"data-suggest",
        r"tx_solr",
        r"suggest",
        r"\$\.ajax",
        r"\$\.getJSON",
        r"\$\.get",
        r"pagination",
        r"page",
    )

    for pattern in patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            start = max(
                0,
                match.start() - 900,
            )

            end = min(
                len(text),
                match.end() + 2200,
            )

            contexts.append(
                {
                    "signal": (
                        match.group(0)
                    ),
                    "context": compact(
                        text[start:end]
                    )[:4000],
                }
            )

            if len(contexts) >= MAX_CONTEXTS:
                break

        if len(contexts) >= MAX_CONTEXTS:
            break

    # --------------------------------------------------------
    # Search explicit parameter names.
    # --------------------------------------------------------

    parameter_names = sorted(
        set(
            re.findall(
                r"""["'](
                    tx_solr
                    |tx_solr\[[^"']+\]
                    |type
                    |page
                    |q
                    |query
                    |term
                    |filter
                )["']""",
                text,
                flags=re.I | re.X,
            )
        )
    )

    # --------------------------------------------------------
    # Search direct references to type=NNNN.
    # --------------------------------------------------------

    type_values = sorted(
        set(
            re.findall(
                r"type\s*=\s*([0-9]{1,8})",
                text,
                flags=re.I,
            )
        )
    )

    # --------------------------------------------------------
    # Decision.
    # --------------------------------------------------------

    contract_signal = (
        signals["type_7384"]
        or signals["data_suggest"]
        or any(
            "7384" in item["raw"]
            for item in candidates
        )
    )

    if contract_signal:
        status = (
            "BELGIUM_FWB_SOLR_CONTRACT_FOUND"
        )

    elif (
        signals["tx_solr"]
        or signals["suggest"]
    ):
        status = (
            "BELGIUM_FWB_SOLR_CONTRACT_NEEDS_REVIEW"
        )

    else:
        status = (
            "BELGIUM_FWB_CATALOGUE_JS_NO_USEFUL_CONTRACT"
        )

    report = {
        "version": "V5.204",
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
            "contentType": content_type,
        },

        "signals": signals,

        "requestCandidates": candidates,

        "parameterNames": parameter_names,

        "typeValues": type_values,

        "contexts": contexts,

        "status": status,

        "constraints": {
            "httpGets": 1,
            "jsDownloads": 1,
            "redirects": 0,
            "endpointFollowups": 0,
            "catalogueRequests": 0,
            "solrSubmissions": 0,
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
    print("SOLR / REQUEST SIGNALS")
    print("-" * 78)

    for key, value in signals.items():
        print(
            f"{key}: {value}"
        )

    print()
    print("REQUEST CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(candidates)}"
    )

    if candidates:
        for index, item in enumerate(
            candidates[:50],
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
    print("PARAMETER NAMES")
    print("-" * 78)

    if parameter_names:
        for value in parameter_names:
            print(value)
    else:
        print("(none)")

    print()
    print("TYPE VALUES")
    print("-" * 78)

    if type_values:
        for value in type_values:
            print(value)
    else:
        print("(none)")

    print()
    print("REQUEST CONTEXTS")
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
            + item["context"][:2500]
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO endpoint called.")
    print("NO catalogue query submitted.")
    print("NO pagination performed.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
