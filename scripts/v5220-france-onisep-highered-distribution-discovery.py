#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path


# ============================================================
# V5.220 — FRANCE ONISEP HIGHER-ED DISTRIBUTION DISCOVERY
#
# OFFICIAL DATASET:
# Idéo-Actions de formation initiale-
# Univers enseignement supérieur
#
# PRODUCER:
# ONISEP
#
# DATA.GOUV RESOURCE IDENTIFIER DISCOVERED:
# 52e0027c-0522-4063-83ef-19065956db6b
#
# PURPOSE:
# Resolve the actual current download/distribution URL and
# metadata for the official higher-education actions dataset.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - ZERO redirects
# - ZERO distribution downloads
# - ZERO pagination
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

RESOURCE_ID = (
    "52e0027c-0522-4063-83ef-19065956db6b"
)

URL = (
    "https://www.data.gouv.fr/"
    "api/1/datasets/r/"
    + RESOURCE_ID
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5220-france-onisep-highered-distribution-discovery.json"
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
        "V5.220 — FRANCE ONISEP "
        "HIGHER-ED DISTRIBUTION DISCOVERY"
    )
    print("=" * 78)
    print(f"Resource ID: {RESOURCE_ID}")
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  redirects:              0")
    print("  distribution downloads: 0")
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
            "Accept": "application/json,*/*",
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

    fields = {}

    if isinstance(payload, dict):
        for key, value in sorted(
            payload.items()
        ):
            fields[key] = {
                "type": (
                    type(value).__name__
                ),
                "value": (
                    value
                    if isinstance(
                        value,
                        (
                            str,
                            int,
                            float,
                            bool,
                            type(None),
                        ),
                    )
                    else None
                ),
            }

    download_url = None
    format_value = None
    title = None

    if isinstance(payload, dict):
        for key in (
            "url",
            "latest",
            "remote_url",
        ):
            value = payload.get(key)

            if (
                isinstance(value, str)
                and value.startswith(
                    ("http://", "https://")
                )
            ):
                download_url = value
                break

        for key in (
            "format",
            "mime",
            "mime_type",
        ):
            value = payload.get(key)

            if isinstance(
                value,
                str,
            ):
                format_value = value
                break

        for key in (
            "title",
            "name",
        ):
            value = payload.get(key)

            if isinstance(
                value,
                str,
            ):
                title = value
                break

    if (
        http_status == 200
        and json_valid
        and download_url
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_DISTRIBUTION_FOUND"
        )

    elif (
        http_status in {
            301,
            302,
            303,
            307,
            308,
        }
        and location
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_REDIRECT_TARGET_FOUND"
        )

    else:
        status = (
            "FRANCE_ONISEP_HIGHERED_DISTRIBUTION_NEEDS_REVIEW"
        )

    report = {
        "version": "V5.220",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "dataset": (
                "Idéo-Actions de formation initiale-"
                "Univers enseignement supérieur"
            ),
            "resourceId": (
                RESOURCE_ID
            ),
        },

        "request": {
            "url": URL,
        },

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "location": location,
            "error": error,
        },

        "jsonValid": (
            json_valid
        ),

        "fields": fields,

        "distribution": {
            "title": title,
            "format": (
                format_value
            ),
            "url": (
                download_url
            ),
        },

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "distributionDownloads": 0,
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
    print("RESOURCE METADATA")
    print("-" * 78)

    if fields:
        for key, item in fields.items():
            print(
                f"{key}: "
                f"type={item['type']} | "
                f"value={item['value']!r}"
            )
    else:
        print("(none)")

    print()
    print("DISTRIBUTION")
    print("-" * 78)
    print(
        f"Title: {title!r}"
    )
    print(
        f"Format: {format_value!r}"
    )
    print(
        f"URL: {download_url!r}"
    )
    print(
        f"Redirect Location: {location!r}"
    )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
