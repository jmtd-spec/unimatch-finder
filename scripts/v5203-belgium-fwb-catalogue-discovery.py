#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.203 — BELGIUM FWB CATALOGUE DISCOVERY
#
# PRECONDITION:
# V5.202 explicitly discovered:
# https://mesetudes.be/catalogue
# labelled "Catalogue des études"
#
# PURPOSE:
# Inspect the actual official study catalogue page for:
# - API / AJAX / JSON signals
# - forms and query parameters
# - JS bundles
# - structured data endpoints
# - catalogue pagination/search contract
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - ZERO redirects
# - ZERO JS downloads
# - ZERO API follow-ups
# - ZERO form submissions
# - ZERO pagination
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = "https://mesetudes.be/catalogue"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5203-belgium-fwb-catalogue-discovery.json"
)

MAX_BYTES = 8_000_000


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

        if not value:
            continue

        if value not in seen:
            seen.add(value)
            result.append(value)

    return result


def compact(value):
    return " ".join(
        value.split()
    )


def attr(tag, name):
    match = re.search(
        rf'\b{name}\s*=\s*["\']([^"\']*)["\']',
        tag,
        flags=re.I,
    )

    if match:
        return match.group(1)

    return None


def main():
    print(
        "V5.203 — BELGIUM FWB "
        "CATALOGUE DISCOVERY"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  redirects:              0")
    print("  JS downloads:           0")
    print("  API follow-ups:         0")
    print("  form submissions:       0")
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

        error = f"HTTPError: {exc}"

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

    lower = text.lower()

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    # --------------------------------------------------------
    # Dynamic / structured signals
    # --------------------------------------------------------

    signals = {
        "fetch_call": bool(
            re.search(
                r'\bfetch\s*\(',
                text,
                flags=re.I,
            )
        ),

        "xhr": (
            "xmlhttprequest" in lower
        ),

        "axios": (
            "axios" in lower
        ),

        "jquery_ajax": (
            "$.ajax" in lower
            or "$.getjson" in lower
            or "$.post" in lower
        ),

        "api_text": (
            "/api/" in lower
            or "api." in lower
        ),

        "json_text": (
            ".json" in lower
            or "application/json" in lower
        ),

        "csv_text": (
            ".csv" in lower
        ),

        "xlsx_text": (
            ".xlsx" in lower
            or ".xls" in lower
        ),

        "graphql": (
            "graphql" in lower
        ),

        "ajax_text": (
            "ajax" in lower
        ),

        "catalogue_text": (
            "catalogue" in lower
        ),

        "formation_text": (
            "formation" in lower
            or "formations" in lower
        ),

        "etablissement_text": (
            "établissement" in lower
            or "etablissement" in lower
        ),
    }

    # --------------------------------------------------------
    # JS sources — DO NOT download.
    # --------------------------------------------------------

    script_sources = unique(
        urljoin(
            URL,
            value,
        )
        for value in re.findall(
            r'<script[^>]+src=["\']([^"\']+)["\']',
            text,
            flags=re.I,
        )
    )

    # --------------------------------------------------------
    # Forms and input/select controls.
    # --------------------------------------------------------

    forms = []

    for form_match in re.finditer(
        r'<form\b([^>]*)>(.*?)</form>',
        text,
        flags=re.I | re.S,
    ):
        opening = (
            "<form"
            + form_match.group(1)
            + ">"
        )

        body = form_match.group(2)

        method = attr(
            opening,
            "method",
        )

        action = attr(
            opening,
            "action",
        )

        if action:
            action = urljoin(
                URL,
                action,
            )

        controls = []

        for input_tag in re.findall(
            r'<input\b[^>]*>',
            body,
            flags=re.I,
        ):
            controls.append(
                {
                    "tag": "input",
                    "type": attr(
                        input_tag,
                        "type",
                    ),
                    "name": attr(
                        input_tag,
                        "name",
                    ),
                    "value": attr(
                        input_tag,
                        "value",
                    ),
                    "id": attr(
                        input_tag,
                        "id",
                    ),
                }
            )

        for select_match in re.finditer(
            r'<select\b([^>]*)>(.*?)</select>',
            body,
            flags=re.I | re.S,
        ):
            opening_select = (
                "<select"
                + select_match.group(1)
                + ">"
            )

            options = []

            for option_tag in re.findall(
                r'<option\b[^>]*>',
                select_match.group(2),
                flags=re.I,
            ):
                options.append(
                    attr(
                        option_tag,
                        "value",
                    )
                )

            controls.append(
                {
                    "tag": "select",
                    "name": attr(
                        opening_select,
                        "name",
                    ),
                    "id": attr(
                        opening_select,
                        "id",
                    ),
                    "optionValues": (
                        options[:100]
                    ),
                }
            )

        forms.append(
            {
                "method": method,
                "action": action,
                "controls": controls,
            }
        )

    # --------------------------------------------------------
    # Interesting data-* attributes.
    # --------------------------------------------------------

    data_attributes = []

    for match in re.finditer(
        r'\b(data-[a-zA-Z0-9_-]+)'
        r'\s*=\s*["\']([^"\']*)["\']',
        text,
        flags=re.I,
    ):
        name = match.group(1)
        value = match.group(2)

        value_lower = value.lower()

        if (
            any(
                token in name.lower()
                for token in (
                    "url",
                    "endpoint",
                    "api",
                    "ajax",
                    "search",
                    "catalog",
                )
            )
            or any(
                token in value_lower
                for token in (
                    "/api/",
                    "ajax",
                    "catalog",
                    "formation",
                    "search",
                    ".json",
                )
            )
        ):
            data_attributes.append(
                {
                    "name": name,
                    "value": value,
                    "resolved": (
                        urljoin(URL, value)
                        if (
                            value.startswith("/")
                            or value.startswith("http")
                        )
                        else None
                    ),
                }
            )

    # dedupe
    seen_data = set()
    deduped_data = []

    for item in data_attributes:
        key = (
            item["name"],
            item["value"],
        )

        if key not in seen_data:
            seen_data.add(key)
            deduped_data.append(item)

    data_attributes = deduped_data

    # --------------------------------------------------------
    # Quoted endpoint/path candidates.
    # --------------------------------------------------------

    quoted = re.findall(
        r'''["']([^"'<>]{2,1000})["']''',
        text,
    )

    endpoint_candidates = []

    for value in quoted:
        value = value.strip()
        value_lower = value.lower()

        if not (
            value.startswith("/")
            or value.startswith("http://")
            or value.startswith("https://")
        ):
            continue

        if any(
            token in value_lower
            for token in (
                "/api/",
                "ajax",
                ".json",
                ".csv",
                ".xlsx",
                ".xls",
                "catalogue",
                "formation",
                "formations",
                "cursus",
                "search",
                "recherche",
            )
        ):
            endpoint_candidates.append(
                {
                    "raw": value,
                    "resolved": urljoin(
                        URL,
                        value,
                    ),
                }
            )

    seen_endpoints = set()
    deduped_endpoints = []

    for item in endpoint_candidates:
        key = (
            item["raw"],
            item["resolved"],
        )

        if key not in seen_endpoints:
            seen_endpoints.add(key)
            deduped_endpoints.append(
                item
            )

    endpoint_candidates = (
        deduped_endpoints
    )

    # --------------------------------------------------------
    # Contexts around strongest signals.
    # --------------------------------------------------------

    contexts = []

    patterns = (
        r"/api/",
        r"ajax",
        r"\.json",
        r"catalogue",
        r"formation",
        r"formations",
        r"tx_[a-zA-Z0-9_]+",
    )

    for pattern in patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            start = max(
                0,
                match.start() - 500,
            )

            end = min(
                len(text),
                match.end() + 1200,
            )

            contexts.append(
                {
                    "signal": (
                        match.group(0)
                    ),
                    "context": compact(
                        text[start:end]
                    )[:2200],
                }
            )

            if len(contexts) >= 40:
                break

        if len(contexts) >= 40:
            break

    # --------------------------------------------------------
    # Catalogue result/card hints.
    # Discovery only — not collection.
    # --------------------------------------------------------

    result_hints = {
        "articleTags": len(
            re.findall(
                r'<article\b',
                text,
                flags=re.I,
            )
        ),

        "paginationText": bool(
            re.search(
                r'pagination|page suivante|'
                r'page précédente|next|previous',
                text,
                flags=re.I,
            )
        ),

        "detailLinks": len(
            re.findall(
                r'href=["\'][^"\']*'
                r'(?:formation|catalogue)'
                r'[^"\']*["\']',
                text,
                flags=re.I,
            )
        ),

        "typo3PluginParams": sorted(
            set(
                re.findall(
                    r'(tx_[a-zA-Z0-9_]+'
                    r'(?:\[[^\]]+\])*)',
                    text,
                    flags=re.I,
                )
            )
        )[:100],
    }

    # --------------------------------------------------------
    # Status
    # --------------------------------------------------------

    strong_dynamic = (
        signals["fetch_call"]
        or signals["xhr"]
        or signals["axios"]
        or signals["jquery_ajax"]
        or signals["api_text"]
        or signals["json_text"]
        or signals["ajax_text"]
        or bool(data_attributes)
    )

    if strong_dynamic:
        status = (
            "BELGIUM_FWB_CATALOGUE_"
            "DYNAMIC_PATH_FOUND"
        )

    elif forms:
        status = (
            "BELGIUM_FWB_CATALOGUE_"
            "FORM_PATH_FOUND"
        )

    elif endpoint_candidates:
        status = (
            "BELGIUM_FWB_CATALOGUE_"
            "PATH_NEEDS_REVIEW"
        )

    else:
        status = (
            "BELGIUM_FWB_CATALOGUE_"
            "FAST_TRACK_ABANDONED"
        )

    report = {
        "version": "V5.203",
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
            "contentType": content_type,
            "location": location,
            "error": error,
        },

        "signals": signals,
        "scriptSources": script_sources,
        "forms": forms,
        "dataAttributes": data_attributes,
        "endpointCandidates": (
            endpoint_candidates
        ),
        "resultHints": result_hints,
        "contexts": contexts,

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "jsDownloads": 0,
            "apiFollowups": 0,
            "formSubmissions": 0,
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
    print("STRUCTURED SIGNALS")
    print("-" * 78)

    for key, value in signals.items():
        print(
            f"{key}: {value}"
        )

    print()
    print("SCRIPT SOURCES")
    print("-" * 78)
    print(
        f"Count: {len(script_sources)}"
    )

    for value in script_sources:
        print(value)

    print()
    print("FORMS")
    print("-" * 78)
    print(
        f"Count: {len(forms)}"
    )

    for index, form in enumerate(
        forms,
        1,
    ):
        print(
            f"[{index}] "
            f"method={form['method']!r} | "
            f"action={form['action']!r}"
        )

        for control in (
            form["controls"][:50]
        ):
            print(
                "    "
                + json.dumps(
                    control,
                    ensure_ascii=False,
                )
            )

    print()
    print("DATA ATTRIBUTES")
    print("-" * 78)
    print(
        f"Count: {len(data_attributes)}"
    )

    for item in (
        data_attributes[:50]
    ):
        print(
            json.dumps(
                item,
                ensure_ascii=False,
            )
        )

    print()
    print("ENDPOINT CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(endpoint_candidates)}"
    )

    for index, item in enumerate(
        endpoint_candidates[:50],
        1,
    ):
        print(
            f"[{index}] raw={item['raw']!r}"
        )
        print(
            f"    resolved="
            f"{item['resolved']}"
        )

    if not endpoint_candidates:
        print("(none)")

    print()
    print("RESULT HINTS")
    print("-" * 78)

    for key, value in (
        result_hints.items()
    ):
        print(
            f"{key}: "
            + (
                json.dumps(
                    value,
                    ensure_ascii=False,
                )
                if isinstance(
                    value,
                    (list, dict),
                )
                else str(value)
            )
        )

    print()
    print("CATALOGUE CONTEXTS")
    print("-" * 78)
    print(
        f"Count: {len(contexts)}"
    )

    for index, item in enumerate(
        contexts[:20],
        1,
    ):
        print(
            f"[{index}] "
            f"signal={item['signal']!r}"
        )
        print(
            "    "
            + item["context"][:1600]
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO JS downloaded.")
    print("NO API endpoint called.")
    print("NO form submitted.")
    print("NO pagination performed.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
