#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

# ============================================================
# V5.191 — SPAIN QEDU DEFAULT GRADO POST PROBE
#
# VALIDATED INPUTS:
# V5.188:
#   endpoint =
#   https://www.ciencia.gob.es/home/qedu/main/zona02/0
#
# V5.190:
#   niveles = "'GRADO'"
#   ambitos = ""
#
# These values reproduce the explicit default UI state.
#
# HARD GATES:
# - EXACTLY ONE HTTP POST max
# - ZERO redirects
# - action=tarjeta ONLY
# - offset=0 ONLY
# - niveles="'GRADO'" ONLY
# - ambitos="" ONLY
# - ZERO pagination
# - ZERO follow-up requests
# - ZERO detail requests
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - full response NOT persisted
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
    "v5191-spain-qedu-default-grado-post-probe.json"
)

MAX_BYTES = 5_000_000
MAX_SAMPLE_RECORDS = 3
MAX_SAMPLE_STRING = 700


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
            )[:100]
        }

    return value


def main():
    print(
        "V5.191 — SPAIN QEDU DEFAULT GRADO POST PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("VALIDATED REQUEST:")
    print("  action:   tarjeta")
    print("  offset:   0")
    print("  consulta: ''")
    print('  niveles:  "\'GRADO\'"')
    print("  ambitos:  ''")
    print()
    print("HARD GATE:")
    print("  HTTP POSTs max:          1")
    print("  redirects:               0")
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
        "niveles": "'GRADO'",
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

        error = (
            f"HTTPError: {exc}"
        )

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
    # STRUCTURE
    # --------------------------------------------------------

    top_type = (
        type(payload).__name__
        if json_valid
        else None
    )

    records = None
    record_path = None

    if isinstance(payload, list):
        records = payload
        record_path = "$"

    elif isinstance(payload, dict):
        arrays = [
            (key, value)
            for key, value in payload.items()
            if isinstance(value, list)
        ]

        if len(arrays) == 1:
            record_path = (
                f"$.{arrays[0][0]}"
            )
            records = arrays[0][1]

    record_count = (
        len(records)
        if isinstance(records, list)
        else None
    )

    object_record_count = (
        sum(
            isinstance(item, dict)
            for item in records
        )
        if isinstance(records, list)
        else 0
    )

    non_object_record_count = (
        record_count - object_record_count
        if isinstance(record_count, int)
        else None
    )

    # --------------------------------------------------------
    # FIELD PRESENCE
    # --------------------------------------------------------

    field_presence = {}

    if isinstance(records, list):
        for item in records:
            if not isinstance(item, dict):
                continue

            for key in item.keys():
                field_presence[key] = (
                    field_presence.get(
                        key,
                        0,
                    )
                    + 1
                )

    field_presence = dict(
        sorted(
            field_presence.items(),
            key=lambda item: (
                -item[1],
                item[0],
            ),
        )
    )

    lower_fields = {
        key.lower()
        for key in field_presence
    }

    useful_signals = {
        "programme_title": (
            "titulacion" in lower_fields
        ),

        "programme_code": any(
            key in lower_fields
            for key in (
                "codtit",
                "codtitulo",
                "codigo",
            )
        ),

        "study_level": (
            "nivel" in lower_fields
        ),

        "university_name": (
            "nombreuniversidad"
            in lower_fields
        ),

        "university_code": any(
            key in lower_fields
            for key in (
                "coduniv",
                "coduni",
            )
        ),

        "centre_name": (
            "nombrecentro"
            in lower_fields
        ),

        "centre_code": (
            "codcentro"
            in lower_fields
        ),

        "centre_type": (
            "tipocentro"
            in lower_fields
        ),

        "credits": (
            "creditos"
            in lower_fields
        ),

        "modality": (
            "modalidad"
            in lower_fields
        ),

        "language_signal": any(
            key in lower_fields
            for key in (
                "idioma",
                "idiomaextranjero",
            )
        ),

        "autonomous_region": (
            "ccaa"
            in lower_fields
        ),

        "province": (
            "provincia"
            in lower_fields
        ),

        "programme_url": (
            "enlace"
            in lower_fields
        ),
    }

    # --------------------------------------------------------
    # SAMPLE ONLY
    # --------------------------------------------------------

    samples = []

    if isinstance(records, list):
        for item in records[
            :MAX_SAMPLE_RECORDS
        ]:
            samples.append(
                truncate(item)
            )

    # --------------------------------------------------------
    # IDENTITY CANDIDATES — discovery only
    # --------------------------------------------------------

    identity_candidate_fields = [
        field
        for field in field_presence
        if field.lower() in {
            "codtit",
            "codtitulo",
            "codcentro",
            "coduniv",
            "coduni",
            "codigo",
            "id",
        }
    ]

    # --------------------------------------------------------
    # DECISION
    # --------------------------------------------------------

    if (
        http_status == 200
        and json_valid
        and isinstance(records, list)
        and record_count is not None
        and record_count > 0
        and object_record_count == record_count
    ):
        status = (
            "SPAIN_QEDU_DEFAULT_GRADO_PROBE_PASS"
        )

    else:
        status = (
            "SPAIN_QEDU_DEFAULT_GRADO_PROBE_NEEDS_REVIEW"
        )

    report = {
        "version": "V5.191",
        "country": "Spain",
        "countryCode": "ES",
        "source": "QEDU",

        "request": {
            "url": URL,
            "method": "POST",
            "form": form,
            "basis": {
                "endpoint": "V5.188",
                "defaultFilters": "V5.190",
            },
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
            "recordPath": record_path,
            "recordCount": record_count,
            "objectRecordCount": (
                object_record_count
            ),
            "nonObjectRecordCount": (
                non_object_record_count
            ),
        },

        "fieldPresence": (
            field_presence
        ),

        "usefulSignals": (
            useful_signals
        ),

        "identityCandidateFields": (
            identity_candidate_fields
        ),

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
    print(
        f"Top type: {top_type}"
    )
    print(
        f"Record path: {record_path}"
    )
    print(
        f"Record count: {record_count}"
    )
    print(
        "Object records: "
        f"{object_record_count}"
    )
    print(
        "Non-object records: "
        f"{non_object_record_count}"
    )

    print()
    print("FIELDS")
    print("-" * 78)

    if field_presence:
        for key, count in (
            field_presence.items()
        ):
            print(
                f"{key}: {count}"
            )
    else:
        print("(none)")

    print()
    print("USEFUL SIGNALS")
    print("-" * 78)

    for key, value in (
        useful_signals.items()
    ):
        print(
            f"{key}: {value}"
        )

    print()
    print("IDENTITY CANDIDATE FIELDS")
    print("-" * 78)

    if identity_candidate_fields:
        for value in (
            identity_candidate_fields
        ):
            print(value)
    else:
        print("(none)")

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
    print("NO detail request performed.")
    print("NO collection performed.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
