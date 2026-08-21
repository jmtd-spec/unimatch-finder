from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from collections import Counter
from datetime import datetime, timezone

URL = (
    "https://www.aikos.smm.lt/en/StudyProgramm/"
    "EducationProviders/SitePages/Home.aspx?export=xlsx"
)

OUTPUT = Path(
    "scripts/data/v5-compliance/"
    "v5146-lithuania-provider-xlsx-structure-audit.json"
)

EXPECTED_UI_TOTAL = 5149

NS = {
    "m":
        "http://schemas.openxmlformats.org/"
        "spreadsheetml/2006/main"
}

print("")
print("======================================")
print(" V5.146 LITHUANIA PROVIDER XLSX AUDIT")
print("======================================")

req = Request(
    URL,
    headers={
        "User-Agent":
            "UniMatch-V5.146/1.0",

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
    disposition = res.headers.get(
        "Content-Disposition",
        ""
    )

print("")
print("=== EXPORT RESPONSE ===")
print(f"HTTP:        {status}")
print(f"Type:        {content_type}")
print(f"Disposition: {disposition}")
print(f"Bytes:       {len(raw)}")

if status != 200:
    raise SystemExit(
        f"Unexpected HTTP {status}"
    )

if not raw.startswith(b"PK"):
    raise SystemExit(
        "Response is not XLSX/ZIP"
    )

zf = zipfile.ZipFile(
    BytesIO(raw)
)

members = zf.namelist()

print("")
print("=== XLSX PACKAGE ===")
print(f"ZIP members: {len(members)}")

for name in members:
    print(name)

#
# Shared strings.
#
shared = []

if "xl/sharedStrings.xml" in members:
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
                if n.tag.endswith("}t")
            )
        )

print(
    f"Shared strings: {len(shared)}"
)

def clean(v):
    return re.sub(
        r"\s+",
        " ",
        str(v or "")
    ).strip()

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
    typ = cell.attrib.get(
        "t"
    )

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
            return shared[int(value)]
        except Exception:
            return value

    return value

#
# Find worksheet(s).
#
worksheets = [
    x
    for x in members
    if (
        x.startswith("xl/worksheets/")
        and x.endswith(".xml")
        and "/_rels/" not in x
    )
]

print("")
print("=== WORKSHEETS ===")
print(f"Count: {len(worksheets)}")

for ws in worksheets:
    print(ws)

if not worksheets:
    raise SystemExit(
        "No worksheets found"
    )

all_sheet_reports = []

for sheet_name in worksheets:
    sheet = ET.fromstring(
        zf.read(sheet_name)
    )

    parsed_rows = []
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
            ref = cell.attrib.get(
                "r"
            )

            col = col_number(
                ref
            )

            if not col:
                continue

            max_col = max(
                max_col,
                col
            )

            values[col] = cell_value(
                cell
            )

        parsed_rows.append(values)

    matrix = []

    for values in parsed_rows:
        matrix.append(
            [
                values.get(i, "")
                for i in range(
                    1,
                    max_col + 1
                )
            ]
        )

    if not matrix:
        continue

    header = [
        clean(x)
        for x in matrix[0]
    ]

    records = []

    for index, row in enumerate(
        matrix[1:],
        start=2
    ):
        row = row + [""] * (
            len(header) - len(row)
        )

        if not any(
            clean(x)
            for x in row
        ):
            continue

        records.append({
            "_xlsxRow":
                index,

            **{
                header[i]:
                    clean(row[i])
                for i in range(
                    len(header)
                )
            }
        })

    print("")
    print(
        f"=== SHEET: {sheet_name} ==="
    )

    print(
        f"Rows incl header: {len(matrix)}"
    )

    print(
        f"Provider rows:    {len(records)}"
    )

    print(
        f"Columns:          {len(header)}"
    )

    print("")
    print("=== HEADER ===")

    for i, h in enumerate(header):
        print(
            f"{i:2} | {h}"
        )

    print("")
    print("=== COLUMN COVERAGE ===")

    coverage = {}

    for h in header:
        present = sum(
            bool(
                clean(
                    row.get(h)
                )
            )
            for row in records
        )

        coverage[h] = present

        print(
            f"{h:45} "
            f"{present}/{len(records)}"
        )

    print("")
    print("=== SAMPLE ===")

    for row in records[:15]:
        print("")
        print(
            json.dumps(
                row,
                ensure_ascii=False,
                indent=2
            )
        )

    #
    # Identity-like columns.
    #
    identity_candidates = []

    for h in header:
        if re.search(
            r"code|id|key|registration|legal|institution|provider|title|name",
            h,
            re.I
        ):
            values = [
                clean(
                    row.get(h)
                )
                for row in records
                if clean(
                    row.get(h)
                )
            ]

            identity_candidates.append({
                "column":
                    h,

                "present":
                    len(values),

                "unique":
                    len(set(values)),

                "duplicates":
                    len(values) -
                    len(set(values))
            })

    print("")
    print("=== IDENTITY COLUMN CANDIDATES ===")

    if not identity_candidates:
        print("NONE")

    for item in identity_candidates:
        print(
            f"{item['column']}"
        )
        print(
            f"  present:    {item['present']}"
        )
        print(
            f"  unique:     {item['unique']}"
        )
        print(
            f"  duplicates: {item['duplicates']}"
        )

    #
    # Exact row identity.
    #
    exact = Counter(
        tuple(
            clean(
                row.get(h)
            )
            for h in header
        )
        for row in records
    )

    exact_duplicate_groups = sum(
        1
        for count in exact.values()
        if count > 1
    )

    exact_duplicate_occurrences = sum(
        count - 1
        for count in exact.values()
        if count > 1
    )

    print("")
    print("=== EXACT ROW IDENTITY ===")

    print(
        f"Unique rows:          {len(exact)}"
    )

    print(
        f"Duplicate groups:     {exact_duplicate_groups}"
    )

    print(
        f"Duplicate occurrences:{exact_duplicate_occurrences}"
    )

    #
    # UI reconciliation.
    #
    aligned = (
        len(records) ==
        EXPECTED_UI_TOTAL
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
        f"Count aligned:{aligned}"
    )

    all_sheet_reports.append({
        "sheet":
            sheet_name,

        "rows":
            len(records),

        "header":
            header,

        "coverage":
            coverage,

        "identityCandidates":
            identity_candidates,

        "exactDuplicateGroups":
            exact_duplicate_groups,

        "exactDuplicateOccurrences":
            exact_duplicate_occurrences,

        "uiCountAligned":
            aligned,

        "sample":
            records[:20],
    })

#
# Global decision.
#
primary = (
    all_sheet_reports[0]
    if all_sheet_reports
    else None
)

quality_pass = bool(
    primary
    and primary["rows"] ==
        EXPECTED_UI_TOTAL
    and len(
        primary["header"]
    ) > 0
)

has_unique_identity_candidate = bool(
    primary
    and any(
        item["present"] ==
            primary["rows"]
        and item["unique"] ==
            primary["rows"]
        for item
        in primary["identityCandidates"]
    )
)

if (
    quality_pass
    and has_unique_identity_candidate
):
    status_text = (
        "PROVIDER_XLSX_STRUCTURE_AND_IDENTITY_VERIFIED"
    )
elif quality_pass:
    status_text = (
        "PROVIDER_XLSX_STRUCTURE_VERIFIED_IDENTITY_NEEDS_REVIEW"
    )
else:
    status_text = (
        "PROVIDER_XLSX_STRUCTURE_NEEDS_REVIEW"
    )

report = {
    "version":
        "V5.146",

    "generated_at":
        datetime.now(
            timezone.utc
        ).isoformat(),

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "source":
        "AIKOS Education Providers official XLSX export",

    "exportUrl":
        URL,

    "httpStatus":
        status,

    "contentType":
        content_type,

    "contentDisposition":
        disposition,

    "xlsxBytes":
        len(raw),

    "expectedUiTotal":
        EXPECTED_UI_TOTAL,

    "worksheets":
        all_sheet_reports,

    "qualityPass":
        quality_pass,

    "uniqueIdentityCandidateFound":
        has_unique_identity_candidate,

    "rawXlsxSaved":
        False,

    "providerCollection":
        False,

    "programmeCollection":
        False,

    "pagination":
        False,

    "detailRequests":
        0,

    "automaticApproval":
        False,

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
print(" V5.146 RESULT")
print("======================================")

print(
    f"UI total:        {EXPECTED_UI_TOTAL}"
)

print(
    f"Sheets:          {len(all_sheet_reports)}"
)

print(
    f"Primary rows:    {primary['rows'] if primary else 0}"
)

print(
    f"Count aligned:   {primary['uiCountAligned'] if primary else False}"
)

print(
    f"Unique identity: {has_unique_identity_candidate}"
)

print(
    f"Quality pass:    {quality_pass}"
)

print(
    f"Status:          {status_text}"
)

print("")
print(
    f"Created: {OUTPUT}"
)

print("")
print("🔒 ONE OFFICIAL PROVIDER XLSX GET")
print("🔒 XLSX PARSED IN MEMORY")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 AUDIT ONLY")
print("🔒 NO PROVIDER DETAIL REQUESTS")
print("🔒 NO PROGRAMME REQUESTS")
print("🔒 NO PAGINATION")
print("🔒 NO PROVIDER COLLECTION")
print("🔒 NO PROGRAMME COLLECTION")
print("🔒 NO NORMALIZATION")
print("🔒 NO APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
