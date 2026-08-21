#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

# ============================================================
# V5.192 — SPAIN QEDU LEVEL CATALOG DISCOVERY
#
# PURPOSE:
# Resolve ALL explicit study-level checkbox IDs exposed by
# the official QEDU page.
#
# V5.191 already proved that:
# - action=tarjeta works
# - GRADO returns structured national programme rows
# - 3962 rows came back in one response at offset=0
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - QEDU PAGE ONLY
# - ZERO POST
# - ZERO programme-data request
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
    "v5192-spain-qedu-level-catalog-discovery.json"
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


def is_checked(tag):
    return bool(
        re.search(
            r'\bchecked(?:\s*=\s*["\'][^"\']*["\'])?',
            tag,
            flags=re.I,
        )
    )


def compact(value):
    return " ".join(
        re.sub(
            r"<[^>]+>",
            " ",
            value,
        ).split()
    )


def main():
    print(
        "V5.192 — SPAIN QEDU LEVEL CATALOG DISCOVERY"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  POSTs:                  0")
    print("  programme data calls:   0")
    print("  pagination:             0")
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
    # Locate all elements carrying class "nivel".
    #
    # For each container, inspect its local HTML block for
    # checkbox input + visible label.
    # --------------------------------------------------------

    levels = []

    start_pattern = re.compile(
        r'<(?P<tag>[a-z0-9]+)\b'
        r'(?P<attrs>[^>]*'
        r'class=["\'][^"\']*\bnivel\b[^"\']*["\']'
        r'[^>]*)>',
        flags=re.I,
    )

    for match in start_pattern.finditer(text):
        tag_name = match.group("tag")

        start = match.start()

        close_pattern = re.compile(
            rf'</{re.escape(tag_name)}\s*>',
            flags=re.I,
        )

        close = close_pattern.search(
            text,
            match.end(),
        )

        if close:
            block = text[
                start:close.end()
            ]
        else:
            block = text[
                start:match.end() + 2500
            ]

        inputs = re.findall(
            r'<input\b[^>]*>',
            block,
            flags=re.I,
        )

        for input_tag in inputs:
            input_type = (
                attr(input_tag, "type") or ""
            ).lower()

            if input_type != "checkbox":
                continue

            input_id = attr(
                input_tag,
                "id",
            )

            if not input_id:
                continue

            # Explicit label tied to this ID, when present.
            label = None

            label_pattern = re.search(
                rf'<label\b[^>]*for=["\']'
                rf'{re.escape(input_id)}'
                rf'["\'][^>]*>(.*?)</label>',
                text,
                flags=re.I | re.S,
            )

            if label_pattern:
                label = compact(
                    label_pattern.group(1)
                )

            levels.append(
                {
                    "id": input_id,
                    "postId": (
                        input_id.upper()
                    ),
                    "value": attr(
                        input_tag,
                        "value",
                    ),
                    "checked": is_checked(
                        input_tag
                    ),
                    "label": label,
                }
            )

    # --------------------------------------------------------
    # Deduplicate by explicit ID.
    # --------------------------------------------------------

    unique_levels = []
    seen = set()

    for row in levels:
        if row["id"] in seen:
            continue

        seen.add(row["id"])
        unique_levels.append(row)

    levels = unique_levels

    checked = [
        row
        for row in levels
        if row["checked"]
    ]

    # QEDU source JS wraps each level ID in single quotes.
    all_post_string = ",".join(
        f"'{row['postId']}'"
        for row in levels
    )

    default_post_string = ",".join(
        f"'{row['postId']}'"
        for row in checked
    )

    # --------------------------------------------------------
    # Cross-check against level literals explicitly used by
    # QEDU inline JavaScript.
    # --------------------------------------------------------

    js_level_literals = sorted(
        set(
            re.findall(
                r"""["'](
                    GRADO
                    |GRADOD
                    |MASTER
                    |MASTERD
                    |DOCTOR
                    |DOCTORADO
                )["']""",
                text,
                flags=re.I | re.X,
            )
        )
    )

    if (
        http_status == 200
        and len(levels) >= 1
    ):
        status = (
            "SPAIN_QEDU_LEVEL_CATALOG_RESOLVED"
        )
    else:
        status = (
            "SPAIN_QEDU_LEVEL_CATALOG_NEEDS_REVIEW"
        )

    report = {
        "version": "V5.192",
        "country": "Spain",
        "countryCode": "ES",
        "source": "QEDU",

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
        },

        "levels": levels,
        "levelCount": len(levels),

        "checkedLevels": checked,

        "allLevelsPostString": (
            all_post_string
        ),

        "defaultLevelsPostString": (
            default_post_string
        ),

        "explicitJsLevelLiterals": (
            js_level_literals
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "posts": 0,
            "programmeDataCalls": 0,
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
    print("QEDU LEVELS")
    print("-" * 78)
    print(
        f"Explicit level count: "
        f"{len(levels)}"
    )

    for row in levels:
        print(
            f"id={row['id']!r} | "
            f"post={row['postId']!r} | "
            f"checked={row['checked']} | "
            f"label={row['label']!r}"
        )

    print()
    print(
        "Default niveles POST string: "
        f"{default_post_string!r}"
    )

    print(
        "All niveles POST string: "
        f"{all_post_string!r}"
    )

    print()
    print("EXPLICIT JS LEVEL LITERALS")
    print("-" * 78)

    if js_level_literals:
        for value in js_level_literals:
            print(value)
    else:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO POST performed.")
    print("NO programme dataset collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
