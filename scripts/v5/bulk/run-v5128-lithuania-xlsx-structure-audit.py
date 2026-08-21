from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from collections import Counter

EXPORT_URL = (
    "https://www.aikos.smm.lt/en/StudyProgramm/"
    "Study-Programmes/SitePages/Home.aspx?export=xlsx"
)

OUTPUT = Path(
    "scripts/data/v5-compliance/"
    "v5128-lithuania-xlsx-structure-audit.json"
)

EXPECTED_UI_TOTAL = 1439

NS_MAIN = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
}

NS_REL = {
    "r": "http://schemas.openxmlformats.org/package/2006/relationships"
}

NS_OFFICE_REL = (
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
)

print("")
print("======================================")
print(" V5.128 LITHUANIA XLSX STRUCTURE AUDIT")
print("======================================")

#
# Exactly one official export request.
#
req = Request(
    EXPORT_URL,
    headers={
        "User-Agent": "UniMatch-V5.128/1.0",
        "Accept": (
            "application/vnd.openxmlformats-officedocument."
            "spreadsheetml.sheet,application/octet-stream,*/*;q=0.5"
        ),
        "Referer": (
            "https://www.aikos.smm.lt/en/StudyProgramm/"
            "Study-Programmes/SitePages/Home.aspx"
        ),
    },
)

with urlopen(req) as response:
    raw = response.read()

    http_status = response.status
    content_type = response.headers.get("Content-Type", "")
    disposition = response.headers.get("Content-Disposition", "")

print("")
print("=== EXPORT RESPONSE ===")
print(f"HTTP:        {http_status}")
print(f"Type:        {content_type}")
print(f"Disposition: {disposition}")
print(f"Bytes:       {len(raw)}")

if not raw.startswith(b"PK"):
    raise SystemExit(
        "Response does not have XLSX/ZIP signature"
    )

zf = zipfile.ZipFile(BytesIO(raw))

members = zf.namelist()

print("")
print("=== XLSX PACKAGE ===")
print(f"ZIP members: {len(members)}")

#
# Shared strings.
#
shared_strings = []

if "xl/sharedStrings.xml" in members:
    root = ET.fromstring(
        zf.read("xl/sharedStrings.xml")
    )

    for si in root.findall("m:si", NS_MAIN):
        parts = []

        for node in si.iter():
            if node.tag.endswith("}t") and node.text:
                parts.append(node.text)

        shared_strings.append(
            "".join(parts)
        )

print(
    f"Shared strings: {len(shared_strings)}"
)

#
# Workbook + sheet relationships.
#
workbook = ET.fromstring(
    zf.read("xl/workbook.xml")
)

relationships = ET.fromstring(
    zf.read("xl/_rels/workbook.xml.rels")
)

rel_targets = {}

for rel in relationships:
    rel_id = rel.attrib.get("Id")
    target = rel.attrib.get("Target")

    if rel_id and target:
        rel_targets[rel_id] = target

sheets = []

for sheet in workbook.findall(
    "m:sheets/m:sheet",
    NS_MAIN
):
    name = sheet.attrib.get("name")

    rel_id = sheet.attrib.get(
        f"{{{NS_OFFICE_REL}}}id"
    )

    target = rel_targets.get(rel_id)

    if target:
        if target.startswith("/"):
            path = target.lstrip("/")
        elif target.startswith("xl/"):
            path = target
        else:
            path = "xl/" + target.lstrip("/")

        path = re.sub(
            r"(^|/)[^/]+/\.\./",
            r"\1",
            path
        )

        sheets.append(
            {
                "name": name,
                "path": path
            }
        )

print("")
print("=== WORKSHEETS ===")
print(f"Count: {len(sheets)}")

for sheet in sheets:
    print(
        f"{sheet['name']} | {sheet['path']}"
    )

if not sheets:
    raise SystemExit(
        "No worksheets found"
    )

#
# Cell decoding.
#
def column_number(ref):
    letters = re.match(
        r"([A-Z]+)",
        ref or ""
    )

    if not letters:
        return None

    n = 0

    for ch in letters.group(1):
        n = n * 26 + (ord(ch) - 64)

    return n


def read_cell(cell):
    cell_type = cell.attrib.get("t")

    if cell_type == "inlineStr":
        parts = []

        for node in cell.iter():
            if node.tag.endswith("}t") and node.text:
                parts.append(node.text)

        return "".join(parts)

    value = cell.find("m:v", NS_MAIN)

    if value is None:
        return ""

    raw_value = value.text or ""

    if cell_type == "s":
        try:
            return shared_strings[
                int(raw_value)
            ]
        except Exception:
            return raw_value

    if cell_type == "b":
        return (
            "TRUE"
            if raw_value == "1"
            else "FALSE"
        )

    return raw_value


#
# Audit every sheet, but only the first worksheet is treated
# as the candidate programme dataset.
#
sheet_reports = []

dataset_rows = []

for sheet_index, sheet in enumerate(sheets):
    if sheet["path"] not in members:
        print(
            f"WARNING: missing {sheet['path']}"
        )
        continue

    root = ET.fromstring(
        zf.read(sheet["path"])
    )

    dimension = root.find(
        "m:dimension",
        NS_MAIN
    )

    dimension_ref = (
        dimension.attrib.get("ref")
        if dimension is not None
        else None
    )

    rows = []

    max_col = 0

    for row in root.findall(
        ".//m:sheetData/m:row",
        NS_MAIN
    ):
        values = {}

        for cell in row.findall(
            "m:c",
            NS_MAIN
        ):
            ref = cell.attrib.get("r")

            col = column_number(ref)

            if col is None:
                continue

            max_col = max(
                max_col,
                col
            )

            values[col] = read_cell(
                cell
            )

        line = [
            values.get(
                col,
                ""
            )
            for col in range(
                1,
                max_col + 1
            )
        ]

        rows.append(line)

    sheet_reports.append(
        {
            "name": sheet["name"],
            "path": sheet["path"],
            "dimension": dimension_ref,
            "physical_rows": len(rows),
            "max_columns": max_col,
        }
    )

    print("")
    print(
        f"=== SHEET: {sheet['name']} ==="
    )
    print(
        f"Dimension:     {dimension_ref}"
    )
    print(
        f"Physical rows: {len(rows)}"
    )
    print(
        f"Max columns:   {max_col}"
    )

    if sheet_index == 0:
        dataset_rows = rows


if not dataset_rows:
    raise SystemExit(
        "First worksheet contained no rows"
    )

#
# Normalize row width.
#
max_width = max(
    len(row)
    for row in dataset_rows
)

dataset_rows = [
    row + [""] * (
        max_width - len(row)
    )
    for row in dataset_rows
]

header = [
    str(x).strip()
    for x in dataset_rows[0]
]

records = dataset_rows[1:]

#
# Remove completely blank trailing rows only.
#
records = [
    row
    for row in records
    if any(
        str(value).strip()
        for value in row
    )
]

print("")
print("=== STRUCTURE ===")
print(
    f"Rows incl header: {len(records) + 1}"
)
print(
    f"Programme rows:   {len(records)}"
)
print(
    f"Columns:          {len(header)}"
)

print("")
print("=== HEADER ===")

for i, name in enumerate(
    header
):
    print(
        f"{i:2} | {name}"
    )

#
# Coverage.
#
print("")
print("=== COLUMN COVERAGE ===")

coverage = {}

for index, name in enumerate(header):
    present = sum(
        1
        for row in records
        if index < len(row)
        and str(row[index]).strip()
    )

    coverage[
        name or f"column_{index}"
    ] = present

    print(
        f"{(name or '(blank)').ljust(40)} "
        f"{present}/{len(records)}"
    )

#
# Samples.
#
print("")
print("=== SAMPLE ===")

samples = []

for row in records[:10]:
    obj = {
        (
            header[i]
            if i < len(header)
            and header[i]
            else f"column_{i}"
        ):
        row[i]
        for i in range(
            min(
                len(row),
                len(header)
            )
        )
    }

    samples.append(obj)

    print("")
    print(
        json.dumps(
            obj,
            ensure_ascii=False,
            indent=2
        )
    )

#
# Identity candidates.
#
def normalized(v):
    return re.sub(
        r"\s+",
        " ",
        str(v or "")
    ).strip()


#
# Automatically look for likely national-code / programme-code columns.
#
code_columns = []

for i, name in enumerate(header):
    lower = normalized(
        name
    ).lower()

    if any(
        token in lower
        for token in [
            "code",
            "kod",
            "national"
        ]
    ):
        code_columns.append(i)

print("")
print("=== CODE COLUMN CANDIDATES ===")

if not code_columns:
    print("NONE")

for i in code_columns:
    values = [
        normalized(row[i])
        for row in records
        if i < len(row)
        and normalized(row[i])
    ]

    print(
        f"{i:2} | {header[i]}"
    )
    print(
        f"     present: {len(values)}"
    )
    print(
        f"     unique:  {len(set(values))}"
    )
    print(
        f"     duplicates: "
        f"{len(values) - len(set(values))}"
    )

#
# Exact whole-row identity.
#
whole_rows = [
    "\x1f".join(
        normalized(v)
        for v in row
    )
    for row in records
]

unique_whole_rows = len(
    set(whole_rows)
)

duplicate_whole_rows = (
    len(whole_rows) -
    unique_whole_rows
)

print("")
print("=== EXACT ROW IDENTITY ===")
print(
    f"Unique rows:    {unique_whole_rows}"
)
print(
    f"Duplicate rows: {duplicate_whole_rows}"
)

count_aligned = (
    len(records) == EXPECTED_UI_TOTAL
)

print("")
print("=== UI COUNT RECONCILIATION ===")
print(
    f"UI total:     {EXPECTED_UI_TOTAL}"
)
print(
    f"XLSX records: {len(records)}"
)
print(
    f"Count aligned:{count_aligned}"
)

pass_gate = (
    http_status == 200
    and raw.startswith(b"PK")
    and len(records) > 0
    and len(header) > 0
    and count_aligned
)

report = {
    "version":
        "V5.128",

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "source":
        "AIKOS — Study Programmes",

    "export_url":
        EXPORT_URL,

    "http_status":
        http_status,

    "content_type":
        content_type,

    "content_disposition":
        disposition,

    "xlsx_bytes":
        len(raw),

    "worksheets":
        sheet_reports,

    "header":
        header,

    "programme_rows":
        len(records),

    "ui_total":
        EXPECTED_UI_TOTAL,

    "count_aligned":
        count_aligned,

    "column_coverage":
        coverage,

    "code_column_candidates":
        [
            {
                "index": i,
                "name": header[i],
                "present": sum(
                    bool(
                        normalized(row[i])
                    )
                    for row in records
                    if i < len(row)
                ),
                "unique": len(
                    {
                        normalized(row[i])
                        for row in records
                        if i < len(row)
                        and normalized(row[i])
                    }
                ),
            }
            for i in code_columns
        ],

    "unique_exact_rows":
        unique_whole_rows,

    "duplicate_exact_rows":
        duplicate_whole_rows,

    "samples":
        samples,

    "xlsx_saved":
        False,

    "programme_collection":
        False,

    "automatic_approval":
        False,

    "quality_pass":
        pass_gate,

    "status":
        (
            "OFFICIAL_XLSX_STRUCTURE_VERIFIED"
            if pass_gate
            else "XLSX_STRUCTURE_NEEDS_REVIEW"
        ),
}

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
print(" V5.128 RESULT")
print("======================================")

print(
    f"Programme rows: {len(records)}"
)
print(
    f"UI total:       {EXPECTED_UI_TOTAL}"
)
print(
    f"Count aligned:  {count_aligned}"
)
print(
    f"Columns:        {len(header)}"
)
print(
    f"Quality pass:   {pass_gate}"
)
print(
    f"Status:         {report['status']}"
)

print("")
print(
    f"Created: {OUTPUT}"
)

print("")
print("🔒 ONE OFFICIAL XLSX GET ONLY")
print("🔒 XLSX PARSED IN MEMORY")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 AUDIT ONLY")
print("🔒 NO PAGINATION")
print("🔒 NO PROGRAMME COLLECTION")
print("🔒 NO AUTOMATIC APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
