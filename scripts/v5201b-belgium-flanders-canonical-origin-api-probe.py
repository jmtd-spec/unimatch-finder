#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

# ============================================================
# V5.201B — BELGIUM FLANDERS CANONICAL-ORIGIN API PROBE
#
# REASON:
# V5.201 used:
# https://www.hogeronderwijsregister.be/api/education
#
# It returned the 2529-byte SPA HTML shell.
#
# The official/current register is exposed on the canonical
# origin without www:
# https://hogeronderwijsregister.be/
#
# The application bundle explicitly calls relative:
# /api/education
#
# PURPOSE:
# Test the SAME endpoint contract against the canonical origin.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - canonical non-www origin ONLY
# - page=0 ONLY
# - size=1 ONLY
# - ZERO redirects
# - ZERO pagination
# - ZERO follow-ups
# - ZERO detail requests
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

BASE_URL = (
    "https://hogeronderwijsregister.be/"
    "api/education"
)

PARAMS = {
    "page": "0",
    "size": "1",
}

URL = (
    BASE_URL
    + "?"
    + urllib.parse.urlencode(PARAMS)
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5201b-belgium-flanders-canonical-origin-api-probe.json"
)

MAX_BYTES = 2_000_000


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


def main():
    print(
        "V5.201B — BELGIUM FLANDERS "
        "CANONICAL-ORIGIN API PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  origin:                 non-www ONLY")
    print("  page:                   0 ONLY")
    print("  size:                   1 ONLY")
    print("  redirects:              0")
    print("  pagination:             0")
    print("  follow-up requests:     0")
    print("  detail requests:        0")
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
            "Accept": "application/json,*/*",
            "Referer": (
                "https://hogeronderwijsregister.be/"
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
            "FAIL: response exceeded hard safety limit."
        )
        return 1

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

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

    # --------------------------------------------------------
    # Detect obvious SPA fallback.
    # --------------------------------------------------------

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    lower = text.lower()

    spa_html = (
        not json_valid
        and (
            "<html" in lower
            or "<!doctype html" in lower
        )
    )

    # --------------------------------------------------------
    # Structured response inspection.
    # --------------------------------------------------------

    record_path = None
    records = []
    pagination = {}

    if isinstance(payload, list):
        record_path = "$"
        records = payload

    elif isinstance(payload, dict):
        for key in (
            "content",
            "items",
            "results",
            "data",
            "records",
        ):
            value = payload.get(key)

            if isinstance(value, list):
                record_path = f"$.{key}"
                records = value
                break

        for key in (
            "totalElements",
            "totalPages",
            "number",
            "size",
            "numberOfElements",
            "first",
            "last",
            "total",
            "count",
        ):
            if key in payload:
                pagination[key] = (
                    payload[key]
                )

    sample = (
        records[0]
        if records
        else None
    )

    sample_fields = {}

    if isinstance(sample, dict):
        for key, value in sorted(
            sample.items()
        ):
            sample_fields[key] = (
                type(value).__name__
            )

    if (
        http_status == 200
        and json_valid
        and records
    ):
        status = (
            "BELGIUM_FLANDERS_CANONICAL_API_PROBE_PASS"
        )

    elif (
        http_status in {
            301,
            302,
            307,
            308,
        }
    ):
        status = (
            "BELGIUM_FLANDERS_CANONICAL_API_REDIRECT_BLOCKED"
        )

    elif spa_html:
        status = (
            "BELGIUM_FLANDERS_API_SPA_FALLBACK_CONFIRMED"
        )

    else:
        status = (
            "BELGIUM_FLANDERS_CANONICAL_API_PROBE_FAILED"
        )

    report = {
        "version": "V5.201B",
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
            "contentType": content_type,
            "location": location,
            "jsonValid": json_valid,
            "spaHtmlFallback": spa_html,
            "error": error,
        },

        "structure": {
            "topType": (
                type(payload).__name__
                if json_valid
                else None
            ),
            "recordPath": record_path,
            "recordCount": len(records),
            "pagination": pagination,
            "sampleFields": (
                sample_fields
            ),
        },

        "sampleRecord": sample,

        "status": status,

        "constraints": {
            "httpGets": 1,
            "canonicalOriginOnly": True,
            "page": 0,
            "size": 1,
            "redirectsFollowed": 0,
            "pagination": 0,
            "followups": 0,
            "detailRequests": 0,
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
    print(
        "Top type: "
        f"{report['structure']['topType']}"
    )
    print(
        f"Record path: {record_path}"
    )
    print(
        f"Returned records: {len(records)}"
    )

    print()
    print("PAGINATION")
    print("-" * 78)

    if pagination:
        for key, value in (
            pagination.items()
        ):
            print(
                f"{key}: {value}"
            )
    else:
        print("(none)")

    print()
    print("SAMPLE FIELDS")
    print("-" * 78)

    if sample_fields:
        for key, value in (
            sample_fields.items()
        ):
            print(
                f"{key}: {value}"
            )
    else:
        print("(none)")

    print()
    print("SAMPLE RECORD")
    print("-" * 78)

    if sample is not None:
        print(
            json.dumps(
                sample,
                ensure_ascii=False,
                separators=(",", ":"),
            )[:12000]
        )
    else:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO redirect followed.")
    print("NO pagination performed.")
    print("NO detail request performed.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
