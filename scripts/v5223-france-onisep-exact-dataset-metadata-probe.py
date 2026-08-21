#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.223 — FRANCE ONISEP EXACT DATASET METADATA PROBE
#
# EXACT OFFICIAL DATASET:
# Idéo-Actions de formation initiale-
# Univers enseignement supérieur
#
# EXPLICIT ONISEP DATASET CODE:
# 605344579a7d7
#
# SOURCE OF CODE:
# Official ONISEP dataset page.
#
# PURPOSE:
# Probe the exact dataset metadata endpoint only.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - exact dataset code ONLY
# - ZERO redirects
# - ZERO catalog pagination
# - ZERO distribution downloads
# - ZERO record/content collection
# - ZERO follow-up requests
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

DATASET_CODE = "605344579a7d7"

URL = (
    "https://api.opendata.onisep.fr/"
    "api/1.0/dataset/"
    + DATASET_CODE
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5223-france-onisep-exact-dataset-metadata-probe.json"
)

MAX_BYTES = 5_000_000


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


def extract_urls(value, path="$"):
    found = []

    if isinstance(value, dict):
        for key, child in value.items():
            child_path = f"{path}.{key}"

            if (
                isinstance(child, str)
                and child.startswith(
                    ("http://", "https://")
                )
            ):
                found.append({
                    "path": child_path,
                    "url": child,
                })

            found.extend(
                extract_urls(
                    child,
                    child_path,
                )
            )

    elif isinstance(value, list):
        for index, child in enumerate(value):
            found.extend(
                extract_urls(
                    child,
                    f"{path}[{index}]",
                )
            )

    return found


def main():
    print(
        "V5.223 — FRANCE ONISEP "
        "EXACT DATASET METADATA PROBE"
    )
    print("=" * 78)
    print(f"Dataset code: {DATASET_CODE}")
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  exact dataset code:     ONLY")
    print("  redirects:              0")
    print("  catalog pagination:     0")
    print("  distribution downloads: 0")
    print("  content collection:     0")
    print("  follow-ups:             0")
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

    title = None
    code = None
    records_count = None
    provider = None
    themes = None
    files = None
    exports = None
    resources = None
    fields = None

    if isinstance(payload, dict):
        title = payload.get(
            "title"
        )

        code = payload.get(
            "code"
        )

        records_count = payload.get(
            "recordsCount"
        )

        provider = payload.get(
            "provider"
        )

        themes = payload.get(
            "themes"
        )

        files = payload.get(
            "files"
        )

        exports = payload.get(
            "exports"
        )

        resources = payload.get(
            "resources"
        )

        fields = payload.get(
            "fields"
        )

    explicit_urls = (
        extract_urls(payload)
        if json_valid
        else []
    )

    target_title_ok = (
        isinstance(title, str)
        and "Actions de formation initiale" in title
        and "enseignement supérieur" in title
    )

    code_ok = (
        code == DATASET_CODE
    )

    if (
        http_status == 200
        and json_valid
        and target_title_ok
        and code_ok
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_EXACT_DATASET_METADATA_PASS"
        )

    elif (
        http_status == 200
        and json_valid
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_EXACT_DATASET_METADATA_NEEDS_REVIEW"
        )

    else:
        status = (
            "FRANCE_ONISEP_HIGHERED_EXACT_DATASET_METADATA_FAILED"
        )

    report = {
        "version": "V5.223",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "system": "ONISEP Open Data API",
        },

        "dataset": {
            "code": DATASET_CODE,
            "url": URL,
            "title": title,
            "provider": provider,
            "recordsCount": records_count,
            "themes": themes,
            "files": files,
            "exports": exports,
            "resources": resources,
            "fields": fields,
            "explicitUrls": explicit_urls,
        },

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

        "checks": {
            "targetTitleMatch": (
                target_title_ok
            ),
            "datasetCodeMatch": (
                code_ok
            ),
        },

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "catalogPagination": 0,
            "distributionDownloads": 0,
            "contentCollection": 0,
            "followups": 0,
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
    print("DATASET")
    print("-" * 78)
    print(f"Title: {title!r}")
    print(f"Code: {code!r}")
    print(f"Provider: {provider!r}")
    print(
        f"Records count: {records_count!r}"
    )
    print(
        "Themes: "
        + json.dumps(
            themes,
            ensure_ascii=False,
        )
    )

    print()
    print("FIELDS")
    print("-" * 78)

    if isinstance(fields, list):
        print(
            f"Field entries: {len(fields)}"
        )

        for item in fields[:100]:
            print(
                json.dumps(
                    item,
                    ensure_ascii=False,
                    separators=(",", ":"),
                )
            )

    elif fields is None:
        print("(none)")

    else:
        print(
            json.dumps(
                fields,
                ensure_ascii=False,
                separators=(",", ":"),
            )[:20000]
        )

    print()
    print("DISTRIBUTIONS")
    print("-" * 78)

    print(
        "files="
        + json.dumps(
            files,
            ensure_ascii=False,
        )
    )

    print(
        "exports="
        + json.dumps(
            exports,
            ensure_ascii=False,
        )
    )

    print(
        "resources="
        + json.dumps(
            resources,
            ensure_ascii=False,
        )
    )

    print(
        "Explicit URLs: "
        f"{len(explicit_urls)}"
    )

    for item in explicit_urls:
        print(
            f"{item['path']} -> "
            f"{item['url']}"
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO catalog pagination performed.")
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return (
        0
        if status
        ==
        "FRANCE_ONISEP_HIGHERED_EXACT_DATASET_METADATA_PASS"
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
