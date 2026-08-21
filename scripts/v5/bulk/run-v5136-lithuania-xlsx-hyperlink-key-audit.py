from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from collections import Counter

URL = (
    "https://www.aikos.smm.lt/en/StudyProgramm/"
    "Study-Programmes/SitePages/Home.aspx?export=xlsx"
)

OUTPUT = Path(
    "scripts/data/v5-discovery/"
    "v5136-lithuania-xlsx-hyperlink-key-audit.json"
)

NS = {
    "m":
        "http://schemas.openxmlformats.org/"
        "spreadsheetml/2006/main",

    "r":
        "http://schemas.openxmlformats.org/"
        "officeDocument/2006/relationships",

    "pr":
        "http://schemas.openxmlformats.org/"
        "package/2006/relationships",
}

print("")
print("======================================")
print(" V5.136 LITHUANIA XLSX HYPERLINK AUDIT")
print("======================================")

#
# Exactly ONE already-approved export GET.
#
req = Request(
    URL,
    headers={
        "User-Agent":
            "UniMatch-V5.136/1.0",

        "Accept":
            (
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet,*/*;q=0.5"
            ),
    },
)

with urlopen(req) as res:
    raw = res.read()
    status = res.status
    content_type = res.headers.get(
        "Content-Type",
        ""
    )

print("")
print("=== EXPORT ===")
print(f"HTTP:  {status}")
print(f"Type:  {content_type}")
print(f"Bytes: {len(raw)}")

if status != 200:
    raise SystemExit(
        f"Export HTTP {status}"
    )

if not raw.startswith(b"PK"):
    raise SystemExit(
        "Response is not an XLSX/ZIP"
    )

zf = zipfile.ZipFile(
    BytesIO(raw)
)

members = zf.namelist()

print("")
print("=== PACKAGE ===")
print(f"Members: {len(members)}")

for name in members:
    print(name)

#
# Find worksheet relationship files.
#
rels_files = [
    name
    for name in members
    if (
        name.startswith(
            "xl/worksheets/_rels/"
        )
        and name.endswith(
            ".rels"
        )
    )
]

print("")
print("=== WORKSHEET RELATIONSHIP FILES ===")
print(
    f"Count: {len(rels_files)}"
)

for name in rels_files:
    print(name)

#
# Parse all relationship targets.
#
relationships = {}

for rel_file in rels_files:
    root = ET.fromstring(
        zf.read(rel_file)
    )

    for rel in root:
        rid = rel.attrib.get("Id")
        target = rel.attrib.get(
            "Target",
            ""
        )
        mode = rel.attrib.get(
            "TargetMode"
        )
        rel_type = rel.attrib.get(
            "Type",
            ""
        )

        relationships[
            (rel_file, rid)
        ] = {
            "target": target,
            "targetMode": mode,
            "type": rel_type,
        }

print("")
print("=== RELATIONSHIP TARGETS ===")

all_targets = []

for (rel_file, rid), item in relationships.items():
    target = item["target"]

    all_targets.append(target)

    print(
        f"{rel_file} | {rid} | "
        f"{item['targetMode']} | {target}"
    )

#
# Parse workbook shared strings so we can map
# hyperlink cells to national code / programme.
#
shared = []

if (
    "xl/sharedStrings.xml"
    in members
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
        text = "".join(
            node.text or ""
            for node in si.iter()
            if node.tag.endswith(
                "}t"
            )
        )

        shared.append(text)

def col_number(ref):
    m = re.match(
        r"([A-Z]+)",
        ref or ""
    )

    if not m:
        return None

    n = 0

    for ch in m.group(1):
        n = (
            n * 26
            + ord(ch)
            - 64
        )

    return n

def cell_value(cell):
    typ = cell.attrib.get("t")

    if typ == "inlineStr":
        return "".join(
            n.text or ""
            for n in cell.iter()
            if n.tag.endswith(
                "}t"
            )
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
            return shared[
                int(value)
            ]
        except Exception:
            return value

    return value

#
# We know V5.128 found sheet0.xml,
# but do not assume hyperlink structure.
#
SHEET = (
    "xl/worksheets/sheet0.xml"
)

if SHEET not in members:
    raise SystemExit(
        "sheet0.xml missing"
    )

sheet = ET.fromstring(
    zf.read(SHEET)
)

#
# Build row/cell map.
#
cell_map = {}
row_map = {}

for row in sheet.findall(
    ".//m:sheetData/m:row",
    NS
):
    row_number = int(
        row.attrib.get(
            "r",
            "0"
        )
    )

    values = {}

    for cell in row.findall(
        "m:c",
        NS
    ):
        ref = cell.attrib.get(
            "r"
        )

        if not ref:
            continue

        value = cell_value(
            cell
        )

        cell_map[ref] = value

        col = col_number(ref)

        if col:
            values[col] = value

    row_map[row_number] = values

#
# Hyperlink nodes in worksheet XML.
#
hyperlinks = sheet.findall(
    ".//m:hyperlinks/m:hyperlink",
    NS
)

print("")
print("=== WORKSHEET HYPERLINKS ===")
print(
    f"Hyperlink nodes: {len(hyperlinks)}"
)

#
# Determine rel file for sheet0.xml.
#
SHEET_REL = (
    "xl/worksheets/_rels/"
    "sheet0.xml.rels"
)

hyperlink_records = []

for link in hyperlinks:
    ref = link.attrib.get(
        "ref"
    )

    rid = link.attrib.get(
        "{"
        "http://schemas.openxmlformats.org/"
        "officeDocument/2006/relationships"
        "}id"
    )

    location = link.attrib.get(
        "location"
    )

    display = link.attrib.get(
        "display"
    )

    target = None

    if rid:
        target = (
            relationships.get(
                (
                    SHEET_REL,
                    rid
                ),
                {}
            ).get(
                "target"
            )
        )

    if not target and location:
        target = location

    cell_text = (
        cell_map.get(
            ref,
            ""
        )
    )

    row_match = re.search(
        r"(\d+)$",
        ref or ""
    )

    row_number = (
        int(row_match.group(1))
        if row_match
        else None
    )

    row_values = (
        row_map.get(
            row_number,
            {}
        )
        if row_number
        else {}
    )

    #
    # XLSX V5.128:
    # C = national code
    # D = programme
    #
    national_code = (
        row_values.get(
            3,
            ""
        )
    )

    programme = (
        row_values.get(
            4,
            ""
        )
    )

    key = None

    if target:
        m = re.search(
            r"(?:\?|&)key=(\d+)",
            target,
            re.I
        )

        if m:
            key = m.group(1)

    hyperlink_records.append({
        "cell":
            ref,

        "cellText":
            cell_text,

        "row":
            row_number,

        "nationalCode":
            national_code,

        "programme":
            programme,

        "relationshipId":
            rid,

        "location":
            location,

        "display":
            display,

        "target":
            target,

        "aikosKey":
            key,
    })

#
# Also inspect ALL external relation targets in case
# hyperlinks are represented without hyperlink nodes.
#
object_targets = []

for target in all_targets:
    if re.search(
        r"ObjectFormResult\.aspx",
        target,
        re.I
    ):
        m = re.search(
            r"(?:\?|&)key=(\d+)",
            target,
            re.I
        )

        object_targets.append({
            "target":
                target,

            "key":
                (
                    m.group(1)
                    if m
                    else None
                ),
        })

#
# Summaries.
#
targets_present = [
    x
    for x in hyperlink_records
    if x["target"]
]

key_records = [
    x
    for x in hyperlink_records
    if x["aikosKey"]
]

keys = [
    x["aikosKey"]
    for x in key_records
]

unique_keys = set(keys)

codes_with_keys = [
    x["nationalCode"]
    for x in key_records
    if x["nationalCode"]
]

unique_codes_with_keys = set(
    codes_with_keys
)

programme_cells = [
    x
    for x in hyperlink_records
    if (
        x["cell"]
        and x["cell"].startswith("D")
    )
]

print("")
print("=== HYPERLINK SUMMARY ===")

print(
    f"Hyperlink nodes:         {len(hyperlink_records)}"
)

print(
    f"Targets present:         {len(targets_present)}"
)

print(
    f"Programme-column links:  {len(programme_cells)}"
)

print(
    f"AIKOS key links:         {len(key_records)}"
)

print(
    f"Unique AIKOS keys:       {len(unique_keys)}"
)

print(
    f"Codes associated w/key:  {len(codes_with_keys)}"
)

print(
    f"Unique codes w/key:      {len(unique_codes_with_keys)}"
)

print(
    f"Object targets in rels:  {len(object_targets)}"
)

#
# Key multiplicity.
#
key_counts = Counter(keys)

repeated_keys = {
    key: count
    for key, count in key_counts.items()
    if count > 1
}

print("")
print("=== KEY MULTIPLICITY ===")

print(
    f"Repeated key groups: {len(repeated_keys)}"
)

print(
    f"Duplicate key occurrences: "
    f"{sum(v - 1 for v in repeated_keys.values())}"
)

for key, count in list(
    repeated_keys.items()
)[:50]:
    examples = [
        x
        for x in key_records
        if x["aikosKey"] == key
    ]

    print("")
    print(
        f"KEY {key} | occurrences={count}"
    )

    for item in examples[:10]:
        print(
            json.dumps(
                {
                    "cell":
                        item["cell"],

                    "code":
                        item["nationalCode"],

                    "programme":
                        item["programme"],

                    "target":
                        item["target"],
                },
                ensure_ascii=False
            )
        )

#
# Sample records.
#
print("")
print("=== KEY SAMPLE ===")

for item in key_records[:20]:
    print(
        json.dumps(
            {
                "cell":
                    item["cell"],

                "nationalCode":
                    item["nationalCode"],

                "programme":
                    item["programme"],

                "key":
                    item["aikosKey"],

                "target":
                    item["target"],
            },
            ensure_ascii=False
        )
    )

#
# Critical reconciliation:
# V5.128 had:
# 1439 XLSX rows
# 1407 unique national codes.
#
# If hyperlinks give ~1407 unique keys, we've solved the
# entire key-discovery problem.
#
solved = (
    len(unique_keys) >= 1400
)

status_text = (
    "XLSX_AIΚOS_KEYS_RECOVERED"
    if solved
    else (
        "XLSX_HYPERLINKS_FOUND_PARTIAL"
        if key_records
        else "XLSX_HAS_NO_AIΚOS_DETAIL_KEYS"
    )
)

#
# Use ASCII K in machine status for safety.
#
status_text = (
    status_text
    .replace(
        "Κ",
        "K"
    )
)

report = {
    "version":
        "V5.136",

    "generated_at":
        __import__(
            "datetime"
        ).datetime.utcnow().isoformat()
        + "Z",

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "source":
        "AIKOS official XLSX export",

    "httpStatus":
        status,

    "xlsxBytes":
        len(raw),

    "worksheetHyperlinks":
        len(hyperlink_records),

    "targetsPresent":
        len(targets_present),

    "programmeColumnLinks":
        len(programme_cells),

    "aikosKeyLinks":
        len(key_records),

    "uniqueAikosKeys":
        len(unique_keys),

    "uniqueCodesWithKeys":
        len(unique_codes_with_keys),

    "repeatedKeyGroups":
        len(repeated_keys),

    "duplicateKeyOccurrences":
        sum(
            v - 1
            for v in repeated_keys.values()
        ),

    "sample":
        key_records[:20],

    "rawXlsxSaved":
        False,

    "programmeCollection":
        False,

    "detailRequests":
        0,

    "providerRequests":
        0,

    "pagination":
        False,

    "automaticApproval":
        False,

    "keyDiscoverySolved":
        solved,

    "status":
        status_text,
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
print(" V5.136 RESULT")
print("======================================")

print(
    f"Hyperlinks:       {len(hyperlink_records)}"
)

print(
    f"AIKOS key links:  {len(key_records)}"
)

print(
    f"Unique keys:      {len(unique_keys)}"
)

print(
    f"Unique codes:     {len(unique_codes_with_keys)}"
)

print(
    f"Key discovery:    {solved}"
)

print(
    f"Status:           {status_text}"
)

print("")
print(
    f"Created: {OUTPUT}"
)

print("")
print("🔒 ONE OFFICIAL XLSX GET ONLY")
print("🔒 XLSX PARSED IN MEMORY")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 NO CALLBACK")
print("🔒 NO PAGINATION")
print("🔒 NO DETAIL REQUESTS")
print("🔒 NO PROVIDER REQUESTS")
print("🔒 NO PROGRAMME COLLECTION")
print("🔒 NO NORMALIZATION")
print("🔒 NO APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
