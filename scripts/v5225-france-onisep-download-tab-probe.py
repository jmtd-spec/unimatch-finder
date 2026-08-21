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
# V5.225 — FRANCE ONISEP DOWNLOAD TAB PROBE
#
# PRECONDITION:
#
# V5.224A established an EXPLICIT download-tab contract on the
# official ONISEP public page for dataset:
#
# Idéo-Actions de formation initiale-
# Univers enseignement supérieur
#
# Dataset code:
# 605344579a7d7
#
# EXPLICIT CONTRACT:
# /include/ajax/ajax.paragraphe.render.php
#   ?pluginCode=download
#   &tab=download
#   &idtf=2
#   &cms_mode=ON_
#   &TPL_CODE=TPL_LOD_DATA
#   &PAR_TPL_IDENTIFIANT=605344579a7d7
#
# PURPOSE:
# Inspect ONLY the official download-tab AJAX response and
# extract explicit distribution links / formats / metadata.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - exact explicit download-tab route ONLY
# - ZERO redirects
# - ZERO API requests
# - ZERO distribution downloads
# - ZERO link follow-ups
# - ZERO pagination
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - ZERO inferred distribution URL
# - full response NOT persisted
# - only structural metadata + tiny contexts saved
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

DATASET_CODE = "605344579a7d7"

BASE = "https://opendata.onisep.fr"

PATH = (
    "/include/ajax/ajax.paragraphe.render.php"
    "?pluginCode=download"
    "&tab=download"
    "&idtf=2"
    "&cms_mode=ON_"
    "&TPL_CODE=TPL_LOD_DATA"
    "&PAR_TPL_IDENTIFIANT=605344579a7d7"
)

URL = BASE + PATH

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5225-france-onisep-download-tab-probe.json"
)

MAX_BYTES = 3_000_000
MAX_CONTEXTS = 30
CONTEXT_RADIUS = 800

FORMAT_SIGNALS = (
    "csv",
    "json",
    "xml",
    "xlsx",
    "xls",
    "ods",
    "zip",
    "rdf",
    "geojson",
    "shp",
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


def compact(value):
    return " ".join(
        value.split()
    )


def attr(tag, name):
    match = re.search(
        rf'\b{re.escape(name)}\s*=\s*["\']([^"\']*)["\']',
        tag,
        flags=re.I,
    )

    if not match:
        return None

    return html.unescape(
        match.group(1)
    )


def format_signals(value):
    lower = value.lower()

    return [
        signal
        for signal in FORMAT_SIGNALS
        if signal in lower
    ]


def unique(items):
    seen = set()
    result = []

    for item in items:
        marker = json.dumps(
            item,
            ensure_ascii=False,
            sort_keys=True,
        )

        if marker in seen:
            continue

        seen.add(marker)
        result.append(item)

    return result


def main():
    print(
        "V5.225 — FRANCE ONISEP DOWNLOAD TAB PROBE"
    )
    print("=" * 78)
    print(f"Dataset code: {DATASET_CODE}")
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:           1")
    print("  target:                  DOWNLOAD TAB ONLY")
    print("  redirects:               0")
    print("  API requests:            0")
    print("  distribution downloads:  0")
    print("  link follow-ups:         0")
    print("  pagination:              0")
    print("  collection:              0")
    print("  normalization:           0")
    print("  approval:                0")
    print("  inferred distribution:   0")
    print("  full response persisted: NO")
    print()

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": (
                "text/html,"
                "application/xhtml+xml,"
                "*/*"
            ),
            "Referer": (
                BASE
                + "/data/"
                + DATASET_CODE
                + "/2-ideo-actions-de-formation-initiale-"
                "univers-enseignement-superieur.htm"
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
            timeout=60,
        ) as response:
            status = response.status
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
        status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )
        location = exc.headers.get(
            "Location"
        )
        raw = exc.read(
            MAX_BYTES + 1
        )

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: response exceeded hard byte limit."
        )
        return 1

    text = html.unescape(
        raw.decode(
            "utf-8",
            errors="replace",
        )
    )

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    # --------------------------------------------------------
    # Anchors
    # --------------------------------------------------------

    anchors = []

    for match in re.finditer(
        r'<a\b([^>]*)>(.*?)</a>',
        text,
        flags=re.I | re.S,
    ):
        opening = (
            "<a"
            + match.group(1)
            + ">"
        )

        href = attr(
            opening,
            "href",
        )

        if not href:
            continue

        body = re.sub(
            r"<[^>]+>",
            " ",
            match.group(2),
        )

        label = compact(body)

        resolved = urljoin(
            URL,
            href,
        )

        signals = format_signals(
            " ".join(
                (
                    label,
                    href,
                    opening,
                )
            )
        )

        anchors.append({
            "label": label[:500],
            "href": href,
            "resolvedHref": resolved,
            "formatSignals": signals,
            "downloadAttribute": (
                attr(
                    opening,
                    "download",
                )
            ),
            "class": attr(
                opening,
                "class",
            ),
        })

    anchors = unique(
        anchors
    )

    # --------------------------------------------------------
    # URL-like attributes
    # --------------------------------------------------------

    url_attributes = []

    for tag in re.findall(
        r"<[^>]+>",
        text,
        flags=re.I | re.S,
    ):
        for name, value in re.findall(
            r'\b('
            r'href|src|action|'
            r'data-url|data-href|data-download|'
            r'data-file|data-src'
            r')\s*=\s*["\']([^"\']+)["\']',
            tag,
            flags=re.I,
        ):
            value = html.unescape(
                value
            )

            url_attributes.append({
                "attribute": name,
                "value": value,
                "resolved": urljoin(
                    URL,
                    value,
                ),
                "formatSignals": (
                    format_signals(
                        value
                    )
                ),
                "tag": compact(
                    tag
                )[:1200],
            })

    url_attributes = unique(
        url_attributes
    )

    # --------------------------------------------------------
    # Explicit format contexts
    # --------------------------------------------------------

    contexts = []

    lower = text.lower()

    for signal in FORMAT_SIGNALS:
        start = 0

        while len(contexts) < MAX_CONTEXTS:
            index = lower.find(
                signal,
                start,
            )

            if index < 0:
                break

            left = max(
                0,
                index - CONTEXT_RADIUS,
            )

            right = min(
                len(text),
                index + CONTEXT_RADIUS,
            )

            contexts.append({
                "signal": signal,
                "offset": index,
                "context": compact(
                    text[left:right]
                )[:2500],
            })

            start = (
                index
                + len(signal)
            )

    contexts = unique(
        contexts
    )

    # --------------------------------------------------------
    # Candidate distribution links
    # --------------------------------------------------------

    distribution_candidates = []

    for item in anchors:
        combined = (
            item["label"]
            + " "
            + item["href"]
        )

        signals = format_signals(
            combined
        )

        downloadish = any(
            token in combined.lower()
            for token in (
                "download",
                "telecharg",
                "télécharg",
                "export",
                "file",
                "fichier",
            )
        )

        if signals or downloadish:
            distribution_candidates.append(
                item
            )

    distribution_candidates = unique(
        distribution_candidates
    )

    # --------------------------------------------------------
    # Decision
    # --------------------------------------------------------

    if status != 200:
        result_status = (
            "FRANCE_ONISEP_DOWNLOAD_TAB_FAILED"
        )

    elif distribution_candidates:
        result_status = (
            "FRANCE_ONISEP_EXPLICIT_DISTRIBUTION_CANDIDATES_FOUND"
        )

    elif anchors or url_attributes:
        result_status = (
            "FRANCE_ONISEP_DOWNLOAD_TAB_STRUCTURE_FOUND"
        )

    else:
        result_status = (
            "FRANCE_ONISEP_DOWNLOAD_TAB_EMPTY_OR_UNRESOLVED"
        )

    report = {
        "version": "V5.225",

        "country": "France",
        "countryCode": "FR",

        "datasetCode": DATASET_CODE,

        "request": {
            "url": URL,
            "target": "download-tab",
        },

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
        },

        "structure": {
            "anchorCount": len(
                anchors
            ),
            "urlAttributeCount": len(
                url_attributes
            ),
            "distributionCandidateCount": len(
                distribution_candidates
            ),
        },

        "distributionCandidates": (
            distribution_candidates[:50]
        ),

        "urlAttributes": (
            url_attributes[:80]
        ),

        "contexts": (
            contexts[:MAX_CONTEXTS]
        ),

        "status": result_status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "apiRequests": 0,
            "distributionDownloads": 0,
            "linkFollowups": 0,
            "pagination": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "distributionUrlInferred": False,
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
    print("DISTRIBUTION CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(distribution_candidates)}"
    )

    for index, item in enumerate(
        distribution_candidates[:30],
        1,
    ):
        print(
            f"[{index}] label={item['label']!r}"
        )
        print(
            f"    href={item['href']!r}"
        )
        print(
            f"    resolved={item['resolvedHref']!r}"
        )
        print(
            "    formats="
            f"{item['formatSignals']}"
        )

    if not distribution_candidates:
        print("(none)")

    print()
    print("URL ATTRIBUTES")
    print("-" * 78)
    print(
        f"Count: {len(url_attributes)}"
    )

    for index, item in enumerate(
        url_attributes[:30],
        1,
    ):
        print(
            f"[{index}] "
            f"{item['attribute']}="
            f"{item['value']!r}"
        )
        print(
            f"    resolved={item['resolved']!r}"
        )
        print(
            "    formats="
            f"{item['formatSignals']}"
        )

    if not url_attributes:
        print("(none)")

    print()
    print("FORMAT CONTEXTS")
    print("-" * 78)

    for index, item in enumerate(
        contexts[:15],
        1,
    ):
        print()
        print(
            f"[{index}] signal={item['signal']!r}"
        )
        print(
            item["context"]
        )

    if not contexts:
        print("(none)")

    print()
    print(f"Status: {result_status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("FULL RESPONSE NOT persisted.")
    print("NO API request performed.")
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
