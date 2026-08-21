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
    "Study-Programmes/SitePages/Home.aspx?export=xlsx"
)

OUTPUT = Path(
    "scripts/data/v5-compliance/"
    "v5144-lithuania-xlsx-viability-audit.json"
)

EXPECTED_ROWS = 1439

NS = {
    "m":
        "http://schemas.openxmlformats.org/"
        "spreadsheetml/2006/main"
}

print("")
print("======================================")
print(" V5.144 LITHUANIA XLSX VIABILITY AUDIT")
print("======================================")

#
# ONE official XLSX request only.
#
req = Request(
    URL,
    headers={
        "User-Agent":
            "UniMatch-V5.144/1.0",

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
        f"Unexpected HTTP {status}"
    )

if not raw.startswith(b"PK"):
    raise SystemExit(
        "Not a valid XLSX/ZIP response"
    )

zf = zipfile.ZipFile(
    BytesIO(raw)
)

members = zf.namelist()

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
                node.text or ""
                for node in si.iter()
                if node.tag.endswith(
                    "}t"
                )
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

    rows.append(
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
    for x in rows[0]
]

records = []

for index, row in enumerate(
    rows[1:],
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

print("")
print("=== STRUCTURE ===")

print(
    f"Programme rows: {len(records)}"
)

print(
    f"Expected rows:  {EXPECTED_ROWS}"
)

print(
    f"Count aligned:  {len(records) == EXPECTED_ROWS}"
)

print(
    f"Columns:        {len(header)}"
)

for h in header:
    print(
        f"  - {h}"
    )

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

required_columns = [
    CODE,
    NAME,
    GROUP,
    FIELD,
    QUAL,
    STUDENTS
]

missing_columns = [
    x
    for x in required_columns
    if x not in header
]

if missing_columns:
    raise SystemExit(
        "Missing expected columns: "
        + ", ".join(
            missing_columns
        )
    )

#
# Basic coverage.
#
print("")
print("=== COVERAGE ===")

coverage = {}

for field in required_columns:
    present = sum(
        bool(
            clean(
                row.get(
                    field
                )
            )
        )
        for row in records
    )

    coverage[field] = present

    print(
        f"{field}: "
        f"{present}/{len(records)}"
    )

#
# Identity.
#
by_code = defaultdict(list)

for row in records:
    by_code[
        row[CODE]
    ].append(row)

repeated_code_groups = {
    code: group
    for code, group in by_code.items()
    if (
        code and
        len(group) > 1
    )
}

duplicate_code_occurrences = sum(
    len(group) - 1
    for group
    in repeated_code_groups.values()
)

whole_identity = defaultdict(list)

for row in records:
    identity = tuple(
        row.get(
            h,
            ""
        )
        for h in header
    )

    whole_identity[
        identity
    ].append(row)

exact_duplicate_groups = [
    group
    for group
    in whole_identity.values()
    if len(group) > 1
]

exact_duplicate_occurrences = sum(
    len(group) - 1
    for group
    in exact_duplicate_groups
)

print("")
print("=== IDENTITY ===")

print(
    f"Unique national codes:      {len(by_code)}"
)

print(
    f"Repeated code groups:       {len(repeated_code_groups)}"
)

print(
    f"Duplicate code occurrences: {duplicate_code_occurrences}"
)

print(
    f"Exact duplicate groups:     {len(exact_duplicate_groups)}"
)

print(
    f"Exact duplicate occurrences:{exact_duplicate_occurrences}"
)

#
# Candidate identities.
#
def identity_stats(fields):
    ids = [
        tuple(
            clean(
                row.get(
                    f
                )
            )
            for f in fields
        )
        for row in records
    ]

    return {
        "fields":
            fields,

        "unique":
            len(set(ids)),

        "duplicates":
            len(ids) -
            len(set(ids))
    }

candidate_identities = [
    identity_stats(
        [CODE]
    ),
    identity_stats(
        [CODE, NAME]
    ),
    identity_stats(
        [CODE, NAME, FIELD]
    ),
    identity_stats(
        [CODE, NAME, GROUP, FIELD]
    ),
    identity_stats(
        [CODE, NAME, GROUP, FIELD, QUAL]
    )
]

print("")
print("=== CANDIDATE IDENTITIES ===")

for item in candidate_identities:
    print(
        " + ".join(
            item["fields"]
        )
    )

    print(
        f"  unique:     {item['unique']}"
    )

    print(
        f"  duplicates: {item['duplicates']}"
    )

#
# National-code structural audit.
#
#
# We do NOT assert semantic level mapping here.
# Only inspect prefixes/patterns.
#
code_pattern = re.compile(
    r"^[0-9]{4}[A-Z]{2}[0-9]{3}$"
)

bad_code_format = [
    row
    for row in records
    if not code_pattern.match(
        row[CODE]
    )
]

prefix4 = Counter(
    row[CODE][:4]
    for row in records
    if len(
        row[CODE]
    ) >= 4
)

prefix1 = Counter(
    row[CODE][:1]
    for row in records
    if row[CODE]
)

print("")
print("=== NATIONAL CODE FORMAT ===")

print(
    f"Valid format:   "
    f"{len(records) - len(bad_code_format)}"
    f"/{len(records)}"
)

print(
    f"Invalid format: {len(bad_code_format)}"
)

print("")
print("=== FIRST DIGIT DISTRIBUTION ===")

for value, count in sorted(
    prefix1.items()
):
    print(
        f"{count:5} | {value}"
    )

print("")
print("=== TOP 4-DIGIT PREFIXES ===")

for value, count in prefix4.most_common(
    50
):
    print(
        f"{count:5} | {value}"
    )

#
# Provider viability.
#
provider_columns = [
    h
    for h in header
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

provider_present = (
    len(provider_columns) > 0
)

print("")
print("=== PROVIDER VIABILITY ===")

print(
    "Provider columns:",
    provider_columns
    if provider_columns
    else "NONE"
)

print(
    f"Provider directly available: "
    f"{provider_present}"
)

#
# Match-ready viability rules.
#
#
# Minimal programme identity:
# - code
# - name
# - study field
#
# Institution-aware match-ready:
# - all above
# - provider
#
minimal_ready = []

institution_ready = []

pending_provider = []

for row in records:
    minimal_ok = all([
        bool(row[CODE]),
        bool(row[NAME]),
        bool(row[FIELD]),
    ])

    if minimal_ok:
        minimal_ready.append(
            row
        )

    provider_ok = (
        minimal_ok and
        provider_present
    )

    if provider_ok:
        institution_ready.append(
            row
        )
    elif minimal_ok:
        pending_provider.append(
            row
        )

print("")
print("=== MATCH VIABILITY ===")

print(
    f"Programme-identity ready: "
    f"{len(minimal_ready)}"
)

print(
    f"Institution-aware ready:  "
    f"{len(institution_ready)}"
)

print(
    f"Pending provider mapping:  "
    f"{len(pending_provider)}"
)

#
# Qualification coverage.
#
qualification_values = Counter(
    row[QUAL]
    for row in records
    if row[QUAL]
)

print("")
print("=== QUALIFICATION COVERAGE ===")

print(
    f"Present: {coverage[QUAL]}"
)

print(
    f"Missing: {len(records) - coverage[QUAL]}"
)

print(
    f"Distinct non-empty: "
    f"{len(qualification_values)}"
)

for value, count in qualification_values.most_common(
    30
):
    print(
        f"{count:5} | {value}"
    )

#
# Exact duplicates details.
#
print("")
print("=== EXACT DUPLICATE GROUPS ===")

if not exact_duplicate_groups:
    print(
        "NONE"
    )

for group in exact_duplicate_groups:
    print("")

    print(
        f"Occurrences: {len(group)}"
    )

    for row in group:
        print(
            json.dumps(
                {
                    "xlsxRow":
                        row["_xlsxRow"],

                    "code":
                        row[CODE],

                    "programme":
                        row[NAME],

                    "group":
                        row[GROUP],

                    "field":
                        row[FIELD],

                    "qualification":
                        row[QUAL],

                    "students":
                        row[STUDENTS],
                },
                ensure_ascii=False
            )
        )

#
# Repeated national-code sample.
#
print("")
print("=== REPEATED NATIONAL CODE SAMPLE ===")

for code, group in list(
    repeated_code_groups.items()
)[:40]:
    print("")

    print(
        f"{code} | occurrences={len(group)}"
    )

    for row in group:
        print(
            json.dumps(
                {
                    "xlsxRow":
                        row["_xlsxRow"],

                    "programme":
                        row[NAME],

                    "group":
                        row[GROUP],

                    "field":
                        row[FIELD],

                    "qualification":
                        row[QUAL],
                },
                ensure_ascii=False
            )
        )

#
# Viability decision.
#
structure_pass = (
    len(records) == EXPECTED_ROWS
    and not missing_columns
    and len(bad_code_format) == 0
    and coverage[CODE] == len(records)
    and coverage[NAME] == len(records)
    and coverage[FIELD] == len(records)
)

programme_level_viable = (
    structure_pass and
    len(minimal_ready) == len(records)
)

institution_level_viable = (
    programme_level_viable and
    provider_present
)

if institution_level_viable:
    status_text = (
        "LITHUANIA_XLSX_FULL_MATCH_VIABLE"
    )
elif programme_level_viable:
    status_text = (
        "LITHUANIA_XLSX_PROGRAMME_VIABLE_"
        "PROVIDER_ENRICHMENT_REQUIRED"
    )
else:
    status_text = (
        "LITHUANIA_XLSX_VIABILITY_NEEDS_REVIEW"
    )

report = {
    "version":
        "V5.144",

    "generated_at":
        datetime.now(
            timezone.utc
        ).isoformat(),

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "source":
        "AIKOS official XLSX export",

    "exportUrl":
        URL,

    "httpStatus":
        status,

    "xlsxBytes":
        len(raw),

    "rows":
        len(records),

    "expectedRows":
        EXPECTED_ROWS,

    "countAligned":
        len(records) == EXPECTED_ROWS,

    "header":
        header,

    "coverage":
        coverage,

    "identity": {
        "uniqueNationalCodes":
            len(by_code),

        "repeatedCodeGroups":
            len(repeated_code_groups),

        "duplicateCodeOccurrences":
            duplicate_code_occurrences,

        "exactDuplicateGroups":
            len(exact_duplicate_groups),

        "exactDuplicateOccurrences":
            exact_duplicate_occurrences,

        "candidateIdentities":
            candidate_identities
    },

    "codeAudit": {
        "invalidFormat":
            len(bad_code_format),

        "firstDigitDistribution":
            dict(
                sorted(
                    prefix1.items()
                )
            ),

        "topFourDigitPrefixes":
            prefix4.most_common(
                100
            )
    },

    "provider": {
        "columns":
            provider_columns,

        "directlyAvailable":
            provider_present,

        "pendingRows":
            len(
                pending_provider
            )
    },

    "matchViability": {
        "programmeIdentityReady":
            len(minimal_ready),

        "institutionAwareReady":
            len(institution_ready),

        "pendingProviderMapping":
            len(pending_provider)
    },

    "qualification": {
        "present":
            coverage[QUAL],

        "missing":
            len(records) -
            coverage[QUAL],

        "distinctNonEmpty":
            len(
                qualification_values
            )
    },

    "structurePass":
        structure_pass,

    "programmeLevelViable":
        programme_level_viable,

    "institutionLevelViable":
        institution_level_viable,

    "rawXlsxSaved":
        False,

    "normalization":
        False,

    "automaticApproval":
        False,

    "providerEnrichmentExecuted":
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
print(" V5.144 RESULT")
print("======================================")

print(
    f"Rows:                    {len(records)}"
)

print(
    f"Unique national codes:   {len(by_code)}"
)

print(
    f"Repeated code groups:    {len(repeated_code_groups)}"
)

print(
    f"Exact duplicate groups:  {len(exact_duplicate_groups)}"
)

print(
    f"Programme-ready rows:    {len(minimal_ready)}"
)

print(
    f"Institution-ready rows:  {len(institution_ready)}"
)

print(
    f"Pending provider rows:   {len(pending_provider)}"
)

print(
    f"Structure pass:          {structure_pass}"
)

print(
    f"Programme-level viable:  {programme_level_viable}"
)

print(
    f"Institution-level viable:{institution_level_viable}"
)

print(
    f"Status:                  {status_text}"
)

print("")
print(
    f"Created: {OUTPUT}"
)

print("")
print("🔒 ONE OFFICIAL XLSX GET ONLY")
print("🔒 XLSX PARSED IN MEMORY")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 VIABILITY AUDIT ONLY")
print("🔒 NO PROVIDER ENRICHMENT")
print("🔒 NO DETAIL REQUESTS")
print("🔒 NO PAGINATION")
print("🔒 NO NORMALIZATION")
print("🔒 NO APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
