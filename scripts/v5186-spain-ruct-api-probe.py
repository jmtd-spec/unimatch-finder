#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.186 — SPAIN RUCT OFFICIAL API PROBE
#
# OFFICIAL API:
# https://datos.gob.es/apidata/catalog/dataset/title/RUCT
#
# HARD GATES:
# - EXACTLY ONE HTTP request max
# - ZERO redirects
# - ZERO pagination
# - ZERO dataset follow-up
# - ZERO distribution download
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - regional/university-only datasets do NOT qualify
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://datos.gob.es/apidata/"
    "catalog/dataset/title/RUCT"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5186-spain-ruct-api-probe.json"
)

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


def values(obj, key):
    """
    Recursively collect explicit values for a key.
    Discovery only; no inference.
    """
    found = []

    if isinstance(obj, dict):
        for k, v in obj.items():
            if k.lower() == key.lower():
                found.append(v)

            found.extend(
                values(v, key)
            )

    elif isinstance(obj, list):
        for item in obj:
            found.extend(
                values(item, key)
            )

    return found


def flatten_text(value):
    result = []

    if isinstance(value, str):
        result.append(value)

    elif isinstance(value, list):
        for item in value:
            result.extend(
                flatten_text(item)
            )

    elif isinstance(value, dict):
        for item in value.values():
            result.extend(
                flatten_text(item)
            )

    return result


def main():
    print(
        "V5.186 — SPAIN RUCT OFFICIAL API PROBE"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP requests max:       1")
    print("  redirects:               0")
    print("  pagination:              0")
    print("  dataset follow-ups:      0")
    print("  distribution downloads:  0")
    print("  collection:              0")
    print("  normalization:           0")
    print("  approval:                0")
    print()

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    request = urllib.request.Request(
        URL,
        headers={
            "Accept": "application/json",
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
        },
    )

    try:
        with opener.open(
            request,
            timeout=30,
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

    truncated = len(raw) > MAX_BYTES

    if truncated:
        raw = raw[:MAX_BYTES]

    try:
        payload = json.loads(
            raw.decode("utf-8")
        )
        json_valid = True
    except Exception:
        payload = None
        json_valid = False

    all_text = flatten_text(
        payload
    ) if json_valid else []

    joined = "\n".join(
        all_text
    ).lower()

    # --------------------------------------------------------
    # Explicit signals only
    # --------------------------------------------------------

    signals = {
        "ruct": (
            "ruct" in joined
        ),
        "titulaciones": (
            "titulacion" in joined
            or "titulación" in joined
        ),
        "ministerio": (
            "ministerio" in joined
        ),
        "administracion_estado": (
            "administración del estado" in joined
            or "administracion del estado" in joined
        ),
        "canarias": (
            "canarias" in joined
            or "istac" in joined
        ),
        "regional": (
            "administración autonómica" in joined
            or "administracion autonomica" in joined
        ),
        "csv": (
            "csv" in joined
        ),
        "json": (
            "json" in joined
        ),
        "xlsx": (
            "xlsx" in joined
            or "xls" in joined
        ),
    }

    # --------------------------------------------------------
    # Extract dataset-like objects
    # --------------------------------------------------------

    candidates = []

    def walk(obj):
        if isinstance(obj, dict):
            text = "\n".join(
                flatten_text(obj)
            )

            lower = text.lower()

            if "ruct" in lower:
                candidates.append(obj)

            for value in obj.values():
                walk(value)

        elif isinstance(obj, list):
            for item in obj:
                walk(item)

    if json_valid:
        walk(payload)

    # Deduplicate candidate objects by serialized form.
    unique_candidates = []
    seen = set()

    for candidate in candidates:
        encoded = json.dumps(
            candidate,
            ensure_ascii=False,
            sort_keys=True,
        )

        if encoded not in seen:
            seen.add(encoded)
            unique_candidates.append(
                candidate
            )

    # --------------------------------------------------------
    # Produce concise summaries from explicit fields only.
    # --------------------------------------------------------

    summaries = []

    for candidate in unique_candidates[:50]:
        title_values = flatten_text(
            candidate.get("title")
        )

        publisher_values = flatten_text(
            candidate.get("publisher")
        )

        description_values = flatten_text(
            candidate.get("description")
        )

        identifier_values = flatten_text(
            candidate.get("identifier")
        )

        distribution_values = flatten_text(
            candidate.get("distribution")
        )

        summary_text = "\n".join(
            title_values
            + publisher_values
            + description_values
            + distribution_values
        ).lower()

        national = (
            "ministerio" in summary_text
            or
            "administración del estado"
            in summary_text
            or
            "administracion del estado"
            in summary_text
        )

        regional = (
            "istac" in summary_text
            or
            "canarias" in summary_text
            or
            "administración autonómica"
            in summary_text
            or
            "administracion autonomica"
            in summary_text
        )

        programme = (
            "titulacion" in summary_text
            or
            "titulación" in summary_text
            or
            "titulo universitario"
            in summary_text
            or
            "título universitario"
            in summary_text
        )

        structured = any(
            token in summary_text
            for token in (
                "csv",
                "json",
                "xlsx",
                "xls",
                "xml",
                "zip",
            )
        )

        summaries.append(
            {
                "title": title_values[:5],
                "publisher": (
                    publisher_values[:5]
                ),
                "identifier": (
                    identifier_values[:5]
                ),
                "national": national,
                "regional": regional,
                "programme": programme,
                "structured": structured,
            }
        )

    strong_candidates = [
        item
        for item in summaries
        if (
            item["national"]
            and item["programme"]
            and item["structured"]
            and not item["regional"]
        )
    ]

    if strong_candidates:
        status = (
            "SPAIN_NATIONAL_RUCT_BULK_CANDIDATE_FOUND"
        )
    else:
        status = (
            "SPAIN_FAST_TRACK_ABANDONED"
        )

    report = {
        "version": "V5.186",
        "country": "Spain",
        "countryCode": "ES",
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
            "jsonValid": json_valid,
        },

        "signals": signals,

        "candidateCount": len(
            summaries
        ),

        "candidates": summaries,

        "strongCandidateCount": len(
            strong_candidates
        ),

        "strongCandidates": (
            strong_candidates
        ),

        "status": status,

        "constraints": {
            "httpRequests": 1,
            "redirects": 0,
            "pagination": 0,
            "datasetFollowups": 0,
            "distributionDownloads": 0,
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

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"JSON valid: {json_valid}")

    print()
    print("SIGNALS")
    print("-" * 78)

    for key, value in signals.items():
        print(f"{key}: {value}")

    print()
    print("RUCT CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(summaries)}"
    )

    for index, item in enumerate(
        summaries[:20],
        1,
    ):
        print(
            f"[{index}] "
            f"national={item['national']} | "
            f"regional={item['regional']} | "
            f"programme={item['programme']} | "
            f"structured={item['structured']}"
        )
        print(
            f"    title={item['title']}"
        )
        print(
            f"    publisher={item['publisher']}"
        )
        print(
            f"    identifier={item['identifier']}"
        )

    print()
    print("STRONG NATIONAL CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(strong_candidates)}"
    )

    for index, item in enumerate(
        strong_candidates,
        1,
    ):
        print(
            f"[{index}] title={item['title']}"
        )
        print(
            f"    publisher={item['publisher']}"
        )
        print(
            f"    identifier={item['identifier']}"
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO dataset followed.")
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
