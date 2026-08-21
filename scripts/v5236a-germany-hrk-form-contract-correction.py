#!/usr/bin/env python3

import html
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path


# ============================================================
# V5.236A — GERMANY HRK FORM CONTRACT CORRECTION
#
# REASON:
# V5.236 resolved:
#   endpoint = /index.php?id=10
#   type     = 100000
#   func     = type-s
#
# but:
#   boerse = None
#
# and default serialization reported:
#   tx_szhrksearch_pi1[fach] = on
#
# Before performing any POST we must explicitly resolve:
# - szButtonBoerse exact literal/value
# - whether fach is actually checked
# - exact raw tags of all default successful controls
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - same official search page ONLY
# - ZERO POST
# - ZERO AJAX call
# - ZERO search submission
# - ZERO pagination
# - ZERO collection
# - ZERO normalization
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE FR
# ============================================================

URL = (
    "https://www.hochschulkompass.de/"
    "studium/studiengangsuche/"
    "erweiterte-studiengangsuche.html"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5236a-germany-hrk-form-contract-correction.json"
)

MAX_BYTES = 5_000_000


class NoRedirectHandler(
    urllib.request.HTTPRedirectHandler
):
    def redirect_request(
        self, req, fp, code, msg, headers, newurl
    ):
        return None


def attr(tag, name):
    m = re.search(
        rf'\b{re.escape(name)}\s*=\s*(["\'])(.*?)\1',
        tag,
        flags=re.I | re.S,
    )
    return html.unescape(m.group(2)) if m else None


def boolean_attr(tag, name):
    # Attribute name must exist as its own token.
    return bool(
        re.search(
            rf'(?<![-\w]){re.escape(name)}'
            rf'(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+))?'
            rf'(?=\s|/?>)',
            tag,
            flags=re.I,
        )
    )


def main():
    print(
        "V5.236A — GERMANY HRK "
        "FORM CONTRACT CORRECTION"
    )
    print("=" * 78)

    req = urllib.request.Request(
        URL,
        headers={
            "User-Agent": "Mozilla/5.0 UnimatchFinder-V5-Discovery",
            "Accept": "text/html,*/*",
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    try:
        with opener.open(req, timeout=60) as response:
            status = response.status
            content_type = response.headers.get("Content-Type")
            location = response.headers.get("Location")
            raw = response.read(MAX_BYTES + 1)

    except urllib.error.HTTPError as exc:
        status = exc.code
        content_type = exc.headers.get("Content-Type")
        location = exc.headers.get("Location")
        raw = exc.read(MAX_BYTES + 1)

    if len(raw) > MAX_BYTES:
        print("FAIL: byte limit exceeded.")
        return 1

    text = html.unescape(
        raw.decode("utf-8", errors="replace")
    )

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    # --------------------------------------------------------
    # szButtonBoerse — capture ANY explicit assignment form.
    # --------------------------------------------------------

    assignments = []

    patterns = [
        r'\b(?:var|let|const)\s+szButtonBoerse\s*=\s*([^;]+);',
        r'\bwindow\.szButtonBoerse\s*=\s*([^;]+);',
        r'\bszButtonBoerse\s*=\s*([^;]+);',
    ]

    for pattern in patterns:
        for m in re.finditer(
            pattern,
            text,
            flags=re.I | re.S,
        ):
            raw_value = m.group(1).strip()

            assignments.append({
                "raw": raw_value[:500],
                "context": " ".join(
                    text[
                        max(0, m.start() - 400):
                        min(len(text), m.end() + 400)
                    ].split()
                )[:1800],
            })

    # Deduplicate.
    seen = set()
    clean_assignments = []

    for item in assignments:
        marker = item["raw"]

        if marker in seen:
            continue

        seen.add(marker)
        clean_assignments.append(item)

    # --------------------------------------------------------
    # Locate exact type-s form.
    # --------------------------------------------------------

    study_form = None

    for m in re.finditer(
        r'<form\b([^>]*)>(.*?)</form>',
        text,
        flags=re.I | re.S,
    ):
        opening = "<form" + m.group(1) + ">"

        classes = (
            attr(opening, "class") or ""
        ).split()

        if "type-s" in classes:
            study_form = {
                "opening": opening,
                "body": m.group(2),
            }
            break

    controls = []

    if study_form:
        body = study_form["body"]

        for tag in re.findall(
            r'<input\b[^>]*>',
            body,
            flags=re.I | re.S,
        ):
            name = attr(tag, "name")

            if not name:
                continue

            controls.append({
                "tag": " ".join(tag.split()),
                "name": name,
                "type": (
                    attr(tag, "type") or "text"
                ).lower(),
                "value": attr(tag, "value"),
                "checked": boolean_attr(
                    tag,
                    "checked",
                ),
                "disabled": boolean_attr(
                    tag,
                    "disabled",
                ),
            })

        for m in re.finditer(
            r'<select\b([^>]*)>(.*?)</select>',
            body,
            flags=re.I | re.S,
        ):
            opening = "<select" + m.group(1) + ">"

            name = attr(opening, "name")

            if not name:
                continue

            selected_values = []

            for om in re.finditer(
                r'<option\b([^>]*)>(.*?)</option>',
                m.group(2),
                flags=re.I | re.S,
            ):
                option = "<option" + om.group(1) + ">"

                if boolean_attr(
                    option,
                    "selected",
                ):
                    selected_values.append(
                        attr(option, "value")
                    )

            controls.append({
                "tag": " ".join(opening.split()),
                "name": name,
                "type": "select",
                "selectedValues": selected_values,
                "disabled": boolean_attr(
                    opening,
                    "disabled",
                ),
            })

    # --------------------------------------------------------
    # Specific control audit.
    # --------------------------------------------------------

    target_names = {
        "tx_szhrksearch_pi1[search]",
        "tx_szhrksearch_pi1[studtyp]",
        "tx_szhrksearch_pi1[QUICK]",
        "LLkey",
        "tx_szhrksearch_pi1[fach]",
    }

    target_controls = [
        item
        for item in controls
        if item["name"] in target_names
    ]

    fach_controls = [
        item
        for item in controls
        if item["name"]
        == "tx_szhrksearch_pi1[fach]"
    ]

    fach_checked = any(
        item.get("checked") is True
        and item.get("disabled") is not True
        for item in fach_controls
    )

    # --------------------------------------------------------
    # Embedded all-count confirmation.
    # --------------------------------------------------------

    all_counts = re.findall(
        r'\bdata-all\s*=\s*["\']([^"\']+)["\']',
        text,
        flags=re.I,
    )

    status_out = (
        "GERMANY_HRK_FORM_CONTRACT_CORRECTION_PASS"
        if (
            status == 200
            and study_form is not None
            and len(clean_assignments) >= 1
        )
        else
        "GERMANY_HRK_FORM_CONTRACT_CORRECTION_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.236A",
        "country": "Germany",
        "countryCode": "DE",

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
        },

        "szButtonBoerseAssignments": clean_assignments,

        "targetControls": target_controls,

        "fach": {
            "controlCount": len(
                fach_controls
            ),
            "checkedSuccessfulControl": (
                fach_checked
            ),
        },

        "dataAllValues": all_counts,

        "status": status_out,

        "constraints": {
            "httpGets": 1,
            "ajaxPosts": 0,
            "searchSubmissions": 0,
            "pagination": 0,
            "collection": 0,
            "normalization": 0,
            "frozenCountriesTouched": False,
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
        ) + "\n",
        encoding="utf-8",
    )

    print()
    print("SZBUTTONBOERSE")
    print("-" * 78)

    print(
        f"Assignments: {len(clean_assignments)}"
    )

    for index, item in enumerate(
        clean_assignments,
        1,
    ):
        print(
            f"[{index}] raw={item['raw']!r}"
        )
        print(
            f"    {item['context']}"
        )

    if not clean_assignments:
        print("(none)")

    print()
    print("TARGET CONTROLS")
    print("-" * 78)

    for item in target_controls:
        print(
            json.dumps(
                item,
                ensure_ascii=False,
            )
        )

    if not target_controls:
        print("(none)")

    print()
    print("FACH")
    print("-" * 78)

    print(
        f"Controls: {len(fach_controls)}"
    )
    print(
        "Checked successful control: "
        f"{fach_checked}"
    )

    print()
    print("DATA-ALL COUNTS")
    print("-" * 78)

    for value in all_counts:
        print(value)

    if not all_counts:
        print("(none)")

    print()
    print(f"Status: {status_out}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO POST performed.")
    print("NO search submitted.")
    print("NO programmes collected.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
