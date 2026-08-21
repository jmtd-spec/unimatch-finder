#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


# ============================================================
# V5.222A — FRANCE ONISEP FULL CATALOG TARGET RESOLUTION
#
# PRECONDITIONS:
#
# V5.221 =
# FRANCE_ONISEP_API_CONTRACT_FOUND
#
# V5.222:
# - catalog HTTP 200
# - total = 61
# - first response size = 10
# - first page did NOT establish the exact national target
#
# EXACT TARGET:
# Idéo-Actions de formation initiale-
# Univers enseignement supérieur
#
# PURPOSE:
# - inspect the ONISEP DATASET CATALOG ONLY
# - cover catalog pages only as required
# - locate the exact target title
# - extract explicit dataset code
# - extract recordsCount
# - extract explicit file/distribution metadata already present
#   in the catalog record
#
# HARD GATES:
# - CATALOG ENDPOINT ONLY
# - MAX 7 HTTP GETs
# - ZERO redirects
# - ZERO dataset-content requests
# - ZERO distribution downloads
# - ZERO download URL follow-ups
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - ZERO inferred dataset slug
# - ZERO inferred distribution URL
# - stop immediately when exact target is found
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
    "v5222a-france-onisep-full-catalog-target-resolution.json"
)

MAX_REQUESTS = 7
MAX_BYTES_PER_REQUEST = 5_000_000

# V5.222 explicitly returned size=10.
# We preserve that observed contract rather than inventing
# a larger page size.
PAGE_SIZE = 10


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


def normalized_title(value):
    if not isinstance(
        value,
        str,
    ):
        return ""

    return " ".join(
        value.split()
    ).casefold()


def unique(values):
    seen = set()
    output = []

    for value in values:
        if value is None:
            continue

        if isinstance(
            value,
            (dict, list),
        ):
            marker = json.dumps(
                value,
                ensure_ascii=False,
                sort_keys=True,
            )
        else:
            marker = str(value)

        if marker in seen:
            continue

        seen.add(marker)
        output.append(value)

    return output


def extract_distribution_metadata(record):
    """
    Extract ONLY metadata already embedded in the catalog record.

    No URL is constructed.
    No resource is requested.
    """

    files = record.get(
        "files"
    )

    exports = record.get(
        "exports"
    )

    resources = record.get(
        "resources"
    )

    explicit_urls = []

    def walk(value, path="$"):
        if isinstance(
            value,
            dict,
        ):
            for key, child in value.items():
                child_path = (
                    f"{path}.{key}"
                )

                if (
                    isinstance(
                        child,
                        str,
                    )
                    and child.startswith(
                        (
                            "http://",
                            "https://",
                        )
                    )
                ):
                    explicit_urls.append(
                        {
                            "path": child_path,
                            "url": child,
                        }
                    )

                walk(
                    child,
                    child_path,
                )

        elif isinstance(
            value,
            list,
        ):
            for index, child in enumerate(
                value
            ):
                walk(
                    child,
                    f"{path}[{index}]",
                )

    walk(
        {
            "files": files,
            "exports": exports,
            "resources": resources,
        }
    )

    return {
        "files": files,
        "exports": exports,
        "resources": resources,
        "explicitUrls": unique(
            explicit_urls
        ),
    }


def fetch_page(offset):
    params = urllib.parse.urlencode(
        {
            "from": offset,
            "size": PAGE_SIZE,
        }
    )

    url = (
        BASE_URL
        + "?"
        + params
    )

    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": (
                "application/json,*/*"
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

            content_type = response.headers.get(
                "Content-Type"
            )

            location = response.headers.get(
                "Location"
            )

            raw = response.read(
                MAX_BYTES_PER_REQUEST + 1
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
                MAX_BYTES_PER_REQUEST + 1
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

    if len(raw) > MAX_BYTES_PER_REQUEST:
        raise RuntimeError(
            "catalog page exceeded hard byte limit"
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
        "contentType": (
            content_type
        ),
        "location": location,
        "bytes": len(raw),
        "error": error,
        "jsonValid": (
            json_valid
        ),
        "payload": payload,
    }


def main():
    print(
        "V5.222A — FRANCE ONISEP "
        "FULL CATALOG TARGET RESOLUTION"
    )
    print("=" * 78)

    print(
        f"Catalog: {BASE_URL}"
    )
    print(
        f"Exact target: {TARGET_TITLE}"
    )
    print()

    print("HARD GATE:")
    print(
        f"  catalog HTTP GETs max:    {MAX_REQUESTS}"
    )
    print(
        f"  page size:                {PAGE_SIZE}"
    )
    print(
        "  redirects:                0"
    )
    print(
        "  dataset-content requests: 0"
    )
    print(
        "  distribution downloads:   0"
    )
    print(
        "  programme collection:     0"
    )
    print(
        "  normalization:             0"
    )
    print(
        "  approval:                  0"
    )
    print(
        "  inferred dataset slug:     0"
    )
    print()

    target_norm = normalized_title(
        TARGET_TITLE
    )

    request_log = []
    inspected_records = []
    found_record = None
    found_page_offset = None

    expected_total = None
    offset = 0
    request_count = 0

    while (
        request_count
        < MAX_REQUESTS
    ):
        try:
            result = fetch_page(
                offset
            )

        except Exception as exc:
            print(
                "FAIL: "
                f"{type(exc).__name__}: {exc}"
            )
            return 1

        request_count += 1

        request_log.append(
            {
                "requestNumber": (
                    request_count
                ),
                "url": result[
                    "url"
                ],
                "offset": offset,
                "httpStatus": result[
                    "status"
                ],
                "bytes": result[
                    "bytes"
                ],
                "contentType": result[
                    "contentType"
                ],
                "location": result[
                    "location"
                ],
                "jsonValid": result[
                    "jsonValid"
                ],
                "error": result[
                    "error"
                ],
            }
        )

        print(
            f"REQUEST {request_count}"
        )
        print("-" * 78)
        print(
            f"Offset: {offset}"
        )
        print(
            f"HTTP: {result['status']}"
        )
        print(
            f"Bytes: {result['bytes']}"
        )
        print(
            "Content-Type: "
            f"{result['contentType']}"
        )
        print(
            f"JSON valid: {result['jsonValid']}"
        )
        print()

        if (
            result[
                "status"
            ]
            != 200
        ):
            print(
                "FAIL: catalog request "
                "did not return HTTP 200."
            )
            return 1

        if not result[
            "jsonValid"
        ]:
            print(
                "FAIL: catalog response "
                "is not valid JSON."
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
                "FAIL: catalog top level "
                "is not an object."
            )
            return 1

        total = payload.get(
            "total"
        )

        returned_from = payload.get(
            "from"
        )

        returned_size = payload.get(
            "size"
        )

        records = payload.get(
            "results"
        )

        if not isinstance(
            records,
            list,
        ):
            print(
                "FAIL: catalog results "
                "array missing."
            )
            return 1

        if expected_total is None:
            expected_total = total

        elif (
            total
            != expected_total
        ):
            print(
                "FAIL: catalog total changed "
                "during pagination."
            )
            return 1

        print(
            "CATALOG PAGE"
        )
        print("-" * 78)
        print(
            f"total: {total}"
        )
        print(
            f"from: {returned_from}"
        )
        print(
            f"size: {returned_size}"
        )
        print(
            f"returned records: {len(records)}"
        )

        titles = []

        for local_index, record in enumerate(
            records
        ):
            if not isinstance(
                record,
                dict,
            ):
                continue

            title = record.get(
                "title"
            )

            code = record.get(
                "code"
            )

            records_count = (
                record.get(
                    "recordsCount"
                )
            )

            titles.append(
                {
                    "catalogIndex": (
                        offset
                        + local_index
                    ),
                    "title": title,
                    "code": code,
                    "recordsCount": (
                        records_count
                    ),
                    "geographicCoverage": (
                        record.get(
                            "geographicCoverage"
                        )
                    ),
                    "themes": record.get(
                        "themes"
                    ),
                }
            )

            inspected_records.append(
                titles[-1]
            )

            if (
                normalized_title(
                    title
                )
                ==
                target_norm
            ):
                found_record = record
                found_page_offset = (
                    offset
                )
                break

        print()
        print("TITLES")
        print("-" * 78)

        for item in titles:
            print(
                f"[{item['catalogIndex']}] "
                f"{item['title']!r}"
            )
            print(
                f"    code={item['code']!r} | "
                f"recordsCount={item['recordsCount']!r}"
            )

        if found_record is not None:
            print()
            print(
                "Exact target found. "
                "STOPPING CATALOG PAGINATION."
            )
            break

        if len(
            records
        ) == 0:
            break

        # Advance only by the explicit number of records returned.
        offset += len(
            records
        )

        if (
            isinstance(
                expected_total,
                int,
            )
            and offset
            >= expected_total
        ):
            break

    # ========================================================
    # TARGET ANALYSIS
    # ========================================================

    exact_match_count = sum(
        1
        for item in inspected_records
        if (
            normalized_title(
                item.get(
                    "title"
                )
            )
            ==
            target_norm
        )
    )

    if found_record is not None:
        distributions = (
            extract_distribution_metadata(
                found_record
            )
        )

        target_summary = {
            "title": found_record.get(
                "title"
            ),
            "code": found_record.get(
                "code"
            ),
            "provider": found_record.get(
                "provider"
            ),
            "providerCode": found_record.get(
                "providerCode"
            ),
            "recordsCount": found_record.get(
                "recordsCount"
            ),
            "geographicCoverage": (
                found_record.get(
                    "geographicCoverage"
                )
            ),
            "geographicArea": (
                found_record.get(
                    "geographicArea"
                )
            ),
            "themes": found_record.get(
                "themes"
            ),
            "updateFrequency": (
                found_record.get(
                    "updateFrequency"
                )
            ),
            "publishedAt": (
                found_record.get(
                    "publishedAt"
                )
            ),
            "lastUpdatedAt": (
                found_record.get(
                    "lastUpdatedAt"
                )
            ),
            "lastPublishedAt": (
                found_record.get(
                    "lastPublishedAt"
                )
            ),
            "language": found_record.get(
                "language"
            ),
            "languageCode": (
                found_record.get(
                    "languageCode"
                )
            ),
            "licence": found_record.get(
                "licence"
            ),
            "licenceCode": (
                found_record.get(
                    "licenceCode"
                )
            ),
            "files": distributions[
                "files"
            ],
            "exports": distributions[
                "exports"
            ],
            "resources": distributions[
                "resources"
            ],
            "explicitDistributionUrls": (
                distributions[
                    "explicitUrls"
                ]
            ),
        }

    else:
        target_summary = None

    # ========================================================
    # DECISION
    # ========================================================

    if (
        found_record is not None
        and exact_match_count == 1
        and isinstance(
            found_record.get(
                "code"
            ),
            str,
        )
        and found_record.get(
            "code"
        )
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_EXACT_DATASET_RESOLVED"
        )

    elif (
        found_record is not None
        and exact_match_count > 1
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_MULTIPLE_EXACT_MATCHES"
        )

    elif (
        isinstance(
            expected_total,
            int,
        )
        and len(
            inspected_records
        )
        >= expected_total
    ):
        status = (
            "FRANCE_ONISEP_HIGHERED_EXACT_DATASET_NOT_FOUND"
        )

    else:
        status = (
            "FRANCE_ONISEP_HIGHERED_CATALOG_RESOLUTION_INCOMPLETE"
        )

    report = {
        "version": "V5.222A",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "system": (
                "ONISEP Open Data API"
            ),
            "catalog": BASE_URL,
        },

        "target": {
            "exactTitle": (
                TARGET_TITLE
            ),
            "exactMatchCount": (
                exact_match_count
            ),
            "resolved": (
                found_record
                is not None
            ),
            "foundAtCatalogOffset": (
                found_page_offset
            ),
            "record": (
                target_summary
            ),
        },

        "catalog": {
            "reportedTotal": (
                expected_total
            ),
            "recordsInspected": len(
                inspected_records
            ),
            "requestsPerformed": (
                request_count
            ),
            "maxRequests": (
                MAX_REQUESTS
            ),
            "pageSize": (
                PAGE_SIZE
            ),
            "requestLog": (
                request_log
            ),
            "inspectedRecords": (
                inspected_records
            ),
        },

        "status": status,

        "constraints": {
            "catalogEndpointOnly": True,
            "httpGets": (
                request_count
            ),
            "httpGetsMax": (
                MAX_REQUESTS
            ),
            "redirects": 0,
            "datasetContentRequests": 0,
            "distributionDownloads": 0,
            "downloadUrlFollowups": 0,
            "programmeCollection": 0,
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

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print()
    print("CATALOG COVERAGE")
    print("-" * 78)
    print(
        f"Reported total: {expected_total}"
    )
    print(
        "Records inspected: "
        f"{len(inspected_records)}"
    )
    print(
        f"Requests performed: {request_count}"
    )
    print(
        f"Exact matches: {exact_match_count}"
    )

    print()
    print("EXACT TARGET")
    print("-" * 78)

    if target_summary is None:
        print("(not found)")

    else:
        print(
            f"Title: "
            f"{target_summary['title']!r}"
        )

        print(
            f"Code: "
            f"{target_summary['code']!r}"
        )

        print(
            f"Provider: "
            f"{target_summary['provider']!r}"
        )

        print(
            "Provider code: "
            f"{target_summary['providerCode']!r}"
        )

        print(
            "Records count: "
            f"{target_summary['recordsCount']!r}"
        )

        print(
            "Geographic coverage: "
            + json.dumps(
                target_summary[
                    "geographicCoverage"
                ],
                ensure_ascii=False,
            )
        )

        print(
            "Themes: "
            + json.dumps(
                target_summary[
                    "themes"
                ],
                ensure_ascii=False,
            )
        )

        print(
            "Last updated: "
            f"{target_summary['lastUpdatedAt']!r}"
        )

    print()
    print("DISTRIBUTIONS")
    print("-" * 78)

    if target_summary is None:
        print("(none)")

    else:
        print(
            "files="
            + json.dumps(
                target_summary[
                    "files"
                ],
                ensure_ascii=False,
            )
        )

        print(
            "exports="
            + json.dumps(
                target_summary[
                    "exports"
                ],
                ensure_ascii=False,
            )
        )

        print(
            "resources="
            + json.dumps(
                target_summary[
                    "resources"
                ],
                ensure_ascii=False,
            )
        )

        print(
            "explicit distribution URLs: "
            f"{len(target_summary['explicitDistributionUrls'])}"
        )

        for item in (
            target_summary[
                "explicitDistributionUrls"
            ]
        ):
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
