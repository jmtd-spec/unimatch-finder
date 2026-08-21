#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin


# ============================================================
# V5.226B — FRANCE ONISEP CSV PROCESS SINGLE CHECK
#
# PRECONDITION:
#
# V5.226A called the exact official CSV href and received:
#
# {
#   "status": "PENDING",
#   "process": "6a87a479357466b7ea8b456b",
#   "check_url":
#     "/api/1.0/dataset/process/6a87a479357466b7ea8b456b"
# }
#
# IMPORTANT:
# check_url was EXPLICITLY returned by ONISEP.
# It is NOT inferred.
#
# PURPOSE:
# Perform ONE and ONLY ONE status check for this explicit
# export-generation process.
#
# If the process is still pending:
# => STOP.
#
# If the response exposes an explicit finished download URL:
# => RECORD IT ONLY.
# => DO NOT DOWNLOAD IT HERE.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - exact check_url ONLY
# - ZERO redirects
# - ZERO retries
# - ZERO polling loop
# - ZERO distribution downloads
# - ZERO download follow-up
# - ZERO pagination
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

PROCESS_ID = "6a87a479357466b7ea8b456b"

CHECK_PATH = (
    "/api/1.0/dataset/process/"
    + PROCESS_ID
)

BASE_URL = (
    "https://opendata.onisep.fr"
)

URL = urljoin(
    BASE_URL,
    CHECK_PATH,
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5226b-france-onisep-csv-process-single-check.json"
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


def explicit_urls(value, path="$"):
    found = []

    if isinstance(value, dict):
        for key, child in value.items():
            child_path = (
                f"{path}.{key}"
            )

            if (
                isinstance(child, str)
                and child.startswith(
                    (
                        "http://",
                        "https://",
                        "/",
                    )
                )
            ):
                found.append({
                    "path": child_path,
                    "value": child,
                    "resolved": (
                        urljoin(
                            BASE_URL,
                            child,
                        )
                    ),
                })

            found.extend(
                explicit_urls(
                    child,
                    child_path,
                )
            )

    elif isinstance(value, list):
        for index, child in enumerate(
            value
        ):
            found.extend(
                explicit_urls(
                    child,
                    f"{path}[{index}]",
                )
            )

    return found


def main():
    print(
        "V5.226B — FRANCE ONISEP "
        "CSV PROCESS SINGLE CHECK"
    )
    print("=" * 78)

    print(
        f"Process ID: {PROCESS_ID}"
    )
    print(
        f"Check URL: {URL}"
    )
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:           1")
    print("  target:                  exact check_url ONLY")
    print("  redirects:               0")
    print("  retries:                 0")
    print("  polling loops:           0")
    print("  distribution downloads:  0")
    print("  download follow-ups:     0")
    print("  pagination:              0")
    print("  collection:              0")
    print("  normalization:           0")
    print("  approval:                0")
    print()

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": (
                "application/json,*/*"
            ),
            "Referer": (
                "https://opendata.onisep.fr/"
                "data/605344579a7d7/"
                "2-ideo-actions-de-formation-initiale-"
                "univers-enseignement-superieur.htm"
            ),
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    status = None
    content_type = None
    location = None
    raw = b""
    error = None

    try:
        with opener.open(
            request,
            timeout=60,
        ) as response:
            status = response.status

            content_type = (
                response.headers.get(
                    "Content-Type"
                )
            )

            location = (
                response.headers.get(
                    "Location"
                )
            )

            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        status = exc.code

        content_type = (
            exc.headers.get(
                "Content-Type"
            )
        )

        location = (
            exc.headers.get(
                "Location"
            )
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

    print(
        f"HTTP: {status}"
    )
    print(
        f"Bytes: {len(raw)}"
    )
    print(
        f"Content-Type: {content_type}"
    )
    print(
        f"Location: {location!r}"
    )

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

    if isinstance(
        payload,
        dict,
    ):
        process_status = (
            payload.get(
                "status"
            )
        )

        returned_process = (
            payload.get(
                "process"
            )
        )

    else:
        process_status = None
        returned_process = None

    urls = (
        explicit_urls(
            payload
        )
        if json_valid
        else []
    )

    # Exclude the known check URL itself from possible
    # final-distribution candidates.
    final_url_candidates = []

    for item in urls:
        resolved = item[
            "resolved"
        ]

        if (
            resolved.rstrip("/")
            ==
            URL.rstrip("/")
        ):
            continue

        value_lower = str(
            item["value"]
        ).lower()

        if any(
            token in value_lower
            for token in (
                ".csv",
                "download",
                "file",
                "fichier",
                "export",
            )
        ):
            final_url_candidates.append(
                item
            )

    normalized_status = (
        str(
            process_status
        ).strip().upper()
        if process_status is not None
        else None
    )

    if (
        status == 200
        and json_valid
        and normalized_status
        in {
            "PENDING",
            "PROCESSING",
            "RUNNING",
            "WAITING",
        }
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_STILL_PENDING"
        )

    elif (
        status == 200
        and json_valid
        and final_url_candidates
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_DOWNLOAD_URL_FOUND"
        )

    elif (
        status == 200
        and json_valid
        and normalized_status
        in {
            "DONE",
            "FINISHED",
            "SUCCESS",
            "COMPLETED",
            "COMPLETE",
            "READY",
        }
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_COMPLETE_NEEDS_REVIEW"
        )

    elif (
        status == 200
        and json_valid
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_RESPONSE_NEEDS_REVIEW"
        )

    else:
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_CHECK_FAILED"
        )

    report = {
        "version": "V5.226B",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "datasetCode": (
                "605344579a7d7"
            ),
        },

        "process": {
            "expectedId": (
                PROCESS_ID
            ),
            "returnedId": (
                returned_process
            ),
            "status": (
                process_status
            ),
            "checkUrl": (
                URL
            ),
        },

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "location": (
                location
            ),
            "error": error,
        },

        "jsonValid": (
            json_valid
        ),

        "payload": (
            payload
            if json_valid
            else None
        ),

        "explicitUrls": (
            urls
        ),

        "finalDownloadUrlCandidates": (
            final_url_candidates
        ),

        "status": (
            result_status
        ),

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "retries": 0,
            "pollingLoops": 0,
            "distributionDownloads": 0,
            "downloadFollowups": 0,
            "pagination": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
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
    print("PROCESS")
    print("-" * 78)

    print(
        f"Expected ID: {PROCESS_ID!r}"
    )
    print(
        f"Returned ID: {returned_process!r}"
    )
    print(
        f"Process status: {process_status!r}"
    )

    print()
    print("PAYLOAD")
    print("-" * 78)

    if json_valid:
        print(
            json.dumps(
                payload,
                ensure_ascii=False,
                separators=(",", ":"),
            )
        )
    else:
        print("(not valid JSON)")

    print()
    print("EXPLICIT URLS")
    print("-" * 78)

    print(
        f"Count: {len(urls)}"
    )

    for index, item in enumerate(
        urls,
        1,
    ):
        print(
            f"[{index}] "
            f"path={item['path']}"
        )
        print(
            f"    value={item['value']!r}"
        )
        print(
            f"    resolved={item['resolved']!r}"
        )

    if not urls:
        print("(none)")

    print()
    print("FINAL DOWNLOAD CANDIDATES")
    print("-" * 78)

    print(
        f"Count: {len(final_url_candidates)}"
    )

    for index, item in enumerate(
        final_url_candidates,
        1,
    ):
        print(
            f"[{index}] "
            f"{item['resolved']}"
        )

    if not final_url_candidates:
        print("(none)")

    print()
    print(
        f"Status: {result_status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO retry performed.")
    print("NO polling loop performed.")
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
