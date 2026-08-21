#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.208 — BELGIUM FWB ARES HABILITATIONS API PROBE
#
# OFFICIAL SOURCE:
# ARES Open Data
#
# DATASET:
# ares-referentiel-des-habilitations-decretales
#
# PURPOSE:
# Validate the official structured API and inspect:
# - total count
# - explicit programme code
# - explicit establishment/provider fields
# - programme metadata available at offering level
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - EXACT dataset ONLY
# - limit=1 ONLY
# - ZERO pagination
# - ZERO follow-ups
# - ZERO collection
# - ZERO normalization
# - ZERO provider inference
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://ares-digitalwallonia.opendatasoft.com/"
    "api/explore/v2.1/catalog/datasets/"
    "ares-referentiel-des-habilitations-decretales/records"
    "?limit=1"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5208-belgium-fwb-ares-habilitations-api-probe.json"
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


def main():
    print(
        "V5.208 — BELGIUM FWB "
        "ARES HABILITATIONS API PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  dataset:                habilitations ONLY")
    print("  limit:                  1 ONLY")
    print("  pagination:             0")
    print("  follow-ups:             0")
    print("  collection:             0")
    print("  normalization:          0")
    print("  provider inference:     0")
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
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    http_status = None
    content_type = None
    raw = b""
    error = None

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

        error = (
            f"HTTPError: {exc}"
        )

    except Exception as exc:
        error = (
            f"{type(exc).__name__}: {exc}"
        )

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: response exceeded hard safety limit."
        )
        return 1

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")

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

        except Exception as exc:
            error = error or (
                "JSON parse error: "
                f"{type(exc).__name__}: {exc}"
            )

    print(f"JSON valid: {json_valid}")

    total_count = None
    results = []

    if isinstance(payload, dict):
        total_count = payload.get(
            "total_count"
        )

        value = payload.get(
            "results"
        )

        if isinstance(value, list):
            results = value

    sample = (
        results[0]
        if results
        else None
    )

    fields = {}

    if isinstance(sample, dict):
        for key, value in sorted(
            sample.items()
        ):
            fields[key] = {
                "type": (
                    type(value).__name__
                ),
                "null": value is None,
            }

    lower_map = {
        str(key).lower(): key
        for key in fields
    }

    # --------------------------------------------------------
    # Explicit identity candidates only.
    # --------------------------------------------------------

    programme_code_candidates = []

    for candidate in (
        "code_etudes",
        "code_etude",
        "code études",
        "code etudes",
    ):
        if candidate in lower_map:
            programme_code_candidates.append(
                lower_map[candidate]
            )

    provider_candidates = []

    for key in fields:
        lower = str(key).lower()

        if any(
            token in lower
            for token in (
                "etablissement",
                "établissement",
                "institution",
            )
        ):
            provider_candidates.append(
                key
            )

    provider_code_candidates = [
        key
        for key in provider_candidates
        if "code" in str(key).lower()
    ]

    provider_name_candidates = [
        key
        for key in provider_candidates
        if any(
            token in str(key).lower()
            for token in (
                "nom",
                "libelle",
                "libellé",
                "etablissement",
                "établissement",
            )
        )
    ]

    signals = {
        "total_count": (
            isinstance(
                total_count,
                int,
            )
        ),

        "sample_record": (
            isinstance(
                sample,
                dict,
            )
        ),

        "programme_code": (
            len(
                programme_code_candidates
            ) > 0
        ),

        "provider_signal": (
            len(
                provider_candidates
            ) > 0
        ),

        "provider_code_signal": (
            len(
                provider_code_candidates
            ) > 0
        ),

        "provider_name_signal": (
            len(
                provider_name_candidates
            ) > 0
        ),

        "study_title_signal": any(
            token in str(key).lower()
            for key in fields
            for token in (
                "intitule",
                "intitulé",
                "etude",
                "étude",
            )
        ),

        "cycle_signal": any(
            "cycle"
            in str(key).lower()
            for key in fields
        ),

        "credits_signal": any(
            "credit"
            in str(key).lower()
            or "crédit"
            in str(key).lower()
            for key in fields
        ),

        "cohabilitation_signal": any(
            "cohabil"
            in str(key).lower()
            for key in fields
        ),
    }

    if (
        http_status == 200
        and json_valid
        and isinstance(
            total_count,
            int,
        )
        and isinstance(
            sample,
            dict,
        )
        and programme_code_candidates
        and provider_candidates
    ):
        status = (
            "BELGIUM_FWB_ARES_HABILITATIONS_API_PASS"
        )
    else:
        status = (
            "BELGIUM_FWB_ARES_HABILITATIONS_API_NEEDS_REVIEW"
        )

    report = {
        "version": "V5.208",
        "country": "Belgium",
        "countryCode": "BE",

        "community": (
            "Federation Wallonie-Bruxelles"
        ),

        "source": (
            "ARES Open Data"
        ),

        "dataset": (
            "ares-referentiel-des-habilitations-decretales"
        ),

        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "jsonValid": (
                json_valid
            ),
            "error": error,
        },

        "structure": {
            "totalCount": (
                total_count
            ),
            "returnedRecords": (
                len(results)
            ),
            "fields": fields,
        },

        "programmeCodeCandidates": (
            programme_code_candidates
        ),

        "providerCandidates": (
            provider_candidates
        ),

        "providerCodeCandidates": (
            provider_code_candidates
        ),

        "providerNameCandidates": (
            provider_name_candidates
        ),

        "signals": signals,

        "sampleRecord": sample,

        "status": status,

        "constraints": {
            "httpGets": 1,
            "limit": 1,
            "pagination": 0,
            "followups": 0,
            "collection": 0,
            "normalization": 0,
            "providerInference": False,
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
    print("STRUCTURE")
    print("-" * 78)
    print(
        f"Total count: {total_count}"
    )
    print(
        f"Returned records: {len(results)}"
    )

    print()
    print("FIELDS")
    print("-" * 78)

    if fields:
        for key, metadata in (
            fields.items()
        ):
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
    print("PROGRAMME CODE CANDIDATES")
    print("-" * 78)

    if programme_code_candidates:
        for value in (
            programme_code_candidates
        ):
            print(value)
    else:
        print("(none)")

    print()
    print("PROVIDER CANDIDATES")
    print("-" * 78)

    if provider_candidates:
        for value in (
            provider_candidates
        ):
            print(value)
    else:
        print("(none)")

    print()
    print("PROVIDER CODE CANDIDATES")
    print("-" * 78)

    if provider_code_candidates:
        for value in (
            provider_code_candidates
        ):
            print(value)
    else:
        print("(none)")

    print()
    print("PROVIDER NAME CANDIDATES")
    print("-" * 78)

    if provider_name_candidates:
        for value in (
            provider_name_candidates
        ):
            print(value)
    else:
        print("(none)")

    print()
    print("USEFUL SIGNALS")
    print("-" * 78)

    for key, value in (
        signals.items()
    ):
        print(
            f"{key}: {value}"
        )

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

    print()
    print(
        f"Status: {status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO pagination performed.")
    print("NO studies dataset re-requested.")
    print("NO programmes collected.")
    print("NO provider inferred.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
