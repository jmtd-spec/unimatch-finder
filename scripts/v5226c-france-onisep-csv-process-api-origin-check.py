#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin


# ============================================================
# V5.226C — FRANCE ONISEP CSV PROCESS API-ORIGIN CHECK
#
# PRECONDITIONS:
#
# V5.221 explicitly established official API root:
# https://api.opendata.onisep.fr/api/1.0/
#
# V5.226A explicitly returned:
# process = 6a87a479357466b7ea8b456b
# check_url =
# /api/1.0/dataset/process/6a87a479357466b7ea8b456b
#
# V5.226B incorrectly resolved that relative API path against:
# https://opendata.onisep.fr/
# and received HTML 404.
#
# PURPOSE:
# Check the SAME explicit process exactly once against the
# already validated official API origin.
#
# IMPORTANT:
# - ZERO new export process
# - ZERO retry
# - ZERO polling loop
# - if final URL appears, RECORD ONLY
# - DO NOT download distribution here
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - SAME explicit process ID ONLY
# - official api.opendata.onisep.fr origin ONLY
# - ZERO redirects
# - ZERO retries
# - ZERO polling
# - ZERO distribution downloads
# - ZERO follow-ups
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

PROCESS_ID = "6a87a479357466b7ea8b456b"

API_ORIGIN = (
    "https://api.opendata.onisep.fr"
)

EXPLICIT_CHECK_PATH = (
    "/api/1.0/dataset/process/"
    + PROCESS_ID
)

URL = urljoin(
    API_ORIGIN,
    EXPLICIT_CHECK_PATH,
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5226c-france-onisep-csv-process-api-origin-check.json"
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


def extract_explicit_urls(
    value,
    path="$",
):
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
                    "resolvedAgainstApiOrigin": (
                        urljoin(
                            API_ORIGIN,
                            child,
                        )
                    ),
                })

            found.extend(
                extract_explicit_urls(
                    child,
                    child_path,
                )
            )

    elif isinstance(value, list):
        for index, child in enumerate(
            value
        ):
            found.extend(
                extract_explicit_urls(
                    child,
                    f"{path}[{index}]",
                )
            )

    return found


def main():
    print(
        "V5.226C — FRANCE ONISEP "
        "CSV PROCESS API-ORIGIN CHECK"
    )
    print("=" * 78)

    print(
        f"Process ID: {PROCESS_ID}"
    )
    print(
        f"Official API origin: {API_ORIGIN}"
    )
    print(
        f"Explicit check path: {EXPLICIT_CHECK_PATH}"
    )
    print(
        f"URL: {URL}"
    )
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:           1")
    print("  process ID:              SAME ONLY")
    print("  API origin:              OFFICIAL ONLY")
    print("  new export processes:    0")
    print("  redirects:               0")
    print("  retries:                 0")
    print("  polling loops:           0")
    print("  distribution downloads:  0")
    print("  follow-ups:              0")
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

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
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

    # ========================================================
    # EXPLICIT RESPONSE FIELDS ONLY
    # ========================================================

    if isinstance(payload, dict):
        process_status = (
            payload.get("status")
        )

        returned_process = (
            payload.get("process")
        )

    else:
        process_status = None
        returned_process = None

    explicit_urls = (
        extract_explicit_urls(
            payload
        )
        if json_valid
        else []
    )

    # Do not classify check_url itself as distribution.
    final_candidates = []

    for item in explicit_urls:
        value = str(
            item["value"]
        )

        resolved = item[
            "resolvedAgainstApiOrigin"
        ]

        if (
            resolved.rstrip("/")
            ==
            URL.rstrip("/")
        ):
            continue

        lower = value.lower()

        if any(
            token in lower
            for token in (
                ".csv",
                "download",
                "export",
                "file",
                "fichier",
                "url",
            )
        ):
            final_candidates.append(
                item
            )

    normalized_process_status = (
        str(
            process_status
        ).strip().upper()
        if process_status is not None
        else None
    )

    # ========================================================
    # DECISION
    # ========================================================

    if (
        status == 200
        and json_valid
        and final_candidates
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_FINAL_DISTRIBUTION_URL_FOUND"
        )

    elif (
        status == 200
        and json_valid
        and normalized_process_status
        in {
            "PENDING",
            "WAITING",
            "RUNNING",
            "PROCESSING",
        }
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_STILL_PENDING"
        )

    elif (
        status == 200
        and json_valid
        and normalized_process_status
        in {
            "DONE",
            "READY",
            "COMPLETE",
            "COMPLETED",
            "SUCCESS",
            "FINISHED",
        }
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_COMPLETE_NEEDS_REVIEW"
        )

    elif (
        status == 404
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_EXPIRED_OR_NOT_FOUND"
        )

    elif (
        status == 429
    ):
        result_status = (
            "FRANCE_ONISEP_API_RATE_LIMITED"
        )

    elif (
        json_valid
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_RESPONSE_NEEDS_REVIEW"
        )

    else:
        result_status = (
            "FRANCE_ONISEP_CSV_PROCESS_API_ORIGIN_CHECK_FAILED"
        )

    report = {
        "version": "V5.226C",

        "country": "France",
        "countryCode": "FR",

        "datasetCode": (
            "605344579a7d7"
        ),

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
            "explicitCheckPath": (
                EXPLICIT_CHECK_PATH
            ),
            "officialApiOrigin": (
                API_ORIGIN
            ),
            "requestUrl": URL,
        },

        "http": {
            "status": status,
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

        "payload": (
            payload
            if json_valid
            else None
        ),

        "explicitUrls": (
            explicit_urls
        ),

        "finalDistributionCandidates": (
            final_candidates
        ),

        "status": (
            result_status
        ),

        "constraints": {
            "httpGets": 1,
            "sameProcessOnly": True,
            "newExportProcesses": 0,
            "redirects": 0,
            "retries": 0,
            "pollingLoops": 0,
            "distributionDownloads": 0,
            "followups": 0,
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

    # ========================================================
    # TERMINAL
    # ========================================================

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
    print("FINAL DISTRIBUTION CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(final_candidates)}"
    )

    for index, item in enumerate(
        final_candidates,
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
            "    resolved="
            f"{item['resolvedAgainstApiOrigin']!r}"
        )

    if not final_candidates:
        print("(none)")

    print()
    print(
        f"Status: {result_status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO new export process created.")
    print("NO retry performed.")
    print("NO polling loop performed.")
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
