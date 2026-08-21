#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.173F — AUSTRIA "STUDIENGÄNGE (MIT ALLEN DETAILS)" PROBE
#
# APPROVED TARGET:
# https://extapp.noc-science.at/apex/shibb/api/v1/studien
#
# HARD GATES:
# - EXACTLY ONE distribution request max
# - ZERO pagination
# - ZERO follow-up requests
# - ZERO provider/programme collection
# - ZERO normalization
# - ZERO approval
# - ZERO production dataset writes
# - frozen countries untouched
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
#
# The full response is NOT persisted.
# Only structural discovery metadata + tiny samples are saved.
# ============================================================

URL = "https://extapp.noc-science.at/apex/shibb/api/v1/studien"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5173f-austria-studien-distribution-probe.json"
)

MAX_SAMPLE_RECORDS = 3
MAX_SAMPLE_STRING = 500


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    """
    Prevent redirects from causing a second HTTP request.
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


def truncate(value):
    if isinstance(value, str):
        if len(value) > MAX_SAMPLE_STRING:
            return value[:MAX_SAMPLE_STRING] + "..."
        return value

    if isinstance(value, list):
        return [truncate(v) for v in value[:10]]

    if isinstance(value, dict):
        return {
            str(k): truncate(v)
            for k, v in list(value.items())[:40]
        }

    return value


def describe_value(value):
    if isinstance(value, dict):
        return {
            "type": "object",
            "keys": list(value.keys())[:100],
            "key_count": len(value),
        }

    if isinstance(value, list):
        return {
            "type": "array",
            "length": len(value),
            "first_item_type": (
                type(value[0]).__name__
                if value
                else None
            ),
        }

    return {
        "type": type(value).__name__,
    }


def find_record_array(payload):
    """
    Identify an explicit programme-record array without inferring semantics.

    Accepted:
    - top-level JSON array
    - a top-level object containing an array value

    If several arrays exist, report all of them and select none unless
    there is only one obvious array candidate.
    """

    if isinstance(payload, list):
        return {
            "path": "$",
            "records": payload,
            "candidate_arrays": [
                {
                    "path": "$",
                    "length": len(payload),
                }
            ],
        }

    if not isinstance(payload, dict):
        return {
            "path": None,
            "records": None,
            "candidate_arrays": [],
        }

    candidates = []

    for key, value in payload.items():
        if isinstance(value, list):
            candidates.append(
                {
                    "path": f"$.{key}",
                    "length": len(value),
                    "key": key,
                }
            )

    if len(candidates) == 1:
        key = candidates[0]["key"]

        return {
            "path": f"$.{key}",
            "records": payload[key],
            "candidate_arrays": candidates,
        }

    return {
        "path": None,
        "records": None,
        "candidate_arrays": candidates,
    }


def collect_field_presence(records):
    """
    Structural audit only.

    Reports explicit keys and how often they occur in the sample/response.
    Does not infer study level, language, provider, field, etc.
    """

    if not isinstance(records, list):
        return {}

    counts = {}

    for record in records:
        if not isinstance(record, dict):
            continue

        for key in record.keys():
            counts[key] = counts.get(key, 0) + 1

    return dict(
        sorted(
            counts.items(),
            key=lambda item: (-item[1], item[0]),
        )
    )


def main():
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)

    print(
        "V5.173F — AUSTRIA STUDIENGÄNGE "
        "(MIT ALLEN DETAILS) DISTRIBUTION PROBE"
    )
    print("=" * 74)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  distribution requests max: 1")
    print("  pagination:                0")
    print("  follow-up requests:        0")
    print("  collection:                0")
    print("  normalization:             0")
    print("  approval:                  0")
    print("  full payload persisted:    NO")
    print()

    request = urllib.request.Request(
        URL,
        headers={
            "Accept": "application/json",
            "User-Agent": "UniMatch-Finder-V5.173F/1.0",
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    http_status = None
    response_headers = {}
    body = b""
    error = None

    # ========================================================
    # THE ONE AND ONLY NETWORK REQUEST
    # ========================================================
    try:
        with opener.open(request, timeout=60) as response:
            http_status = response.status
            response_headers = dict(
                response.headers.items()
            )
            body = response.read()

    except urllib.error.HTTPError as exc:
        http_status = exc.code

        if exc.headers:
            response_headers = dict(
                exc.headers.items()
            )

        try:
            body = exc.read()
        except Exception:
            body = b""

        if 300 <= exc.code < 400:
            error = (
                "Redirect refused by hard gate; "
                "no second request performed."
            )
        else:
            error = f"HTTPError: {exc}"

    except Exception as exc:
        error = (
            f"{type(exc).__name__}: {exc}"
        )

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(body)}")
    print(
        "Content-Type: "
        f"{response_headers.get('Content-Type')}"
    )

    payload = None
    json_valid = False

    if body:
        try:
            payload = json.loads(
                body.decode("utf-8")
            )
            json_valid = True

        except Exception as exc:
            error = error or (
                "JSON parse error: "
                f"{type(exc).__name__}: {exc}"
            )

    print(f"JSON valid: {json_valid}")

    top_level = (
        describe_value(payload)
        if json_valid
        else None
    )

    record_detection = (
        find_record_array(payload)
        if json_valid
        else {
            "path": None,
            "records": None,
            "candidate_arrays": [],
        }
    )

    record_path = record_detection["path"]
    records = record_detection["records"]
    array_candidates = record_detection[
        "candidate_arrays"
    ]

    record_count = (
        len(records)
        if isinstance(records, list)
        else None
    )

    object_record_count = 0
    non_object_record_count = 0

    if isinstance(records, list):
        for item in records:
            if isinstance(item, dict):
                object_record_count += 1
            else:
                non_object_record_count += 1

    field_presence = collect_field_presence(
        records
    )

    samples = []

    if isinstance(records, list):
        for item in records[:MAX_SAMPLE_RECORDS]:
            samples.append(
                truncate(item)
            )

    if (
        http_status == 200
        and json_valid
        and isinstance(records, list)
        and record_count > 0
        and object_record_count > 0
    ):
        status = (
            "AUSTRIA_BULK_PROGRAMME_JSON_PROBE_PASS"
        )

    elif (
        http_status == 200
        and json_valid
        and array_candidates
        and record_path is None
    ):
        status = (
            "AUSTRIA_JSON_STRUCTURE_NEEDS_REVIEW"
        )

    else:
        status = (
            "AUSTRIA_BULK_PROGRAMME_JSON_PROBE_FAIL"
        )

    output = {
        "version": "V5.173F",
        "country": "Austria",
        "source": {
            "catalog": "data.gv.at",
            "distribution_title": (
                "Studiengänge (mit allen Details)"
            ),
            "url": URL,
        },
        "constraints": {
            "distribution_requests_max": 1,
            "actual_network_requests": 1,
            "pagination": 0,
            "follow_up_requests": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "full_payload_persisted": False,
            "frozen_countries_touched": False,
            "supabase_touched": False,
            "app_tsx_touched": False,
            "matching_touched": False,
        },
        "http": {
            "status": http_status,
            "bytes": len(body),
            "content_type": response_headers.get(
                "Content-Type"
            ),
            "location": response_headers.get(
                "Location"
            ),
        },
        "json_valid": json_valid,
        "error": error,
        "top_level": top_level,
        "record_array_path": record_path,
        "candidate_arrays": array_candidates,
        "record_count": record_count,
        "object_record_count": object_record_count,
        "non_object_record_count": (
            non_object_record_count
        ),
        "explicit_field_presence": field_presence,
        "sample_records": samples,
        "status": status,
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
    print("STRUCTURE")
    print("-" * 74)
    print(
        "Top level: "
        f"{json.dumps(top_level, ensure_ascii=False)}"
    )
    print(
        f"Record array path: {record_path}"
    )
    print(
        f"Candidate arrays: {array_candidates}"
    )
    print(
        f"Record count: {record_count}"
    )
    print(
        f"Object records: {object_record_count}"
    )
    print(
        "Non-object records: "
        f"{non_object_record_count}"
    )

    print()
    print("EXPLICIT FIELDS")
    print("-" * 74)

    if field_presence:
        for key, count in field_presence.items():
            print(f"{key}: {count}")
    else:
        print("(none detected)")

    print()
    print("SAMPLE RECORDS")
    print("-" * 74)

    for index, sample in enumerate(samples):
        print(
            f"[{index}] "
            + json.dumps(
                sample,
                ensure_ascii=False,
                separators=(",", ":"),
            )
        )

    if not samples:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print(
        "NO normalization performed."
    )
    print(
        "NO provider mapping performed."
    )
    print(
        "NO study level/language inference performed."
    )
    print(
        "NO collection dataset created."
    )

    return 0


if __name__ == "__main__":
    sys.exit(main())
