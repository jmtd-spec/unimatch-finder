from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from datetime import datetime, timezone

INDEX = Path(
    "scripts/data/v5-discovery/"
    "v5145-lithuania-education-providers-audit.json"
)

OUTPUT = Path(
    "scripts/data/v5-discovery/"
    "v5147b-lithuania-provider-key-legalcode-map.json"
)

XLSX_URL = (
    "https://www.aikos.smm.lt/en/StudyProgramm/"
    "EducationProviders/SitePages/Home.aspx?export=xlsx"
)

NS = {
    "m":
        "http://schemas.openxmlformats.org/"
        "spreadsheetml/2006/main"
}

def clean(v):
    return re.sub(
        r"\s+",
        " ",
        str(v or "")
    ).strip()

def norm(v):
    return (
        clean(v)
        .lower()
        .replace("„", "")
        .replace("“", "")
        .replace("”", "")
        .replace('"', "")
        .replace("'", "")
    )

print("")
print("======================================")
print(" V5.147B PROVIDER KEY ↔ LEGAL CODE")
print("======================================")

state = json.loads(
    INDEX.read_text(
        encoding="utf-8"
    )
)

visible = (
    state.get(
        "providerDetailLinks",
        []
    )
)

print("")
print("=== VISIBLE AIKOS PROVIDERS ===")
print(
    f"Links: {len(visible)}"
)

for item in visible:
    print(
        f"{item.get('key')} | "
        f"{item.get('text')}"
    )

#
# ONE official provider XLSX GET.
#
req = Request(
    XLSX_URL,
    headers={
        "User-Agent":
            "UniMatch-V5.147B/1.0",

        "Accept":
            (
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet"
            ),
    },
)

with urlopen(req) as res:
    raw = res.read()
    status = res.status

print("")
print("=== XLSX ===")
print(
    f"HTTP:  {status}"
)
print(
    f"Bytes: {len(raw)}"
)

if (
    status != 200
    or not raw.startswith(b"PK")
):
    raise SystemExit(
        "Invalid provider XLSX"
    )

zf = zipfile.ZipFile(
    BytesIO(raw)
)

shared = []

if (
    "xl/sharedStrings.xml"
    in zf.namelist()
):
    root = ET.fromstring(
        zf.read(
            "xl/sharedStrings.xml"
        )
    )

    for si in root.findall(
        "m:si",
        NS
    ):
        shared.append(
            "".join(
                n.text or ""
                for n in si.iter()
                if n.tag.endswith(
                    "}t"
                )
            )
        )

def col_number(ref):
    m = re.match(
        r"([A-Z]+)",
        ref or ""
    )

    if not m:
        return None

    n = 0

    for ch in m.group(1):
        n = n * 26 + ord(ch) - 64

    return n

def cell_value(cell):
    typ = cell.attrib.get("t")

    if typ == "inlineStr":
        return "".join(
            n.text or ""
            for n in cell.iter()
            if n.tag.endswith("}t")
        )

    node = cell.find(
        "m:v",
        NS
    )

    if node is None:
        return ""

    value = node.text or ""

    if typ == "s":
        try:
            value = shared[
                int(value)
            ]
        except Exception:
            pass

    return value

sheet = ET.fromstring(
    zf.read(
        "xl/worksheets/sheet0.xml"
    )
)

rows = []
max_col = 0

for row in sheet.findall(
    ".//m:sheetData/m:row",
    NS
):
    values = {}

    for cell in row.findall(
        "m:c",
        NS
    ):
        ref = cell.attrib.get("r")
        col = col_number(ref)

        if not col:
            continue

        max_col = max(
            max_col,
            col
        )

        values[col] = cell_value(
            cell
        )

    rows.append(values)

matrix = [
    [
        values.get(i, "")
        for i in range(
            1,
            max_col + 1
        )
    ]
    for values in rows
]

header = [
    clean(x)
    for x in matrix[0]
]

records = []

for row in matrix[1:]:
    row = row + [""] * (
        len(header) -
        len(row)
    )

    if not any(
        clean(x)
        for x in row
    ):
        continue

    records.append(
        {
            header[i]:
                clean(row[i])
            for i in range(
                len(header)
            )
        }
    )

TITLE = "Title"
LEGAL = "Code of legal entity"
ADDRESS = "Address"

by_title = {}

for row in records:
    key = norm(
        row.get(
            TITLE
        )
    )

    by_title.setdefault(
        key,
        []
    ).append(row)

#
# Cross-match visible AIKOS links with XLSX.
#
matches = []
unmatched = []
ambiguous = []

for item in visible:
    title = clean(
        item.get(
            "text"
        )
    )

    key = str(
        item.get(
            "key"
        ) or ""
    )

    candidates = by_title.get(
        norm(title),
        []
    )

    if len(candidates) == 1:
        row = candidates[0]

        matches.append({
            "aikosKey":
                key,

            "title":
                title,

            "legalEntityCode":
                row.get(
                    LEGAL
                ),

            "address":
                row.get(
                    ADDRESS
                )
        })

    elif len(candidates) > 1:
        ambiguous.append({
            "aikosKey":
                key,

            "title":
                title,

            "matches":
                candidates
        })

    else:
        unmatched.append({
            "aikosKey":
                key,

            "title":
                title
        })

print("")
print("=== EXACT TITLE MATCHES ===")

print(
    f"Matched:   {len(matches)}"
)

print(
    f"Ambiguous: {len(ambiguous)}"
)

print(
    f"Unmatched: {len(unmatched)}"
)

for item in matches:
    print("")
    print(
        json.dumps(
            item,
            ensure_ascii=False
        )
    )

#
# Numeric relationship audit.
#
numeric = []

for item in matches:
    aikos = item[
        "aikosKey"
    ]

    legal = item[
        "legalEntityCode"
    ]

    if (
        aikos.isdigit()
        and legal
        and legal.isdigit()
    ):
        numeric.append({
            **item,

            "aikosLength":
                len(aikos),

            "legalLength":
                len(legal),

            "aikosEndsWithLegal":
                aikos.endswith(
                    legal
                ),

            "aikosStartsWithLegal":
                aikos.startswith(
                    legal
                ),

            "legalInAikos":
                legal in aikos,

            "prefixBeforeLegal":
                (
                    aikos[
                        :len(aikos)-len(legal)
                    ]
                    if aikos.endswith(
                        legal
                    )
                    else None
                )
        })

print("")
print("=== KEY ↔ LEGAL CODE RELATIONSHIP ===")

for item in numeric:
    print("")
    print(
        json.dumps(
            item,
            ensure_ascii=False
        )
    )

all_suffix = (
    len(numeric) > 0
    and all(
        x[
            "aikosEndsWithLegal"
        ]
        for x in numeric
    )
)

prefixes = sorted(
    set(
        x[
            "prefixBeforeLegal"
        ]
        for x in numeric
        if x[
            "prefixBeforeLegal"
        ] is not None
    )
)

print("")
print("=== RELATIONSHIP SUMMARY ===")

print(
    f"Numeric pairs:          {len(numeric)}"
)

print(
    f"All key ends legal:     {all_suffix}"
)

print(
    f"Observed prefixes:      {prefixes}"
)

#
# Look for exact single transformation.
#
deterministic = (
    len(numeric) >= 3
    and all_suffix
    and len(prefixes) == 1
)

if deterministic:
    status_text = (
        "PROVIDER_KEY_LEGALCODE_MAPPING_DETERMINISTIC"
    )
elif numeric:
    status_text = (
        "PROVIDER_KEY_LEGALCODE_RELATIONSHIP_FOUND_NEEDS_REVIEW"
    )
else:
    status_text = (
        "PROVIDER_KEY_LEGALCODE_MAPPING_NOT_FOUND"
    )

report = {
    "version":
        "V5.147B",

    "generated_at":
        datetime.now(
            timezone.utc
        ).isoformat(),

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "visibleProviderLinks":
        len(visible),

    "exactMatches":
        matches,

    "ambiguous":
        ambiguous,

    "unmatched":
        unmatched,

    "numericRelationships":
        numeric,

    "allKeyEndsWithLegalCode":
        all_suffix,

    "observedPrefixes":
        prefixes,

    "deterministic":
        deterministic,

    "requests": {
        "providerXlsx":
            1
    },

    "providerDetailRequests":
        0,

    "programmeRequests":
        0,

    "pagination":
        False,

    "collection":
        False,

    "normalization":
        False,

    "automaticApproval":
        False,

    "status":
        status_text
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
print(" V5.147B RESULT")
print("======================================")

print(
    f"Exact matches:       {len(matches)}"
)

print(
    f"Numeric pairs:       {len(numeric)}"
)

print(
    f"All suffix mapping:  {all_suffix}"
)

print(
    f"Prefixes:            {prefixes}"
)

print(
    f"Deterministic:       {deterministic}"
)

print(
    f"Status:              {status_text}"
)

print("")
print(
    f"Created: {OUTPUT}"
)

print("")
print("🔒 ONE OFFICIAL PROVIDER XLSX GET")
print("🔒 XLSX PARSED IN MEMORY")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 NO PROVIDER DETAIL REQUESTS")
print("🔒 NO PROGRAMME REQUESTS")
print("🔒 NO PAGINATION")
print("🔒 NO COLLECTION")
print("🔒 NO NORMALIZATION")
print("🔒 NO APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
