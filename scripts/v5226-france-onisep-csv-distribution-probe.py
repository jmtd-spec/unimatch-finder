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
# V5.226 — FRANCE ONISEP OFFICIAL CSV DISTRIBUTION PROBE
#
# PRECONDITION:
# V5.225 =
# FRANCE_ONISEP_EXPLICIT_DISTRIBUTION_CANDIDATES_FOUND
#
# EXACT DATASET:
# Idéo-Actions de formation initiale-
# Univers enseignement supérieur
#
# DATASET CODE:
# 605344579a7d7
#
# EXPLICIT CSV DOWNLOAD CONTRACT FROM V5.225:
#
# data-verify:
# /include/ajax/ajax.tpl_lodDataDownload.php
# ?pluginCode=download
# &tab=download
# &idtf=2
# &cms_mode=ON_
# &TPL_CODE=TPL_LOD_DATA
# &PAR_TPL_IDENTIFIANT=605344579a7d7
# &action=all
# &format=csv
#
# PURPOSE:
# Probe ONE official CSV distribution and inspect:
# - response type
# - CSV validity
# - header fields
# - tiny samples
# - explicit identity/provider/language/level signals
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACT CSV distribution contract ONLY
# - ZERO redirects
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
    "include/ajax/ajax.tpl_lodDataDownload.php"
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
    "v5226-france-onisep-csv-distribution-probe.json"
)

# Structural probe only.
# Do not retain the payload.
MAX_BYTES = 20_000_000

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


def decode_payload(raw):
    attempts = (
        "utf-8-sig",
        "utf-8",
        "cp1252",
        "latin-1",
    )

    errors = []

    for encoding in attempts:
        try:
            return (
                raw.decode(
                    encoding,
                    errors="strict",
                ),
                encoding,
            )

        except Exception as exc:
            errors.append(
                f"{encoding}: {exc}"
            )

    raise RuntimeError(
        "unable to decode response: "
        + " | ".join(errors)
    )


def detect_delimiter(text):
    sample = text[:200000]

    try:
        dialect = csv.Sniffer().sniff(
            sample,
            delimiters=";,\t|",
        )

        return dialect.delimiter

    except Exception:
        first_line = (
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
            key=lambda token: (
                first_line.count(token)
            ),
        )


def lexical_fields(fieldnames, tokens):
    result = []

    for field in fieldnames:
        lower = field.lower()

        if any(
            token in lower
            for token in tokens
        ):
            result.append(
                field
            )

    return result


def main():
    print(
        "V5.226 — FRANCE ONISEP "
        "OFFICIAL CSV DISTRIBUTION PROBE"
    )
    print("=" * 78)

    print(f"Dataset code: {DATASET_CODE}")
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  target:                 CSV ONLY")
    print("  redirects:              0")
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
                "text/plain,*/*"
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
            timeout=90,
        ) as response:
            status = response.status

            content_type = response.headers.get(
                "Content-Type"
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

        content_type = exc.headers.get(
            "Content-Type"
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
            "FAIL: response exceeded "
            "hard probe byte limit."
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
    # DECODE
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
                f"{type(exc).__name__}: "
                f"{exc}"
            )

    # ========================================================
    # FALLBACK CLASSIFICATION
    # ========================================================

    html_fallback = False
    json_fallback = False

    if text:
        prefix = (
            text.lstrip()[:500]
            .lower()
        )

        html_fallback = (
            prefix.startswith(
                "<!doctype html"
            )
            or
            prefix.startswith(
                "<html"
            )
            or
            "<html" in prefix
        )

        json_fallback = (
            prefix.startswith("{")
            or
            prefix.startswith("[")
        )

    # ========================================================
    # CSV PARSE
    # ========================================================

    csv_valid = False
    delimiter = None
    fieldnames = []
    rows = []
    parse_error = None

    if (
        text is not None
        and not html_fallback
        and not json_fallback
    ):
        try:
            delimiter = (
                detect_delimiter(
                    text
                )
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

                rows = list(
                    reader
                )

                csv_valid = True

        except Exception as exc:
            parse_error = (
                f"{type(exc).__name__}: "
                f"{exc}"
            )

    # ========================================================
    # FIELD COUNTS
    # ========================================================

    nonempty_counts = {}

    if csv_valid:
        for field in fieldnames:
            nonempty_counts[
                field
            ] = sum(
                1
                for row in rows
                if (
                    row.get(field)
                    is not None
                    and str(
                        row.get(field)
                    ).strip() != ""
                )
            )

    # ========================================================
    # PURELY LEXICAL SIGNALS
    #
    # NO semantic mapping is performed here.
    # ========================================================

    signals = {
        "action_identity": lexical_fields(
            fieldnames,
            (
                "action",
                "af ",
                "af_",
                "identifiant action",
                "id action",
            ),
        ),

        "formation_identity": lexical_fields(
            fieldnames,
            (
                "formation",
                "identifiant formation",
                "id formation",
            ),
        ),

        "formation_title": lexical_fields(
            fieldnames,
            (
                "libellé formation",
                "libelle formation",
                "intitulé formation",
                "intitule formation",
                "formation",
            ),
        ),

        "provider_name": lexical_fields(
            fieldnames,
            (
                "établissement",
                "etablissement",
                "lieu enseignement",
                "lieu d'enseignement",
            ),
        ),

        "provider_uai": lexical_fields(
            fieldnames,
            (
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
                "enseignement en",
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

        "location": lexical_fields(
            fieldnames,
            (
                "commune",
                "ville",
                "adresse",
                "code postal",
                "département",
                "departement",
                "région",
                "region",
            ),
        ),
    }

    # ========================================================
    # TINY SAMPLES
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

    programme_signal = bool(
        signals[
            "formation_identity"
        ]
        or signals[
            "formation_title"
        ]
    )

    provider_signal = bool(
        signals[
            "provider_name"
        ]
        or signals[
            "provider_uai"
        ]
    )

    if (
        status == 200
        and csv_valid
        and len(rows) > 0
        and programme_signal
        and provider_signal
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_CSV_PROBE_PASS"
        )

    elif (
        status == 200
        and csv_valid
        and len(rows) > 0
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_CSV_STRUCTURE_NEEDS_REVIEW"
        )

    elif (
        status == 200
        and html_fallback
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_HTML_FALLBACK"
        )

    elif (
        status == 200
        and json_fallback
    ):
        result_status = (
            "FRANCE_ONISEP_CSV_JSON_RESPONSE_NEEDS_REVIEW"
        )

    else:
        result_status = (
            "FRANCE_ONISEP_HIGHERED_CSV_PROBE_FAILED"
        )

    report = {
        "version": "V5.226",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "datasetCode": (
                DATASET_CODE
            ),
            "dataset": (
                "Idéo-Actions de formation initiale-"
                "Univers enseignement supérieur"
            ),
            "format": "CSV",
        },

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
            "sha256OfProbeResponse": (
                sha256
            ),
        },

        "decode": {
            "encoding": encoding,
            "error": (
                decode_error
            ),
        },

        "structure": {
            "csvValid": (
                csv_valid
            ),
            "htmlFallback": (
                html_fallback
            ),
            "jsonFallback": (
                json_fallback
            ),
            "delimiter": delimiter,
            "rowCountInResponse": (
                len(rows)
                if csv_valid
                else None
            ),
            "fieldCount": len(
                fieldnames
            ),
            "fields": fieldnames,
            "nonEmptyCounts": (
                nonempty_counts
            ),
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
            "redirects": 0,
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
    # TERMINAL
    # ========================================================

    print()
    print("STRUCTURE")
    print("-" * 78)
    print(
        f"CSV valid: {csv_valid}"
    )
    print(
        f"Encoding: {encoding!r}"
    )
    print(
        f"Delimiter: {delimiter!r}"
    )
    print(
        "Rows in response: "
        f"{len(rows) if csv_valid else None}"
    )
    print(
        f"Fields: {len(fieldnames)}"
    )

    for field in fieldnames:
        print(
            f"{field}: "
            f"{nonempty_counts.get(field, 0)}"
        )

    print()
    print("LEXICAL SIGNALS")
    print("-" * 78)

    for key, values in (
        signals.items()
    ):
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
    print(
        f"SHA256: {sha256}"
    )

    print()
    print(
        f"Status: {result_status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print(
        "FULL CSV NOT persisted."
    )
    print(
        "NO follow-up performed."
    )
    print(
        "NO collection dataset created."
    )
    print(
        "NO provider inferred."
    )
    print(
        "NO study level inferred."
    )
    print(
        "NO study language inferred."
    )
    print(
        "NO frozen country touched."
    )

    return 0


if __name__ == "__main__":
    sys.exit(main())
