#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path


# ============================================================
# V5.217 — BELGIUM FLANDERS INLINE/RUNTIME ORIGIN PROBE
#
# PRECONDITIONS:
#
# V5.199 explicitly discovered:
# https://www.hogeronderwijsregister.be/
# inline.2d995ea6719b09390813.bundle.js
#
# V5.200 proved the application contains the complete
# programme API contract:
#   GET /api/education
#   GET /api/education/{id}
#   GET /api/education/{id}/history
#   GET /api/education/{id}/accreditation
#   GET /api/partnerinstitution/?ids=...
#
# V5.201 / V5.201B:
# direct frontend-origin /api/education returns SPA HTML.
#
# V5.216:
# inconclusive because no original frontend JS was persisted
# outside discovery reports.
#
# PURPOSE:
# Inspect ONE bootstrap/runtime bundle for:
# - webpack public path
# - API host / alternate hostname
# - base URL
# - proxy/gateway clues
# - runtime configuration
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACTLY ONE JS download
# - ZERO redirects
# - ZERO API requests
# - ZERO endpoint follow-ups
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
    "https://www.hogeronderwijsregister.be/"
    "inline.2d995ea6719b09390813.bundle.js"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5217-belgium-flanders-inline-runtime-origin-probe.json"
)

MAX_BYTES = 2_000_000
CONTEXT_RADIUS = 1800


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


def contexts(text, pattern, limit=20):
    output = []

    for match in re.finditer(
        pattern,
        text,
        flags=re.I,
    ):
        start = max(
            0,
            match.start() - CONTEXT_RADIUS,
        )

        end = min(
            len(text),
            match.end() + CONTEXT_RADIUS,
        )

        output.append(
            {
                "signal": match.group(0),
                "offset": match.start(),
                "context": compact(
                    text[start:end]
                )[:5000],
            }
        )

        if len(output) >= limit:
            break

    return output


def main():
    print(
        "V5.217 — BELGIUM FLANDERS "
        "INLINE/RUNTIME ORIGIN PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  JS downloads:           1")
    print("  redirects:              0")
    print("  API requests:           0")
    print("  endpoint follow-ups:    0")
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
                "https://www.hogeronderwijsregister.be/"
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

    try:
        with opener.open(
            request,
            timeout=45,
        ) as response:
            http_status = response.status

            content_type = (
                response.headers.get(
                    "Content-Type"
                )
            )

            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        http_status = exc.code

        content_type = (
            exc.headers.get(
                "Content-Type"
            )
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
            "FAIL: runtime bundle exceeded "
            "hard byte limit."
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
    # Literal absolute URLs only.
    # --------------------------------------------------------

    absolute_urls = sorted(
        set(
            value.rstrip(
                "\"'),;}]>"
            )
            for value in re.findall(
                r'https?://'
                r'[A-Za-z0-9._~:/?#\[\]@!$&\'()*+,;=%-]+',
                text,
                flags=re.I,
            )
        )
    )

    # --------------------------------------------------------
    # Hostname-like literals that may lack scheme.
    # --------------------------------------------------------

    hostname_candidates = sorted(
        set(
            value
            for value in re.findall(
                r'\b'
                r'(?:[A-Za-z0-9-]+\.)+'
                r'(?:be|eu|com|net|org)'
                r'\b',
                text,
                flags=re.I,
            )
        )
    )

    # --------------------------------------------------------
    # Runtime/config signals.
    # --------------------------------------------------------

    signal_patterns = {
        "api": r"/api/|\bapi\b",
        "base_url": (
            r"baseUrl|baseURL|apiUrl|apiURL|"
            r"backendUrl|backendURL"
        ),
        "webpack_public_path": (
            r"publicPath|__webpack_public_path__|"
            r"\.p\s*="
        ),
        "environment": r"environment",
        "proxy": r"proxy",
        "gateway": r"gateway",
        "hogeronderwijsregister": (
            r"hogeronderwijsregister"
        ),
        "http_literal": r"https?://",
    }

    signal_contexts = {}

    for name, pattern in (
        signal_patterns.items()
    ):
        found = contexts(
            text,
            pattern,
        )

        if found:
            signal_contexts[
                name
            ] = found

    # --------------------------------------------------------
    # Webpack/runtime assignments.
    # --------------------------------------------------------

    runtime_assignments = []

    assignment_patterns = (
        r'\b[a-zA-Z_$][\w$]*\.p\s*=\s*["\'][^"\']*["\']',
        r'publicPath\s*[:=]\s*["\'][^"\']*["\']',
        r'baseUrl\s*[:=]\s*["\'][^"\']*["\']',
        r'apiUrl\s*[:=]\s*["\'][^"\']*["\']',
    )

    for pattern in assignment_patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            runtime_assignments.append(
                match.group(0)
            )

    runtime_assignments = sorted(
        set(runtime_assignments)
    )

    # --------------------------------------------------------
    # Candidate backend evidence.
    # Only literal values from this source count.
    # --------------------------------------------------------

    backend_candidates = []

    for value in absolute_urls:
        low = value.lower()

        if (
            "api" in low
            or "onderwijs" in low
            or "education" in low
        ):
            backend_candidates.append(
                value
            )

    backend_candidates = sorted(
        set(backend_candidates)
    )

    if backend_candidates:
        status = (
            "BELGIUM_FLANDERS_RUNTIME_BACKEND_CANDIDATE_FOUND"
        )

    elif (
        signal_contexts.get(
            "base_url"
        )
        or signal_contexts.get(
            "proxy"
        )
        or signal_contexts.get(
            "gateway"
        )
    ):
        status = (
            "BELGIUM_FLANDERS_RUNTIME_ORIGIN_NEEDS_REVIEW"
        )

    else:
        status = (
            "BELGIUM_FLANDERS_RUNTIME_NO_BACKEND_ORIGIN"
        )

    report = {
        "version": "V5.217",

        "country": "Belgium",
        "countryCode": "BE",
        "community": "Flanders",

        "source": (
            "Hogeronderwijsregister"
        ),

        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "error": error,
        },

        "literalAbsoluteUrls": (
            absolute_urls
        ),

        "hostnameCandidates": (
            hostname_candidates
        ),

        "runtimeAssignments": (
            runtime_assignments
        ),

        "backendCandidates": (
            backend_candidates
        ),

        "signalContexts": (
            signal_contexts
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "jsDownloads": 1,
            "redirects": 0,
            "apiRequests": 0,
            "endpointFollowups": 0,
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

    print()
    print("ABSOLUTE URLS")
    print("-" * 78)

    if absolute_urls:
        for value in absolute_urls:
            print(value)
    else:
        print("(none)")

    print()
    print("HOSTNAME CANDIDATES")
    print("-" * 78)

    if hostname_candidates:
        for value in hostname_candidates:
            print(value)
    else:
        print("(none)")

    print()
    print("RUNTIME ASSIGNMENTS")
    print("-" * 78)

    if runtime_assignments:
        for value in runtime_assignments:
            print(value)
    else:
        print("(none)")

    print()
    print("BACKEND CANDIDATES")
    print("-" * 78)

    if backend_candidates:
        for value in backend_candidates:
            print(value)
    else:
        print("(none)")

    print()
    print("IMPORTANT CONTEXTS")
    print("-" * 78)

    context_count = 0

    for name in (
        "base_url",
        "webpack_public_path",
        "environment",
        "proxy",
        "gateway",
        "api",
        "hogeronderwijsregister",
    ):
        values = signal_contexts.get(
            name,
            [],
        )

        for item in values[:5]:
            context_count += 1

            print()
            print(
                f"[{context_count}] "
                f"type={name} | "
                f"offset={item['offset']}"
            )

            print(
                item["context"]
            )

    if context_count == 0:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO API endpoint called.")
    print("NO programme request performed.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO FWB dataset modified.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
