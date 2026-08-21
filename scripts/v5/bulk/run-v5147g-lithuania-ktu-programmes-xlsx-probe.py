from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from datetime import datetime, timezone

SUBSEARCH_URL = (
    "https://www.aikos.smm.lt/en/Study/_layouts/15/"
    "Asw.Aikos.RegisterSearch/ObjectFormSubsearchResult.aspx"
    "?o=INST"
    "&f=InstEn"
    "&key=88603090113"
    "&searchCode=InstProgListEn"
    "&ro=11704"
    "&ctx_of=D5QSTS%2bVfiU9kt57ro0G6cxkARc%3d"
    "&pt=osr"
)

OUTPUT = Path(
    "scripts/data/v5-discovery/"
    "v5147g-lithuania-ktu-programmes-xlsx-probe.json"
)

EXPECTED_PROVIDER = "Kaunas University of Technology"
EXPECTED_PROVIDER_KEY = "88603090113"
EXPECTED_PROGRAMME_CODE = "6213PX003"

NS = {
    "m": (
        "http://schemas.openxmlformats.org/"
        "spreadsheetml/2006/main"
    ),
    "r": (
        "http://schemas.openxmlformats.org/"
        "officeDocument/2006/relationships"
    ),
    "pr": (
        "http://schemas.openxmlformats.org/"
        "package/2006/relationships"
    ),
}

def clean(v):
    return re.sub(r"\s+", " ", str(v or "")).strip()

def cell_col(ref):
    m = re.match(r"([A-Z]+)", ref or "")
    if not m:
        return None

    n = 0

    for ch in m.group(1):
        n = n * 26 + ord(ch) - 64

    return n - 1

def parse_xlsx(data):
    with zipfile.ZipFile(BytesIO(data)) as z:
        shared = []

        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(
                z.read("xl/sharedStrings.xml")
            )

            for si in root.findall("m:si", NS):
                text = "".join(
                    t.text or ""
                    for t in si.iter(
                        "{%s}t" % NS["m"]
                    )
                )
                shared.append(text)

        workbook = ET.fromstring(
            z.read("xl/workbook.xml")
        )

        rels = ET.fromstring(
            z.read(
                "xl/_rels/workbook.xml.rels"
            )
        )

        rel_map = {}

        for rel in rels:
            rel_map[
                rel.attrib["Id"]
            ] = rel.attrib["Target"]

        sheets = []

        for sheet in workbook.findall(
            "m:sheets/m:sheet",
            NS
        ):
            name = sheet.attrib.get(
                "name",
                ""
            )

            rid = sheet.attrib.get(
                "{%s}id" % NS["r"]
            )

            target = rel_map.get(rid)

            if not target:
                continue

            if target.startswith("/"):
                sheet_path = target.lstrip("/")
            elif target.startswith("xl/"):
                sheet_path = target
            else:
                sheet_path = "xl/" + target

            sheet_root = ET.fromstring(
                z.read(sheet_path)
            )

            rows = []

            for row in sheet_root.findall(
                ".//m:sheetData/m:row",
                NS
            ):
                values = {}

                for c in row.findall(
                    "m:c",
                    NS
                ):
                    ref = c.attrib.get(
                        "r",
                        ""
                    )

                    col = cell_col(ref)

                    if col is None:
                        continue

                    ctype = c.attrib.get("t")

                    value = ""

                    if ctype == "inlineStr":
                        value = "".join(
                            t.text or ""
                            for t in c.iter(
                                "{%s}t" % NS["m"]
                            )
                        )
                    else:
                        v = c.find("m:v", NS)

                        if v is not None:
                            raw = v.text or ""

                            if ctype == "s":
                                try:
                                    value = shared[
                                        int(raw)
                                    ]
                                except Exception:
                                    value = raw
                            else:
                                value = raw

                    values[col] = clean(value)

                if values:
                    width = max(values) + 1

                    rows.append([
                        values.get(i, "")
                        for i in range(width)
                    ])

            sheets.append({
                "name": name,
                "rows": rows,
            })

        return sheets

print("")
print("======================================")
print(" V5.147G KTU PROGRAMMES XLSX PROBE")
print("======================================")

print("")
print("=== TARGET ===")
print(f"Provider:      {EXPECTED_PROVIDER}")
print(f"Provider key:  {EXPECTED_PROVIDER_KEY}")
print(f"Expected code: {EXPECTED_PROGRAMME_CODE}")

#
# AIKOS uses Asw.ExportResults('xlsx') on the
# current subsearch page. The established AIKOS
# export convention is ?export=xlsx on that exact
# result URL.
#
separator = "&" if "?" in SUBSEARCH_URL else "?"

XLSX_URL = (
    SUBSEARCH_URL
    + separator
    + "export=xlsx"
)

print("")
print("=== REQUEST ===")
print(XLSX_URL)

req = Request(
    XLSX_URL,
    headers={
        "User-Agent":
            "UniMatch-V5.147G/1.0",

        "Accept":
            (
                "application/vnd.openxmlformats-"
                "officedocument.spreadsheetml.sheet,"
                "application/octet-stream,"
                "*/*"
            ),
    },
)

with urlopen(
    req,
    timeout=60
) as response:
    status = response.status
    final_url = response.geturl()
    content_type = (
        response.headers.get(
            "Content-Type",
            ""
        )
    )
    data = response.read()

print("")
print("=== RESPONSE ===")
print(f"HTTP:  {status}")
print(f"Final: {final_url}")
print(f"Type:  {content_type}")
print(f"Bytes: {len(data)}")

is_zip = data.startswith(b"PK")

print(f"ZIP/XLSX signature: {is_zip}")

if not is_zip:
    report = {
        "version": "V5.147G",
        "generated_at": datetime.now(
            timezone.utc
        ).isoformat(),
        "countryCode": "LT",
        "provider": {
            "name": EXPECTED_PROVIDER,
            "key": EXPECTED_PROVIDER_KEY,
        },
        "request": {
            "url": XLSX_URL,
            "http": status,
            "finalUrl": final_url,
            "contentType": content_type,
            "bytes": len(data),
        },
        "xlsx": False,
        "status":
            "KTU_SUBSEARCH_EXPORT_NOT_XLSX",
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
    print(" V5.147G STOPPED SAFELY")
    print("======================================")
    print(
        "Status: "
        "KTU_SUBSEARCH_EXPORT_NOT_XLSX"
    )
    print("")
    print(f"Created: {OUTPUT}")
    raise SystemExit(0)

sheets = parse_xlsx(data)

print("")
print("=== WORKBOOK ===")
print(f"Sheets: {len(sheets)}")

for sheet in sheets:
    print(
        f"{sheet['name']}: "
        f"{len(sheet['rows'])} rows"
    )

all_rows = []

for sheet in sheets:
    for index, row in enumerate(
        sheet["rows"],
        start=1
    ):
        all_rows.append({
            "sheet": sheet["name"],
            "row": index,
            "values": row,
        })

print("")
print("=== ROWS ===")
print(
    f"Workbook rows incl headers: "
    f"{len(all_rows)}"
)

#
# Identify programme-code rows conservatively.
#
code_re = re.compile(
    r"\b[0-9]{4}[A-Z]{2}[0-9]{3}\b"
)

programme_rows = []

for item in all_rows:
    joined = " | ".join(
        item["values"]
    )

    codes = sorted(
        set(
            code_re.findall(joined)
        )
    )

    if codes:
        programme_rows.append({
            **item,
            "codes": codes,
        })

unique_codes = sorted(
    set(
        code
        for row in programme_rows
        for code in row["codes"]
    )
)

expected_rows = [
    row
    for row in programme_rows
    if EXPECTED_PROGRAMME_CODE
       in row["codes"]
]

print("")
print("=== PROGRAMME CODE COVERAGE ===")
print(
    f"Rows with programme code: "
    f"{len(programme_rows)}"
)
print(
    f"Unique programme codes:   "
    f"{len(unique_codes)}"
)

print("")
print("=== EXPECTED PROGRAMME ===")
print(
    f"{EXPECTED_PROGRAMME_CODE} present: "
    f"{bool(expected_rows)}"
)

for row in expected_rows:
    print("")
    print(
        json.dumps(
            row,
            ensure_ascii=False,
            indent=2
        )
    )

print("")
print("=== FIRST PROGRAMME ROWS ===")

for row in programme_rows[:20]:
    print("")
    print(
        json.dumps(
            row,
            ensure_ascii=False,
            indent=2
        )
    )

status = (
    "KTU_XLSX_EXPECTED_PROGRAMME_FOUND"
    if expected_rows
    else
    "KTU_XLSX_PARSED_EXPECTED_PROGRAMME_NOT_FOUND"
)

report = {
    "version": "V5.147G",
    "generated_at": datetime.now(
        timezone.utc
    ).isoformat(),

    "countryCode": "LT",
    "country": "Lithuania",

    "provider": {
        "name": EXPECTED_PROVIDER,
        "key": EXPECTED_PROVIDER_KEY,
    },

    "request": {
        "url": XLSX_URL,
        "http": status if isinstance(
            status,
            int
        ) else 200,
        "finalUrl": final_url,
        "contentType": content_type,
        "bytes": len(data),
    },

    "xlsx": True,

    "workbook": {
        "sheets": [
            {
                "name": sheet["name"],
                "rows": len(
                    sheet["rows"]
                ),
            }
            for sheet in sheets
        ],

        "totalRowsIncludingHeaders":
            len(all_rows),
    },

    "programmeCodeCoverage": {
        "rowsWithProgrammeCode":
            len(programme_rows),

        "uniqueProgrammeCodes":
            len(unique_codes),
    },

    "expectedProgramme": {
        "nationalCode":
            EXPECTED_PROGRAMME_CODE,

        "present":
            bool(expected_rows),

        "rows":
            expected_rows,
    },

    "requests": {
        "subsearchExport": 1,
        "programmeDetail": 0,
    },

    "rawXlsxSaved": False,
    "pagination": False,
    "collection": False,
    "normalization": False,
    "automaticApproval": False,

    "status": status,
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
print(" V5.147G RESULT")
print("======================================")
print(
    f"Workbook rows:       {len(all_rows)}"
)
print(
    f"Programme rows:      {len(programme_rows)}"
)
print(
    f"Unique codes:        {len(unique_codes)}"
)
print(
    f"Expected code found: {bool(expected_rows)}"
)
print(
    f"Status:              {status}"
)

print("")
print(f"Created: {OUTPUT}")

print("")
print("🔒 ONE KTU SUBSEARCH XLSX GET")
print("🔒 XLSX PARSED IN MEMORY")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 PROVIDER KEY 88603090113 ONLY")
print("🔒 NO PAGINATION")
print("🔒 NO PROGRAMME DETAIL REQUESTS")
print("🔒 NO SECOND PROVIDER")
print("🔒 NO COLLECTION")
print("🔒 NO NORMALIZATION")
print("🔒 NO APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
