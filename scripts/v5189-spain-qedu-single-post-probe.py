#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

# ============================================================
# V5.189 — SPAIN QEDU SINGLE POST STRUCTURE PROBE
#
# OFFICIAL ENDPOINT EXPLICITLY RESOLVED IN V5.188:
# https://www.ciencia.gob.es/home/qedu/main/zona02/0
#
# OFFICIAL AJAX CONTRACT:
# POST
# action=tarjeta
# offset=0
# consulta=
# niveles=
# ambitos=
#
# HARD GATES:
# - EXACTLY ONE HTTP POST max
# - ZERO redirects
# - offset = 0 ONLY
# - ZERO pagination
# - ZERO follow-up requests
# - ZERO detail requests
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - full payload NOT persisted
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://www.ciencia.gob.es/"
    "home/qedu/main/zona02/0"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5189-spain-qedu-single-post-probe.json"
)

MAX_SAMPLE_RECORDS = 3
MAX_SAMPLE_STRING = 500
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


def truncate(value):
    if isinstance(value, str):
        if len(value) > MAX_SAMPLE_STRING:
            return (
                value[:MAX_SAMPLE_STRING]
                + "..."
            )
        return value

    if isinstance(value, list):
        return [
            truncate(item)
            for item in value[:10]
        ]

    if isinstance(value, dict):
        return {
            str(key): truncate(val)
            for key, val in list(
                value.items()
            )[:60]
        }

    return value


def main():
    print(
        "V5.189 — SPAIN QEDU SINGLE POST "
        "STRUCTURE PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP POSTs max:          1")
    print("  redirects:               0")
    print("  offset:                  0 ONLY")
    print("  pagination:              0")
    print("  follow-up requests:      0")
    print("  detail requests:         0")
    print("  collection:              0")
    print("  normalization:           0")
    print("  approval:                0")
    print("  full payload persisted:  NO")
    print()

    form = {
        "action": "tarjeta",
        "offset": "0",
        "consulta": "",
        "niveles": "",
        "ambitos": "",
    }

    encoded = urllib.parse.urlencode(
        form
    ).encode("utf-8")

    request = urllib.request.Request(
        URL,
        data=encoded,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": (
                "application/json,"
                "text/plain,*/*"
            ),
            "Content-Type": (
                "application/x-www-form-urlencoded; "
                "charset=UTF-8"
            ),
            "X-Requested-With": (
                "XMLHttpRequest"
            ),
            "Referer": (
                "https://www.ciencia.gob.es/qedu/"
            ),
        },
        method="POST",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    http_status = None
    content_type = None
    raw = b""
    error = None

    # ========================================================
    # THE ONE AND ONLY NETWORK REQUEST
    # ========================================================
    try:
        with opener.open(
            request,
            timeout=60,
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

        error = f"HTTPError: {exc}"

    except Exception as exc:
        error = (
            f"{type(exc).__name__}: {exc}"
        )

    truncated = len(raw) > MAX_BYTES

    if truncated:
        raw = raw[:MAX_BYTES]

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")

    payload = None
    json_valid = False

    if raw:
        try:
            payload = json.loads(
                raw.decode("utf-8")
            )
            json_valid = True
        except Exception as exc:
            error = error or (
                "JSON parse error: "
                f"{type(exc).__name__}: {exc}"
            )

    print(f"JSON valid: {json_valid}")

    # --------------------------------------------------------
    # Structure only
    # --------------------------------------------------------

    top_type = (
        type(payload).__name__
        if json_valid
        else None
    )

    records = None

    if isinstance(payload, list):
        records = payload

    elif isinstance(payload, dict):
        # Only accept an explicit single top-level array.
        arrays = [
            (key, value)
            for key, value in payload.items()
            if isinstance(value, list)
        ]

        if len(arrays) == 1:
            records = arrays[0][1]

    record_count = (
        len(records)
        if isinstance(records, list)
        else None
    )

    object_records = (
        sum(
            isinstance(item, dict)
            for item in records
        )
        if isinstance(records, list)
        else 0
    )

    fields = {}

    if isinstance(records, list):
        for item in records:
            if not isinstance(item, dict):
                continue

            for key in item.keys():
                fields[key] = (
                    fields.get(key, 0) + 1
                )

    fields = dict(
        sorted(
            fields.items(),
            key=lambda item: (
                -item[1],
                item[0],
            ),
        )
    )

    samples = []

    if isinstance(records, list):
        for item in records[
            :MAX_SAMPLE_RECORDS
        ]:
            samples.append(
                truncate(item)
            )

    # --------------------------------------------------------
    # Explicit useful-field signals
    # --------------------------------------------------------

    lower_fields = {
        key.lower()
        for key in fields
    }

    useful_signals = {
        "title": any(
            key in lower_fields
            for key in (
                "titulacion",
                "titulo",
                "nombre",
            )
        ),
        "university": any(
            key in lower_fields
            for key in (
                "nombreuniversidad",
                "universidad",
                "coduniv",
            )
        ),
        "centre": any(
            key in lower_fields
            for key in (
                "nombrecentro",
                "codcentro",
                "tipocentro",
            )
        ),
        "level": any(
            key in lower_fields
            for key in (
                "nivel",
                "tipoestudio",
            )
        ),
        "credits": any(
            key in lower_fields
            for key in (
                "creditos",
                "ects",
            )
        ),
        "modality": any(
            key in lower_fields
            for key in (
                "modalidad",
                "presencialidad",
            )
        ),
        "language": any(
            key in lower_fields
            for key in (
                "idioma",
                "idiomaextranjero",
            )
        ),
        "programme_code": any(
            key in lower_fields
            for key in (
                "codtit",
                "codtitulo",
                "codigo",
            )
        ),
    }

    if (
        http_status == 200
        and json_valid
        and isinstance(records, list)
        and record_count
        and object_records == record_count
    ):
        status = (
            "SPAIN_QEDU_POST_PROBE_PASS"
        )
    else:
        status = (
            "SPAIN_QEDU_POST_PROBE_NEEDS_REVIEW"
        )

    report = {
        "version": "V5.189",
        "country": "Spain",
        "countryCode": "ES",
        "source": "QEDU",

        "request": {
            "url": URL,
            "method": "POST",
            "form": form,
        },

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
            "jsonValid": json_valid,
        },

        "structure": {
            "topType": top_type,
            "recordCount": record_count,
            "objectRecords": object_records,
            "fields": fields,
            "usefulSignals": useful_signals,
        },

        "sampleRecords": samples,

        "error": error,

        "status": status,

        "constraints": {
            "httpPosts": 1,
            "redirects": 0,
            "offset": 0,
            "pagination": 0,
            "followups": 0,
            "detailRequests": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "fullPayloadPersisted": False,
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
    print(f"Record count: {record_count}")
    print(
        f"Object records: {object_records}"
    )

    print()
    print("FIELDS")
    print("-" * 78)

    if fields:
        for key, count in fields.items():
            print(
                f"{key}: {count}"
            )
    else:
        print("(none)")

    print()
    print("USEFUL SIGNALS")
    print("-" * 78)

    for key, value in useful_signals.items():
        print(
            f"{key}: {value}"
        )

    print()
    print("SAMPLE RECORDS")
    print("-" * 78)

    if samples:
        for index, sample in enumerate(
            samples,
            1,
        ):
            print(
                f"[{index}] "
                + json.dumps(
                    sample,
                    ensure_ascii=False,
                    separators=(",", ":"),
                )
            )
    else:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO pagination performed.")
    print("NO detail endpoint called.")
    print("NO collection performed.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
