#!/usr/bin/env python3

import csv
import hashlib
import io
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path


# ============================================================
# V5.226A — FRANCE ONISEP EXACT CSV HREF PROBE
#
# CORRECTION OF V5.226:
#
# V5.225 exposed TWO distinct contracts:
#
# 1. data-verify:
#    ajax.tpl_lodDataDownload.php
#
# V5.226 called this endpoint and received:
#    HTTP 200
#    5 bytes
#    body = "28580"
#
# This is NOT the CSV distribution.
#
# 2. Explicit download href:
#    ajax.paragraphe.render.php
#    ...
#    action=all
#    format=csv
#
# V5.226A probes ONLY that explicit href.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - exact V5.225 href ONLY
# - ZERO redirects followed
# - ZERO API calls
# - ZERO follow-ups
# - ZERO pagination
# - ZERO normalization
# - ZERO collection dataset write
# - ZERO approval
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - full response NOT persisted
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

DATASET_CODE = "605344579a7d7"

URL = (
    "https://opendata.onisep.fr/"
    "include/ajax/ajax.paragraphe.render.php"
    "?pluginCode=download"
    "&tab=download"
    "&idtf=2"
    "&cms_mode=ON_"
    "&TPL_CODE=TPL_LOD_DATA"
    "&PAR_TPL_IDENTIFIANT=605344579a7d7"
    "&action=all"
    "&format=csv"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5226a-france-onisep-csv-href-probe.json"
)

MAX_BYTES = 30_000_000
MAX_SAMPLE_ROWS = 3
MAX_SAMPLE_VALUE = 700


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


def decode_payload(raw):
    for encoding in (
        "utf-8-sig",
        "utf-8",
        "cp1252",
        "latin-1",
    ):
        try:
            return (
                raw.decode(
                    encoding,
                    errors="strict",
                ),
                encoding,
            )
        except Exception:
            pass

    raise RuntimeError(
        "unable to decode response"
    )


def detect_delimiter(text):
    try:
        dialect = csv.Sniffer().sniff(
            text[:200000],
            delimiters=";,\t|",
        )
        return dialect.delimiter

    except Exception:
        first = (
            text.splitlines()[0]
            if text.splitlines()
            else ""
        )

        candidates = (
            ";",
            ",",
            "\t",
            "|",
        )

        return max(
            candidates,
            key=lambda x: first.count(x),
        )


def lexical_fields(
    fieldnames,
    tokens,
):
    found = []

    for field in fieldnames:
        lower = field.lower()

        if any(
            token in lower
            for token in tokens
        ):
            found.append(field)

    return found


def truncate(value):
    if value is None:
        return None

    value = str(value)

    if len(value) <= MAX_SAMPLE_VALUE:
        return value

    return (
        value[:MAX_SAMPLE_VALUE]
        + "..."
    )


def main():
    print(
        "V5.226A — FRANCE ONISEP "
        "EXACT CSV HREF PROBE"
    )
    print("=" * 78)

    print(f"Dataset code: {DATASET_CODE}")
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  target:                 EXACT CSV HREF ONLY")
    print("  redirects followed:     0")
    print("  API calls:              0")
    print("  follow-ups:             0")
    print("  pagination:             0")
    print("  normalization:          0")
    print("  collection dataset:     0")
    print("  approval:               0")
    print("  provider inference:     0")
    print("  study-level inference:  0")
    print("  language inference:     0")
    print("  full payload persisted: NO")
    print()

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": (
                "text/csv,"
                "application/octet-stream,"
                "text/plain,text/html,*/*"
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
    content_disposition = None
    location = None
    raw = b""
    error = None

    try:
        with opener.open(
            request,
            timeout=120,
        ) as response:
            status = response.status

            content_type = (
                response.headers.get(
                    "Content-Type"
                )
            )

            content_disposition = (
                response.headers.get(
                    "Content-Disposition"
                )
            )

            location = response.headers.get(
                "Location"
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

        content_disposition = (
            exc.headers.get(
                "Content-Disposition"
            )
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
            "FAIL: response exceeded hard probe byte limit."
        )
        return 1

    sha256 = hashlib.sha256(
        raw
    ).hexdigest()

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(
        f"Content-Type: {content_type}"
    )
    print(
        "Content-Disposition: "
        f"{content_disposition!r}"
    )
    print(
        f"Location: {location!r}"
    )

    # ========================================================
    # DECODE / RESPONSE CLASSIFICATION
    # ========================================================

    text = None
    encoding = None
    decode_error = None

    if raw:
        try:
            text, encoding = (
                decode_payload(raw)
            )

        except Exception as exc:
            decode_error = (
                f"{type(exc).__name__}: {exc}"
            )

    prefix = (
        text.lstrip()[:1000].lower()
        if text is not None
        else ""
    )

    html_response = (
        "<html" in prefix
        or "<!doctype html" in prefix
    )

    numeric_response = bool(
        text
        and text.strip().isdigit()
    )

    # ========================================================
    # CSV PARSING ONLY WHEN RESPONSE IS PLAUSIBLE CSV
    # ========================================================

    csv_valid = False
    delimiter = None
    fieldnames = []
    rows = []
    parse_error = None

    if (
        text is not None
        and not html_response
        and not numeric_response
    ):
        try:
            delimiter = (
                detect_delimiter(text)
            )

            reader = csv.DictReader(
                io.StringIO(text),
                delimiter=delimiter,
            )

            if reader.fieldnames:
                fieldnames = [
                    str(value).strip()
                    for value
                    in reader.fieldnames
                ]

                rows = list(reader)

                csv_valid = (
                    len(fieldnames) > 1
                    and len(rows) > 0
                )

        except Exception as exc:
            parse_error = (
                f"{type(exc).__name__}: "
                f"{exc}"
            )

    # ========================================================
    # FIELD SIGNALS
    # ========================================================

    signals = {
        "action_identity": lexical_fields(
            fieldnames,
            (
                "action",
                "identifiant action",
                "id action",
            ),
        ),

        "formation_identity": lexical_fields(
            fieldnames,
            (
                "identifiant formation",
                "id formation",
                "formation",
            ),
        ),

        "provider": lexical_fields(
            fieldnames,
            (
                "établissement",
                "etablissement",
                "lieu d'enseignement",
                "lieu enseignement",
                "uai",
            ),
        ),

        "study_level": lexical_fields(
            fieldnames,
            (
                "niveau",
                "diplôme",
                "diplome",
                "type de formation",
            ),
        ),

        "study_language": lexical_fields(
            fieldnames,
            (
                "langue",
            ),
        ),

        "duration": lexical_fields(
            fieldnames,
            (
                "durée",
                "duree",
            ),
        ),

        "credits": lexical_fields(
            fieldnames,
            (
                "ects",
                "crédit",
                "credit",
            ),
        ),
    }

    # ========================================================
    # SAMPLES
    # ========================================================

    samples = []

    for row in rows[
        :MAX_SAMPLE_ROWS
    ]:
        samples.append(
            {
                str(key): truncate(
                    value
                )
                for key, value
                in row.items()
            }
        )

    # ========================================================
    # DECISION
    # ========================================================

    if (
        status == 200
        and csv_valid
        and signals["formation_identity"]
        and signals["provider"]
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_CSV_HREF_PROBE_PASS"
        )

    elif (
        status == 200
        and csv_valid
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_CSV_HREF_STRUCTURE_NEEDS_REVIEW"
        )

    elif (
        status in {
            301,
            302,
            303,
            307,
            308,
        }
        and location
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_CSV_REDIRECT_TARGET_FOUND"
        )

    elif (
        status == 200
        and html_response
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_CSV_HREF_HTML_RESPONSE"
        )

    elif (
        status == 200
        and numeric_response
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_CSV_HREF_NUMERIC_RESPONSE"
        )

    else:
        result_status = (
            "FRANCE_ONISEP_HIGHERED_CSV_HREF_PROBE_FAILED"
        )

    report = {
        "version": "V5.226A",

        "country": "France",
        "countryCode": "FR",

        "datasetCode": (
            DATASET_CODE
        ),

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "contentDisposition": (
                content_disposition
            ),
            "location": location,
            "error": error,
            "sha256": sha256,
        },

        "response": {
            "encoding": encoding,
            "decodeError": (
                decode_error
            ),
            "htmlResponse": (
                html_response
            ),
            "numericResponse": (
                numeric_response
            ),
            "numericValue": (
                text.strip()
                if numeric_response
                else None
            ),
        },

        "csv": {
            "valid": csv_valid,
            "delimiter": delimiter,
            "rowCount": (
                len(rows)
                if csv_valid
                else None
            ),
            "fieldCount": len(
                fieldnames
            ),
            "fields": fieldnames,
            "parseError": (
                parse_error
            ),
        },

        "lexicalSignals": (
            signals
        ),

        "samples": samples,

        "status": result_status,

        "constraints": {
            "httpGets": 1,
            "redirectsFollowed": 0,
            "apiCalls": 0,
            "followups": 0,
            "pagination": 0,
            "normalization": 0,
            "collectionDatasetWritten": False,
            "approval": 0,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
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

    # ========================================================
    # TERMINAL SUMMARY
    # ========================================================

    print()
    print("RESPONSE CLASSIFICATION")
    print("-" * 78)
    print(
        f"Encoding: {encoding!r}"
    )
    print(
        f"HTML response: {html_response}"
    )
    print(
        f"Numeric response: {numeric_response}"
    )

    if numeric_response:
        print(
            f"Numeric value: {text.strip()!r}"
        )

    print()
    print("CSV STRUCTURE")
    print("-" * 78)
    print(
        f"CSV valid: {csv_valid}"
    )
    print(
        f"Delimiter: {delimiter!r}"
    )
    print(
        f"Rows: {len(rows) if csv_valid else None}"
    )
    print(
        f"Fields: {len(fieldnames)}"
    )

    for field in fieldnames:
        print(field)

    print()
    print("LEXICAL SIGNALS")
    print("-" * 78)

    for key, values in signals.items():
        print(
            f"{key}: "
            + (
                ", ".join(values)
                if values
                else "(none)"
            )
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
    print(f"SHA256: {sha256}")
    print()
    print(f"Status: {result_status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("FULL RESPONSE NOT persisted.")
    print("NO redirect followed.")
    print("NO follow-up performed.")
    print("NO collection dataset created.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
