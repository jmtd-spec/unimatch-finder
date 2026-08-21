#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.221 — FRANCE ONISEP API ROOT / CATALOG CONTRACT PROBE
#
# OFFICIAL API BASE:
# https://api.opendata.onisep.fr/api/1.0/
#
# PURPOSE:
# Discover the API contract/catalog route WITHOUT inventing
# a dataset slug or performing programme collection.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - API ROOT ONLY
# - ZERO redirects
# - ZERO follow-ups
# - ZERO pagination
# - ZERO distribution downloads
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = "https://api.opendata.onisep.fr/api/1.0/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5221-france-onisep-api-root-probe.json"
)

MAX_BYTES = 3_000_000
MAX_SAMPLE = 12000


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

        value = str(value).strip()

        if not value:
            continue

        if value in seen:
            continue

        seen.add(value)
        result.append(value)

    return result


def main():
    print(
        "V5.221 — FRANCE ONISEP "
        "API ROOT / CATALOG CONTRACT PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  target:                 API ROOT ONLY")
    print("  redirects:              0")
    print("  follow-ups:             0")
    print("  pagination:             0")
    print("  downloads:              0")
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
                "application/json,"
                "text/plain,text/html,*/*"
            ),
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    http_status = None
    content_type = None
    location = None
    raw = b""
    error = None

    try:
        with opener.open(
            request,
            timeout=45,
        ) as response:
            http_status = response.status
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
        http_status = exc.code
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

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    # ========================================================
    # JSON
    # ========================================================

    payload = None
    json_valid = False

    if raw:
        try:
            payload = json.loads(
                raw.decode(
                    "utf-8",
                    errors="strict",
                )
            )
            json_valid = True

        except Exception:
            pass

    print(f"JSON valid: {json_valid}")

    top_type = (
        type(payload).__name__
        if json_valid
        else None
    )

    top_keys = (
        sorted(
            str(key)
            for key in payload.keys()
        )
        if isinstance(payload, dict)
        else []
    )

    # ========================================================
    # URL / ROUTE DISCOVERY
    # ========================================================

    route_candidates = []

    # Absolute URLs.
    for value in re.findall(
        r'https?://'
        r'[A-Za-z0-9._~:/?#\[\]@!$&\'()*+,;=%-]+',
        text,
        flags=re.I,
    ):
        route_candidates.append(
            value.rstrip(
                "\"'),;}]>"
            )
        )

    # Relative API-like paths.
    for value in re.findall(
        r'''["'](
            /[^"'<> ]{1,500}
        )["']''',
        text,
        flags=re.X,
    ):
        lower = value.lower()

        if any(
            token in lower
            for token in (
                "dataset",
                "datasets",
                "search",
                "api",
                "export",
                "record",
                "table",
                "ideo",
                "formation",
            )
        ):
            route_candidates.append(
                urljoin(
                    URL,
                    value,
                )
            )

    route_candidates = unique(
        route_candidates
    )

    # ========================================================
    # DATASET / CONTRACT SIGNALS
    # ========================================================

    lower_text = text.lower()

    signals = {
        "dataset": (
            "dataset" in lower_text
        ),
        "datasets": (
            "datasets" in lower_text
        ),
        "search": (
            "search" in lower_text
            or "recherche" in lower_text
        ),
        "formation": (
            "formation" in lower_text
        ),
        "ideo": (
            "idéo" in lower_text
            or "ideo" in lower_text
        ),
        "enseignement_superieur": (
            "enseignement supérieur"
            in lower_text
            or "enseignement superieur"
            in lower_text
        ),
        "swagger": (
            "swagger" in lower_text
            or "openapi" in lower_text
        ),
    }

    # ========================================================
    # SAMPLE
    # ========================================================

    if json_valid:
        sample = payload
    else:
        sample = text[:MAX_SAMPLE]

    # ========================================================
    # STATUS
    # ========================================================

    if (
        http_status == 200
        and json_valid
        and (
            route_candidates
            or top_keys
        )
    ):
        status = (
            "FRANCE_ONISEP_API_CONTRACT_FOUND"
        )

    elif (
        http_status == 200
        and (
            route_candidates
            or any(
                signals.values()
            )
        )
    ):
        status = (
            "FRANCE_ONISEP_API_CONTRACT_NEEDS_REVIEW"
        )

    else:
        status = (
            "FRANCE_ONISEP_API_ROOT_PROBE_FAILED"
        )

    report = {
        "version": "V5.221",
        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "system": "ONISEP Open Data API",
        },

        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
            "error": error,
        },

        "json": {
            "valid": json_valid,
            "topType": top_type,
            "topKeys": top_keys,
        },

        "signals": signals,

        "routeCandidates": (
            route_candidates
        ),

        "sample": sample,

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "followups": 0,
            "pagination": 0,
            "downloads": 0,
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
    print("STRUCTURE")
    print("-" * 78)
    print(f"Top type: {top_type}")
    print(
        "Top keys: "
        + (
            ", ".join(top_keys)
            if top_keys
            else "(none)"
        )
    )

    print()
    print("CONTRACT SIGNALS")
    print("-" * 78)

    for key, value in (
        signals.items()
    ):
        print(
            f"{key}: {value}"
        )

    print()
    print("ROUTE CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(route_candidates)}"
    )

    if route_candidates:
        for value in (
            route_candidates[:50]
        ):
            print(value)
    else:
        print("(none)")

    print()
    print("TINY SAMPLE")
    print("-" * 78)

    if json_valid:
        print(
            json.dumps(
                sample,
                ensure_ascii=False,
                separators=(",", ":"),
            )[:MAX_SAMPLE]
        )
    else:
        print(
            str(sample)[:MAX_SAMPLE]
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO dataset endpoint followed.")
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
