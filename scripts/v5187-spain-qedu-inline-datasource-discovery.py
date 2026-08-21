#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.187 — SPAIN QEDU INLINE DATA-SOURCE DISCOVERY
#
# VALIDATED BY V5.186:
# QEDU export buttons generate CSV/XLSX client-side from
# json_filtrado.
#
# PURPOSE:
# Identify the official upstream JSON/data source used by QEDU.
#
# HARD GATES:
# - EXACTLY ONE HTTP request max
# - SAME QEDU HTML PAGE ONLY
# - ZERO redirects
# - ZERO JS downloads
# - ZERO API/data endpoint requests
# - ZERO CSV/XLSX exports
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
    "v5187-spain-qedu-inline-datasource-discovery.json"
)

MAX_BYTES = 5_000_000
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

        if value and value not in seen:
            seen.add(value)
            result.append(value)

    return result


def compact(value):
    return " ".join(value.split())


def main():
    print(
        "V5.187 — SPAIN QEDU INLINE DATA-SOURCE DISCOVERY"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP requests max:       1")
    print("  redirects:               0")
    print("  JS downloads:            0")
    print("  API/data requests:       0")
    print("  CSV/XLSX exports:        0")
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
            raw = response.read(MAX_BYTES + 1)

    except urllib.error.HTTPError as exc:
        http_status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )

        try:
            raw = exc.read(MAX_BYTES + 1)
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
    # Search exact dynamic-data signals.
    # --------------------------------------------------------

    patterns = {
        "jquery_ajax": r"\$\s*\.\s*ajax",
        "jquery_getjson": r"\$\s*\.\s*getJSON",
        "jquery_get": r"\$\s*\.\s*get\s*\(",
        "json_filtrado": r"\bjson_filtrado\b",
        "json_variables": r"\bjson_[A-Za-z0-9_]+\b",
        "url_property": r"\burl\s*:",
        "data_property": r"\bdata\s*:",
        "datatype_property": r"\bdataType\s*:",
        "success_property": r"\bsuccess\s*:",
    }

    contexts = []

    for label, pattern in patterns.items():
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
                match.end() + 1800,
            )

            contexts.append(
                {
                    "signal": label,
                    "matched": match.group(0),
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
    # Extract quoted URL/path candidates from inline HTML/JS.
    # NO candidate is requested.
    # --------------------------------------------------------

    quoted_strings = re.findall(
        r"""["']([^"'<>]{2,1000})["']""",
        text,
    )

    endpoint_candidates = []

    endpoint_tokens = (
        ".json",
        "/api/",
        "/rest/",
        "ajax",
        "qedu",
        "titul",
        "estudio",
        "universidad",
    )

    ignore_suffixes = (
        ".js",
        ".css",
        ".svg",
        ".png",
        ".jpg",
        ".jpeg",
        ".gif",
        ".woff",
        ".woff2",
        ".ttf",
    )

    for candidate in quoted_strings:
        value = candidate.strip()
        lower = value.lower()

        if not any(
            token in lower
            for token in endpoint_tokens
        ):
            continue

        if lower.endswith(ignore_suffixes):
            continue

        # Keep only plausible URL/path-like values.
        if (
            value.startswith("/")
            or value.startswith("http://")
            or value.startswith("https://")
            or ".json" in lower
        ):
            endpoint_candidates.append(
                urljoin(URL, value)
            )

    endpoint_candidates = unique(
        endpoint_candidates
    )

    # --------------------------------------------------------
    # Specifically inspect AJAX blocks.
    # --------------------------------------------------------

    ajax_blocks = []

    for match in re.finditer(
        r"\$\s*\.\s*ajax\s*\(",
        text,
        flags=re.I,
    ):
        start = max(
            0,
            match.start() - 300,
        )

        end = min(
            len(text),
            match.end() + 3500,
        )

        block = compact(
            text[start:end]
        )

        ajax_blocks.append(
            block[:5000]
        )

    ajax_blocks = unique(
        ajax_blocks
    )

    # --------------------------------------------------------
    # Search assignments to JSON-like variables.
    # --------------------------------------------------------

    assignments = []

    assignment_patterns = (
        r"\b(json_[A-Za-z0-9_]+)\s*=\s*([^;]{1,1500});",
        r"\b(json[A-Za-z0-9_]+)\s*=\s*([^;]{1,1500});",
    )

    for pattern in assignment_patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I | re.S,
        ):
            assignments.append(
                {
                    "variable": match.group(1),
                    "value": compact(
                        match.group(2)
                    )[:1500],
                }
            )

    # --------------------------------------------------------
    # Decision
    # --------------------------------------------------------

    if endpoint_candidates:
        status = (
            "SPAIN_QEDU_DATASOURCE_CANDIDATE_FOUND"
        )

    elif ajax_blocks:
        status = (
            "SPAIN_QEDU_AJAX_SOURCE_NEEDS_REVIEW"
        )

    else:
        status = (
            "SPAIN_QEDU_DATASOURCE_NOT_YET_IDENTIFIED"
        )

    report = {
        "version": "V5.187",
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

        "endpointCandidates": (
            endpoint_candidates
        ),

        "ajaxBlocks": ajax_blocks,

        "jsonAssignments": assignments,

        "contexts": contexts,

        "status": status,

        "constraints": {
            "httpRequests": 1,
            "redirects": 0,
            "jsDownloads": 0,
            "apiDataRequests": 0,
            "exports": 0,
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
    print("ENDPOINT CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(endpoint_candidates)}"
    )

    if endpoint_candidates:
        for value in endpoint_candidates:
            print(value)
    else:
        print("(none)")

    print()
    print("AJAX BLOCKS")
    print("-" * 78)
    print(f"Count: {len(ajax_blocks)}")

    if ajax_blocks:
        for index, block in enumerate(
            ajax_blocks[:10],
            1,
        ):
            print(f"[{index}] {block}")
    else:
        print("(none)")

    print()
    print("JSON ASSIGNMENTS")
    print("-" * 78)
    print(f"Count: {len(assignments)}")

    if assignments:
        for index, item in enumerate(
            assignments[:30],
            1,
        ):
            print(
                f"[{index}] "
                f"{item['variable']} = "
                f"{item['value']}"
            )
    else:
        print("(none)")

    print()
    print("KEY CONTEXTS")
    print("-" * 78)
    print(f"Count: {len(contexts)}")

    for index, item in enumerate(
        contexts[:20],
        1,
    ):
        print(
            f"[{index}] "
            f"signal={item['signal']} | "
            f"matched={item['matched']!r}"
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
    print("NO JS downloaded.")
    print("NO export generated.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
