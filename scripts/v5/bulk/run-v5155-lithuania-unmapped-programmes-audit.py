from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from collections import defaultdict, Counter
from datetime import datetime, timezone

URL = (
    "https://www.aikos.smm.lt/en/StudyProgramm/"
    "Study-Programmes/SitePages/Home.aspx?export=xlsx"
)

MAPPINGS = Path(
    "scripts/data/v5-raw/lithuania/"
    "aikos-provider-programme-mappings.json"
)

RECONCILIATION = Path(
    "scripts/data/v5-compliance/"
    "v5154-lithuania-global-reconciliation.json"
)

OUTPUT = Path(
    "scripts/data/v5-compliance/"
    "v5155-lithuania-unmapped-programmes-audit.json"
)

EXPECTED_ROWS = 1439
EXPECTED_UNIQUE_CODES = 1407
EXPECTED_MISSING_CODES = 11

NS = {
    "m": (
        "http://schemas.openxmlformats.org/"
        "spreadsheetml/2006/main"
    ),
}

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

    value = 0

    for ch in m.group(1):
        value = (
            value * 26
            + ord(ch)
            - 64
        )

    return value

def cell_value(cell, shared):
    typ = cell.attrib.get(
        "t"
    )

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

print("")
print("======================================")
print(" V5.155 LITHUANIA UNMAPPED PROGRAMMES")
print("======================================")

#
# Preconditions.
#
mapping_state = json.loads(
    MAPPINGS.read_text(
        encoding="utf-8"
    )
)

reconciliation = json.loads(
    RECONCILIATION.read_text(
        encoding="utf-8"
    )
)

if (
    mapping_state.get(
        "complete"
    ) is not True
):
    raise SystemExit(
        "❌ V5.153 collection is incomplete"
    )

if (
    reconciliation.get(
        "status"
    )
    !=
    "LITHUANIA_PROVIDER_RECONCILIATION_HIGH_COVERAGE"
):
    raise SystemExit(
        "❌ V5.154 expected high-coverage status missing"
    )

#
# Recover mapped code set from raw V5.153.
#
mapped_codes = set()

code_to_providers = defaultdict(
    set
)

for provider_block in mapping_state.get(
    "providers",
    []
):
    provider = provider_block.get(
        "provider",
        {}
    )

    provider_key = str(
        provider.get(
            "aikosKey",
            ""
        )
    )

    for row in provider_block.get(
        "rows",
        []
    ):
        for code in row.get(
            "nationalCodes",
            []
        ):
            mapped_codes.add(
                code
            )

            code_to_providers[
                code
            ].add(
                provider_key
            )

print("")
print("=== MAPPING BASELINE ===")

print(
    f"Mapped unique codes: {len(mapped_codes)}"
)

if (
    len(mapped_codes)
    != 1396
):
    raise SystemExit(
        "❌ Expected 1396 mapped codes"
    )

#
# ONE official programme XLSX GET.
#
print("")
print("=== OFFICIAL PROGRAMME XLSX ===")

req = Request(
    URL,
    headers={
        "User-Agent":
            "UniMatch-V5.155/1.0",

        "Accept":
            (
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet,*/*;q=0.5"
            ),
    },
)

with urlopen(
    req,
    timeout=60
) as res:
    raw = res.read()
    status = res.status
    content_type = res.headers.get(
        "Content-Type",
        ""
    )

print(
    f"HTTP:  {status}"
)

print(
    f"Type:  {content_type}"
)

print(
    f"Bytes: {len(raw)}"
)

if (
    status != 200
    or not raw.startswith(b"PK")
):
    raise SystemExit(
        "❌ Invalid official programme XLSX"
    )

zf = zipfile.ZipFile(
    BytesIO(raw)
)

members = zf.namelist()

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
        shared.append(
            "".join(
                n.text or ""
                for n in si.iter()
                if n.tag.endswith(
                    "}t"
                )
            )
        )

sheet = ET.fromstring(
    zf.read(
        "xl/worksheets/sheet0.xml"
    )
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
            cell,
            shared
        )

    parsed_rows.append(
        values
    )

matrix = []

for values in parsed_rows:
    matrix.append(
        [
            clean(
                values.get(
                    i,
                    ""
                )
            )
            for i in range(
                1,
                max_col + 1
            )
        ]
    )

header = matrix[0]

records = []

for index, row in enumerate(
    matrix[1:],
    start=2
):
    row = row + [""] * (
        len(header)
        - len(row)
    )

    if not any(row):
        continue

    records.append({
        "_xlsxRow":
            index,

        **{
            header[i]:
                row[i]
            for i in range(
                len(header)
            )
        }
    })

CODE = (
    "Study programme national code"
)

NAME = (
    "Study programme"
)

GROUP = (
    "Group of study field"
)

FIELD = (
    "Field of studies"
)

QUAL = (
    "Qualification granted"
)

STUDENTS = (
    "The number of pupils and students (date 2013-10-01)"
)

print("")
print("=== REGISTRY VERIFICATION ===")

print(
    f"Rows:         {len(records)}"
)

registry_codes = {
    row[CODE]
    for row in records
    if row.get(
        CODE
    )
}

print(
    f"Unique codes: {len(registry_codes)}"
)

if (
    len(records)
    != EXPECTED_ROWS
):
    raise SystemExit(
        f"❌ Expected {EXPECTED_ROWS} registry rows"
    )

if (
    len(registry_codes)
    != EXPECTED_UNIQUE_CODES
):
    raise SystemExit(
        f"❌ Expected {EXPECTED_UNIQUE_CODES} unique codes"
    )

#
# Exact missing set.
#
missing_codes = sorted(
    registry_codes
    - mapped_codes
)

extra_mapped_codes = sorted(
    mapped_codes
    - registry_codes
)

print("")
print("=== EXACT RECONCILIATION ===")

print(
    f"Registry codes:       {len(registry_codes)}"
)

print(
    f"Mapped codes:         {len(mapped_codes)}"
)

print(
    f"Missing codes:        {len(missing_codes)}"
)

print(
    f"Extra mapped codes:   {len(extra_mapped_codes)}"
)

if (
    len(missing_codes)
    != EXPECTED_MISSING_CODES
):
    raise SystemExit(
        f"❌ Expected {EXPECTED_MISSING_CODES} missing codes, "
        f"found {len(missing_codes)}"
    )

#
# All registry rows belonging to missing codes.
#
missing_rows = [
    row
    for row in records
    if row.get(
        CODE
    )
    in missing_codes
]

by_missing_code = defaultdict(
    list
)

for row in missing_rows:
    by_missing_code[
        row[
            CODE
        ]
    ].append(
        row
    )

print("")
print("=== UNMAPPED PROGRAMMES ===")

for code in missing_codes:
    rows = by_missing_code[
        code
    ]

    print("")
    print(
        f"{code} | rows={len(rows)}"
    )

    for row in rows:
        print(
            json.dumps(
                {
                    "xlsxRow":
                        row[
                            "_xlsxRow"
                        ],

                    "programme":
                        row.get(
                            NAME,
                            ""
                        ),

                    "group":
                        row.get(
                            GROUP,
                            ""
                        ),

                    "field":
                        row.get(
                            FIELD,
                            ""
                        ),

                    "qualification":
                        row.get(
                            QUAL,
                            ""
                        ),

                    "students2013":
                        row.get(
                            STUDENTS,
                            ""
                        ),
                },
                ensure_ascii=False
            )
        )

#
# Missing-code row multiplicity.
#
multiplicity = Counter(
    row[
        CODE
    ]
    for row in missing_rows
)

print("")
print("=== MISSING CODE MULTIPLICITY ===")

for code in missing_codes:
    print(
        f"{multiplicity[code]:3} | {code}"
    )

#
# Metadata characteristics.
#
missing_group_counts = Counter(
    row.get(
        GROUP,
        ""
    )
    for row in missing_rows
)

missing_field_counts = Counter(
    row.get(
        FIELD,
        ""
    )
    for row in missing_rows
)

missing_qualification_present = sum(
    bool(
        row.get(
            QUAL,
            ""
        )
    )
    for row in missing_rows
)

missing_students_present = sum(
    bool(
        row.get(
            STUDENTS,
            ""
        )
    )
    for row in missing_rows
)

print("")
print("=== UNMAPPED CHARACTERISTICS ===")

print(
    f"Registry rows involved:       {len(missing_rows)}"
)

print(
    f"Qualification present:        "
    f"{missing_qualification_present}/{len(missing_rows)}"
)

print(
    f"2013 student value present:   "
    f"{missing_students_present}/{len(missing_rows)}"
)

print("")
print("--- STUDY GROUPS ---")

for value, count in (
    missing_group_counts.most_common()
):
    print(
        f"{count:3} | {value}"
    )

print("")
print("--- STUDY FIELDS ---")

for value, count in (
    missing_field_counts.most_common()
):
    print(
        f"{count:3} | {value}"
    )

#
# Programme name collision audit:
# do missing codes have the same programme name as
# already-mapped codes?
#
mapped_name_to_codes = defaultdict(
    set
)

for row in records:
    code = row.get(
        CODE,
        ""
    )

    name = clean(
        row.get(
            NAME,
            ""
        )
    )

    if (
        code in mapped_codes
        and name
    ):
        mapped_name_to_codes[
            name.casefold()
        ].add(
            code
        )

name_collision_rows = []

for row in missing_rows:
    name = clean(
        row.get(
            NAME,
            ""
        )
    )

    matches = sorted(
        mapped_name_to_codes.get(
            name.casefold(),
            set()
        )
    )

    if matches:
        name_collision_rows.append({
            "missingCode":
                row[
                    CODE
                ],

            "programme":
                name,

            "mappedCodesWithSameName":
                matches,
        })

print("")
print("=== NAME COLLISIONS WITH MAPPED REGISTRY ===")

print(
    f"Rows: {len(name_collision_rows)}"
)

for item in name_collision_rows:
    print(
        json.dumps(
            item,
            ensure_ascii=False
        )
    )

#
# Code-prefix analysis — useful for spotting scope family.
#
missing_prefixes = Counter(
    code[:4]
    for code in missing_codes
)

print("")
print("=== CODE PREFIXES ===")

for prefix, count in sorted(
    missing_prefixes.items()
):
    print(
        f"{count:3} | {prefix}"
    )

#
# Conservative conclusion only.
#
#
# We can establish that they are registry programmes lacking
# a mapping among the 52 provider exports.
#
# We cannot infer WHY they are unmapped from this dataset alone.
#
quality_pass = (
    len(records) == EXPECTED_ROWS
    and len(registry_codes) == EXPECTED_UNIQUE_CODES
    and len(mapped_codes) == 1396
    and len(missing_codes) == EXPECTED_MISSING_CODES
    and len(extra_mapped_codes) == 0
)

status_text = (
    "LITHUANIA_11_UNMAPPED_PROGRAMMES_IDENTIFIED"
    if quality_pass
    else
    "LITHUANIA_UNMAPPED_RECONCILIATION_NEEDS_REVIEW"
)

report = {
    "version":
        "V5.155",

    "generated_at":
        datetime.now(
            timezone.utc
        ).isoformat(),

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "source":
        "AIKOS Study Programmes official XLSX",

    "registry": {
        "rows":
            len(records),

        "uniqueCodes":
            len(
                registry_codes
            ),
    },

    "providerMapping": {
        "uniqueCodes":
            len(
                mapped_codes
            ),
    },

    "reconciliation": {
        "missingCodes":
            missing_codes,

        "missingCodeCount":
            len(
                missing_codes
            ),

        "missingRegistryRows":
            len(
                missing_rows
            ),

        "extraMappedCodes":
            extra_mapped_codes,
    },

    "unmapped": {
        "rows":
            [
                {
                    "xlsxRow":
                        row[
                            "_xlsxRow"
                        ],

                    "nationalCode":
                        row.get(
                            CODE,
                            ""
                        ),

                    "programme":
                        row.get(
                            NAME,
                            ""
                        ),

                    "group":
                        row.get(
                            GROUP,
                            ""
                        ),

                    "field":
                        row.get(
                            FIELD,
                            ""
                        ),

                    "qualification":
                        row.get(
                            QUAL,
                            ""
                        ),

                    "students2013":
                        row.get(
                            STUDENTS,
                            ""
                        ),
                }
                for row in missing_rows
            ],

        "multiplicity":
            dict(
                multiplicity
            ),

        "groupDistribution":
            dict(
                missing_group_counts
            ),

        "fieldDistribution":
            dict(
                missing_field_counts
            ),

        "qualificationPresent":
            missing_qualification_present,

        "students2013Present":
            missing_students_present,

        "nameCollisions":
            name_collision_rows,

        "codePrefixes":
            dict(
                missing_prefixes
            ),
    },

    "qualityPass":
        quality_pass,

    "requests": {
        "programmeXlsx":
            1,

        "provider":
            0,

        "programmeDetail":
            0,

        "pagination":
            0,
    },

    "rawXlsxSaved":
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
print(" V5.155 RESULT")
print("======================================")

print(
    f"Registry rows:          {len(records)}"
)

print(
    f"Registry unique codes:  {len(registry_codes)}"
)

print(
    f"Mapped unique codes:    {len(mapped_codes)}"
)

print(
    f"Missing unique codes:   {len(missing_codes)}"
)

print(
    f"Missing registry rows:  {len(missing_rows)}"
)

print(
    f"Extra mapped codes:     {len(extra_mapped_codes)}"
)

print(
    f"Quality pass:           {quality_pass}"
)

print(
    f"Status:                 {status_text}"
)

print("")
print(
    f"Created: {OUTPUT}"
)

print("")
print("🔒 ONE OFFICIAL PROGRAMME XLSX GET")
print("🔒 XLSX PARSED IN MEMORY")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 EXACT 11-CODE AUDIT ONLY")
print("🔒 NO PROVIDER REQUESTS")
print("🔒 NO PROGRAMME DETAIL REQUESTS")
print("🔒 NO PAGINATION")
print("🔒 NO NORMALIZATION")
print("🔒 NO APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
