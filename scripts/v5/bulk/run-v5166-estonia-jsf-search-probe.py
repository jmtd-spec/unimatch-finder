from urllib.request import Request, build_opener, HTTPCookieProcessor
from urllib.parse import urlencode, urljoin
from http.cookiejar import CookieJar
from pathlib import Path
import re
import json
from datetime import datetime, timezone

PAGE = (
    "https://enda.ehis.ee/"
    "avalik/avalik/oppekava/OppekavaOtsi.faces"
)

OUTPUT = Path(
    "scripts/data/v5-discovery/"
    "v5166-estonia-jsf-search-probe.json"
)

print("")
print("======================================")
print(" V5.166 ESTONIA JSF SEARCH PROBE")
print("======================================")

jar = CookieJar()
opener = build_opener(
    HTTPCookieProcessor(jar)
)

# --------------------------------------------------
# STEP 1 — GET FORM
# --------------------------------------------------

print("")
print("=== STEP 1: FORM GET ===")

req = Request(
    PAGE,
    headers={
        "User-Agent": "UniMatch-V5.166/1.0"
    }
)

with opener.open(req, timeout=30) as r:
    html = r.read().decode(
        "utf-8",
        errors="replace"
    )
    final_url = r.geturl()
    status = r.status

print(f"HTTP:  {status}")
print(f"Final: {final_url}")
print(f"Bytes: {len(html.encode('utf-8'))}")

# --------------------------------------------------
# PARSE FORM
# --------------------------------------------------

form_match = re.search(
    r'<form\b[^>]*'
    r'id=["\']focusForm["\'][^>]*'
    r'action=["\']([^"\']+)["\']',
    html,
    re.I
)

if not form_match:
    # action/id ordering may be reversed
    form_tag = None

    for m in re.finditer(
        r'<form\b[^>]*>',
        html,
        re.I
    ):
        tag = m.group(0)

        if re.search(
            r'id=["\']focusForm["\']',
            tag,
            re.I
        ):
            form_tag = tag
            break

    if not form_tag:
        raise RuntimeError(
            "focusForm not found"
        )

    action_match = re.search(
        r'action=["\']([^"\']+)["\']',
        form_tag,
        re.I
    )

    if not action_match:
        raise RuntimeError(
            "focusForm action not found"
        )

    action = action_match.group(1)

else:
    action = form_match.group(1)

action = (
    action
    .replace("&amp;", "&")
)

post_url = urljoin(
    final_url,
    action
)

print("")
print("=== FORM ===")
print(f"POST: {post_url}")

# --------------------------------------------------
# HIDDEN FIELDS
# --------------------------------------------------

payload = {}

for m in re.finditer(
    r'<input\b[^>]*>',
    html,
    re.I
):
    tag = m.group(0)

    name_m = re.search(
        r'name=["\']([^"\']+)["\']',
        tag,
        re.I
    )

    if not name_m:
        continue

    type_m = re.search(
        r'type=["\']([^"\']+)["\']',
        tag,
        re.I
    )

    if (
        type_m and
        type_m.group(1).lower() != "hidden"
    ):
        continue

    value_m = re.search(
        r'value=["\']([^"\']*)["\']',
        tag,
        re.I
    )

    payload[name_m.group(1)] = (
        value_m.group(1)
        if value_m
        else ""
    )

payload["focusForm"] = "focusForm"

# --------------------------------------------------
# DETECT SEARCH BUTTON
# --------------------------------------------------

buttons = []

for m in re.finditer(
    r'<(?:input|button)\b[^>]*>',
    html,
    re.I
):
    tag = m.group(0)

    name_m = re.search(
        r'name=["\']([^"\']+)["\']',
        tag,
        re.I
    )

    value_m = re.search(
        r'value=["\']([^"\']*)["\']',
        tag,
        re.I
    )

    text = (
        value_m.group(1)
        if value_m
        else ""
    )

    if (
        name_m and
        re.search(
            r'otsi|search',
            tag + " " + text,
            re.I
        )
    ):
        buttons.append({
            "name": name_m.group(1),
            "value": text
        })

print("")
print("=== SEARCH BUTTON CANDIDATES ===")
print(f"Count: {len(buttons)}")

for b in buttons[:10]:
    print(
        f'{b["name"]} | {b["value"]}'
    )

if not buttons:
    raise RuntimeError(
        "No deterministic search button found"
    )

button = buttons[0]

payload[button["name"]] = (
    button["value"]
    or button["name"]
)

# --------------------------------------------------
# STEP 2 — ONE SEARCH
# Empty/default filters intentionally:
# probe result structure only.
# --------------------------------------------------

print("")
print("=== STEP 2: ONE SEARCH ===")

body = urlencode(
    payload
).encode("utf-8")

req = Request(
    post_url,
    data=body,
    headers={
        "User-Agent":
            "UniMatch-V5.166/1.0",

        "Content-Type":
            "application/x-www-form-urlencoded",

        "Referer":
            final_url
    }
)

with opener.open(req, timeout=30) as r:
    result = r.read().decode(
        "utf-8",
        errors="replace"
    )

    result_url = r.geturl()
    result_status = r.status

print(f"HTTP:  {result_status}")
print(f"Final: {result_url}")
print(
    f"Bytes: "
    f"{len(result.encode('utf-8'))}"
)

# --------------------------------------------------
# RESULT SIGNALS
# --------------------------------------------------

curriculum_links = []

for m in re.finditer(
    r'href=["\']([^"\']+)["\']',
    result,
    re.I
):
    href = (
        m.group(1)
        .replace("&amp;", "&")
    )

    if re.search(
        r'oppekava',
        href,
        re.I
    ):
        curriculum_links.append(
            urljoin(
                result_url,
                href
            )
        )

curriculum_links = list(
    dict.fromkeys(curriculum_links)
)

oid_signals = sorted(
    set(
        re.findall(
            r'\b(?:oid|id)[=:/"\'\s]+'
            r'([A-Za-z0-9._-]{5,})',
            result,
            re.I
        )
    )
)

table_rows = len(
    re.findall(
        r'<tr\b',
        result,
        re.I
    )
)

programme_signal = bool(
    re.search(
        r'oppekava|curriculum',
        result,
        re.I
    )
)

institution_signal = bool(
    re.search(
        r'kool|õppeasutus|institution|school',
        result,
        re.I
    )
)

print("")
print("=== RESULT STRUCTURE ===")

print(
    f"Table rows:       {table_rows}"
)

print(
    f"Curriculum links: {len(curriculum_links)}"
)

print(
    f"ID/OID signals:   {len(oid_signals)}"
)

print(
    f"Programme signal: {programme_signal}"
)

print(
    f"Institution:      {institution_signal}"
)

print("")
print("=== FIRST CURRICULUM LINKS ===")

for link in curriculum_links[:10]:
    print(link)

viable = (
    result_status == 200
    and programme_signal
    and (
        len(curriculum_links) > 0
        or table_rows > 1
    )
)

status_name = (
    "ESTONIA_JSF_RESULTS_VIABLE"
    if viable
    else
    "ESTONIA_JSF_RESULTS_NEED_REVIEW"
)

report = {
    "version": "V5.166",
    "generatedAt": datetime.now(
        timezone.utc
    ).isoformat(),
    "countryCode": "EE",
    "country": "Estonia",
    "formGet": {
        "http": status,
        "url": final_url
    },
    "search": {
        "http": result_status,
        "url": result_url,
        "button": button,
        "requests": 1
    },
    "results": {
        "tableRows": table_rows,
        "curriculumLinks": curriculum_links,
        "idSignals": oid_signals[:100],
        "programmeSignal": programme_signal,
        "institutionSignal": institution_signal
    },
    "viable": viable,
    "status": status_name
}

OUTPUT.parent.mkdir(
    parents=True,
    exist_ok=True
)

OUTPUT.write_text(
    json.dumps(
        report,
        ensure_ascii=False,
        indent=2
    ) + "\n",
    encoding="utf-8"
)

print("")
print("======================================")
print(" V5.166 RESULT")
print("======================================")

print(
    f"Curriculum links: {len(curriculum_links)}"
)

print(
    f"Table rows:       {table_rows}"
)

print(
    f"Programme signal: {programme_signal}"
)

print(
    f"Viable:           {viable}"
)

print(
    f"Status:           {status_name}"
)

print("")
print(f"Created: {OUTPUT}")

print("")
print("🔒 TWO EHIS REQUESTS TOTAL")
print("🔒 ONE SEARCH EXECUTION MAX")
print("🔒 ZERO PAGINATION")
print("🔒 ZERO CURRICULUM DETAIL REQUESTS")
print("🔒 ZERO COLLECTION")
print("🔒 ZERO NORMALIZATION")
print("🔒 ZERO APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU/LT FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
