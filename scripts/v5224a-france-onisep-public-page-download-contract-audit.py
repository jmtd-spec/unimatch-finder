#!/usr/bin/env python3

import html
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin, urlparse


# ============================================================
# V5.224A — FRANCE ONISEP PUBLIC PAGE DOWNLOAD CONTRACT AUDIT
#
# PRECONDITION:
# V5.224 confirmed the exact public dataset page, but its only
# ".json" URL was:
#   /images/GBI_ONISEP/favicon/manifest.json
#
# That is a STATIC SITE ASSET, NOT a dataset distribution.
#
# PURPOSE:
# Inspect the exact public dataset page for the real download
# contract:
# - download anchors
# - onclick handlers
# - data-* URL attributes
# - form actions
# - inline JS around CSV / JSON / XLSX / ODS / XML / ZIP
# - explicit API/download identifiers
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - exact public dataset page ONLY
# - ZERO redirects
# - ZERO API requests
# - ZERO distribution downloads
# - ZERO link follow-ups
# - ZERO form submissions
# - ZERO pagination
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - ZERO inferred download URL
# - static assets explicitly excluded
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
    "v5224a-france-onisep-public-page-download-contract-audit.json"
)

MAX_BYTES = 5_000_000
MAX_CONTEXTS = 60

FORMAT_SIGNALS = (
    "csv",
    "json",
    "xlsx",
    "xls",
    "excel",
    "ods",
    "xml",
    "zip",
    "geojson",
    "shp",
    "télécharger",
    "telecharger",
    "download",
    "export",
)

STATIC_ASSET_SIGNALS = (
    "/favicon/",
    "manifest.json",
    ".css",
    ".js",
    "/images/",
    "/img/",
    "/fonts/",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".svg",
    ".ico",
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

    if match:
        return html.unescape(
            match.group(1)
        )

    return None


def is_static_asset(url):
    lower = url.lower()

    return any(
        signal in lower
        for signal in STATIC_ASSET_SIGNALS
    )


def looks_download_related(value):
    lower = value.lower()

    return any(
        signal in lower
        for signal in FORMAT_SIGNALS
    )


def unique_objects(items):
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
        "V5.224A — FRANCE ONISEP "
        "PUBLIC PAGE DOWNLOAD CONTRACT AUDIT"
    )
    print("=" * 78)
    print(f"Dataset code: {DATASET_CODE}")
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  exact public page:      ONLY")
    print("  redirects:              0")
    print("  API requests:           0")
    print("  distribution downloads: 0")
    print("  link follow-ups:        0")
    print("  form submissions:       0")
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

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: page exceeded hard byte limit."
        )
        return 1

    text = html.unescape(
        raw.decode(
            "utf-8",
            errors="replace",
        )
    )

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    # ========================================================
    # ANCHORS
    # ========================================================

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

        body = re.sub(
            r"<[^>]+>",
            " ",
            match.group(2),
        )

        label = compact(body)

        href = attr(
            opening,
            "href",
        )

        onclick = attr(
            opening,
            "onclick",
        )

        combined = " ".join(
            value
            for value in (
                label,
                href or "",
                onclick or "",
                opening,
            )
            if value
        )

        if not looks_download_related(
            combined
        ):
            continue

        resolved = (
            urljoin(
                URL,
                href,
            )
            if href
            else None
        )

        anchors.append({
            "label": label[:500],
            "href": href,
            "resolvedHref": resolved,
            "onclick": onclick,
            "staticAsset": (
                is_static_asset(
                    resolved
                )
                if resolved
                else False
            ),
        })

    anchors = unique_objects(
        anchors
    )

    # ========================================================
    # DATA-* ATTRIBUTES
    # ========================================================

    data_attributes = []

    for tag in re.findall(
        r'<[^>]+>',
        text,
        flags=re.I | re.S,
    ):
        if not looks_download_related(
            tag
        ):
            continue

        attrs = re.findall(
            r'\b(data-[A-Za-z0-9_-]+)\s*=\s*["\']([^"\']*)["\']',
            tag,
            flags=re.I,
        )

        if not attrs:
            continue

        entry = {
            "tag": compact(tag)[:2000],
            "attributes": {},
        }

        for key, value in attrs:
            decoded = html.unescape(
                value
            )

            entry[
                "attributes"
            ][key] = decoded

        data_attributes.append(
            entry
        )

    data_attributes = unique_objects(
        data_attributes
    )

    # ========================================================
    # FORMS
    # ========================================================

    forms = []

    for match in re.finditer(
        r'<form\b([^>]*)>(.*?)</form>',
        text,
        flags=re.I | re.S,
    ):
        opening = (
            "<form"
            + match.group(1)
            + ">"
        )

        body = match.group(2)

        combined = (
            opening
            + body
        )

        if not looks_download_related(
            combined
        ):
            continue

        action = attr(
            opening,
            "action",
        )

        method = attr(
            opening,
            "method",
        )

        controls = []

        for tag in re.findall(
            r'<(?:input|button|select)\b[^>]*>',
            body,
            flags=re.I,
        ):
            controls.append({
                "name": attr(
                    tag,
                    "name",
                ),
                "id": attr(
                    tag,
                    "id",
                ),
                "value": attr(
                    tag,
                    "value",
                ),
                "type": attr(
                    tag,
                    "type",
                ),
                "tag": compact(
                    tag
                )[:1000],
            })

        forms.append({
            "method": method,
            "action": action,
            "resolvedAction": (
                urljoin(
                    URL,
                    action,
                )
                if action
                else None
            ),
            "controls": controls[:100],
        })

    forms = unique_objects(
        forms
    )

    # ========================================================
    # INLINE CONTEXTS
    # ========================================================

    contexts = []

    patterns = (
        "télécharger",
        "telecharger",
        "download",
        "export",
        ".csv",
        ".json",
        ".xlsx",
        ".xls",
        ".ods",
        ".xml",
        ".zip",
        "geojson",
        "shp",
        DATASET_CODE,
    )

    lower_text = text.lower()

    for pattern in patterns:
        lower_pattern = (
            pattern.lower()
        )

        start = 0

        while (
            len(contexts)
            < MAX_CONTEXTS
        ):
            index = lower_text.find(
                lower_pattern,
                start,
            )

            if index < 0:
                break

            left = max(
                0,
                index - 1000,
            )

            right = min(
                len(text),
                index + 2500,
            )

            context = compact(
                text[left:right]
            )[:4500]

            contexts.append({
                "signal": pattern,
                "offset": index,
                "context": context,
            })

            start = (
                index
                + len(
                    lower_pattern
                )
            )

    contexts = unique_objects(
        contexts
    )

    # ========================================================
    # URL LITERALS
    # ========================================================

    literal_urls = []

    for value in re.findall(
        r'https?://'
        r'[A-Za-z0-9._~:/?#\[\]@!$&\'()*+,;=%-]+',
        text,
        flags=re.I,
    ):
        value = value.rstrip(
            "\"'),;}]>"
        )

        if not looks_download_related(
            value
        ):
            continue

        literal_urls.append({
            "url": value,
            "staticAsset": (
                is_static_asset(
                    value
                )
            ),
        })

    literal_urls = unique_objects(
        literal_urls
    )

    # ========================================================
    # FILTER STATIC ASSET FALSE POSITIVES
    # ========================================================

    meaningful_anchors = [
        item
        for item in anchors
        if not item[
            "staticAsset"
        ]
    ]

    meaningful_urls = [
        item
        for item in literal_urls
        if not item[
            "staticAsset"
        ]
    ]

    # ========================================================
    # DECISION
    # ========================================================

    if (
        meaningful_anchors
        or meaningful_urls
        or data_attributes
        or forms
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_DOWNLOAD_CONTRACT_FOUND"
        )

    else:
        status = (
            "FRANCE_ONISEP_HIGHERED_PUBLIC_PAGE_NO_DOWNLOAD_CONTRACT"
        )

    report = {
        "version": "V5.224A",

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
        },

        "anchors": anchors,
        "meaningfulAnchors": (
            meaningful_anchors
        ),

        "dataAttributes": (
            data_attributes
        ),

        "forms": forms,

        "literalUrls": (
            literal_urls
        ),

        "meaningfulLiteralUrls": (
            meaningful_urls
        ),

        "contexts": contexts,

        "status": status,

        "constraints": {
            "httpGets": 1,
            "apiRequests": 0,
            "redirects": 0,
            "distributionDownloads": 0,
            "linkFollowups": 0,
            "formSubmissions": 0,
            "pagination": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "downloadUrlInferred": False,
            "staticAssetsExcluded": True,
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

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print()
    print("DOWNLOAD ANCHORS")
    print("-" * 78)
    print(
        f"Candidates: {len(anchors)}"
    )
    print(
        "Meaningful after static-asset exclusion: "
        f"{len(meaningful_anchors)}"
    )

    for index, item in enumerate(
        meaningful_anchors[:30],
        1,
    ):
        print(
            f"[{index}] "
            f"label={item['label']!r}"
        )
        print(
            f"    href={item['href']!r}"
        )
        print(
            f"    resolved={item['resolvedHref']!r}"
        )
        print(
            f"    onclick={item['onclick']!r}"
        )

    if not meaningful_anchors:
        print("(none)")

    print()
    print("DATA ATTRIBUTES")
    print("-" * 78)
    print(
        f"Count: {len(data_attributes)}"
    )

    for index, item in enumerate(
        data_attributes[:30],
        1,
    ):
        print(
            f"[{index}] "
            + json.dumps(
                item,
                ensure_ascii=False,
            )[:4000]
        )

    if not data_attributes:
        print("(none)")

    print()
    print("FORMS")
    print("-" * 78)
    print(
        f"Count: {len(forms)}"
    )

    for index, item in enumerate(
        forms[:20],
        1,
    ):
        print(
            f"[{index}] "
            f"method={item['method']!r}"
        )
        print(
            f"    action={item['action']!r}"
        )
        print(
            "    resolved="
            f"{item['resolvedAction']!r}"
        )

    if not forms:
        print("(none)")

    print()
    print("MEANINGFUL URL LITERALS")
    print("-" * 78)
    print(
        f"Count: {len(meaningful_urls)}"
    )

    for index, item in enumerate(
        meaningful_urls[:40],
        1,
    ):
        print(
            f"[{index}] {item['url']}"
        )

    if not meaningful_urls:
        print("(none)")

    print()
    print("DOWNLOAD CONTEXTS")
    print("-" * 78)
    print(
        f"Count: {len(contexts)}"
    )

    for index, item in enumerate(
        contexts[:25],
        1,
    ):
        print()
        print(
            f"[{index}] "
            f"signal={item['signal']!r}"
        )
        print(
            item["context"][:3500]
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print(
        "STATIC favicon/manifest assets excluded."
    )
    print(
        "NO API request performed."
    )
    print(
        "NO distribution downloaded."
    )
    print(
        "NO programmes collected."
    )
    print(
        "NO normalization performed."
    )
    print(
        "NO frozen country touched."
    )

    return 0


if __name__ == "__main__":
    sys.exit(main())
