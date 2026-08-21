#!/usr/bin/env python3

import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


# ============================================================
# V5.237 — GERMANY HRK DEFAULT COUNT POST
#
# PRECONDITION:
# V5.236A =
# GERMANY_HRK_FORM_CONTRACT_CORRECTION_PASS
#
# EXPLICIT CONTRACT:
# POST /index.php?id=10
#
# type   = 100000
# func   = type-s
# boerse = 0
#
# frm successful default controls:
#   tx_szhrksearch_pi1[search]  = 1
#   tx_szhrksearch_pi1[studtyp] = 3
#   tx_szhrksearch_pi1[QUICK]   = 1
#   LLkey                        = 0
#
# fach is an empty text input and is therefore serialized
# by jQuery serializeArray() as an empty string.
#
# PURPOSE:
# Perform exactly ONE official AJAX count POST and inspect
# only the returned count/contract structure.
#
# HARD GATES:
# - EXACTLY ONE HTTP POST
# - ZERO GET
# - exact official AJAX endpoint ONLY
# - ZERO redirects
# - ZERO retries
# - ZERO pagination
# - ZERO result-page requests
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE FR
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = "https://www.hochschulkompass.de/index.php?id=10"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5237-germany-hrk-default-count-post.json"
)

MAX_BYTES = 2_000_000


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(
        self, req, fp, code, msg, headers, newurl
    ):
        return None


def main():
    print("V5.237 — GERMANY HRK DEFAULT COUNT POST")
    print("=" * 78)
    print(f"URL: {URL}")

    # jQuery serialization semantics:
    #
    # postData = {
    #   type: "100000",
    #   func: "type-s",
    #   frm: [
    #       {name: ..., value: ...},
    #       ...
    #   ],
    #   boerse: 0
    # }
    #
    # jQuery encodes nested frm entries as:
    # frm[0][name]=...
    # frm[0][value]=...
    # etc.

    form_controls = [
        (
            "tx_szhrksearch_pi1[search]",
            "1",
        ),
        (
            "tx_szhrksearch_pi1[studtyp]",
            "3",
        ),
        (
            "tx_szhrksearch_pi1[QUICK]",
            "1",
        ),
        (
            "LLkey",
            "0",
        ),
        (
            "tx_szhrksearch_pi1[fach]",
            "",
        ),
    ]

    payload = [
        ("type", "100000"),
        ("func", "type-s"),
    ]

    for i, (name, value) in enumerate(form_controls):
        payload.append(
            (f"frm[{i}][name]", name)
        )
        payload.append(
            (f"frm[{i}][value]", value)
        )

    payload.append(("boerse", "0"))

    encoded = urllib.parse.urlencode(
        payload
    ).encode("utf-8")

    print()
    print("HARD GATE:")
    print("  HTTP POSTs max:          1")
    print("  HTTP GETs:               0")
    print("  endpoint:                exact AJAX ONLY")
    print("  redirects:               0")
    print("  retries:                 0")
    print("  pagination:              0")
    print("  result-page requests:    0")
    print("  collection:              0")
    print("  normalization:           0")
    print("  approval:                0")

    print()
    print("REQUEST CONTRACT")
    print("-" * 78)
    print("type:   '100000'")
    print("func:   'type-s'")
    print("boerse: '0'")

    for i, (name, value) in enumerate(form_controls):
        print(
            f"frm[{i}]: "
            f"name={name!r} | value={value!r}"
        )

    req = urllib.request.Request(
        URL,
        data=encoded,
        headers={
            "User-Agent":
                "Mozilla/5.0 UnimatchFinder-V5-Discovery",
            "Accept":
                "application/json,text/javascript,*/*;q=0.01",
            "Content-Type":
                "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With":
                "XMLHttpRequest",
            "Referer":
                "https://www.hochschulkompass.de/"
                "studium/studiengangsuche/"
                "erweiterte-studiengangsuche.html",
        },
        method="POST",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    try:
        with opener.open(req, timeout=60) as response:
            status = response.status
            content_type = response.headers.get(
                "Content-Type"
            )
            location = response.headers.get(
                "Location"
            )
            raw = response.read(MAX_BYTES + 1)

    except urllib.error.HTTPError as exc:
        status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )
        location = exc.headers.get(
            "Location"
        )
        raw = exc.read(MAX_BYTES + 1)

    if len(raw) > MAX_BYTES:
        print("FAIL: response exceeded byte gate.")
        return 1

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    try:
        parsed = json.loads(text)
        json_valid = True
    except Exception:
        parsed = None
        json_valid = False

    print()
    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")
    print(f"JSON valid: {json_valid}")

    print()
    print("RESPONSE")
    print("-" * 78)

    if json_valid:
        print(
            json.dumps(
                parsed,
                ensure_ascii=False,
                indent=2,
            )[:10000]
        )
    else:
        print(text[:5000])

    result_count = None
    result_count_b = None
    returned_func = None
    valid = None

    if isinstance(parsed, dict):
        result_count = parsed.get("results")
        result_count_b = parsed.get("resultsB")
        returned_func = parsed.get("func")
        valid = parsed.get("valid")

    print()
    print("CONTRACT")
    print("-" * 78)
    print(f"func: {returned_func!r}")
    print(f"results: {result_count!r}")
    print(f"resultsB: {result_count_b!r}")
    print(
        "valid type: "
        f"{type(valid).__name__ if valid is not None else None}"
    )

    checks = {
        "http_200": status == 200,
        "json_valid": json_valid,
        "response_dict": isinstance(parsed, dict),
        "func_type_s": returned_func == "type-s",
        "results_present": (
            result_count is not None
        ),
    }

    failed = [
        name
        for name, passed in checks.items()
        if not passed
    ]

    status_out = (
        "GERMANY_HRK_DEFAULT_COUNT_POST_PASS"
        if not failed
        else
        "GERMANY_HRK_DEFAULT_COUNT_POST_FAILED"
    )

    report = {
        "version": "V5.237",
        "country": "Germany",
        "countryCode": "DE",

        "request": {
            "url": URL,
            "method": "POST",
            "type": "100000",
            "func": "type-s",
            "boerse": "0",
            "frm": [
                {
                    "name": name,
                    "value": value,
                }
                for name, value in form_controls
            ],
        },

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
        },

        "response": {
            "jsonValid": json_valid,
            "func": returned_func,
            "results": result_count,
            "resultsB": result_count_b,
            "validType": (
                type(valid).__name__
                if valid is not None
                else None
            ),
        },

        "checks": checks,
        "failedChecks": failed,
        "status": status_out,

        "constraints": {
            "httpPosts": 1,
            "httpGets": 0,
            "redirects": 0,
            "retries": 0,
            "pagination": 0,
            "resultPageRequests": 0,
            "programmesCollected": 0,
            "normalization": False,
            "approval": False,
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
        ) + "\n",
        encoding="utf-8",
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f"{'PASS' if passed else 'FAIL'} | {name}"
        )

    print()
    print(f"Failed checks: {len(failed)}")
    print(f"Status: {status_out}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO GET performed.")
    print("NO redirect followed.")
    print("NO retry performed.")
    print("NO pagination performed.")
    print("NO result page requested.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
