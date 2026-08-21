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
# V5.214 — BELGIUM FLANDERS OFFICIAL CSV HIGHER-ED PROBE
#
# PRECONDITIONS:
#
# V5.212:
# Official Vlaamse overheid Onderwijsaanbod page exposes:
#   chk_niveau_3 = Hoger Onderwijs
#
# V5.213:
# lijstmanager.js explicitly resolves:
#   query parameter n -> StructuurFilter.Niveaus
#
# and explicitly constructs:
#   appname + "csv.ashx" + csvparams
#
# APPROVED PROBE:
# https://data-onderwijs.vlaanderen.be/
# onderwijsaanbod/csv.ashx?n=3
#
# PURPOSE:
# Determine whether the official CSV export can provide a
# structured bulk higher-education path.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACTLY ONE CSV distribution request
# - n=3 ONLY
# - ZERO redirects
# - ZERO pagination
# - ZERO endpoint follow-ups
# - ZERO POST requests
# - ZERO detail requests
# - ZERO programme collection dataset
# - ZERO normalization
# - ZERO approval for bulk collection
# - full response NOT persisted
# - only structural metadata + tiny samples saved
# - FWB normalized branch untouched
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://data-onderwijs.vlaanderen.be/"
    "onderwijsaanbod/csv.ashx?n=3"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5214-belgium-flanders-official-csv-highered-probe.json"
)

MAX_BYTES = 25_000_000
MAX_SAMPLES = 3
MAX_SAMPLE_VALUE = 1000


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


def clean_sample(row):
    return {
        str(key): truncate(value)
        for key, value in row.items()
    }


def decode_bytes(raw):
    """
    Official CSV may include UTF-8 BOM or another common
    Windows-compatible encoding.
    No semantic transformation is performed.
    """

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
        "unable to decode CSV: "
        + " | ".join(errors)
    )


def detect_delimiter(text):
    """
    Structural detection only.
    """

    sample = text[:100000]

    try:
        dialect = csv.Sniffer().sniff(
            sample,
            delimiters=";,|\t,",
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
            key=lambda value: (
                first_line.count(value)
            ),
        )


def main():
    print(
        "V5.214 — BELGIUM FLANDERS "
        "OFFICIAL CSV HIGHER-ED PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:            1")
    print("  CSV requests max:         1")
    print("  filter:                   n=3 ONLY")
    print("  redirects:                0")
    print("  pagination:               0")
    print("  endpoint follow-ups:      0")
    print("  POST requests:            0")
    print("  detail requests:          0")
    print("  collection dataset:       0")
    print("  normalization:            0")
    print("  bulk approval:            0")
    print("  full response persisted:  NO")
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
                "text/plain,*/*"
            ),
            "Referer": (
                "https://data-onderwijs.vlaanderen.be/"
                "onderwijsaanbod/lijst.aspx"
            ),
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    http_status = None
    content_type = None
    content_disposition = None
    location = None
    raw = b""
    error = None

    # ========================================================
    # ONE AND ONLY NETWORK REQUEST
    # ========================================================

    try:
        with opener.open(
            request,
            timeout=90,
        ) as response:
            http_status = response.status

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
        http_status = exc.code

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

    raw_sha256 = hashlib.sha256(
        raw
    ).hexdigest()

    print(f"HTTP: {http_status}")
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
    # CSV STRUCTURE
    # ========================================================

    text = None
    encoding = None
    delimiter = None
    fieldnames = []
    rows = []
    csv_valid = False
    parse_error = None

    if raw:
        try:
            text, encoding = (
                decode_bytes(raw)
            )

            delimiter = (
                detect_delimiter(text)
            )

            reader = csv.DictReader(
                io.StringIO(text),
                delimiter=delimiter,
            )

            if reader.fieldnames:
                fieldnames = [
                    str(value)
                    for value
                    in reader.fieldnames
                ]

                rows = list(reader)

                csv_valid = True

        except Exception as exc:
            parse_error = (
                f"{type(exc).__name__}: "
                f"{exc}"
            )

    print(f"CSV valid: {csv_valid}")
    print(f"Encoding: {encoding}")
    print(
        f"Delimiter: {delimiter!r}"
    )

    # ========================================================
    # FIELD INVENTORY
    # ========================================================

    nonempty_counts = {}

    if csv_valid:
        for field in fieldnames:
            nonempty_counts[field] = sum(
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
    # These do NOT map semantics or infer programme identity.
    # ========================================================

    lower_fields = {
        field.lower(): field
        for field in fieldnames
    }

    def matching_fields(tokens):
        matched = []

        for field in fieldnames:
            lower = field.lower()

            if any(
                token in lower
                for token in tokens
            ):
                matched.append(field)

        return matched

    useful_signals = {
        "institution": matching_fields(
            (
                "instell",
                "school",
                "naam instelling",
            )
        ),

        "institution_code": matching_fields(
            (
                "instellingsnummer",
                "instellingsnr",
                "schoolnummer",
            )
        ),

        "programme": matching_fields(
            (
                "opleiding",
                "studie",
                "programma",
            )
        ),

        "programme_code": matching_fields(
            (
                "opleidingcode",
                "opleidingscode",
                "opleiding id",
                "opleidingid",
            )
        ),

        "higher_education_structure": matching_fields(
            (
                "hoofdstruct",
                "onderwijsniveau",
                "niveau",
            )
        ),

        "location": matching_fields(
            (
                "gemeente",
                "plaats",
                "adres",
                "postcode",
                "vestiging",
            )
        ),

        "degree_or_type": matching_fields(
            (
                "graad",
                "type",
                "soort",
            )
        ),
    }

    # ========================================================
    # TINY SAMPLES ONLY
    # ========================================================

    samples = [
        clean_sample(row)
        for row in rows[
            :MAX_SAMPLES
        ]
    ]

    # ========================================================
    # RESPONSE CLASSIFICATION
    # ========================================================

    html_fallback = False

    if text:
        lower_text = text[:10000].lower()

        html_fallback = (
            "<html" in lower_text
            or "<!doctype html" in lower_text
        )

    if (
        http_status == 200
        and csv_valid
        and len(rows) > 0
        and not html_fallback
    ):
        status = (
            "BELGIUM_FLANDERS_OFFICIAL_CSV_HIGHERED_PROBE_PASS"
        )

    elif (
        http_status == 200
        and html_fallback
    ):
        status = (
            "BELGIUM_FLANDERS_CSV_HTML_FALLBACK"
        )

    else:
        status = (
            "BELGIUM_FLANDERS_OFFICIAL_CSV_HIGHERED_PROBE_NEEDS_REVIEW"
        )

    report = {
        "version": "V5.214",

        "country": "Belgium",
        "countryCode": "BE",
        "community": "Flanders",

        "source": (
            "Vlaamse overheid — Onderwijsaanbod"
        ),

        "url": URL,

        "filter": {
            "parameter": "n",
            "value": "3",
            "meaningSourceExplicit": (
                "Hoger Onderwijs"
            ),
        },

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "contentDisposition": (
                content_disposition
            ),
            "location": location,
            "error": error,
            "rawSha256": raw_sha256,
        },

        "csv": {
            "valid": csv_valid,
            "encoding": encoding,
            "delimiter": delimiter,
            "rowCount": (
                len(rows)
                if csv_valid
                else None
            ),
            "fieldCount": (
                len(fieldnames)
            ),
            "fields": fieldnames,
            "nonEmptyCounts": (
                nonempty_counts
            ),
            "parseError": (
                parse_error
            ),
        },

        "usefulSignals": (
            useful_signals
        ),

        "samples": samples,

        "htmlFallback": (
            html_fallback
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "csvRequests": 1,
            "filter": "n=3",
            "redirects": 0,
            "pagination": 0,
            "endpointFollowups": 0,
            "postRequests": 0,
            "detailRequests": 0,
            "collectionDataset": 0,
            "normalization": 0,
            "bulkApproval": 0,
            "fullResponsePersisted": False,
            "fwbBranchTouched": False,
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
    print("CSV STRUCTURE")
    print("-" * 78)

    print(
        f"Rows: "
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
    print("USEFUL SIGNALS")
    print("-" * 78)

    for key, values in (
        useful_signals.items()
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
        f"Raw SHA256: {raw_sha256}"
    )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print(
        "FULL CSV NOT persisted."
    )
    print(
        "NO pagination performed."
    )
    print(
        "NO POST endpoint called."
    )
    print(
        "NO programme dataset collected."
    )
    print(
        "NO normalization performed."
    )
    print(
        "NO FWB dataset touched."
    )
    print(
        "NO frozen country touched."
    )

    return 0


if __name__ == "__main__":
    sys.exit(main())
