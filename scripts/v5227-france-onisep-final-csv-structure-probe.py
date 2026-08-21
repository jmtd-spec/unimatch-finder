#!/usr/bin/env python3

import csv
import hashlib
import io
import json
import sys
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path


# ============================================================
# V5.227 — FRANCE ONISEP FINAL CSV STRUCTURE PROBE
#
# PRECONDITION:
# V5.226C =
# FRANCE_ONISEP_CSV_FINAL_DISTRIBUTION_URL_FOUND
#
# EXPLICIT FINAL DISTRIBUTION URL RETURNED BY ONISEP:
# https://api.opendata.onisep.fr/tmp/57/34/
# 9511ed5b5b735f43e007c4d6fc62/
# ideo-actions_de_formation_initiale-
# univers_enseignement_superieur.csv
#
# PURPOSE:
# Inspect ONE explicit official CSV distribution and determine:
# - row count
# - field structure
# - explicit programme/action identities
# - explicit formation metadata
# - explicit provider/UAI metadata
# - explicit level/language/duration signals
# - possible multi-provider / repeated programme structures
#
# IMPORTANT:
# THIS IS STILL DISCOVERY / STRUCTURAL PROBE ONLY.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - exact explicit final CSV URL ONLY
# - ZERO redirects
# - ZERO follow-ups
# - ZERO API calls other than this file GET
# - ZERO pagination
# - ZERO normalization
# - ZERO collection dataset write
# - ZERO approval
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
# - full CSV NOT persisted
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://api.opendata.onisep.fr/"
    "tmp/57/34/9511ed5b5b735f43e007c4d6fc62/"
    "ideo-actions_de_formation_initiale-"
    "univers_enseignement_superieur.csv"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5227-france-onisep-final-csv-structure-probe.json"
)

MAX_BYTES = 50_000_000
MAX_SAMPLE_ROWS = 3
MAX_SAMPLE_VALUE = 700
MAX_REPEATED_VALUES = 30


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
        "unable to decode CSV payload"
    )


def detect_delimiter(text):
    sample = text[:250000]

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
            key=lambda value: (
                first_line.count(value)
            ),
        )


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


def lexical_fields(
    fields,
    token_groups,
):
    found = []

    for field in fields:
        lower = field.lower()

        if any(
            all(
                token in lower
                for token in group
            )
            for group in token_groups
        ):
            found.append(
                field
            )

    return found


def nonempty(value):
    return (
        value is not None
        and str(value).strip() != ""
    )


def main():
    print(
        "V5.227 — FRANCE ONISEP "
        "FINAL CSV STRUCTURE PROBE"
    )
    print("=" * 78)

    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  exact final CSV URL:    ONLY")
    print("  redirects:              0")
    print("  follow-ups:             0")
    print("  pagination:             0")
    print("  normalization:          0")
    print("  collection dataset:     0")
    print("  approval:               0")
    print("  provider inference:     0")
    print("  study-level inference:  0")
    print("  language inference:     0")
    print("  full CSV persisted:     NO")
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

        content_disposition = (
            exc.headers.get(
                "Content-Disposition"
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
            "FAIL: CSV exceeded hard probe byte limit."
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

    try:
        text, encoding = (
            decode_payload(
                raw
            )
        )

    except Exception as exc:
        decode_error = (
            f"{type(exc).__name__}: {exc}"
        )

    # ========================================================
    # RESPONSE CLASSIFICATION
    # ========================================================

    prefix = (
        text.lstrip()[:1000].lower()
        if text is not None
        else ""
    )

    html_response = (
        "<html" in prefix
        or "<!doctype html" in prefix
    )

    json_response = (
        prefix.startswith("{")
        or prefix.startswith("[")
    )

    # ========================================================
    # CSV
    # ========================================================

    csv_valid = False
    delimiter = None
    fields = []
    rows = []
    parse_error = None

    if (
        text is not None
        and not html_response
        and not json_response
    ):
        try:
            delimiter = (
                detect_delimiter(
                    text
                )
            )

            reader = csv.DictReader(
                io.StringIO(
                    text
                ),
                delimiter=delimiter,
            )

            if reader.fieldnames:
                fields = [
                    str(value).strip()
                    for value in reader.fieldnames
                ]

                rows = list(
                    reader
                )

                csv_valid = (
                    len(fields) > 1
                    and len(rows) > 0
                )

        except Exception as exc:
            parse_error = (
                f"{type(exc).__name__}: {exc}"
            )

    # ========================================================
    # FIELD COMPLETENESS
    # ========================================================

    nonempty_counts = {}

    if csv_valid:
        for field in fields:
            nonempty_counts[
                field
            ] = sum(
                1
                for row in rows
                if nonempty(
                    row.get(field)
                )
            )

    # ========================================================
    # EXPLICIT FIELD SIGNALS
    #
    # PURELY lexical detection.
    # NO semantic mapping.
    # ========================================================

    field_signals = {
        "action_identity": lexical_fields(
            fields,
            (
                ("identifiant", "action"),
                ("id", "action"),
                ("action", "formation"),
            ),
        ),

        "formation_identity": lexical_fields(
            fields,
            (
                ("identifiant", "formation"),
                ("id", "formation"),
            ),
        ),

        "formation_title": lexical_fields(
            fields,
            (
                ("libellé", "formation"),
                ("libelle", "formation"),
                ("intitulé", "formation"),
                ("intitule", "formation"),
            ),
        ),

        "provider_name": lexical_fields(
            fields,
            (
                ("établissement",),
                ("etablissement",),
                ("lieu", "enseignement"),
            ),
        ),

        "provider_uai": lexical_fields(
            fields,
            (
                ("uai",),
            ),
        ),

        "study_level": lexical_fields(
            fields,
            (
                ("niveau",),
                ("diplôme",),
                ("diplome",),
                ("type", "formation"),
            ),
        ),

        "study_language": lexical_fields(
            fields,
            (
                ("langue",),
            ),
        ),

        "duration": lexical_fields(
            fields,
            (
                ("durée",),
                ("duree",),
            ),
        ),

        "credits": lexical_fields(
            fields,
            (
                ("ects",),
                ("crédit",),
                ("credit",),
            ),
        ),

        "location": lexical_fields(
            fields,
            (
                ("commune",),
                ("ville",),
                ("adresse",),
                ("postal",),
                ("département",),
                ("departement",),
                ("région",),
                ("region",),
            ),
        ),
    }

    # ========================================================
    # IDENTITY CANDIDATE AUDIT
    #
    # Still no canonical identity decision.
    # ========================================================

    candidate_identity_fields = []

    for key in (
        "action_identity",
        "formation_identity",
    ):
        for field in field_signals[
            key
        ]:
            if (
                field
                not in candidate_identity_fields
            ):
                candidate_identity_fields.append(
                    field
                )

    identity_stats = {}

    for field in candidate_identity_fields:
        values = [
            str(
                row.get(field)
            ).strip()
            for row in rows
            if nonempty(
                row.get(field)
            )
        ]

        counter = Counter(
            values
        )

        repeated = [
            {
                "value": value,
                "count": count,
            }
            for value, count
            in counter.most_common()
            if count > 1
        ]

        identity_stats[
            field
        ] = {
            "nonNull": len(
                values
            ),
            "unique": len(
                counter
            ),
            "duplicateExcess": (
                len(values)
                - len(counter)
            ),
            "repeatedValueCount": sum(
                1
                for count
                in counter.values()
                if count > 1
            ),
            "repeatedSamples": (
                repeated[
                    :MAX_REPEATED_VALUES
                ]
            ),
        }

    # ========================================================
    # PROVIDER AUDIT
    # ========================================================

    provider_fields = []

    for key in (
        "provider_name",
        "provider_uai",
    ):
        for field in field_signals[
            key
        ]:
            if (
                field
                not in provider_fields
            ):
                provider_fields.append(
                    field
                )

    provider_stats = {}

    for field in provider_fields:
        values = [
            str(
                row.get(field)
            ).strip()
            for row in rows
            if nonempty(
                row.get(field)
            )
        ]

        counter = Counter(
            values
        )

        provider_stats[
            field
        ] = {
            "nonNull": len(
                values
            ),
            "unique": len(
                counter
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

    action_identity_present = bool(
        field_signals[
            "action_identity"
        ]
    )

    formation_signal_present = bool(
        field_signals[
            "formation_identity"
        ]
        or field_signals[
            "formation_title"
        ]
    )

    provider_signal_present = bool(
        field_signals[
            "provider_name"
        ]
        or field_signals[
            "provider_uai"
        ]
    )

    if (
        status == 200
        and csv_valid
        and action_identity_present
        and formation_signal_present
        and provider_signal_present
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_FINAL_CSV_STRUCTURE_PASS"
        )

    elif (
        status == 200
        and csv_valid
        and formation_signal_present
        and provider_signal_present
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_FINAL_CSV_STRUCTURE_USABLE"
        )

    elif (
        status == 200
        and csv_valid
    ):
        result_status = (
            "FRANCE_ONISEP_HIGHERED_FINAL_CSV_NEEDS_REVIEW"
        )

    elif (
        status == 200
        and html_response
    ):
        result_status = (
            "FRANCE_ONISEP_FINAL_CSV_HTML_RESPONSE"
        )

    elif (
        status == 200
        and json_response
    ):
        result_status = (
            "FRANCE_ONISEP_FINAL_CSV_JSON_RESPONSE"
        )

    else:
        result_status = (
            "FRANCE_ONISEP_HIGHERED_FINAL_CSV_PROBE_FAILED"
        )

    report = {
        "version": "V5.227",

        "country": "France",
        "countryCode": "FR",

        "source": {
            "producer": "ONISEP",
            "datasetCode": (
                "605344579a7d7"
            ),
            "dataset": (
                "Idéo-Actions de formation initiale-"
                "Univers enseignement supérieur"
            ),
            "distributionFormat": (
                "CSV"
            ),
            "explicitFinalUrl": (
                URL
            ),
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
            "location": (
                location
            ),
            "error": error,
            "sha256": sha256,
        },

        "response": {
            "encoding": (
                encoding
            ),
            "decodeError": (
                decode_error
            ),
            "htmlResponse": (
                html_response
            ),
            "jsonResponse": (
                json_response
            ),
        },

        "csv": {
            "valid": (
                csv_valid
            ),
            "delimiter": (
                delimiter
            ),
            "rows": (
                len(rows)
                if csv_valid
                else None
            ),
            "fieldCount": len(
                fields
            ),
            "fields": fields,
            "nonEmptyCounts": (
                nonempty_counts
            ),
            "parseError": (
                parse_error
            ),
        },

        "fieldSignals": (
            field_signals
        ),

        "identityCandidateStats": (
            identity_stats
        ),

        "providerStats": (
            provider_stats
        ),

        "samples": samples,

        "status": (
            result_status
        ),

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "followups": 0,
            "pagination": 0,
            "normalization": 0,
            "collectionDatasetWritten": False,
            "approval": 0,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "fullCsvPersisted": False,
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
        f"CSV valid: {csv_valid}"
    )
    print(
        f"Encoding: {encoding!r}"
    )
    print(
        f"Delimiter: {delimiter!r}"
    )
    print(
        f"Rows: {len(rows) if csv_valid else None}"
    )
    print(
        f"Fields: {len(fields)}"
    )

    for field in fields:
        print(
            f"{field}: "
            f"{nonempty_counts.get(field, 0)}"
        )

    print()
    print("FIELD SIGNALS")
    print("-" * 78)

    for key, values in (
        field_signals.items()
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
    print("IDENTITY CANDIDATES")
    print("-" * 78)

    if identity_stats:
        for field, stats in (
            identity_stats.items()
        ):
            print(
                f"{field!r}"
            )
            print(
                f"  non-null: {stats['nonNull']}"
            )
            print(
                f"  unique: {stats['unique']}"
            )
            print(
                "  duplicate excess: "
                f"{stats['duplicateExcess']}"
            )
            print(
                "  repeated values: "
                f"{stats['repeatedValueCount']}"
            )

            for item in (
                stats[
                    "repeatedSamples"
                ][:10]
            ):
                print(
                    f"    {item['value']!r}: "
                    f"{item['count']}"
                )
    else:
        print("(none)")

    print()
    print("PROVIDER SIGNALS")
    print("-" * 78)

    if provider_stats:
        for field, stats in (
            provider_stats.items()
        ):
            print(
                f"{field!r} | "
                f"non-null={stats['nonNull']} | "
                f"unique={stats['unique']}"
            )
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
    print("FULL CSV NOT persisted.")
    print("NO follow-up performed.")
    print("NO normalization performed.")
    print("NO collection dataset created.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
