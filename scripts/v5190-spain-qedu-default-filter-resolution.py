#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.190 — SPAIN QEDU DEFAULT FILTER RESOLUTION
#
# PURPOSE:
# Resolve the explicit default checked values used by QEDU
# before action=tarjeta is POSTed.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET max
# - QEDU PAGE ONLY
# - ZERO redirects
# - ZERO POST
# - ZERO AJAX/data endpoint request
# - ZERO pagination
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = "https://www.ciencia.gob.es/qedu/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5190-spain-qedu-default-filter-resolution.json"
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


def attr(tag, name):
    patterns = (
        rf'\b{name}\s*=\s*"([^"]*)"',
        rf"\b{name}\s*=\s*'([^']*)'",
        rf"\b{name}\s*=\s*([^\s>]+)",
    )

    for pattern in patterns:
        match = re.search(
            pattern,
            tag,
            flags=re.I,
        )

        if match:
            return match.group(1)

    return None


def has_class(tag, class_name):
    value = attr(tag, "class")

    if not value:
        return False

    return class_name in value.split()


def is_checked(tag):
    return bool(
        re.search(
            r'\bchecked(?:\s*=\s*["\'][^"\']*["\'])?',
            tag,
            flags=re.I,
        )
    )


def main():
    print(
        "V5.190 — SPAIN QEDU DEFAULT FILTER RESOLUTION"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP GETs max:           1")
    print("  redirects:               0")
    print("  POSTs:                   0")
    print("  data endpoint requests:  0")
    print("  pagination:              0")
    print("  collection:              0")
    print("  normalization:           0")
    print("  approval:                0")
    print()

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": "text/html,*/*",
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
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

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    # --------------------------------------------------------
    # Capture surrounding containers because `.nivel` and
    # `.itemAmbito` are parent/container classes, not
    # necessarily classes on the <input> itself.
    # --------------------------------------------------------

    level_blocks = re.findall(
        r'<[^>]+class=["\'][^"\']*\bnivel\b[^"\']*["\'][^>]*>'
        r'.{0,2500}?</[^>]+>',
        text,
        flags=re.I | re.S,
    )

    ambito_blocks = re.findall(
        r'<[^>]+class=["\'][^"\']*\bitemAmbito\b[^"\']*["\'][^>]*>'
        r'.{0,2500}?</[^>]+>',
        text,
        flags=re.I | re.S,
    )

    def extract_inputs(blocks):
        rows = []

        for block in blocks:
            inputs = re.findall(
                r'<input\b[^>]*>',
                block,
                flags=re.I,
            )

            for tag in inputs:
                input_type = (
                    attr(tag, "type") or ""
                ).lower()

                if input_type != "checkbox":
                    continue

                rows.append(
                    {
                        "id": attr(tag, "id"),
                        "name": attr(tag, "name"),
                        "value": attr(tag, "value"),
                        "checked": is_checked(tag),
                        "tag": tag,
                    }
                )

        # dedupe
        result = []
        seen = set()

        for row in rows:
            key = (
                row["id"],
                row["name"],
                row["value"],
                row["checked"],
            )

            if key not in seen:
                seen.add(key)
                result.append(row)

        return result

    levels = extract_inputs(
        level_blocks
    )

    ambitos = extract_inputs(
        ambito_blocks
    )

    # --------------------------------------------------------
    # Fallback structural extraction if container regex misses
    # due to nested HTML.
    #
    # Search HTML contexts around each checkbox and require
    # nearby explicit class signal.
    # --------------------------------------------------------

    all_inputs = list(
        re.finditer(
            r'<input\b[^>]*>',
            text,
            flags=re.I,
        )
    )

    if not levels:
        fallback = []

        for match in all_inputs:
            tag = match.group(0)

            if (
                attr(tag, "type") or ""
            ).lower() != "checkbox":
                continue

            start = max(
                0,
                match.start() - 1500,
            )

            context = text[
                start:match.end() + 300
            ]

            if re.search(
                r'class=["\'][^"\']*\bnivel\b',
                context,
                flags=re.I,
            ):
                fallback.append(
                    {
                        "id": attr(tag, "id"),
                        "name": attr(tag, "name"),
                        "value": attr(tag, "value"),
                        "checked": is_checked(tag),
                        "tag": tag,
                    }
                )

        levels = fallback

    if not ambitos:
        fallback = []

        for match in all_inputs:
            tag = match.group(0)

            if (
                attr(tag, "type") or ""
            ).lower() != "checkbox":
                continue

            start = max(
                0,
                match.start() - 1500,
            )

            context = text[
                start:match.end() + 300
            ]

            if re.search(
                r'class=["\'][^"\']*\bitemAmbito\b',
                context,
                flags=re.I,
            ):
                fallback.append(
                    {
                        "id": attr(tag, "id"),
                        "name": attr(tag, "name"),
                        "value": attr(tag, "value"),
                        "checked": is_checked(tag),
                        "tag": tag,
                    }
                )

        ambitos = fallback

    # --------------------------------------------------------
    # QEDU JS explicitly uses input ID:
    #
    # niveles:
    #   $(el).prop('id').toUpperCase()
    #
    # ambitos:
    #   $(el).prop('id').toUpperCase()
    #
    # We preserve the exact IDs here; uppercase representation
    # is shown separately only because the source JS does it.
    # --------------------------------------------------------

    checked_levels = [
        row
        for row in levels
        if row["checked"]
    ]

    checked_ambitos = [
        row
        for row in ambitos
        if row["checked"]
    ]

    nivel_ids_source = [
        row["id"]
        for row in checked_levels
        if row["id"]
    ]

    ambito_ids_source = [
        row["id"]
        for row in checked_ambitos
        if row["id"]
    ]

    nivel_ids_post = [
        value.upper()
        for value in nivel_ids_source
    ]

    ambito_ids_post = [
        value.upper()
        for value in ambito_ids_source
    ]

    # Exact JS construction quotes niveles:
    # '\'' + ID.toUpperCase() + '\''
    #
    # Ambitos are not quoted in the same way.
    niveles_post_string = ",".join(
        f"'{value}'"
        for value in nivel_ids_post
    )

    ambitos_post_string = ",".join(
        ambito_ids_post
    )

    if (
        http_status == 200
        and checked_levels
        and checked_ambitos
    ):
        status = (
            "SPAIN_QEDU_DEFAULT_FILTERS_RESOLVED"
        )

    elif (
        http_status == 200
        and checked_levels
    ):
        status = (
            "SPAIN_QEDU_LEVELS_RESOLVED_AMBITOS_NEED_REVIEW"
        )

    else:
        status = (
            "SPAIN_QEDU_DEFAULT_FILTERS_NEED_REVIEW"
        )

    report = {
        "version": "V5.190",
        "country": "Spain",
        "countryCode": "ES",
        "source": "QEDU",

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
        },

        "levels": {
            "detected": levels,
            "checked": checked_levels,
            "checkedSourceIds": (
                nivel_ids_source
            ),
            "postIdsUppercase": (
                nivel_ids_post
            ),
            "postString": (
                niveles_post_string
            ),
        },

        "ambitos": {
            "detected": ambitos,
            "checked": checked_ambitos,
            "checkedSourceIds": (
                ambito_ids_source
            ),
            "postIdsUppercase": (
                ambito_ids_post
            ),
            "postString": (
                ambitos_post_string
            ),
        },

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "posts": 0,
            "dataEndpointRequests": 0,
            "pagination": 0,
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

    print()
    print("LEVEL FILTERS")
    print("-" * 78)
    print(
        f"Detected: {len(levels)}"
    )
    print(
        f"Checked: {len(checked_levels)}"
    )

    for row in levels:
        print(
            f"id={row['id']!r} | "
            f"value={row['value']!r} | "
            f"checked={row['checked']}"
        )

    print()
    print(
        f"niveles POST string: "
        f"{niveles_post_string!r}"
    )

    print()
    print("AMBITO FILTERS")
    print("-" * 78)
    print(
        f"Detected: {len(ambitos)}"
    )
    print(
        f"Checked: {len(checked_ambitos)}"
    )

    for row in ambitos:
        print(
            f"id={row['id']!r} | "
            f"value={row['value']!r} | "
            f"checked={row['checked']}"
        )

    print()
    print(
        f"ambitos POST string: "
        f"{ambitos_post_string!r}"
    )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO POST performed.")
    print("NO QEDU data endpoint called.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
