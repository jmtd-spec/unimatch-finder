#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.205 — BELGIUM FWB SOLR type=7384 PROBE
#
# EXPLICITLY DISCOVERED IN V5.203:
# data-suggest="/catalogue?type=7384"
#
# PURPOSE:
# Probe EXACTLY that official TYPO3 endpoint.
#
# IMPORTANT:
# We add NO query parameter besides the explicit type=7384.
# We do NOT invent a Solr/suggest parameter.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACT URL:
#   https://mesetudes.be/catalogue?type=7384
# - ZERO redirects
# - ZERO query terms
# - ZERO pagination
# - ZERO follow-up requests
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - full response NOT persisted
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://mesetudes.be/"
    "catalogue?type=7384"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5205-belgium-fwb-solr-type7384-probe.json"
)

MAX_BYTES = 5_000_000
MAX_SAMPLE = 5000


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
        "V5.205 — BELGIUM FWB "
        "SOLR type=7384 PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  redirects:              0")
    print("  query terms added:      0")
    print("  pagination:             0")
    print("  follow-up requests:     0")
    print("  collection:             0")
    print("  normalization:          0")
    print("  approval:               0")
    print("  full response persisted:NO")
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
            "Referer": (
                "https://mesetudes.be/catalogue"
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
            "FAIL: response exceeded "
            "hard safety limit."
        )
        return 1

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(
        f"Content-Type: {content_type}"
    )
    print(f"Location: {location!r}")

    # --------------------------------------------------------
    # JSON inspection
    # --------------------------------------------------------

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

    print(
        f"JSON valid: {json_valid}"
    )

    # --------------------------------------------------------
    # Structural classification
    # --------------------------------------------------------

    top_type = (
        type(payload).__name__
        if json_valid
        else None
    )

    record_path = None
    record_count = None
    sample = None

    if isinstance(payload, list):
        record_path = "$"
        record_count = len(payload)

        if payload:
            sample = payload[0]

    elif isinstance(payload, dict):
        arrays = [
            (key, value)
            for key, value
            in payload.items()
            if isinstance(
                value,
                list,
            )
        ]

        if len(arrays) == 1:
            key, values = (
                arrays[0]
            )

            record_path = (
                f"$.{key}"
            )
            record_count = len(
                values
            )

            if values:
                sample = values[0]

    # --------------------------------------------------------
    # HTML / text fallback signals
    # --------------------------------------------------------

    lower = text.lower()

    html_signal = (
        "<html" in lower
        or "<!doctype html" in lower
    )

    catalogue_signal = (
        "catalogue" in lower
    )

    solr_signal = (
        "tx_solr" in lower
        or "solr" in lower
    )

    suggest_signal = (
        "suggest" in lower
    )

    # --------------------------------------------------------
    # Key inventory for JSON only.
    # --------------------------------------------------------

    keys = []

    if isinstance(payload, dict):
        keys = sorted(
            str(key)
            for key in payload.keys()
        )

    elif isinstance(sample, dict):
        keys = sorted(
            str(key)
            for key in sample.keys()
        )

    # --------------------------------------------------------
    # Status
    # --------------------------------------------------------

    if (
        http_status == 200
        and json_valid
    ):
        status = (
            "BELGIUM_FWB_SOLR_"
            "STRUCTURED_ENDPOINT_FOUND"
        )

    elif (
        http_status == 200
        and html_signal
    ):
        status = (
            "BELGIUM_FWB_SOLR_"
            "TYPE7384_HTML_ONLY"
        )

    elif http_status == 200:
        status = (
            "BELGIUM_FWB_SOLR_"
            "TYPE7384_TEXT_NEEDS_REVIEW"
        )

    else:
        status = (
            "BELGIUM_FWB_SOLR_"
            "TYPE7384_PROBE_FAILED"
        )

    report = {
        "version": "V5.205",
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
            "location": location,
            "error": error,
        },

        "json": {
            "valid": json_valid,
            "topType": top_type,
            "recordPath": record_path,
            "recordCount": (
                record_count
            ),
            "keys": keys,
        },

        "fallbackSignals": {
            "html": html_signal,
            "catalogue": (
                catalogue_signal
            ),
            "solr": solr_signal,
            "suggest": suggest_signal,
        },

        "sample": (
            sample
            if json_valid
            else text[:MAX_SAMPLE]
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "queryTermsAdded": 0,
            "pagination": 0,
            "followups": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "fullResponsePersisted": False,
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
        f"JSON valid: {json_valid}"
    )
    print(
        f"Top type: {top_type}"
    )
    print(
        f"Record path: {record_path}"
    )
    print(
        f"Record count: {record_count}"
    )

    print()
    print("JSON KEYS")
    print("-" * 78)

    if keys:
        for key in keys:
            print(key)
    else:
        print("(none)")

    print()
    print("FALLBACK SIGNALS")
    print("-" * 78)
    print(
        f"html: {html_signal}"
    )
    print(
        f"catalogue: {catalogue_signal}"
    )
    print(
        f"solr: {solr_signal}"
    )
    print(
        f"suggest: {suggest_signal}"
    )

    print()
    print("TINY SAMPLE")
    print("-" * 78)

    if sample is not None:
        print(
            json.dumps(
                sample,
                ensure_ascii=False,
                separators=(",", ":"),
            )[:MAX_SAMPLE]
            if json_valid
            else text[:MAX_SAMPLE]
        )
    else:
        print(
            text[:MAX_SAMPLE]
            if text
            else "(none)"
        )

    print()
    print(
        f"Status: {status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO query term invented.")
    print("NO pagination performed.")
    print("NO follow-up request performed.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
