from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone

URL = (
    "https://www.aikos.smm.lt/en/StudyProgramm/"
    "EducationProviders/SitePages/Home.aspx?export=xlsx"
)

OUTPUT = Path(
    "scripts/data/v5-compliance/"
    "v5146b-lithuania-higher-ed-provider-scope.json"
)

NS = {
    "m":
        "http://schemas.openxmlformats.org/"
        "spreadsheetml/2006/main"
}

print("")
print("======================================")
print(" V5.146B LITHUANIA HIGHER-ED PROVIDERS")
print("======================================")

req = Request(
    URL,
    headers={
        "User-Agent":
            "UniMatch-V5.146B/1.0",

        "Accept":
            (
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet,*/*;q=0.5"
            )
    }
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
        f"Unexpected HTTP {status}"
    )

if not raw.startswith(b"PK"):
    raise SystemExit(
        "Not XLSX/ZIP"
    )

zf = zipfile.ZipFile(
    BytesIO(raw)
)

members = zf.namelist()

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
            return shared[int(value)]
        except Exception:
            return value

    return value

sheet = ET.fromstring(
    zf.read(
        "xl/worksheets/sheet0.xml"
    )
)

matrix = []
max_col = 0
parsed = []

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

    parsed.append(values)

for values in parsed:
    matrix.append(
        [
            values.get(i, "")
            for i in range(
                1,
                max_col + 1
            )
        ]
    )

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
        len(header) -
        len(row)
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

CODE = "Code of legal entity"
TITLE = "Title"
GROUP = "Group"
TYPE = "Main type"
ADDRESS = "Address"
MUNICIPALITY = "Municipality"

print("")
print("=== GLOBAL ===")
print(
    f"Rows: {len(records)}"
)

#
# Distribution by provider classification.
#
group_counts = Counter(
    row[GROUP]
    for row in records
)

type_counts = Counter(
    row[TYPE]
    for row in records
)

print("")
print("=== GROUP DISTRIBUTION ===")

for value, count in group_counts.most_common():
    print(
        f"{count:5} | {value}"
    )

print("")
print("=== MAIN TYPE DISTRIBUTION ===")

for value, count in type_counts.most_common():
    print(
        f"{count:5} | {value}"
    )

#
# Search higher-education semantics.
#
HIGHER_ED_TERMS = [
    "higher education",
    "university",
    "college",
    "academy",
]

def higher_ed_signal(row):
    classification = (
        f"{row.get(GROUP, '')} "
        f"{row.get(TYPE, '')}"
    ).lower()

    return any(
        term in classification
        for term in HIGHER_ED_TERMS
    )

higher = [
    row
    for row in records
    if higher_ed_signal(row)
]

print("")
print("=== HIGHER-ED CANDIDATES ===")

print(
    f"Rows: {len(higher)}"
)

higher_group_counts = Counter(
    row[GROUP]
    for row in higher
)

higher_type_counts = Counter(
    row[TYPE]
    for row in higher
)

print("")
print("--- GROUPS ---")

for value, count in higher_group_counts.most_common():
    print(
        f"{count:5} | {value}"
    )

print("")
print("--- MAIN TYPES ---")

for value, count in higher_type_counts.most_common():
    print(
        f"{count:5} | {value}"
    )

#
# Identity coverage inside higher-ed subset.
#
codes = [
    row[CODE]
    for row in higher
    if row[CODE]
]

titles = [
    row[TITLE]
    for row in higher
    if row[TITLE]
]

print("")
print("=== HIGHER-ED IDENTITY ===")

print(
    f"Rows:                  {len(higher)}"
)

print(
    f"Legal entity codes:    {len(codes)}/{len(higher)}"
)

print(
    f"Unique legal codes:    {len(set(codes))}"
)

print(
    f"Missing legal codes:   {len(higher) - len(codes)}"
)

print(
    f"Titles:                {len(titles)}/{len(higher)}"
)

print(
    f"Unique titles:         {len(set(titles))}"
)

#
# Exact duplicate audit within subset.
#
identities = Counter(
    (
        row[CODE],
        row[TITLE],
        row[ADDRESS],
        row[GROUP],
        row[TYPE],
    )
    for row in higher
)

duplicate_groups = {
    key: count
    for key, count in identities.items()
    if count > 1
}

print("")
print("=== HIGHER-ED DUPLICATES ===")

print(
    f"Duplicate groups:      {len(duplicate_groups)}"
)

print(
    "Duplicate occurrences:"
    f" {sum(v - 1 for v in duplicate_groups.values())}"
)

#
# Show candidate establishments.
#
print("")
print("=== HIGHER-ED PROVIDER SAMPLE ===")

for row in higher[:150]:
    print(
        json.dumps(
            {
                "xlsxRow":
                    row["_xlsxRow"],

                "legalEntityCode":
                    row[CODE],

                "title":
                    row[TITLE],

                "address":
                    row[ADDRESS],

                "municipality":
                    row[MUNICIPALITY],

                "group":
                    row[GROUP],

                "mainType":
                    row[TYPE],
            },
            ensure_ascii=False
        )
    )

#
# Useful title-name audit for obvious universities/colleges.
#
name_signal_rows = [
    row
    for row in records
    if re.search(
        r"\b(university|college|academy)\b",
        row[TITLE],
        re.I
    )
]

print("")
print("=== TITLE-BASED UNIVERSITY/COLLEGE SIGNAL ===")

print(
    f"Rows: {len(name_signal_rows)}"
)

for row in name_signal_rows[:150]:
    print(
        json.dumps(
            {
                "legalEntityCode":
                    row[CODE],

                "title":
                    row[TITLE],

                "group":
                    row[GROUP],

                "mainType":
                    row[TYPE],
            },
            ensure_ascii=False
        )
    )

#
# Compare classification-based vs title-based candidates.
#
higher_keys = {
    (
        row[CODE],
        row[TITLE],
        row[ADDRESS],
    )
    for row in higher
}

title_keys = {
    (
        row[CODE],
        row[TITLE],
        row[ADDRESS],
    )
    for row in name_signal_rows
}

title_only = [
    row
    for row in name_signal_rows
    if (
        row[CODE],
        row[TITLE],
        row[ADDRESS],
    ) not in higher_keys
]

classification_only = [
    row
    for row in higher
    if (
        row[CODE],
        row[TITLE],
        row[ADDRESS],
    ) not in title_keys
]

print("")
print("=== SCOPE CROSS-CHECK ===")

print(
    f"Classification higher-ed: {len(higher)}"
)

print(
    f"Title university/college: {len(name_signal_rows)}"
)

print(
    f"Title-only rows:           {len(title_only)}"
)

print(
    f"Classification-only rows:  {len(classification_only)}"
)

print("")
print("=== TITLE-ONLY SAMPLE ===")

for row in title_only[:50]:
    print(
        json.dumps(
            {
                "code":
                    row[CODE],

                "title":
                    row[TITLE],

                "group":
                    row[GROUP],

                "mainType":
                    row[TYPE],
            },
            ensure_ascii=False
        )
    )

#
# Decision.
#
classification_available = (
    len(higher) > 0
)

identity_good = (
    len(higher) > 0
    and len(codes) ==
        len(higher)
    and len(set(codes)) ==
        len(higher)
)

if (
    classification_available
    and identity_good
):
    status_text = (
        "HIGHER_ED_PROVIDER_SCOPE_AND_IDENTITY_FOUND"
    )
elif classification_available:
    status_text = (
        "HIGHER_ED_PROVIDER_SCOPE_FOUND_IDENTITY_NEEDS_REVIEW"
    )
else:
    status_text = (
        "HIGHER_ED_PROVIDER_SCOPE_NEEDS_REVIEW"
    )

report = {
    "version":
        "V5.146B",

    "generated_at":
        datetime.now(
            timezone.utc
        ).isoformat(),

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "source":
        "AIKOS Education Providers official XLSX",

    "totalProviderRows":
        len(records),

    "groupDistribution":
        dict(
            group_counts
        ),

    "mainTypeDistribution":
        dict(
            type_counts
        ),

    "higherEducation": {
        "rows":
            len(higher),

        "groupDistribution":
            dict(
                higher_group_counts
            ),

        "mainTypeDistribution":
            dict(
                higher_type_counts
            ),

        "legalEntityCodesPresent":
            len(codes),

        "uniqueLegalEntityCodes":
            len(set(codes)),

        "missingLegalEntityCodes":
            len(higher) -
            len(codes),

        "uniqueTitles":
            len(set(titles)),

        "duplicateGroups":
            len(
                duplicate_groups
            ),

        "duplicateOccurrences":
            sum(
                v - 1
                for v in
                duplicate_groups.values()
            ),

        "sample":
            higher[:150],
    },

    "titleSignal": {
        "rows":
            len(
                name_signal_rows
            ),

        "titleOnly":
            len(
                title_only
            ),

        "classificationOnly":
            len(
                classification_only
            ),
    },

    "rawXlsxSaved":
        False,

    "providerCollection":
        False,

    "programmeCollection":
        False,

    "detailRequests":
        0,

    "pagination":
        False,

    "normalization":
        False,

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
print(" V5.146B RESULT")
print("======================================")

print(
    f"All providers:             {len(records)}"
)

print(
    f"Higher-ed candidates:      {len(higher)}"
)

print(
    f"Higher-ed legal codes:     {len(codes)}"
)

print(
    f"Unique higher-ed codes:    {len(set(codes))}"
)

print(
    f"Missing higher-ed codes:   {len(higher) - len(codes)}"
)

print(
    f"Title university signals:  {len(name_signal_rows)}"
)

print(
    f"Status:                    {status_text}"
)

print("")
print(
    f"Created: {OUTPUT}"
)

print("")
print("🔒 ONE OFFICIAL PROVIDER XLSX GET")
print("🔒 XLSX PARSED IN MEMORY")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 HIGHER-ED SCOPE AUDIT ONLY")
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
