#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.188 — SPAIN QEDU urlQedu RESOLUTION
#
# PURPOSE:
# Resolve the exact explicit value assigned to `urlQedu`
# in the official QEDU HTML/inline JS.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - SAME OFFICIAL QEDU PAGE ONLY
# - ZERO redirects
# - ZERO AJAX POST
# - ZERO endpoint follow-up
# - ZERO JS download
# - ZERO collection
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
    "v5188-spain-qedu-urlqedu-resolution.json"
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


def compact(value):
    return " ".join(value.split())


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


def main():
    print(
        "V5.188 — SPAIN QEDU urlQedu RESOLUTION"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP GETs max:           1")
    print("  redirects:               0")
    print("  AJAX POSTs:              0")
    print("  endpoint follow-ups:     0")
    print("  JS downloads:            0")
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
    # Exact urlQedu occurrences
    # --------------------------------------------------------

    occurrences = []

    for match in re.finditer(
        r"\burlQedu\b",
        text,
        flags=re.I,
    ):
        start = max(
            0,
            match.start() - 1200,
        )

        end = min(
            len(text),
            match.end() + 1800,
        )

        occurrences.append(
            {
                "position": match.start(),
                "context": compact(
                    text[start:end]
                )[:5000],
            }
        )

    # --------------------------------------------------------
    # Try explicit assignment syntaxes only.
    # No inferred endpoint.
    # --------------------------------------------------------

    assignment_patterns = [
        (
            "var_assignment",
            r"""
            \bvar\s+urlQedu\s*=\s*
            ["']([^"']+)["']
            """,
        ),
        (
            "let_assignment",
            r"""
            \blet\s+urlQedu\s*=\s*
            ["']([^"']+)["']
            """,
        ),
        (
            "const_assignment",
            r"""
            \bconst\s+urlQedu\s*=\s*
            ["']([^"']+)["']
            """,
        ),
        (
            "plain_assignment",
            r"""
            \burlQedu\s*=\s*
            ["']([^"']+)["']
            """,
        ),
    ]

    assignments = []

    for label, pattern in assignment_patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I | re.X,
        ):
            raw_value = match.group(1)

            assignments.append(
                {
                    "syntax": label,
                    "raw_value": raw_value,
                    "resolved_url": urljoin(
                        URL,
                        raw_value,
                    ),
                }
            )

    # --------------------------------------------------------
    # Also detect construction expressions like:
    # urlQedu = magnoliaInstance + "/..."
    # Keep expression verbatim; do NOT infer unless literal tail
    # is explicit.
    # --------------------------------------------------------

    expression_assignments = []

    for match in re.finditer(
        r"""
        \burlQedu\s*=\s*
        ([^;]{1,1000})
        ;
        """,
        text,
        flags=re.I | re.X | re.S,
    ):
        expression_assignments.append(
            compact(match.group(1))[:1000]
        )

    expression_assignments = unique(
        expression_assignments
    )

    # --------------------------------------------------------
    # Candidate /home/qedu paths appearing explicitly
    # --------------------------------------------------------

    qedu_paths = []

    for match in re.findall(
        r"""
        ["']
        (
            /[^"']*
            qedu
            [^"']*
        )
        ["']
        """,
        text,
        flags=re.I | re.X,
    ):
        if "/home/qedu/" in match.lower():
            qedu_paths.append(
                {
                    "raw": match,
                    "resolved": urljoin(
                        URL,
                        match,
                    ),
                }
            )

    # Deduplicate
    seen_paths = set()
    unique_paths = []

    for item in qedu_paths:
        key = (
            item["raw"],
            item["resolved"],
        )

        if key not in seen_paths:
            seen_paths.add(key)
            unique_paths.append(item)

    qedu_paths = unique_paths

    # --------------------------------------------------------
    # Decision
    # --------------------------------------------------------

    if assignments:
        status = (
            "SPAIN_QEDU_URL_EXPLICITLY_RESOLVED"
        )

    elif expression_assignments:
        status = (
            "SPAIN_QEDU_URL_EXPRESSION_FOUND"
        )

    else:
        status = (
            "SPAIN_QEDU_URL_NOT_RESOLVED"
        )

    report = {
        "version": "V5.188",
        "country": "Spain",
        "countryCode": "ES",
        "source": "QEDU",

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
        },

        "urlQeduOccurrences": (
            occurrences
        ),

        "explicitAssignments": (
            assignments
        ),

        "expressionAssignments": (
            expression_assignments
        ),

        "explicitHomeQeduPaths": (
            qedu_paths
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "ajaxPosts": 0,
            "endpointFollowups": 0,
            "jsDownloads": 0,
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
    print("EXPLICIT urlQedu ASSIGNMENTS")
    print("-" * 78)
    print(f"Count: {len(assignments)}")

    if assignments:
        for item in assignments:
            print(
                f"syntax={item['syntax']} | "
                f"raw={item['raw_value']!r}"
            )
            print(
                f"resolved={item['resolved_url']}"
            )
    else:
        print("(none)")

    print()
    print("urlQedu EXPRESSIONS")
    print("-" * 78)
    print(
        f"Count: {len(expression_assignments)}"
    )

    if expression_assignments:
        for item in expression_assignments:
            print(item)
    else:
        print("(none)")

    print()
    print("EXPLICIT /home/qedu PATHS")
    print("-" * 78)
    print(f"Count: {len(qedu_paths)}")

    if qedu_paths:
        for item in qedu_paths:
            print(
                f"raw={item['raw']!r}"
            )
            print(
                f"resolved={item['resolved']}"
            )
    else:
        print("(none)")

    print()
    print("urlQedu CONTEXTS")
    print("-" * 78)
    print(
        f"Occurrences: {len(occurrences)}"
    )

    for index, item in enumerate(
        occurrences[:10],
        1,
    ):
        print(
            f"[{index}] position={item['position']}"
        )
        print(
            "    "
            + item["context"][:3000]
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO AJAX POST performed.")
    print("NO endpoint followed.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
