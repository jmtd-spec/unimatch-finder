#!/usr/bin/env python3

import html
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path


# ============================================================
# V5.236 — GERMANY HRK DEFAULT STUDY FORM CONTRACT RESOLUTION
#
# PRECONDITION:
# V5.235 = GERMANY_HRK_XAJAX_CONTRACT_FOUND
#
# V5.235 EXPLICIT CONTRACT:
# POST /index.php?id=10
#
# postData:
#   type   = "100000"
#   func   = formClass
#   frm    = form.serializeArray()
#   boerse = szButtonBoerse
#
# PURPOSE:
# Resolve WITHOUT POSTING:
# - exact study form class
# - exact default successful controls corresponding to
#   jQuery serializeArray()
# - szButtonBoerse explicit page value
# - exact form action
# - default result-count hints already embedded in HTML
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - official search page ONLY
# - ZERO redirects
# - ZERO AJAX POST
# - ZERO search submission
# - ZERO endpoint follow-up
# - ZERO pagination
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE FR
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================


URL = (
    "https://www.hochschulkompass.de/"
    "studium/studiengangsuche/"
    "erweiterte-studiengangsuche.html"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5236-germany-hrk-default-study-form-resolution.json"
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
    m = re.search(
        rf'\b{re.escape(name)}\s*=\s*["\']([^"\']*)["\']',
        tag,
        flags=re.I | re.S,
    )

    if not m:
        return None

    return html.unescape(
        m.group(1)
    )


def has_boolean_attr(tag, name):
    return bool(
        re.search(
            rf'\b{re.escape(name)}(?:\s|=|/?>)',
            tag,
            flags=re.I,
        )
    )


def clean_text(value):
    return " ".join(
        value.split()
    )


def main():
    print(
        "V5.236 — GERMANY HRK "
        "DEFAULT STUDY FORM CONTRACT RESOLUTION"
    )
    print("=" * 78)

    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  target:                 official search page ONLY")
    print("  redirects:              0")
    print("  AJAX POSTs:             0")
    print("  search submissions:     0")
    print("  endpoint follow-ups:    0")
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
            timeout=60,
        ) as response:
            status = response.status
            content_type = response.headers.get(
                "Content-Type"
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
        location = exc.headers.get(
            "Location"
        )
        raw = exc.read(
            MAX_BYTES + 1
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: response exceeded hard byte limit."
        )
        return 1

    text = html.unescape(
        raw.decode(
            "utf-8",
            errors="replace",
        )
    )

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    # ========================================================
    # GLOBAL JS VALUES
    # ========================================================

    boerse_match = re.search(
        r'\bvar\s+szButtonBoerse\s*=\s*'
        r'(["\'])(.*?)\1\s*;',
        text,
        flags=re.I | re.S,
    )

    if not boerse_match:
        boerse_match = re.search(
            r'\bszButtonBoerse\s*=\s*'
            r'(["\'])(.*?)\1',
            text,
            flags=re.I | re.S,
        )

    sz_button_boerse = (
        boerse_match.group(2)
        if boerse_match
        else None
    )

    # ========================================================
    # FORMS
    # ========================================================

    forms = []

    for m in re.finditer(
        r'<form\b([^>]*)>(.*?)</form>',
        text,
        flags=re.I | re.S,
    ):
        opening = (
            "<form"
            + m.group(1)
            + ">"
        )

        body = m.group(2)

        forms.append({
            "opening": opening,
            "body": body,
            "class": attr(
                opening,
                "class",
            ),
            "method": attr(
                opening,
                "method",
            ),
            "action": attr(
                opening,
                "action",
            ),
            "dataStype": attr(
                opening,
                "data-stype",
            ),
        })

    study_forms = []

    for form in forms:
        classes = (
            form["class"] or ""
        ).split()

        if "type-s" in classes:
            study_forms.append(
                form
            )

    # ========================================================
    # EXACT DEFAULT serializeArray()-STYLE CONTROLS
    #
    # Successful controls only:
    # - named
    # - enabled
    # - checked checkbox/radio only
    # - selected options
    # - submit/buttons excluded
    # ========================================================

    serialized = []

    if len(study_forms) == 1:
        body = study_forms[0][
            "body"
        ]

        # INPUTS
        for tag in re.findall(
            r'<input\b[^>]*>',
            body,
            flags=re.I | re.S,
        ):
            name = attr(
                tag,
                "name",
            )

            if not name:
                continue

            if has_boolean_attr(
                tag,
                "disabled",
            ):
                continue

            input_type = (
                attr(
                    tag,
                    "type",
                )
                or "text"
            ).lower()

            if input_type in {
                "submit",
                "button",
                "reset",
                "file",
                "image",
            }:
                continue

            if (
                input_type
                in {
                    "checkbox",
                    "radio",
                }
                and not has_boolean_attr(
                    tag,
                    "checked",
                )
            ):
                continue

            value = attr(
                tag,
                "value",
            )

            if value is None:
                value = "on"

            serialized.append({
                "name": name,
                "value": value,
                "source": "input",
                "type": input_type,
            })

        # SELECTS
        for sm in re.finditer(
            r'<select\b([^>]*)>(.*?)</select>',
            body,
            flags=re.I | re.S,
        ):
            opening = (
                "<select"
                + sm.group(1)
                + ">"
            )

            select_body = sm.group(2)

            name = attr(
                opening,
                "name",
            )

            if not name:
                continue

            if has_boolean_attr(
                opening,
                "disabled",
            ):
                continue

            options = []

            for om in re.finditer(
                r'<option\b([^>]*)>(.*?)</option>',
                select_body,
                flags=re.I | re.S,
            ):
                option_tag = (
                    "<option"
                    + om.group(1)
                    + ">"
                )

                value = attr(
                    option_tag,
                    "value",
                )

                if value is None:
                    value = clean_text(
                        re.sub(
                            r"<[^>]+>",
                            " ",
                            om.group(2),
                        )
                    )

                options.append({
                    "value": value,
                    "selected": (
                        has_boolean_attr(
                            option_tag,
                            "selected",
                        )
                    ),
                    "disabled": (
                        has_boolean_attr(
                            option_tag,
                            "disabled",
                        )
                    ),
                })

            selected = [
                option
                for option in options
                if (
                    option["selected"]
                    and not option["disabled"]
                )
            ]

            # HTML default: if no explicit selected and this
            # is single-select, first non-disabled option.
            multiple = has_boolean_attr(
                opening,
                "multiple",
            )

            if (
                not selected
                and not multiple
            ):
                first = next(
                    (
                        option
                        for option in options
                        if not option[
                            "disabled"
                        ]
                    ),
                    None,
                )

                if first:
                    selected = [
                        first
                    ]

            for option in selected:
                serialized.append({
                    "name": name,
                    "value": (
                        option[
                            "value"
                        ]
                    ),
                    "source": "select",
                })

        # TEXTAREAS
        for tm in re.finditer(
            r'<textarea\b([^>]*)>(.*?)</textarea>',
            body,
            flags=re.I | re.S,
        ):
            opening = (
                "<textarea"
                + tm.group(1)
                + ">"
            )

            name = attr(
                opening,
                "name",
            )

            if not name:
                continue

            if has_boolean_attr(
                opening,
                "disabled",
            ):
                continue

            serialized.append({
                "name": name,
                "value": html.unescape(
                    tm.group(2)
                ),
                "source": "textarea",
            })

    # ========================================================
    # COUNT HINTS
    # ========================================================

    count_hints = []

    for m in re.finditer(
        r'\bdata-([A-Za-z0-9_-]*(?:all|counter)[A-Za-z0-9_-]*)'
        r'\s*=\s*["\']([^"\']*)["\']',
        text,
        flags=re.I,
    ):
        count_hints.append({
            "attribute": (
                m.group(1)
            ),
            "value": (
                html.unescape(
                    m.group(2)
                )
            ),
        })

    # ========================================================
    # DECISION
    # ========================================================

    contract_resolved = (
        status == 200
        and len(
            study_forms
        ) == 1
        and sz_button_boerse
        is not None
    )

    if contract_resolved:
        result_status = (
            "GERMANY_HRK_DEFAULT_STUDY_FORM_RESOLVED"
        )

    elif status == 200:
        result_status = (
            "GERMANY_HRK_DEFAULT_STUDY_FORM_NEEDS_REVIEW"
        )

    else:
        result_status = (
            "GERMANY_HRK_DEFAULT_STUDY_FORM_FAILED"
        )

    report = {
        "version": "V5.236",

        "country": "Germany",
        "countryCode": "DE",

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "location": (
                location
            ),
        },

        "ajaxContract": {
            "endpoint": (
                "/index.php?id=10"
            ),
            "type": "100000",
            "function": (
                "type-s"
                if len(
                    study_forms
                ) == 1
                else None
            ),
            "boerse": (
                sz_button_boerse
            ),
        },

        "forms": [
            {
                "class": form[
                    "class"
                ],
                "method": form[
                    "method"
                ],
                "action": form[
                    "action"
                ],
                "dataStype": form[
                    "dataStype"
                ],
            }
            for form in forms
        ],

        "studyFormCount": (
            len(
                study_forms
            )
        ),

        "defaultSerializedControls": (
            serialized
        ),

        "countHints": (
            count_hints
        ),

        "status": (
            result_status
        ),

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "ajaxPosts": 0,
            "searchSubmissions": 0,
            "endpointFollowups": 0,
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

    print()
    print("AJAX CONTRACT")
    print("-" * 78)

    print(
        "Endpoint: /index.php?id=10"
    )
    print(
        "type: '100000'"
    )
    print(
        "func: "
        + (
            "'type-s'"
            if len(
                study_forms
            ) == 1
            else "(unresolved)"
        )
    )
    print(
        f"boerse: {sz_button_boerse!r}"
    )

    print()
    print("STUDY FORM")
    print("-" * 78)

    print(
        f"Detected type-s forms: {len(study_forms)}"
    )

    if len(
        study_forms
    ) == 1:
        form = study_forms[0]

        print(
            f"class={form['class']!r}"
        )
        print(
            f"method={form['method']!r}"
        )
        print(
            f"action={form['action']!r}"
        )
        print(
            f"data-stype={form['dataStype']!r}"
        )

    print()
    print("DEFAULT SERIALIZED CONTROLS")
    print("-" * 78)

    print(
        f"Count: {len(serialized)}"
    )

    for index, item in enumerate(
        serialized,
        1,
    ):
        print(
            f"[{index}] "
            f"name={item['name']!r} | "
            f"value={item['value']!r}"
        )

    if not serialized:
        print("(none)")

    print()
    print("COUNT HINTS")
    print("-" * 78)

    print(
        f"Count: {len(count_hints)}"
    )

    for item in count_hints[
        :50
    ]:
        print(
            f"{item['attribute']}: "
            f"{item['value']!r}"
        )

    if not count_hints:
        print("(none)")

    print()
    print(
        f"Status: {result_status}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO AJAX POST performed.")
    print("NO search submitted.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
