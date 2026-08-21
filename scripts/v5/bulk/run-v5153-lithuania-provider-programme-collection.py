from urllib.request import Request, urlopen
from urllib.parse import (
    urljoin,
    urlparse,
    parse_qs,
)
from io import BytesIO
from pathlib import Path
import zipfile
import xml.etree.ElementTree as ET
import html as html_lib
import json
import re
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone

APPROVAL = Path(
    "scripts/data/v5-compliance/"
    "v5152-lithuania-approved-source.json"
)

KEYS = Path(
    "scripts/data/v5-discovery/"
    "v5151-lithuania-higher-ed-provider-key-resolution.json"
)

OUTPUT = Path(
    "scripts/data/v5-raw/lithuania/"
    "aikos-provider-programme-mappings.json"
)

META = Path(
    "scripts/data/v5-raw/lithuania/"
    "aikos-provider-programme-mappings.meta.json"
)

BASE = "https://www.aikos.smm.lt"

NS = {
    "m": (
        "http://schemas.openxmlformats.org/"
        "spreadsheetml/2006/main"
    ),
    "r": (
        "http://schemas.openxmlformats.org/"
        "officeDocument/2006/relationships"
    ),
}

USER_AGENT = "UniMatch-V5.153/1.0"

print("")
print("======================================")
print(" V5.153 LITHUANIA PROVIDER PROGRAMMES")
print("======================================")

#
# Approval gate.
#
approval = json.loads(
    APPROVAL.read_text(
        encoding="utf-8"
    )
)

if (
    approval.get("status") != "APPROVED"
    or approval.get("countryCode") != "LT"
):
    raise SystemExit(
        "❌ Lithuania V5.152 approval missing"
    )

scope = (
    approval.get(
        "approvedCollectionScope",
        {}
    )
)

max_providers = int(
    scope.get(
        "providers",
        0
    )
)

max_details = int(
    scope.get(
        "providerDetailRequestsMax",
        0
    )
)

max_exports = int(
    scope.get(
        "providerProgrammeExportsMax",
        0
    )
)

if (
    max_providers != 52
    or max_details != 52
    or max_exports != 52
):
    raise SystemExit(
        "❌ Approved collection scope is not exactly 52 providers"
    )

print("")
print("=== APPROVAL ===")
print("V5.152: APPROVED")
print(
    f"Providers max:       {max_providers}"
)
print(
    f"Provider detail max: {max_details}"
)
print(
    f"Programme XLSX max:  {max_exports}"
)

#
# Provider keys resolved in V5.151.
#
state = json.loads(
    KEYS.read_text(
        encoding="utf-8"
    )
)

providers = (
    state.get(
        "resolved",
        []
    )
)

if (
    state.get("complete") is not True
    or state.get("identitiesUnique")
    is not True
    or len(providers) != 52
):
    raise SystemExit(
        "❌ V5.151 provider resolution is not complete"
    )

provider_keys = [
    str(
        x.get(
            "aikosKey",
            ""
        )
    ).strip()
    for x in providers
]

if (
    len(set(provider_keys)) != 52
    or any(
        not x
        for x in provider_keys
    )
):
    raise SystemExit(
        "❌ Provider keys are missing or duplicated"
    )

print("")
print("=== INPUT ===")
print(
    f"Resolved providers: {len(providers)}"
)
print(
    f"Unique keys:        {len(set(provider_keys))}"
)

def clean(value):
    return re.sub(
        r"\s+",
        " ",
        str(value or "")
    ).strip()

def decode(value):
    return html_lib.unescape(
        str(value or "")
    )

def http_get(
    url,
    accept,
    referer=None,
):
    headers = {
        "User-Agent":
            USER_AGENT,
        "Accept":
            accept,
    }

    if referer:
        headers[
            "Referer"
        ] = referer

    req = Request(
        url,
        headers=headers,
    )

    with urlopen(
        req,
        timeout=60,
    ) as res:
        body = res.read()

        return {
            "status":
                res.status,
            "finalUrl":
                res.geturl(),
            "contentType":
                res.headers.get(
                    "Content-Type",
                    ""
                ),
            "disposition":
                res.headers.get(
                    "Content-Disposition",
                    ""
                ),
            "body":
                body,
        }

def col_number(ref):
    m = re.match(
        r"([A-Z]+)",
        ref or "",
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

def parse_xlsx(data):
    if not data.startswith(b"PK"):
        raise ValueError(
            "Response is not XLSX/ZIP"
        )

    with zipfile.ZipFile(
        BytesIO(data)
    ) as z:
        members = z.namelist()

        shared = []

        if (
            "xl/sharedStrings.xml"
            in members
        ):
            root = ET.fromstring(
                z.read(
                    "xl/sharedStrings.xml"
                )
            )

            for si in root.findall(
                "m:si",
                NS,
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

        workbook = ET.fromstring(
            z.read(
                "xl/workbook.xml"
            )
        )

        rels_root = ET.fromstring(
            z.read(
                "xl/_rels/"
                "workbook.xml.rels"
            )
        )

        rel_map = {
            rel.attrib.get("Id"):
                rel.attrib.get("Target")
            for rel in rels_root
        }

        sheets = []

        for sheet in workbook.findall(
            "m:sheets/m:sheet",
            NS,
        ):
            sheet_name = (
                sheet.attrib.get(
                    "name",
                    ""
                )
            )

            rid = (
                sheet.attrib.get(
                    "{%s}id"
                    % NS["r"]
                )
            )

            target = rel_map.get(
                rid
            )

            if not target:
                continue

            if target.startswith("/"):
                sheet_path = (
                    target.lstrip("/")
                )
            elif target.startswith(
                "xl/"
            ):
                sheet_path = target
            else:
                sheet_path = (
                    "xl/" + target
                )

            root = ET.fromstring(
                z.read(
                    sheet_path
                )
            )

            rows = []
            max_col = 0
            parsed_rows = []

            for row in root.findall(
                ".//m:sheetData/m:row",
                NS,
            ):
                values = {}

                for cell in row.findall(
                    "m:c",
                    NS,
                ):
                    ref = (
                        cell.attrib.get(
                            "r"
                        )
                    )

                    col = col_number(
                        ref
                    )

                    if not col:
                        continue

                    max_col = max(
                        max_col,
                        col,
                    )

                    typ = (
                        cell.attrib.get(
                            "t"
                        )
                    )

                    value = ""

                    if typ == "inlineStr":
                        value = "".join(
                            n.text or ""
                            for n in cell.iter()
                            if n.tag.endswith(
                                "}t"
                            )
                        )
                    else:
                        node = cell.find(
                            "m:v",
                            NS,
                        )

                        if node is not None:
                            raw = (
                                node.text
                                or ""
                            )

                            if typ == "s":
                                try:
                                    value = (
                                        shared[
                                            int(raw)
                                        ]
                                    )
                                except Exception:
                                    value = raw
                            else:
                                value = raw

                    values[col] = clean(
                        value
                    )

                parsed_rows.append(
                    values
                )

            for values in parsed_rows:
                rows.append(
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
                )

            sheets.append({
                "name":
                    sheet_name,
                "rows":
                    rows,
            })

        return sheets

def extract_subsearch(
    detail_html,
    provider_key,
    base_url,
):
    #
    # Extract every URL signal containing
    # ObjectFormSubsearchResult.aspx.
    #
    signals = []

    pattern = re.compile(
        r"""(?:
            href\s*=\s*["']([^"']*ObjectFormSubsearchResult\.aspx[^"']*)["']
            |
            (https?://[^\s"'<>]*ObjectFormSubsearchResult\.aspx[^\s"'<>]*)
            |
            ([^\s"'<>]*ObjectFormSubsearchResult\.aspx[^\s"'<>]*)
        )""",
        re.I | re.X,
    )

    for m in pattern.finditer(
        detail_html
    ):
        raw = next(
            (
                x
                for x in m.groups()
                if x
            ),
            None,
        )

        if not raw:
            continue

        raw = decode(raw)

        try:
            url = urljoin(
                base_url,
                raw,
            )

            parsed = urlparse(
                url
            )

            qs = parse_qs(
                parsed.query
            )

            signals.append({
                "url":
                    url,
                "o":
                    (
                        qs.get(
                            "o",
                            [None],
                        )[0]
                    ),
                "f":
                    (
                        qs.get(
                            "f",
                            [None],
                        )[0]
                    ),
                "key":
                    (
                        qs.get(
                            "key",
                            [None],
                        )[0]
                    ),
                "searchCode":
                    (
                        qs.get(
                            "searchCode",
                            qs.get(
                                "searchcode",
                                [None],
                            ),
                        )[0]
                    ),
                "ro":
                    (
                        qs.get(
                            "ro",
                            [None],
                        )[0]
                    ),
                "ctx_of":
                    (
                        qs.get(
                            "ctx_of",
                            [None],
                        )[0]
                    ),
                "pt":
                    (
                        qs.get(
                            "pt",
                            [None],
                        )[0]
                    ),
            })
        except Exception:
            pass

    #
    # De-duplicate exact URLs.
    #
    unique = {}

    for item in signals:
        unique[
            item["url"]
        ] = item

    signals = list(
        unique.values()
    )

    exact = [
        x
        for x in signals
        if (
            str(
                x.get("o")
                or ""
            ).upper()
            == "INST"
            and str(
                x.get("key")
                or ""
            )
            == provider_key
            and str(
                x.get(
                    "searchCode"
                )
                or ""
            ).lower()
            == "instproglisten"
        )
    ]

    return signals, exact

#
# Collection counters.
#
detail_requests = 0
export_requests = 0

provider_results = []
failures = []

global_row_count = 0
global_code_occurrences = []
code_to_providers = defaultdict(set)

print("")
print("=== COLLECTION ===")

for index, provider in enumerate(
    providers,
    start=1,
):
    title = clean(
        provider.get(
            "title"
        )
    )

    key = str(
        provider.get(
            "aikosKey"
        )
    ).strip()

    legal_code = clean(
        provider.get(
            "legalEntityCode"
        )
    )

    address = clean(
        provider.get(
            "address"
        )
    )

    print("")
    print("--------------------------------------")
    print(
        f"[{index}/52] {title}"
    )
    print(
        f"AIKOS key: {key}"
    )

    if (
        detail_requests
        >= max_details
    ):
        raise RuntimeError(
            "Approved provider-detail "
            "request limit exceeded"
        )

    detail_url = (
        f"{BASE}/en/Study/_layouts/15/"
        "Asw.Aikos.RegisterSearch/"
        "ObjectFormResult.aspx"
        f"?o=INST&f=InstEn&key={key}&pt=of"
    )

    try:
        detail = http_get(
            detail_url,
            (
                "text/html,"
                "application/xhtml+xml"
            ),
        )

        detail_requests += 1

        print(
            f"Detail HTTP: {detail['status']}"
        )

        if (
            detail["status"] != 200
        ):
            raise RuntimeError(
                "Provider detail "
                f"HTTP {detail['status']}"
            )

        detail_html = (
            detail["body"]
            .decode(
                "utf-8",
                errors="replace",
            )
        )

        signals, exact = (
            extract_subsearch(
                detail_html,
                key,
                detail[
                    "finalUrl"
                ],
            )
        )

        print(
            f"Subsearch candidates: "
            f"{len(signals)}"
        )

        print(
            f"Exact InstProgListEn: "
            f"{len(exact)}"
        )

        if len(exact) != 1:
            raise RuntimeError(
                "Expected exactly one "
                "InstProgListEn subsearch, "
                f"found {len(exact)}"
            )

        subsearch_url = (
            exact[0]["url"]
        )

        export_url = (
            subsearch_url
            + (
                "&"
                if "?"
                in subsearch_url
                else "?"
            )
            + "export=xlsx"
        )

        if (
            export_requests
            >= max_exports
        ):
            raise RuntimeError(
                "Approved XLSX export "
                "request limit exceeded"
            )

        export = http_get(
            export_url,
            (
                "application/vnd."
                "openxmlformats-"
                "officedocument."
                "spreadsheetml.sheet,"
                "application/octet-stream,"
                "*/*;q=0.5"
            ),
            referer=detail[
                "finalUrl"
            ],
        )

        export_requests += 1

        print(
            f"XLSX HTTP:   {export['status']}"
        )
        print(
            f"XLSX bytes:  "
            f"{len(export['body'])}"
        )

        if (
            export["status"] != 200
            or not export[
                "body"
            ].startswith(b"PK")
        ):
            raise RuntimeError(
                "Provider programme "
                "export is not XLSX"
            )

        sheets = parse_xlsx(
            export["body"]
        )

        physical_rows = []
        programme_rows = []

        for sheet in sheets:
            rows = (
                sheet["rows"]
            )

            for row_number, values in enumerate(
                rows,
                start=1,
            ):
                physical_rows.append({
                    "sheet":
                        sheet["name"],
                    "row":
                        row_number,
                    "values":
                        values,
                })

                joined = " | ".join(
                    values
                )

                codes = re.findall(
                    r"\b[0-9]{4}"
                    r"[A-Z]{2}"
                    r"[0-9]{3}\b",
                    joined,
                )

                if not codes:
                    continue

                #
                # The first two columns are
                # code + programme name in
                # the verified KTU export.
                # Preserve entire row anyway.
                #
                programme_rows.append({
                    "sheet":
                        sheet["name"],
                    "row":
                        row_number,
                    "nationalCodes":
                        list(
                            dict.fromkeys(
                                codes
                            )
                        ),
                    "values":
                        values,
                })

        codes = [
            code
            for row in programme_rows
            for code
            in row[
                "nationalCodes"
            ]
        ]

        unique_codes = sorted(
            set(codes)
        )

        row_identity = Counter(
            (
                tuple(
                    row[
                        "nationalCodes"
                    ]
                ),
                tuple(
                    row[
                        "values"
                    ]
                ),
            )
            for row
            in programme_rows
        )

        duplicate_rows = sum(
            count - 1
            for count
            in row_identity.values()
            if count > 1
        )

        for code in codes:
            global_code_occurrences.append(
                code
            )
            code_to_providers[
                code
            ].add(
                key
            )

        global_row_count += (
            len(programme_rows)
        )

        provider_results.append({
            "provider": {
                "title":
                    title,
                "aikosKey":
                    key,
                "legalEntityCode":
                    legal_code,
                "address":
                    address,
                "providerUrl":
                    detail[
                        "finalUrl"
                    ],
            },

            "programmeSubsearch": {
                "url":
                    subsearch_url,
                "searchCode":
                    exact[0].get(
                        "searchCode"
                    ),
                "ro":
                    exact[0].get(
                        "ro"
                    ),
                "ctx_of":
                    exact[0].get(
                        "ctx_of"
                    ),
            },

            "export": {
                "url":
                    export_url,
                "http":
                    export[
                        "status"
                    ],
                "contentType":
                    export[
                        "contentType"
                    ],
                "bytes":
                    len(
                        export[
                            "body"
                        ]
                    ),
                "rawXlsxSaved":
                    False,
            },

            "physicalRowsIncludingHeaders":
                len(
                    physical_rows
                ),

            "programmeRows":
                len(
                    programme_rows
                ),

            "uniqueProgrammeCodes":
                len(
                    unique_codes
                ),

            "duplicateProgrammeRows":
                duplicate_rows,

            "programmeCodes":
                unique_codes,

            #
            # Preserve every source row,
            # including duplicates.
            #
            "rows":
                programme_rows,
        })

        print(
            f"Programme rows: "
            f"{len(programme_rows)}"
        )
        print(
            f"Unique codes:   "
            f"{len(unique_codes)}"
        )
        print(
            f"Duplicate rows: "
            f"{duplicate_rows}"
        )

    except Exception as exc:
        failures.append({
            "provider": {
                "title":
                    title,
                "aikosKey":
                    key,
                "legalEntityCode":
                    legal_code,
                "address":
                    address,
            },
            "error":
                str(exc),
        })

        print(
            f"❌ {exc}"
        )

    #
    # Gentle sequential pacing.
    #
    if index < len(providers):
        time.sleep(0.20)

#
# Global audit.
#
global_unique_codes = sorted(
    set(
        global_code_occurrences
    )
)

multi_provider_codes = {
    code:
        sorted(keys)
    for code, keys
    in code_to_providers.items()
    if len(keys) > 1
}

provider_row_counts = Counter(
    row[
        "programmeRows"
    ]
    for row
    in provider_results
)

complete = (
    len(provider_results) == 52
    and len(failures) == 0
    and detail_requests == 52
    and export_requests == 52
)

print("")
print("======================================")
print(" V5.153 COLLECTION SUMMARY")
print("======================================")

print(
    f"Providers expected:      52"
)
print(
    f"Providers collected:     "
    f"{len(provider_results)}"
)
print(
    f"Failures:                "
    f"{len(failures)}"
)
print(
    f"Provider detail requests:"
    f" {detail_requests}"
)
print(
    f"Provider XLSX exports:   "
    f"{export_requests}"
)
print(
    f"Programme source rows:   "
    f"{global_row_count}"
)
print(
    f"Code occurrences:        "
    f"{len(global_code_occurrences)}"
)
print(
    f"Unique programme codes:  "
    f"{len(global_unique_codes)}"
)
print(
    f"Codes at >1 provider:    "
    f"{len(multi_provider_codes)}"
)
print(
    f"Complete:                "
    f"{complete}"
)

if failures:
    print("")
    print("=== FAILURES ===")

    for failure in failures:
        print("")
        print(
            json.dumps(
                failure,
                ensure_ascii=False,
                indent=2,
            )
        )

print("")
print("=== PROVIDER ROW COUNTS ===")

for count, providers_with_count in sorted(
    provider_row_counts.items()
):
    print(
        f"{providers_with_count:3} providers"
        f" | {count} programme rows"
    )

print("")
print("=== MULTI-PROVIDER CODE SAMPLE ===")

for code in sorted(
    multi_provider_codes
)[:100]:
    print(
        f"{code} | "
        f"{len(multi_provider_codes[code])} providers"
    )

#
# Raw collection.
#
collection = {
    "version":
        "V5.153",

    "generated_at":
        datetime.now(
            timezone.utc
        ).isoformat(),

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "source":
        "AIKOS Education Providers / InstProgListEn",

    "approval":
        "V5.152",

    "providersExpected":
        52,

    "providersCollected":
        len(
            provider_results
        ),

    "providerDetailRequests":
        detail_requests,

    "providerProgrammeExports":
        export_requests,

    "programmeSourceRows":
        global_row_count,

    "programmeCodeOccurrences":
        len(
            global_code_occurrences
        ),

    "uniqueProgrammeCodes":
        len(
            global_unique_codes
        ),

    "multiProviderCodeCount":
        len(
            multi_provider_codes
        ),

    "multiProviderCodes":
        multi_provider_codes,

    "providers":
        provider_results,

    "failures":
        failures,

    "complete":
        complete,

    "normalization":
        False,

    "automaticApproval":
        False,

    "rawXlsxFilesSaved":
        False,

    "status":
        (
            "LITHUANIA_PROVIDER_PROGRAMME_COLLECTION_COMPLETE"
            if complete
            else
            "LITHUANIA_PROVIDER_PROGRAMME_COLLECTION_INCOMPLETE"
        ),
}

meta = {
    "version":
        "V5.153",

    "generated_at":
        collection[
            "generated_at"
        ],

    "countryCode":
        "LT",

    "providers":
        len(
            provider_results
        ),

    "programmeSourceRows":
        global_row_count,

    "uniqueProgrammeCodes":
        len(
            global_unique_codes
        ),

    "multiProviderCodeCount":
        len(
            multi_provider_codes
        ),

    "failures":
        len(
            failures
        ),

    "complete":
        complete,

    "requests": {
        "providerDetail":
            detail_requests,
        "providerProgrammeXlsx":
            export_requests,
        "programmeDetail":
            0,
        "pagination":
            0,
    },

    "status":
        collection[
            "status"
        ],
}

OUTPUT.parent.mkdir(
    parents=True,
    exist_ok=True
)

OUTPUT.write_text(
    json.dumps(
        collection,
        ensure_ascii=False,
        indent=2,
    ) + "\n",
    encoding="utf-8",
)

META.write_text(
    json.dumps(
        meta,
        ensure_ascii=False,
        indent=2,
    ) + "\n",
    encoding="utf-8",
)

print("")
print("======================================")
print(" V5.153 RESULT")
print("======================================")

print(
    f"Providers:          "
    f"{len(provider_results)}/52"
)
print(
    f"Failures:           "
    f"{len(failures)}"
)
print(
    f"Programme rows:     "
    f"{global_row_count}"
)
print(
    f"Unique codes:       "
    f"{len(global_unique_codes)}"
)
print(
    f"Multi-provider codes:"
    f" {len(multi_provider_codes)}"
)
print(
    f"Complete:           "
    f"{complete}"
)
print(
    f"Status:             "
    f"{collection['status']}"
)

print("")
print(
    f"Created: {OUTPUT}"
)
print(
    f"Created: {META}"
)

print("")
print("🔒 APPROVED V5.152 SCOPE ONLY")
print("🔒 52 PROVIDERS MAX")
print("🔒 52 PROVIDER DETAIL GETS MAX")
print("🔒 52 InstProgListEn XLSX GETS MAX")
print("🔒 RAW SOURCE ROWS PRESERVED")
print("🔒 XLSX FILES PARSED IN MEMORY")
print("🔒 RAW XLSX FILES NOT SAVED")
print("🔒 NO PAGINATION")
print("🔒 NO PROGRAMME DETAIL REQUESTS")
print("🔒 NO NORMALIZATION")
print("🔒 NO AUTOMATIC APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
