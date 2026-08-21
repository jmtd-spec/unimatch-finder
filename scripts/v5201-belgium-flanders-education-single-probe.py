#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

# ============================================================
# V5.201 — BELGIUM FLANDERS EDUCATION SINGLE PROBE
#
# PRECONDITION:
# V5.200 = BELGIUM_FLANDERS_API_CANDIDATE_FOUND
#
# OFFICIAL ENDPOINT EXPLICITLY FOUND IN APPLICATION JS:
# /api/education
#
# JS CONTRACT:
# GET /api/education
# params include:
#   page
#   size
#
# PURPOSE:
# Inspect ONE programme result and pagination metadata.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET max
# - ZERO redirects
# - page = 0 ONLY
# - size = 1 ONLY
# - ZERO pagination
# - ZERO follow-up requests
# - ZERO detail requests
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - full bulk dataset NOT persisted
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

BASE_URL = (
    "https://www.hogeronderwijsregister.be/"
    "api/education"
)

PARAMS = {
    "page": "0",
    "size": "1",
}

URL = (
    BASE_URL
    + "?"
    + urllib.parse.urlencode(PARAMS)
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5201-belgium-flanders-education-single-probe.json"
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


def classify_structure(payload):
    result = {
        "topType": type(payload).__name__,
        "recordPath": None,
        "recordCount": 0,
        "paginationFields": {},
    }

    records = []

    if isinstance(payload, list):
        records = payload
        result["recordPath"] = "$"

    elif isinstance(payload, dict):
        for key in (
            "content",
            "results",
            "items",
            "data",
            "records",
        ):
            value = payload.get(key)

            if isinstance(value, list):
                records = value
                result["recordPath"] = f"$.{key}"
                break

        pagination_keys = (
            "totalElements",
            "totalPages",
            "number",
            "size",
            "numberOfElements",
            "first",
            "last",
            "page",
            "pageSize",
            "total",
            "count",
        )

        for key in pagination_keys:
            if key in payload:
                result[
                    "paginationFields"
                ][key] = payload[key]

    result["recordCount"] = len(records)

    return result, records


def field_inventory(record):
    inventory = {}

    if not isinstance(record, dict):
        return inventory

    for key, value in sorted(record.items()):
        inventory[key] = {
            "type": type(value).__name__,
            "null": value is None,
        }

    return inventory


def signal_fields(record):
    if not isinstance(record, dict):
        return {}

    keys = list(record.keys())

    lower_map = {
        str(key).lower(): key
        for key in keys
    }

    signals = {}

    concepts = {
        "programme_id": (
            "id",
            "educationid",
            "education_id",
            "opleidingid",
            "opleiding_id",
            "code",
        ),
        "programme_title": (
            "name",
            "title",
            "educationname",
            "education_name",
            "opleiding",
            "naam",
        ),
        "institution": (
            "institution",
            "institutionname",
            "institution_name",
            "instelling",
            "instellingnaam",
        ),
        "degree": (
            "degree",
            "degreeid",
            "degree_id",
            "graad",
        ),
        "study_field": (
            "studyfield",
            "studyfieldid",
            "study_field",
            "studiegebied",
        ),
        "language": (
            "language",
            "educationlanguage",
            "educationlanguages",
            "taal",
        ),
        "location": (
            "location",
            "locations",
            "campus",
            "city",
            "plaats",
        ),
        "academic_year": (
            "academicyear",
            "academic_year",
            "year",
            "academiejaar",
        ),
    }

    for concept, candidates in concepts.items():
        matched = []

        for candidate in candidates:
            if candidate in lower_map:
                matched.append(
                    lower_map[candidate]
                )

        if matched:
            signals[concept] = matched

    return signals


def main():
    print(
        "V5.201 — BELGIUM FLANDERS "
        "EDUCATION SINGLE PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  redirects:              0")
    print("  page:                   0 ONLY")
    print("  size:                   1 ONLY")
    print("  pagination:             0")
    print("  follow-up requests:     0")
    print("  detail requests:        0")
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
            "Accept": "application/json",
        },
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    try:
        with opener.open(
            request,
            timeout=45,
        ) as response:
            http_status = response.status
            content_type = response.headers.get(
                "Content-Type"
            )

            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        http_status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )

        try:
            raw = exc.read(
                MAX_BYTES + 1
            )
        except Exception:
            raw = b""

    except Exception as exc:
        print(
            "FAIL: request error: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: response exceeded "
            "hard safety limit."
        )
        return 1

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")

    try:
        payload = json.loads(
            raw.decode(
                "utf-8",
                errors="strict",
            )
        )
        json_valid = True

    except Exception:
        payload = None
        json_valid = False

    print(f"JSON valid: {json_valid}")

    if not json_valid:
        report = {
            "version": "V5.201",
            "country": "Belgium",
            "countryCode": "BE",
            "community": "Flanders",
            "source": (
                "Hogeronderwijsregister"
            ),
            "url": URL,
            "http": {
                "status": http_status,
                "bytes": len(raw),
                "contentType": content_type,
            },
            "jsonValid": False,
            "status": (
                "BELGIUM_FLANDERS_EDUCATION_"
                "PROBE_FAILED"
            ),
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
        print(
            "Status: "
            "BELGIUM_FLANDERS_EDUCATION_"
            "PROBE_FAILED"
        )
        print(f"Saved: {OUT_PATH}")
        return 0

    structure, records = (
        classify_structure(payload)
    )

    sample = (
        records[0]
        if records
        else None
    )

    fields = field_inventory(sample)
    signals = signal_fields(sample)

    print()
    print("STRUCTURE")
    print("-" * 78)
    print(
        f"Top type: {structure['topType']}"
    )
    print(
        f"Record path: "
        f"{structure['recordPath']}"
    )
    print(
        f"Returned records: "
        f"{structure['recordCount']}"
    )

    print()
    print("PAGINATION METADATA")
    print("-" * 78)

    if structure["paginationFields"]:
        for key, value in (
            structure[
                "paginationFields"
            ].items()
        ):
            print(f"{key}: {value}")
    else:
        print("(none)")

    print()
    print("SAMPLE FIELDS")
    print("-" * 78)

    if fields:
        for key, metadata in fields.items():
            print(
                f"{key}: "
                f"{metadata['type']}"
                + (
                    " | NULL"
                    if metadata["null"]
                    else ""
                )
            )
    else:
        print("(none)")

    print()
    print("USEFUL SIGNALS")
    print("-" * 78)

    if signals:
        for concept, matched in (
            signals.items()
        ):
            print(
                f"{concept}: "
                + ", ".join(matched)
            )
    else:
        print("(none)")

    print()
    print("SAMPLE RECORD")
    print("-" * 78)

    if sample is not None:
        print(
            json.dumps(
                sample,
                ensure_ascii=False,
                separators=(",", ":"),
            )[:12000]
        )
    else:
        print("(none)")

    total_signal = any(
        key in structure["paginationFields"]
        for key in (
            "totalElements",
            "total",
            "count",
        )
    )

    if (
        http_status == 200
        and records
        and isinstance(sample, dict)
    ):
        if total_signal:
            status = (
                "BELGIUM_FLANDERS_EDUCATION_"
                "PROBE_PASS"
            )
        else:
            status = (
                "BELGIUM_FLANDERS_EDUCATION_"
                "STRUCTURE_PASS"
            )
    else:
        status = (
            "BELGIUM_FLANDERS_EDUCATION_"
            "PROBE_NEEDS_REVIEW"
        )

    report = {
        "version": "V5.201",
        "country": "Belgium",
        "countryCode": "BE",
        "community": "Flanders",
        "source": "Hogeronderwijsregister",
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
        },

        "jsonValid": json_valid,
        "structure": structure,
        "sampleFields": fields,
        "usefulSignals": signals,
        "sampleRecord": sample,
        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "page": 0,
            "size": 1,
            "pagination": 0,
            "followupRequests": 0,
            "detailRequests": 0,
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
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO pagination performed.")
    print("NO detail endpoint called.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
