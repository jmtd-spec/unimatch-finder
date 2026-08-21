#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.173D — AUSTRIA CKAN / CATALOG METADATA PROBE
#
# HARD GATES:
# - EXACTLY ONE metadata/API request max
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
    "https://www.data.gv.at/katalog/api/3/action/package_show"
    f"?id={DATASET_UUID}"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5173d-austria-ckan-metadata-probe.json"
)

INTERESTING_FORMATS = {
    "CSV",
    "JSON",
    "XLS",
    "XLSX",
    "XML",
    "ZIP",
}

URL_KEYS = {
    "url",
    "downloadurl",
    "download_url",
    "accessurl",
    "access_url",
}

RESOURCE_CONTAINER_KEYS = {
    "resources",
    "distributions",
}


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    """
    Hard gate: a redirect must NOT trigger a second HTTP request.
    """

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


def clean_string(value):
    if value is None:
        return None
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return str(value)


def collect_url_fields(obj, path="$"):
    """
    Inspect metadata locally only.
    No HTTP requests are made here.
    """
    found = []

    if isinstance(obj, dict):
        for key, value in obj.items():
            child_path = f"{path}.{key}"
            key_lower = key.lower()

            if key_lower in URL_KEYS:
                if isinstance(value, str) and value.strip():
                    found.append(
                        {
                            "path": child_path,
                            "key": key,
                            "url": value.strip(),
                        }
                    )

            found.extend(collect_url_fields(value, child_path))

    elif isinstance(obj, list):
        for index, value in enumerate(obj):
            found.extend(
                collect_url_fields(
                    value,
                    f"{path}[{index}]",
                )
            )

    return found


def collect_resource_containers(obj, path="$"):
    """
    Find resources/distributions arrays or objects locally.
    """
    found = []

    if isinstance(obj, dict):
        for key, value in obj.items():
            child_path = f"{path}.{key}"

            if key.lower() in RESOURCE_CONTAINER_KEYS:
                found.append(
                    {
                        "path": child_path,
                        "key": key,
                        "value": value,
                    }
                )

            found.extend(
                collect_resource_containers(value, child_path)
            )

    elif isinstance(obj, list):
        for index, value in enumerate(obj):
            found.extend(
                collect_resource_containers(
                    value,
                    f"{path}[{index}]",
                )
            )

    return found


def summarize_resource(resource, index):
    if not isinstance(resource, dict):
        return {
            "index": index,
            "raw_type": type(resource).__name__,
            "raw_value": resource,
        }

    fmt = clean_string(
        resource.get("format")
        or resource.get("mimetype")
        or resource.get("media_type")
        or resource.get("mediaType")
    )

    url = clean_string(
        resource.get("url")
        or resource.get("downloadURL")
        or resource.get("download_url")
        or resource.get("accessURL")
        or resource.get("access_url")
    )

    name = clean_string(
        resource.get("name")
        or resource.get("title")
        or resource.get("description")
    )

    fmt_upper = fmt.upper() if fmt else None

    strong_format = False
    if fmt_upper:
        strong_format = any(
            token in fmt_upper
            for token in INTERESTING_FORMATS
        )

    if not strong_format and url:
        url_lower = url.lower().split("?", 1)[0]
        strong_format = any(
            url_lower.endswith(f".{ext.lower()}")
            for ext in INTERESTING_FORMATS
        )

    return {
        "index": index,
        "id": clean_string(resource.get("id")),
        "name": name,
        "format": fmt,
        "mimetype": clean_string(resource.get("mimetype")),
        "url": url,
        "strong_structured_format_signal": strong_format,
        "raw": resource,
    }


def main():
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)

    print("V5.173D — AUSTRIA CKAN / CATALOG METADATA PROBE")
    print("=" * 64)
    print(f"Dataset UUID: {DATASET_UUID}")
    print(f"Metadata endpoint: {API_URL}")
    print()
    print("HARD GATE:")
    print("  metadata/API requests max: 1")
    print("  distribution downloads:   0")
    print("  pagination:                0")
    print("  collection:                0")
    print("  normalization:             0")
    print("  approval:                  0")
    print()

    request = urllib.request.Request(
        API_URL,
        headers={
            "User-Agent": "UniMatch-Finder-V5.173D-metadata-probe/1.0",
            "Accept": "application/json",
        },
        method="GET",
    )

    opener = urllib.request.build_opener(NoRedirectHandler())

    http_status = None
    body = b""
    response_headers = {}
    error_message = None

    # ========================================================
    # THE ONLY NETWORK REQUEST IN THIS SCRIPT
    # ========================================================
    try:
        with opener.open(request, timeout=30) as response:
            http_status = response.status
            response_headers = dict(response.headers.items())
            body = response.read()

    except urllib.error.HTTPError as exc:
        # HTTPError contains the response from THE SAME request.
        http_status = exc.code
        response_headers = dict(exc.headers.items()) if exc.headers else {}

        try:
            body = exc.read()
        except Exception:
            body = b""

        if 300 <= exc.code < 400:
            error_message = (
                "Redirect refused by hard gate; "
                "no second HTTP request performed."
            )
        else:
            error_message = f"HTTPError: {exc}"

    except Exception as exc:
        error_message = f"{type(exc).__name__}: {exc}"

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(body)}")

    metadata = None
    json_valid = False
    ckan_success = None

    if body:
        try:
            metadata = json.loads(body.decode("utf-8"))
            json_valid = True

            if isinstance(metadata, dict):
                ckan_success = metadata.get("success")

        except Exception as exc:
            error_message = (
                error_message
                or f"JSON parse error: {type(exc).__name__}: {exc}"
            )

    result_obj = None

    if isinstance(metadata, dict):
        candidate = metadata.get("result")
        if isinstance(candidate, dict):
            result_obj = candidate

    resources = []

    if result_obj:
        raw_resources = result_obj.get("resources")

        if isinstance(raw_resources, list):
            resources = [
                summarize_resource(resource, index)
                for index, resource in enumerate(raw_resources)
            ]

    resource_containers = (
        collect_resource_containers(metadata)
        if metadata is not None
        else []
    )

    url_fields = (
        collect_url_fields(metadata)
        if metadata is not None
        else []
    )

    structured_candidates = [
        resource
        for resource in resources
        if resource.get("strong_structured_format_signal")
        and resource.get("url")
    ]

    dataset_title = None
    dataset_name = None

    if result_obj:
        dataset_title = clean_string(result_obj.get("title"))
        dataset_name = clean_string(result_obj.get("name"))

    if (
        http_status == 200
        and json_valid
        and ckan_success is True
        and structured_candidates
    ):
        status = "AUSTRIA_STRUCTURED_DISTRIBUTION_FOUND"

    elif (
        http_status == 200
        and json_valid
        and ckan_success is True
    ):
        status = "AUSTRIA_NO_FAST_TRACK_STRUCTURED_DISTRIBUTION"

    else:
        status = "AUSTRIA_CKAN_METADATA_PROBE_FAILED"

    output = {
        "version": "V5.173D",
        "country": "Austria",
        "dataset_uuid": DATASET_UUID,
        "metadata_url": API_URL,
        "constraints": {
            "metadata_api_requests_max": 1,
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
            "status": http_status,
            "bytes": len(body),
            "content_type": response_headers.get("Content-Type"),
            "location": response_headers.get("Location"),
        },
        "json_valid": json_valid,
        "ckan_success": ckan_success,
        "error": error_message,
        "dataset": {
            "name": dataset_name,
            "title": dataset_title,
        },
        "resource_count": len(resources),
        "resources": resources,
        "resource_container_count": len(resource_containers),
        "resource_containers": resource_containers,
        "url_field_count": len(url_fields),
        "url_fields": url_fields,
        "structured_candidate_count": len(structured_candidates),
        "structured_candidates": structured_candidates,
        "status": status,
        "raw_metadata": metadata,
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

    print()
    print(f"Dataset title: {dataset_title}")
    print(f"CKAN success: {ckan_success}")
    print(f"Resources: {len(resources)}")
    print(f"URL fields found: {len(url_fields)}")
    print(
        "Structured distribution candidates: "
        f"{len(structured_candidates)}"
    )

    if resources:
        print()
        print("RESOURCES")
        print("-" * 64)

        for resource in resources:
            print(
                f"[{resource['index']}] "
                f"format={resource.get('format')!r} "
                f"name={resource.get('name')!r}"
            )
            print(f"    URL: {resource.get('url')}")
            print(
                "    structured-signal: "
                f"{resource.get('strong_structured_format_signal')}"
            )

    if structured_candidates:
        print()
        print("STRUCTURED CANDIDATES")
        print("-" * 64)

        for candidate in structured_candidates:
            print(
                f"[{candidate['index']}] "
                f"{candidate.get('format')!r} "
                f"{candidate.get('url')}"
            )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    if status == "AUSTRIA_STRUCTURED_DISTRIBUTION_FOUND":
        print()
        print(
            "NEXT GATE: human review before any distribution probe."
        )
        print(
            "NO distribution has been downloaded by V5.173D."
        )

    elif status == "AUSTRIA_NO_FAST_TRACK_STRUCTURED_DISTRIBUTION":
        print()
        print(
            "FAST-TRACK DECISION: no obvious CSV/JSON/XLS/XLSX/XML/ZIP "
            "distribution found in CKAN metadata."
        )
        print(
            "Austria should be abandoned for fast-track unless metadata "
            "shows another explicit official bulk path worth one final probe."
        )

    return 0


if __name__ == "__main__":
    sys.exit(main())
