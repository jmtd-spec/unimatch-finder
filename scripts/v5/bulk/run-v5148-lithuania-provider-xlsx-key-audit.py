from urllib.request import Request, urlopen
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import json
import re
from datetime import datetime, timezone

URL = (
    "https://www.aikos.smm.lt/en/StudyProgramm/"
    "EducationProviders/SitePages/Home.aspx?export=xlsx"
)

OUTPUT = Path(
    "scripts/data/v5-discovery/"
    "v5148-lithuania-provider-xlsx-key-audit.json"
)

NS_MAIN = (
    "http://schemas.openxmlformats.org/"
    "spreadsheetml/2006/main"
)

NS_REL = (
    "http://schemas.openxmlformats.org/"
    "package/2006/relationships"
)

NS_DOC_REL = (
    "http://schemas.openxmlformats.org/"
    "officeDocument/2006/relationships"
)

NS = {
    "m": NS_MAIN,
    "r": NS_DOC_REL,
    "pr": NS_REL,
}

print("")
print("======================================")
print(" V5.148 LITHUANIA PROVIDER XLSX KEYS")
print("======================================")

req = Request(
    URL,
    headers={
        "User-Agent":
            "UniMatch-V5.148/1.0",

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
        "Not XLSX/ZIP"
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
# Worksheet relationship files.
#
worksheet_rels = [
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
print(
    "=== WORKSHEET RELATIONSHIP FILES ==="
)

print(
    f"Count: {len(worksheet_rels)}"
)

for name in worksheet_rels:
    print(name)

relationship_targets = []

for rel_file in worksheet_rels:
    root = ET.fromstring(
        zf.read(rel_file)
    )

    for rel in root:
        relationship_targets.append({
            "relationshipFile":
                rel_file,

            "id":
                rel.attrib.get(
                    "Id"
                ),

            "type":
                rel.attrib.get(
                    "Type"
                ),

            "target":
                rel.attrib.get(
                    "Target"
                ),

            "targetMode":
                rel.attrib.get(
                    "TargetMode"
                ),
        })

print("")
print("=== RELATIONSHIP TARGETS ===")

for item in relationship_targets[:200]:
    print(
        json.dumps(
            item,
            ensure_ascii=False
        )
    )

#
# Worksheet hyperlink nodes.
#
worksheet_files = [
    name
    for name in members
    if (
        name.startswith(
            "xl/worksheets/"
        )
        and name.endswith(
            ".xml"
        )
        and "/_rels/" not in name
    )
]

hyperlinks = []

for sheet_file in worksheet_files:
    root = ET.fromstring(
        zf.read(
            sheet_file
        )
    )

    for node in root.findall(
        ".//m:hyperlinks/m:hyperlink",
        NS
    ):
        hyperlinks.append({
            "sheet":
                sheet_file,

            "ref":
                node.attrib.get(
                    "ref"
                ),

            "relationshipId":
                node.attrib.get(
                    f"{{{NS_DOC_REL}}}id"
                ),

            "location":
                node.attrib.get(
                    "location"
                ),

            "display":
                node.attrib.get(
                    "display"
                ),
        })

print("")
print("=== WORKSHEET HYPERLINKS ===")

print(
    f"Hyperlink nodes: {len(hyperlinks)}"
)

for item in hyperlinks[:200]:
    print(
        json.dumps(
            item,
            ensure_ascii=False
        )
    )

#
# Join hyperlink relationship IDs to targets.
#
rel_by_id = {}

for item in relationship_targets:
    rel_by_id[
        (
            item[
                "relationshipFile"
            ],
            item["id"]
        )
    ] = item

resolved_links = []

for item in hyperlinks:
    sheet_name = Path(
        item["sheet"]
    ).name

    rel_name = (
        "xl/worksheets/_rels/"
        f"{sheet_name}.rels"
    )

    rel = rel_by_id.get(
        (
            rel_name,
            item[
                "relationshipId"
            ]
        )
    )

    resolved_links.append({
        **item,

        "target":
            rel.get(
                "target"
            )
            if rel
            else None,

        "targetMode":
            rel.get(
                "targetMode"
            )
            if rel
            else None,
    })

print("")
print("=== RESOLVED HYPERLINKS ===")

for item in resolved_links[:200]:
    print(
        json.dumps(
            item,
            ensure_ascii=False
        )
    )

#
# Search every XML/text package member for AIKOS
# ObjectFormResult URLs or provider keys.
#
object_signals = []

for member in members:
    if not (
        member.endswith(".xml")
        or member.endswith(".rels")
    ):
        continue

    try:
        text = zf.read(
            member
        ).decode(
            "utf-8",
            errors="ignore"
        )
    except Exception:
        continue

    for m in re.finditer(
        r"ObjectFormResult\.aspx"
        r"[^\"'<>\s]*",
        text,
        re.I
    ):
        object_signals.append({
            "member":
                member,

            "signal":
                m.group(0)
        })

print("")
print("=== OBJECTFORM SIGNALS ===")

print(
    f"Count: {len(object_signals)}"
)

for item in object_signals[:200]:
    print(
        json.dumps(
            item,
            ensure_ascii=False
        )
    )

#
# Explicit INST key extraction.
#
provider_keys = set()

for item in relationship_targets:
    target = (
        item.get(
            "target"
        )
        or ""
    )

    if not re.search(
        r"(?:\?|&)o=INST(?:&|$)",
        target,
        re.I
    ):
        continue

    m = re.search(
        r"(?:\?|&)key=(\d+)",
        target,
        re.I
    )

    if m:
        provider_keys.add(
            m.group(1)
        )

for item in object_signals:
    signal = item["signal"]

    if not re.search(
        r"(?:\?|&)o=INST(?:&|$)",
        signal,
        re.I
    ):
        continue

    m = re.search(
        r"(?:\?|&)key=(\d+)",
        signal,
        re.I
    )

    if m:
        provider_keys.add(
            m.group(1)
        )

print("")
print("=== EXPLICIT PROVIDER KEYS ===")

print(
    f"Count: {len(provider_keys)}"
)

for key in sorted(
    provider_keys
):
    print(key)

#
# Raw URL-like targets that contain key= even if
# object type is not explicitly present.
#
key_targets = []

for item in relationship_targets:
    target = (
        item.get(
            "target"
        )
        or ""
    )

    if re.search(
        r"(?:\?|&)key=\d+",
        target,
        re.I
    ):
        key_targets.append(
            target
        )

print("")
print("=== KEY-BEARING RELATIONSHIP TARGETS ===")

print(
    f"Count: {len(key_targets)}"
)

for value in key_targets[:200]:
    print(value)

#
# Decision.
#
has_links = (
    len(resolved_links) > 0
)

has_provider_keys = (
    len(provider_keys) > 0
)

if has_provider_keys:
    status_text = (
        "PROVIDER_XLSX_AIKOS_KEYS_FOUND"
    )
elif has_links:
    status_text = (
        "PROVIDER_XLSX_HYPERLINKS_FOUND_NO_KEYS"
    )
else:
    status_text = (
        "PROVIDER_XLSX_HAS_NO_AIKOS_KEYS"
    )

report = {
    "version":
        "V5.148",

    "generated_at":
        datetime.now(
            timezone.utc
        ).isoformat(),

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "source":
        "AIKOS Education Providers XLSX",

    "http":
        status,

    "bytes":
        len(raw),

    "packageMembers":
        members,

    "worksheetRelationshipFiles":
        worksheet_rels,

    "relationshipTargets":
        relationship_targets,

    "hyperlinks":
        resolved_links,

    "objectSignals":
        object_signals,

    "explicitProviderKeys":
        sorted(
            provider_keys
        ),

    "keyBearingTargets":
        key_targets,

    "requests": {
        "providerXlsx":
            1
    },

    "rawXlsxSaved":
        False,

    "providerDetails":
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
print(" V5.148 RESULT")
print("======================================")

print(
    f"Worksheet rel files: {len(worksheet_rels)}"
)

print(
    f"Hyperlinks:          {len(resolved_links)}"
)

print(
    f"ObjectForm signals:  {len(object_signals)}"
)

print(
    f"Provider keys:       {len(provider_keys)}"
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
print("🔒 KEY AUDIT ONLY")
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
