#!/usr/bin/env python3

import html
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin


# ============================================================
# V5.224 — FRANCE ONISEP PUBLIC DATASET PAGE DISTRIBUTION PROBE
#
# EXACT OFFICIAL DATASET:
# Idéo-Actions de formation initiale-
# Univers enseignement supérieur
#
# EXPLICIT DATASET CODE:
# 605344579a7d7
#
# REASON:
# ONISEP API catalog is currently rate-limiting with HTTP 429.
#
# PURPOSE:
# Inspect ONE official public dataset page and extract ONLY
# distribution URLs explicitly present in that HTML.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - public dataset page ONLY
# - ZERO API catalog requests
# - ZERO redirects
# - ZERO distribution downloads
# - ZERO link follow-ups
# - ZERO pagination
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - ZERO inferred download URL
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

DATASET_CODE = "605344579a7d7"

URL = (
    "https://opendata.onisep.fr/data/"
    "605344579a7d7/"
    "2-ideo-actions-de-formation-initiale-"
    "univers-enseignement-superieur.htm"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5224-france-onisep-public-page-distribution-probe.json"
)

MAX_BYTES = 5_000_000

ALLOWED_EXTENSIONS = (
    ".csv",
    ".json",
    ".xlsx",
    ".xls",
    ".ods",
    ".xml",
    ".zip",
    ".geojson",
    ".shp",
)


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


def unique(items):
    seen = set()
    result = []

    for item in items:
        key = (
            item.get("url"),
            item.get("source"),
        )

        if key in seen:
            continue

        seen.add(key)
        result.append(item)

    return result


def main():
    print(
        "V5.224 — FRANCE ONISEP "
        "PUBLIC DATASET PAGE DISTRIBUTION PROBE"
    )
    print("=" * 78)
    print(f"Dataset code: {DATASET_CODE}")
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  target:                 public dataset page ONLY")
    print("  API catalog requests:   0")
    print("  redirects:              0")
    print("  distribution downloads: 0")
    print("  link follow-ups:        0")
    print("  pagination:             0")
    print("  collection:             0")
    print("  normalization:          0")
    print("  approval:               0")
    print("  inferred download URL:  0")
    print()

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": "text/html,*/*",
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
            timeout=60,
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

    decoded_text = html.unescape(
        text
    )

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    # ========================================================
    # EXPLICIT LINK EXTRACTION ONLY
    # ========================================================

    candidates = []

    # href/src attributes
    for match in re.finditer(
        r'''(?:href|src)\s*=\s*["']([^"']+)["']''',
        decoded_text,
        flags=re.I,
    ):
        value = match.group(1).strip()

        resolved = urljoin(
            URL,
            value,
        )

        lower = resolved.lower()

        if any(
            extension in lower
            for extension in ALLOWED_EXTENSIONS
        ):
            candidates.append({
                "source": "html_attribute",
                "raw": value,
                "url": resolved,
            })

    # Literal absolute URLs embedded in JS/HTML.
    for value in re.findall(
        r'https?://'
        r'[A-Za-z0-9._~:/?#\[\]@!$&\'()*+,;=%-]+',
        decoded_text,
        flags=re.I,
    ):
        value = value.rstrip(
            "\"'),;}]>"
        )

        lower = value.lower()

        if any(
            extension in lower
            for extension in ALLOWED_EXTENSIONS
        ):
            candidates.append({
                "source": "literal_absolute_url",
                "raw": value,
                "url": value,
            })

    candidates = unique(
        candidates
    )

    # ========================================================
    # FORMAT CLASSIFICATION
    # ========================================================

    structured = []

    for item in candidates:
        lower = item["url"].lower()

        detected = None

        for extension in (
            ".json",
            ".csv",
            ".xlsx",
            ".xls",
            ".ods",
            ".xml",
            ".zip",
            ".geojson",
            ".shp",
        ):
            if extension in lower:
                detected = (
                    extension.lstrip(".").upper()
                )
                break

        enriched = dict(item)
        enriched["format"] = detected

        structured.append(
            enriched
        )

    # ========================================================
    # DATASET SIGNALS
    # ========================================================

    lower_text = decoded_text.lower()

    signals = {
        "dataset_code_present": (
            DATASET_CODE.lower()
            in lower_text
        ),
        "title_actions_formation": (
            "actions de formation"
            in lower_text
        ),
        "enseignement_superieur": (
            "enseignement supérieur"
            in lower_text
            or
            "enseignement superieur"
            in lower_text
        ),
        "onisep": (
            "onisep"
            in lower_text
        ),
    }

    target_confirmed = (
        signals[
            "dataset_code_present"
        ]
        and
        signals[
            "title_actions_formation"
        ]
        and
        signals[
            "enseignement_superieur"
        ]
    )

    if (
        http_status == 200
        and target_confirmed
        and structured
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_PUBLIC_DISTRIBUTION_FOUND"
        )

    elif (
        http_status == 200
        and target_confirmed
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_PUBLIC_PAGE_NO_DIRECT_DISTRIBUTION"
        )

    elif http_status == 200:
        status = (
            "FRANCE_ONISEP_PUBLIC_PAGE_TARGET_NEEDS_REVIEW"
        )

    else:
        status = (
            "FRANCE_ONISEP_PUBLIC_PAGE_PROBE_FAILED"
        )

    report = {
        "version": "V5.224",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "datasetCode": DATASET_CODE,
            "datasetPage": URL,
        },

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
            "error": error,
        },

        "signals": signals,

        "targetConfirmed": (
            target_confirmed
        ),

        "distributions": (
            structured
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "apiCatalogRequests": 0,
            "redirects": 0,
            "distributionDownloads": 0,
            "linkFollowups": 0,
            "pagination": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "downloadUrlInferred": False,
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
    print("TARGET SIGNALS")
    print("-" * 78)

    for key, value in signals.items():
        print(
            f"{key}: {value}"
        )

    print(
        f"Target confirmed: {target_confirmed}"
    )

    print()
    print("DISTRIBUTIONS")
    print("-" * 78)
    print(
        f"Explicit structured URLs: {len(structured)}"
    )

    if structured:
        for index, item in enumerate(
            structured,
            1,
        ):
            print(
                f"[{index}] "
                f"format={item['format']!r}"
            )
            print(
                f"    source={item['source']}"
            )
            print(
                f"    URL={item['url']}"
            )
    else:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO ONISEP API request performed.")
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
