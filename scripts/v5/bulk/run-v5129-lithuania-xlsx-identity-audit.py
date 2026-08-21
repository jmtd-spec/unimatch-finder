from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from collections import defaultdict, Counter

URL = (
    "https://www.aikos.smm.lt/en/StudyProgramm/"
    "Study-Programmes/SitePages/Home.aspx?export=xlsx"
)

OUTPUT = Path(
    "scripts/data/v5-compliance/"
    "v5129-lithuania-xlsx-identity-audit.json"
)

NS = {
    "m": "http://schemas.openxmlformats.org/"
         "spreadsheetml/2006/main"
}

def clean(v):
    return re.sub(r"\s+", " ", str(v or "")).strip()

def col_number(ref):
    m = re.match(r"([A-Z]+)", ref or "")
    if not m:
        return None

    n = 0
    for ch in m.group(1):
        n = n * 26 + ord(ch) - 64

    return n

print("")
print("======================================")
print(" V5.129 LITHUANIA XLSX IDENTITY AUDIT")
print("======================================")

req = Request(
    URL,
    headers={
        "User-Agent": "UniMatch-V5.129/1.0",
        "Accept": (
            "application/vnd.openxmlformats-officedocument."
            "spreadsheetml.sheet,*/*;q=0.5"
        ),
    },
)

with urlopen(req) as res:
    raw = res.read()
    status = res.status

print(f"HTTP:  {status}")
print(f"Bytes: {len(raw)}")

if not raw.startswith(b"PK"):
    raise SystemExit("Not an XLSX")

zf = zipfile.ZipFile(BytesIO(raw))

# Shared strings
shared = []

if "xl/sharedStrings.xml" in zf.namelist():
    root = ET.fromstring(
        zf.read("xl/sharedStrings.xml")
    )

    for si in root.findall("m:si", NS):
        parts = [
            n.text or ""
            for n in si.iter()
            if n.tag.endswith("}t")
        ]
        shared.append("".join(parts))

def read_cell(cell):
    typ = cell.attrib.get("t")

    if typ == "inlineStr":
        return "".join(
            n.text or ""
            for n in cell.iter()
            if n.tag.endswith("}t")
        )

    node = cell.find("m:v", NS)

    if node is None:
        return ""

    value = node.text or ""

    if typ == "s":
        try:
            return shared[int(value)]
        except Exception:
            return value

    return value

sheet = ET.fromstring(
    zf.read("xl/worksheets/sheet0.xml")
)

rows = []

for row in sheet.findall(
    ".//m:sheetData/m:row",
    NS
):
    values = {}

    for cell in row.findall("m:c", NS):
        col = col_number(
            cell.attrib.get("r")
        )

        if col:
            values[col] = read_cell(cell)

    width = max(values.keys(), default=0)

    rows.append([
        values.get(i, "")
        for i in range(1, width + 1)
    ])

header = [
    clean(x)
    for x in rows[0]
]

records = []

for row in rows[1:]:
    row = row + [""] * (
        len(header) - len(row)
    )

    if any(clean(x) for x in row):
        records.append(
            dict(zip(header, row))
        )

CODE = "Study programme national code"
NAME = "Study programme"
FIELD = "Field of studies"
GROUP = "Group of study field"
QUAL = "Qualification granted"

print("")
print("=== STRUCTURE ===")
print(f"Rows:    {len(records)}")
print(f"Columns: {len(header)}")

print("")
print("=== PROVIDER / INSTITUTION COLUMN AUDIT ===")

provider_columns = [
    h for h in header
    if any(
        token in h.lower()
        for token in [
            "institution",
            "provider",
            "university",
            "college",
            "school"
        ]
    )
]

print(
    "Provider columns:",
    provider_columns or "NONE"
)

# National-code groups
by_code = defaultdict(list)

for index, row in enumerate(records, 1):
    by_code[clean(row.get(CODE))].append(
        {
            "row": index,
            **{
                k: clean(row.get(k))
                for k in [
                    CODE,
                    NAME,
                    GROUP,
                    FIELD,
                    QUAL
                ]
            }
        }
    )

repeated_codes = {
    code: group
    for code, group in by_code.items()
    if code and len(group) > 1
}

duplicate_code_occurrences = sum(
    len(group) - 1
    for group in repeated_codes.values()
)

print("")
print("=== NATIONAL CODE IDENTITY ===")
print(
    f"Unique codes:          {len(by_code)}"
)
print(
    f"Repeated code groups:  {len(repeated_codes)}"
)
print(
    f"Duplicate occurrences: {duplicate_code_occurrences}"
)

print("")
print("=== REPEATED CODE GROUPS ===")

for code, group in list(
    repeated_codes.items()
)[:100]:
    print("")
    print(
        f"{code} | occurrences={len(group)}"
    )

    for row in group:
        print(
            json.dumps(
                row,
                ensure_ascii=False
            )
        )

# Exact rows
whole = defaultdict(list)

for index, row in enumerate(records, 1):
    identity = "\x1f".join(
        clean(row.get(h))
        for h in header
    )

    whole[identity].append(
        {
            "row": index,
            **{
                h: clean(row.get(h))
                for h in header
            }
        }
    )

exact_groups = [
    group
    for group in whole.values()
    if len(group) > 1
]

exact_duplicate_occurrences = sum(
    len(group) - 1
    for group in exact_groups
)

print("")
print("=== EXACT DUPLICATE ROWS ===")
print(
    f"Repeated groups:        {len(exact_groups)}"
)
print(
    f"Duplicate occurrences:  {exact_duplicate_occurrences}"
)

for group in exact_groups:
    print("")

    for row in group:
        print(
            json.dumps(
                row,
                ensure_ascii=False
            )
        )

# Candidate composites
def unique_count(fields):
    values = [
        "\x1f".join(
            clean(row.get(field))
            for field in fields
        )
        for row in records
    ]

    return (
        len(set(values)),
        len(values) - len(set(values))
    )

candidates = [
    [CODE],
    [CODE, NAME],
    [CODE, NAME, FIELD],
    [CODE, NAME, FIELD, QUAL],
    [CODE, NAME, GROUP, FIELD, QUAL],
]

print("")
print("=== CANDIDATE IDENTITIES ===")

candidate_report = []

for fields in candidates:
    unique, duplicates = unique_count(
        fields
    )

    print(
        f"{' + '.join(fields)}"
    )
    print(
        f"  unique:     {unique}"
    )
    print(
        f"  duplicates: {duplicates}"
    )

    candidate_report.append({
        "fields": fields,
        "unique": unique,
        "duplicates": duplicates,
    })

report = {
    "version": "V5.129",
    "countryCode": "LT",
    "country": "Lithuania",
    "rows": len(records),
    "headers": header,

    "provider_columns": provider_columns,

    "national_code": {
        "unique": len(by_code),
        "repeated_groups": len(repeated_codes),
        "duplicate_occurrences":
            duplicate_code_occurrences,
    },

    "exact_duplicates": {
        "repeated_groups":
            len(exact_groups),
        "duplicate_occurrences":
            exact_duplicate_occurrences,
    },

    "candidate_identities":
        candidate_report,

    "raw_xlsx_saved": False,
    "normalization": False,
    "automatic_approval": False,

    "status":
        (
            "PROVIDER_DETAIL_REQUIRED"
            if not provider_columns
            else "IDENTITY_REVIEW_REQUIRED"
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
print(" V5.129 RESULT")
print("======================================")
print(
    f"Rows:                  {len(records)}"
)
print(
    f"Provider columns:      {len(provider_columns)}"
)
print(
    f"Repeated code groups:  {len(repeated_codes)}"
)
print(
    f"Exact duplicate groups:{len(exact_groups)}"
)
print(
    f"Status:                {report['status']}"
)

print("")
print(f"Created: {OUTPUT}")

print("")
print("🔒 ONE OFFICIAL XLSX GET ONLY")
print("🔒 AUDIT ONLY")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 NO NORMALIZATION")
print("🔒 NO APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
