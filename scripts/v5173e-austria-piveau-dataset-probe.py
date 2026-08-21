#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.173E — AUSTRIA PIVEAU EXACT DATASET METADATA PROBE
#
# HARD GATES:
# - EXACTLY ONE HTTP request max
# - exact dataset UUID only
# - ZERO distribution downloads
# - ZERO pagination
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

DATASET_UUID = "ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1"

API_URL = (
    "https://www.data.gv.at/api/hub/search/datasets/"
    f"{DATASET_UUID}"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5173e-austria-piveau-dataset-probe.json"
)

INTERESTING_FORMATS = {
    "JSON",
    "CSV",
    "XLS",
    "XLSX",
    "XML",
    "ZIP",
}


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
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


def text(value):
    if value is None:
        return None

    if isinstance(value, str):
        value = value.strip()
        return value or None

    return str(value)


def first_text(value):
    """
    Piveau fields may be strings, language maps, lists, etc.
    This function only displays explicit metadata.
    It does NOT infer anything.
    """
    if isinstance(value, str):
        return text(value)

    if isinstance(value, list):
        for item in value:
            candidate = first_text(item)
            if candidate:
                return candidate

    if isinstance(value, dict):
        for key in ("de", "en"):
            if key in value:
                candidate = first_text(value[key])
                if candidate:
                    return candidate

        for item in value.values():
            candidate = first_text(item)
            if candidate:
                return candidate

    return None


def extract_url(obj):
    if not isinstance(obj, dict):
        return None

    for key in (
        "access_url",
        "accessURL",
        "download_url",
        "downloadURL",
        "url",
    ):
        value = obj.get(key)

        candidate = first_text(value)
        if candidate:
            return candidate

    return None


def extract_format(obj):
    if not isinstance(obj, dict):
        return None

    for key in (
        "format",
        "media_type",
        "mediaType",
        "mimetype",
    ):
        value = obj.get(key)

        candidate = first_text(value)
        if candidate:
            return candidate

    return None


def structured_signal(fmt, url):
    fmt_upper = (fmt or "").upper()

    if any(token in fmt_upper for token in INTERESTING_FORMATS):
        return True

    if url:
        path = url.lower().split("?", 1)[0]

        for ext in INTERESTING_FORMATS:
            if path.endswith("." + ext.lower()):
                return True

    return False


def summarize_distribution(item, index):
    if not isinstance(item, dict):
        return {
            "index": index,
            "raw": item,
            "structured_signal": False,
        }

    fmt = extract_format(item)
    url = extract_url(item)

    title = (
        first_text(item.get("title"))
        or first_text(item.get("name"))
        or first_text(item.get("description"))
    )

    return {
        "index": index,
        "id": first_text(item.get("id")),
        "title": title,
        "format": fmt,
        "url": url,
        "structured_signal": structured_signal(fmt, url),
        "raw": item,
    }


def locate_distributions(result):
    """
    Only explicit distribution arrays are accepted.
    No guessing from unrelated metadata.
    """
    if not isinstance(result, dict):
        return []

    for key in (
        "distributions",
        "distribution",
        "resources",
    ):
        value = result.get(key)

        if isinstance(value, list):
            return value

    return []


def main():
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)

    print("V5.173E — AUSTRIA PIVEAU EXACT DATASET METADATA PROBE")
    print("=" * 68)
    print(f"Dataset UUID: {DATASET_UUID}")
    print(f"Piveau endpoint: {API_URL}")
    print()
    print("HARD GATE:")
    print("  HTTP requests max:      1")
    print("  distribution downloads: 0")
    print("  pagination:              0")
    print("  collection:              0")
    print("  normalization:           0")
    print("  approval:                0")
    print()

    request = urllib.request.Request(
        API_URL,
        headers={
            "Accept": "application/json",
            "User-Agent": "UniMatch-Finder-V5.173E/1.0",
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    status_code = None
    body = b""
    headers = {}
    error = None

    # ========================================================
    # THE ONE AND ONLY NETWORK REQUEST
    # ========================================================
    try:
        with opener.open(request, timeout=30) as response:
            status_code = response.status
            headers = dict(response.headers.items())
            body = response.read()

    except urllib.error.HTTPError as exc:
        status_code = exc.code
        headers = dict(exc.headers.items()) if exc.headers else {}

        try:
            body = exc.read()
        except Exception:
            body = b""

        if 300 <= exc.code < 400:
            error = (
                "Redirect refused; no second request performed."
            )
        else:
            error = f"HTTPError: {exc}"

    except Exception as exc:
        error = f"{type(exc).__name__}: {exc}"

    print(f"HTTP: {status_code}")
    print(f"Bytes: {len(body)}")

    payload = None
    json_valid = False

    if body:
        try:
            payload = json.loads(body.decode("utf-8"))
            json_valid = True
        except Exception as exc:
            error = error or (
                f"JSON parse error: "
                f"{type(exc).__name__}: {exc}"
            )

    result = None
    success = None

    if isinstance(payload, dict):
        success = payload.get("success")

        if isinstance(payload.get("result"), dict):
            result = payload["result"]
        else:
            # Some Piveau versions may return the dataset
            # directly rather than under result.
            result = payload

    raw_distributions = locate_distributions(result)

    distributions = [
        summarize_distribution(item, index)
        for index, item in enumerate(raw_distributions)
    ]

    structured = [
        item
        for item in distributions
        if item.get("structured_signal")
        and item.get("url")
    ]

    dataset_title = None

    if isinstance(result, dict):
        dataset_title = (
            first_text(result.get("title"))
            or first_text(result.get("name"))
        )

    if status_code == 200 and json_valid and structured:
        final_status = (
            "AUSTRIA_PIVEAU_STRUCTURED_DISTRIBUTION_FOUND"
        )

    elif status_code == 200 and json_valid:
        final_status = (
            "AUSTRIA_PIVEAU_NO_USABLE_DISTRIBUTION"
        )

    else:
        final_status = (
            "AUSTRIA_PIVEAU_DATASET_PROBE_FAILED"
        )

    output = {
        "version": "V5.173E",
        "country": "Austria",
        "dataset_uuid": DATASET_UUID,
        "endpoint": API_URL,
        "constraints": {
            "network_requests_max": 1,
            "actual_network_requests": 1,
            "distribution_downloads": 0,
            "pagination": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "frozen_countries_touched": False,
            "supabase_touched": False,
            "app_tsx_touched": False,
            "matching_touched": False,
        },
        "http": {
            "status": status_code,
            "bytes": len(body),
            "content_type": headers.get("Content-Type"),
            "location": headers.get("Location"),
        },
        "json_valid": json_valid,
        "piveau_success": success,
        "error": error,
        "dataset_title": dataset_title,
        "distribution_count": len(distributions),
        "distributions": distributions,
        "structured_candidate_count": len(structured),
        "structured_candidates": structured,
        "status": final_status,
        "raw_metadata": payload,
    }

    OUT_PATH.write_text(
        json.dumps(
            output,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    print(f"JSON valid: {json_valid}")
    print(f"Dataset title: {dataset_title}")
    print(f"Distributions: {len(distributions)}")
    print(
        "Structured distribution candidates: "
        f"{len(structured)}"
    )

    if distributions:
        print()
        print("DISTRIBUTIONS")
        print("-" * 68)

        for item in distributions:
            print(
                f"[{item['index']}] "
                f"format={item.get('format')!r} "
                f"title={item.get('title')!r}"
            )
            print(
                f"    URL: {item.get('url')}"
            )
            print(
                "    structured-signal: "
                f"{item.get('structured_signal')}"
            )

    print()
    print(f"Status: {final_status}")
    print(f"Saved: {OUT_PATH}")

    if final_status == (
        "AUSTRIA_PIVEAU_STRUCTURED_DISTRIBUTION_FOUND"
    ):
        print()
        print(
            "NEXT: one approved distribution probe only."
        )
        print(
            "V5.173E downloaded ZERO distributions."
        )

    elif final_status == (
        "AUSTRIA_PIVEAU_NO_USABLE_DISTRIBUTION"
    ):
        print()
        print(
            "FAST-TRACK: abandon Austria."
        )

    elif final_status == (
        "AUSTRIA_PIVEAU_DATASET_PROBE_FAILED"
    ):
        print()
        print(
            "FAST-TRACK: abandon Austria after this second "
            "metadata path failure."
        )

    return 0


if __name__ == "__main__":
    sys.exit(main())
