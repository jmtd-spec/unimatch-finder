#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


# ============================================================
# V5.222B — FRANCE ONISEP CATALOG TAIL RESOLUTION
#
# CONTINUATION OF V5.222A ONLY.
#
# V5.222A already inspected catalog indexes 0..49.
# Request at from=50 received HTTP 429.
#
# PURPOSE:
# Inspect ONLY the remaining catalog tail:
# - from=50
# - from=60 ONLY if required
#
# EXACT TARGET:
# Idéo-Actions de formation initiale-
# Univers enseignement supérieur
#
# HARD GATES:
# - CATALOG ENDPOINT ONLY
# - MAX 2 HTTP GETs
# - offsets 50 and 60 ONLY
# - ZERO redirects
# - ZERO requests for indexes 0..49
# - ZERO dataset-content requests
# - ZERO distribution downloads
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - ZERO inferred dataset slug
# - ZERO inferred distribution URL
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

BASE_URL = (
    "https://api.opendata.onisep.fr/"
    "api/1.0/dataset"
)

TARGET_TITLE = (
    "Idéo-Actions de formation initiale-"
    "Univers enseignement supérieur"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5222b-france-onisep-catalog-tail-resolution.json"
)

OFFSETS = (
    50,
    60,
)

PAGE_SIZE = 10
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


def normalize_title(value):
    if not isinstance(value, str):
        return ""

    return " ".join(
        value.split()
    ).casefold()


def explicit_urls(value, path="$"):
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
                explicit_urls(
                    child,
                    child_path,
                )
            )

    elif isinstance(value, list):
        for index, child in enumerate(value):
            found.extend(
                explicit_urls(
                    child,
                    f"{path}[{index}]",
                )
            )

    return found


def fetch(offset):
    query = urllib.parse.urlencode({
        "from": offset,
        "size": PAGE_SIZE,
    })

    url = (
        BASE_URL
        + "?"
        + query
    )

    request = urllib.request.Request(
        url,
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
        raise RuntimeError(
            "catalog response exceeded hard byte limit"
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

    return {
        "url": url,
        "offset": offset,
        "status": status,
        "contentType": content_type,
        "location": location,
        "bytes": len(raw),
        "error": error,
        "jsonValid": json_valid,
        "payload": payload,
    }


def main():
    print(
        "V5.222B — FRANCE ONISEP "
        "CATALOG TAIL RESOLUTION"
    )
    print("=" * 78)
    print(f"Target: {TARGET_TITLE}")
    print()

    print("HARD GATE:")
    print("  catalog HTTP GETs max:    2")
    print("  allowed offsets:          50, 60 ONLY")
    print("  page size:                10")
    print("  redirects:                0")
    print("  re-read indexes 0..49:    0")
    print("  dataset-content requests: 0")
    print("  distribution downloads:   0")
    print("  collection:               0")
    print("  normalization:            0")
    print("  approval:                 0")
    print()

    target_norm = normalize_title(
        TARGET_TITLE
    )

    requests = []
    inspected = []
    found = None

    reported_total = None

    for request_number, offset in enumerate(
        OFFSETS,
        1,
    ):
        result = fetch(
            offset
        )

        requests.append({
            "requestNumber": request_number,
            "offset": offset,
            "url": result["url"],
            "httpStatus": result["status"],
            "bytes": result["bytes"],
            "contentType": result["contentType"],
            "location": result["location"],
            "jsonValid": result["jsonValid"],
            "error": result["error"],
        })

        print(
            f"REQUEST {request_number}"
        )
        print("-" * 78)
        print(f"Offset: {offset}")
        print(f"HTTP: {result['status']}")
        print(f"Bytes: {result['bytes']}")
        print(
            f"Content-Type: "
            f"{result['contentType']}"
        )
        print(
            f"JSON valid: "
            f"{result['jsonValid']}"
        )
        print()

        # Do not retry inside this script.
        if result["status"] == 429:
            status = (
                "FRANCE_ONISEP_CATALOG_TAIL_RATE_LIMITED"
            )

            report = {
                "version": "V5.222B",
                "country": "France",
                "countryCode": "FR",
                "target": TARGET_TITLE,
                "requests": requests,
                "inspected": inspected,
                "status": status,
                "constraints": {
                    "catalogOnly": True,
                    "maxHttpGets": 2,
                    "allowedOffsets": [50, 60],
                    "datasetContentRequests": 0,
                    "distributionDownloads": 0,
                    "collection": 0,
                    "normalization": 0,
                    "approval": 0,
                    "frozenCountriesTouched": False,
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

            print(
                f"Status: {status}"
            )
            print(
                f"Saved: {OUT_PATH}"
            )

            return 1

        if (
            result["status"] != 200
            or not result["jsonValid"]
        ):
            print(
                "FAIL: catalog tail request failed."
            )
            return 1

        payload = result[
            "payload"
        ]

        if not isinstance(
            payload,
            dict,
        ):
            print(
                "FAIL: invalid catalog structure."
            )
            return 1

        total = payload.get(
            "total"
        )

        records = payload.get(
            "results"
        )

        if not isinstance(
            records,
            list,
        ):
            print(
                "FAIL: results array missing."
            )
            return 1

        if reported_total is None:
            reported_total = total

        elif total != reported_total:
            print(
                "FAIL: catalog total changed."
            )
            return 1

        print("CATALOG PAGE")
        print("-" * 78)
        print(
            f"total: {total}"
        )
        print(
            f"from: {payload.get('from')}"
        )
        print(
            f"size: {payload.get('size')}"
        )
        print(
            f"returned records: {len(records)}"
        )
        print()

        print("TITLES")
        print("-" * 78)

        for local_index, record in enumerate(
            records
        ):
            if not isinstance(
                record,
                dict,
            ):
                continue

            catalog_index = (
                offset
                + local_index
            )

            title = record.get(
                "title"
            )

            code = record.get(
                "code"
            )

            records_count = record.get(
                "recordsCount"
            )

            item = {
                "catalogIndex": catalog_index,
                "title": title,
                "code": code,
                "recordsCount": records_count,
                "themes": record.get(
                    "themes"
                ),
                "geographicCoverage": record.get(
                    "geographicCoverage"
                ),
            }

            inspected.append(
                item
            )

            print(
                f"[{catalog_index}] "
                f"{title!r}"
            )
            print(
                f"    code={code!r} | "
                f"recordsCount={records_count!r}"
            )

            if (
                normalize_title(
                    title
                )
                ==
                target_norm
            ):
                found = record
                break

        if found is not None:
            break

        # If total is 61, offset 60 is only necessary after
        # completing offset 50.
        if (
            isinstance(
                total,
                int,
            )
            and offset
            + len(records)
            >= total
        ):
            break

    # ========================================================
    # RESULT
    # ========================================================

    if found is not None:
        URLs = explicit_urls(
            found
        )

        target = {
            "title": found.get(
                "title"
            ),
            "code": found.get(
                "code"
            ),
            "provider": found.get(
                "provider"
            ),
            "providerCode": found.get(
                "providerCode"
            ),
            "recordsCount": found.get(
                "recordsCount"
            ),
            "themes": found.get(
                "themes"
            ),
            "geographicCoverage": found.get(
                "geographicCoverage"
            ),
            "lastUpdatedAt": found.get(
                "lastUpdatedAt"
            ),
            "files": found.get(
                "files"
            ),
            "exports": found.get(
                "exports"
            ),
            "resources": found.get(
                "resources"
            ),
            "explicitUrls": URLs,
        }

        status = (
            "FRANCE_ONISEP_HIGHERED_EXACT_DATASET_RESOLVED"
        )

    else:
        target = None

        if (
            reported_total == 61
            and any(
                item["catalogIndex"] == 60
                for item in inspected
            )
        ):
            status = (
                "FRANCE_ONISEP_HIGHERED_EXACT_DATASET_NOT_FOUND"
            )
        else:
            status = (
                "FRANCE_ONISEP_CATALOG_TAIL_INCOMPLETE"
            )

    report = {
        "version": "V5.222B",

        "country": "France",
        "countryCode": "FR",

        "target": {
            "exactTitle": TARGET_TITLE,
            "resolved": (
                found is not None
            ),
            "record": target,
        },

        "catalog": {
            "reportedTotal": reported_total,
            "requestsPerformed": len(
                requests
            ),
            "requests": requests,
            "recordsInspected": len(
                inspected
            ),
            "inspected": inspected,
        },

        "status": status,

        "constraints": {
            "catalogOnly": True,
            "maxHttpGets": 2,
            "allowedOffsets": [50, 60],
            "rereadFirst50": False,
            "datasetContentRequests": 0,
            "distributionDownloads": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "datasetSlugInferred": False,
            "distributionUrlInferred": False,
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
    print("TAIL COVERAGE")
    print("-" * 78)
    print(
        f"Reported total: {reported_total}"
    )
    print(
        f"Tail records inspected: {len(inspected)}"
    )
    print(
        f"Requests performed: {len(requests)}"
    )

    print()
    print("EXACT TARGET")
    print("-" * 78)

    if target is None:
        print("(not found)")
    else:
        print(
            f"Title: {target['title']!r}"
        )
        print(
            f"Code: {target['code']!r}"
        )
        print(
            f"Provider: {target['provider']!r}"
        )
        print(
            f"Provider code: {target['providerCode']!r}"
        )
        print(
            f"Records count: {target['recordsCount']!r}"
        )
        print(
            "Themes: "
            + json.dumps(
                target["themes"],
                ensure_ascii=False,
            )
        )
        print(
            "Geographic coverage: "
            + json.dumps(
                target[
                    "geographicCoverage"
                ],
                ensure_ascii=False,
            )
        )
        print(
            "Last updated: "
            f"{target['lastUpdatedAt']!r}"
        )

    print()
    print("DISTRIBUTIONS")
    print("-" * 78)

    if target is None:
        print("(none)")
    else:
        print(
            "files="
            + json.dumps(
                target["files"],
                ensure_ascii=False,
            )
        )
        print(
            "exports="
            + json.dumps(
                target["exports"],
                ensure_ascii=False,
            )
        )
        print(
            "resources="
            + json.dumps(
                target["resources"],
                ensure_ascii=False,
            )
        )
        print(
            "explicit URLs: "
            f"{len(target['explicitUrls'])}"
        )

        for item in target[
            "explicitUrls"
        ]:
            print(
                f"{item['path']} -> "
                f"{item['url']}"
            )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print(
        "NO dataset-content request performed."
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

    return (
        0
        if status
        ==
        "FRANCE_ONISEP_HIGHERED_EXACT_DATASET_RESOLVED"
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
