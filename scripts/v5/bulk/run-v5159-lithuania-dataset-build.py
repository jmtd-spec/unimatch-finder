from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from collections import defaultdict, Counter
from datetime import datetime, timezone

PROGRAMME_URL = (
    "https://www.aikos.smm.lt/en/StudyProgramm/"
    "Study-Programmes/SitePages/Home.aspx?export=xlsx"
)

APPROVAL = Path(
    "scripts/data/v5-compliance/"
    "v5152-lithuania-approved-source.json"
)

MAPPINGS = Path(
    "scripts/data/v5-raw/lithuania/"
    "aikos-provider-programme-mappings.json"
)

TARGETED = Path(
    "scripts/data/v5-discovery/"
    "v5157-lithuania-targeted-programme-provider-resolution.json"
)

FINAL_RECON = Path(
    "scripts/data/v5-compliance/"
    "v5158-lithuania-final-provider-reconciliation.json"
)

RAW_OUTPUT = Path(
    "scripts/data/v5-raw/lithuania/"
    "aikos-study-programmes.json"
)

REPORT_OUTPUT = Path(
    "scripts/data/v5-bulk/"
    "v5159-lithuania-dataset-build-report.json"
)

EXPECTED_ROWS = 1439
EXPECTED_UNIQUE_CODES = 1407
EXPECTED_RESOLVED_CODES = 1402
EXPECTED_PENDING = 5

NS = {
    "m": (
        "http://schemas.openxmlformats.org/"
        "spreadsheetml/2006/main"
    )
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

    n = 0

    for ch in m.group(1):
        n = n * 26 + ord(ch) - 64

    return n

def cell_value(cell, shared):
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

print("")
print("======================================")
print(" V5.159 LITHUANIA DATASET BUILD")
print("======================================")

approval = json.loads(
    APPROVAL.read_text(encoding="utf-8")
)

mapping_state = json.loads(
    MAPPINGS.read_text(encoding="utf-8")
)

targeted = json.loads(
    TARGETED.read_text(encoding="utf-8")
)

recon = json.loads(
    FINAL_RECON.read_text(encoding="utf-8")
)

if (
    approval.get("status") != "APPROVED"
    or approval.get("countryCode") != "LT"
):
    raise SystemExit(
        "❌ V5.152 Lithuania approval missing"
    )

if mapping_state.get("complete") is not True:
    raise SystemExit(
        "❌ V5.153 mappings incomplete"
    )

if recon.get("qualityPass") is not True:
    raise SystemExit(
        "❌ V5.158 quality gate failed"
    )

if (
    recon.get("final", {}).get("resolvedCodes")
    != EXPECTED_RESOLVED_CODES
):
    raise SystemExit(
        "❌ Expected 1402 resolved codes"
    )

if (
    recon.get("final", {}).get("pendingCodes")
    != EXPECTED_PENDING
):
    raise SystemExit(
        "❌ Expected exactly 5 pending codes"
    )

print("")
print("=== GATES ===")
print("V5.152 approval:       OK")
print("V5.153 mappings:       OK")
print("V5.158 reconciliation: OK")

provider_by_code = defaultdict(dict)

for block in mapping_state.get(
    "providers",
    []
):
    provider = block.get(
        "provider",
        {}
    )

    for row in block.get(
        "rows",
        []
    ):
        for code in row.get(
            "nationalCodes",
            []
        ):
            provider_key = str(
                provider.get(
                    "aikosKey",
                    ""
                )
            )

            identity = (
                f"AIKOS:{provider_key}"
            )

            provider_by_code[
                code
            ][identity] = {
                "name":
                    clean(
                        provider.get(
                            "title"
                        )
                    ),

                "aikosKey":
                    provider_key,

                "legalEntityCode":
                    clean(
                        provider.get(
                            "legalEntityCode"
                        )
                    ),

                "address":
                    clean(
                        provider.get(
                            "address"
                        )
                    ),

                "source":
                    "V5.153_INSTPROGLISTEN_XLSX"
            }

ACCEPTED = {
    "TARGETED_PROGRAMME_MATCHED_KNOWN_PROVIDER",
    "TARGETED_PROGRAMME_PROVIDER_OUTSIDE_52",
    "TARGETED_PROGRAMME_MIXED_PROVIDER_SCOPE"
}

targeted_codes = set()

for result in targeted.get(
    "results",
    []
):
    if result.get("status") not in ACCEPTED:
        continue

    code = result.get(
        "nationalCode"
    )

    if not code:
        continue

    providers = result.get(
        "parsedProviders",
        []
    )

    if not providers:
        continue

    targeted_codes.add(
        code
    )

    for p in providers:
        known = p.get(
            "knownProvider"
        )

        if known and known.get(
            "aikosKey"
        ):
            identity = (
                f"AIKOS:{known['aikosKey']}"
            )

            provider_by_code[
                code
            ][identity] = {
                "name":
                    clean(
                        p.get(
                            "title"
                        )
                    ),

                "aikosKey":
                    str(
                        known[
                            "aikosKey"
                        ]
                    ),

                "legalEntityCode":
                    "",

                "address":
                    clean(
                        p.get(
                            "address"
                        )
                    ),

                "certificate":
                    clean(
                        p.get(
                            "certificate"
                        )
                    ),

                "source":
                    "V5.157_PROGRAMME_PROVIDER_SUBSEARCH"
            }

        else:
            title = clean(
                p.get(
                    "title"
                )
            )

            address = clean(
                p.get(
                    "address"
                )
            )

            identity = (
                "TITLE_ADDRESS:"
                f"{title}|{address}"
            )

            provider_by_code[
                code
            ][identity] = {
                "name":
                    title,

                "aikosKey":
                    None,

                "legalEntityCode":
                    "",

                "address":
                    address,

                "certificate":
                    clean(
                        p.get(
                            "certificate"
                        )
                    ),

                "source":
                    "V5.157_PROGRAMME_PROVIDER_SUBSEARCH"
            }

pending_rows = (
    recon.get(
        "final",
        {}
    ).get(
        "pending",
        []
    )
)

pending_by_code = {
    row["nationalCode"]:
        row
    for row in pending_rows
}

if len(pending_by_code) != 5:
    raise SystemExit(
        "❌ Pending code set is not exactly 5"
    )

print("")
print("=== PROVIDER EVIDENCE ===")
print(
    f"Mapped codes before registry: "
    f"{len(provider_by_code)}"
)
print(
    f"Targeted resolved codes:      "
    f"{len(targeted_codes)}"
)
print(
    f"Pending codes:                "
    f"{len(pending_by_code)}"
)

print("")
print("=== OFFICIAL PROGRAMME XLSX ===")

req = Request(
    PROGRAMME_URL,
    headers={
        "User-Agent":
            "UniMatch-V5.159/1.0",

        "Accept":
            (
                "application/vnd.openxmlformats-officedocument."
                "spreadsheetml.sheet,*/*;q=0.5"
            ),
    }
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
        "❌ Invalid programme XLSX"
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
        col = col_number(
            cell.attrib.get(
                "r"
            )
        )

        if not col:
            continue

        max_col = max(
            max_col,
            col
        )

        values[col] = clean(
            cell_value(
                cell,
                shared
            )
        )

    parsed_rows.append(
        values
    )

matrix = [
    [
        values.get(
            i,
            ""
        )
        for i in range(
            1,
            max_col + 1
        )
    ]
    for values in parsed_rows
]

header = [
    clean(x)
    for x in matrix[0]
]

records = []

for xlsx_row, row in enumerate(
    matrix[1:],
    start=2
):
    row = row + [""] * (
        len(header) -
        len(row)
    )

    if not any(row):
        continue

    source = {
        header[i]:
            clean(
                row[i]
            )
        for i in range(
            len(header)
        )
    }

    records.append({
        "_xlsxRow":
            xlsx_row,

        **source
    })

CODE = "Study programme national code"
NAME = "Study programme"
GROUP = "Group of study field"
FIELD = "Field of studies"
QUAL = "Qualification granted"
STUDENTS = (
    "The number of pupils and students (date 2013-10-01)"
)

registry_codes = {
    row.get(
        CODE
    )
    for row in records
    if row.get(
        CODE
    )
}

print("")
print("=== REGISTRY ===")

print(
    f"Rows:         {len(records)}"
)

print(
    f"Unique codes: {len(registry_codes)}"
)

if len(records) != EXPECTED_ROWS:
    raise SystemExit(
        f"❌ Expected {EXPECTED_ROWS} rows"
    )

if (
    len(registry_codes)
    != EXPECTED_UNIQUE_CODES
):
    raise SystemExit(
        f"❌ Expected {EXPECTED_UNIQUE_CODES} unique codes"
    )

programmes = []

resolved_registry_rows = 0
pending_registry_rows = 0
unexpected_unmapped = []

provider_cardinality = Counter()

for row in records:
    code = clean(
        row.get(
            CODE
        )
    )

    providers = list(
        provider_by_code
        .get(
            code,
            {}
        )
        .values()
    )

    providers.sort(
        key=lambda p: (
            p.get(
                "name"
            )
            or "",
            p.get(
                "aikosKey"
            )
            or ""
        )
    )

    pending = (
        pending_by_code.get(
            code
        )
    )

    if providers:
        enrichment_status = "RESOLVED"
        enrichment_reason = None
        resolved_registry_rows += 1
        provider_cardinality[
            len(providers)
        ] += 1

    elif pending:
        enrichment_status = "PENDING_ENRICHMENT"
        enrichment_reason = "AIKOS_PROVIDER_SUBSEARCH_EMPTY"
        pending_registry_rows += 1
        provider_cardinality[0] += 1

    else:
        enrichment_status = "UNEXPECTED_UNMAPPED"
        enrichment_reason = "NO_PROVIDER_EVIDENCE"
        unexpected_unmapped.append(
            code
        )
        provider_cardinality[0] += 1

    programmes.append({
        "countryCode":
            "LT",

        "country":
            "Lithuania",

        "source":
            "AIKOS Study Programmes",

        "sourceRow":
            row["_xlsxRow"],

        "nationalCode":
            code,

        "name":
            clean(
                row.get(
                    NAME
                )
            ),

        "groupOfStudyField":
            clean(
                row.get(
                    GROUP
                )
            ),

        "fieldOfStudies":
            clean(
                row.get(
                    FIELD
                )
            ),

        "qualificationGranted":
            clean(
                row.get(
                    QUAL
                )
            ),

        "students2013":
            clean(
                row.get(
                    STUDENTS
                )
            ),

        "providers":
            providers,

        "providerCount":
            len(
                providers
            ),

        "enrichmentStatus":
            enrichment_status,

        "enrichmentReason":
            enrichment_reason,

        "sourceFields": {
            key:
                value
            for key, value
            in row.items()
            if key != "_xlsxRow"
        }
    })

programme_names_missing = sum(
    not p["name"]
    for p in programmes
)

codes_missing = sum(
    not p["nationalCode"]
    for p in programmes
)

resolved_codes = {
    p["nationalCode"]
    for p in programmes
    if p[
        "enrichmentStatus"
    ] == "RESOLVED"
}

pending_codes = {
    p["nationalCode"]
    for p in programmes
    if p[
        "enrichmentStatus"
    ] == "PENDING_ENRICHMENT"
}

unexpected_codes = sorted(
    set(
        unexpected_unmapped
    )
)

print("")
print("=== DATASET QUALITY ===")

print(
    f"Programme rows:          {len(programmes)}"
)

print(
    f"Unique codes:            {len(registry_codes)}"
)

print(
    f"Resolved unique codes:   {len(resolved_codes)}"
)

print(
    f"Pending unique codes:    {len(pending_codes)}"
)

print(
    f"Resolved registry rows:  {resolved_registry_rows}"
)

print(
    f"Pending registry rows:   {pending_registry_rows}"
)

print(
    f"Missing names:           {programme_names_missing}"
)

print(
    f"Missing codes:           {codes_missing}"
)

print(
    f"Unexpected unmapped:     {len(unexpected_codes)}"
)

print("")
print("=== PROVIDER CARDINALITY BY REGISTRY ROW ===")

for count, rows_count in sorted(
    provider_cardinality.items()
):
    print(
        f"{rows_count:4} rows | {count} provider(s)"
    )

print("")
print("=== PENDING PROGRAMMES ===")

for p in programmes:
    if (
        p[
            "enrichmentStatus"
        ] ==
        "PENDING_ENRICHMENT"
    ):
        print(
            f"{p['nationalCode']} | {p['name']}"
        )

quality_pass = (
    len(programmes) == 1439
    and len(registry_codes) == 1407
    and len(resolved_codes) == 1402
    and len(pending_codes) == 5
    and programme_names_missing == 0
    and codes_missing == 0
    and len(unexpected_codes) == 0
)

status_text = (
    "LITHUANIA_CANONICAL_DATASET_BUILT"
    if quality_pass
    else
    "LITHUANIA_CANONICAL_DATASET_NEEDS_REVIEW"
)

dataset = {
    "version":
        "V5.159",

    "generated_at":
        datetime.now(
            timezone.utc
        ).isoformat(),

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "source": {
        "name":
            "AIKOS Study Programmes",

        "method":
            "OFFICIAL_XLSX_EXPORT",

        "url":
            PROGRAMME_URL
    },

    "programmeRows":
        len(programmes),

    "uniqueNationalCodes":
        len(
            registry_codes
        ),

    "resolvedCodes":
        len(
            resolved_codes
        ),

    "pendingEnrichmentCodes":
        len(
            pending_codes
        ),

    "programmes":
        programmes
}

report = {
    "version":
        "V5.159",

    "generated_at":
        dataset[
            "generated_at"
        ],

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "programmeRows":
        len(programmes),

    "uniqueNationalCodes":
        len(
            registry_codes
        ),

    "resolvedCodes":
        len(
            resolved_codes
        ),

    "pendingCodes":
        len(
            pending_codes
        ),

    "resolvedRegistryRows":
        resolved_registry_rows,

    "pendingRegistryRows":
        pending_registry_rows,

    "missingNames":
        programme_names_missing,

    "missingCodes":
        codes_missing,

    "unexpectedUnmappedCodes":
        unexpected_codes,

    "providerCardinality":
        dict(
            sorted(
                provider_cardinality.items()
            )
        ),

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
            0
    },

    "rawXlsxSaved":
        False,

    "normalization":
        False,

    "automaticApproval":
        False,

    "status":
        status_text
}

RAW_OUTPUT.write_text(
    json.dumps(
        dataset,
        ensure_ascii=False,
        indent=2
    ) + "\n",
    encoding="utf-8"
)

REPORT_OUTPUT.write_text(
    json.dumps(
        report,
        ensure_ascii=False,
        indent=2
    ) + "\n",
    encoding="utf-8"
)

print("")
print("======================================")
print(" V5.159 RESULT")
print("======================================")

print(
    f"Programme rows:       {len(programmes)}"
)

print(
    f"Unique codes:         {len(registry_codes)}"
)

print(
    f"Resolved codes:       {len(resolved_codes)}"
)

print(
    f"Pending enrichment:   {len(pending_codes)}"
)

print(
    f"Unexpected unmapped:  {len(unexpected_codes)}"
)

print(
    f"Missing names:        {programme_names_missing}"
)

print(
    f"Missing codes:        {codes_missing}"
)

print(
    f"Quality pass:         {quality_pass}"
)

print(
    f"Status:               {status_text}"
)

print("")
print(
    f"Created: {RAW_OUTPUT}"
)

print(
    f"Created: {REPORT_OUTPUT}"
)

print("")
print("🔒 ONE APPROVED AIKOS PROGRAMME XLSX GET")
print("🔒 CANONICAL 1439 SOURCE ROWS PRESERVED")
print("🔒 PROVIDER EVIDENCE MERGED")
print("🔒 MULTI-PROVIDER PROGRAMMES PRESERVED")
print("🔒 5 PENDING PROGRAMMES PRESERVED")
print("🔒 NO PROVIDER INVENTED")
print("🔒 RAW XLSX NOT SAVED")
print("🔒 NO PAGINATION")
print("🔒 NO PROGRAMME DETAIL REQUESTS")
print("🔒 NO NORMALIZATION")
print("🔒 NO AUTOMATIC APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
