from pathlib import Path
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone

PROGRAMMES = Path(
    "scripts/data/v5-compliance/"
    "v5144-lithuania-xlsx-viability-audit.json"
)

MAPPINGS = Path(
    "scripts/data/v5-raw/lithuania/"
    "aikos-provider-programme-mappings.json"
)

OUTPUT = Path(
    "scripts/data/v5-compliance/"
    "v5154-lithuania-global-reconciliation.json"
)

print("")
print("======================================")
print(" V5.154 LITHUANIA GLOBAL RECONCILIATION")
print("======================================")

programme_audit = json.loads(
    PROGRAMMES.read_text(
        encoding="utf-8"
    )
)

mapping_state = json.loads(
    MAPPINGS.read_text(
        encoding="utf-8"
    )
)

#
# V5.144 contains structural summary but not full XLSX rows.
# Therefore reconstruct programme identities from V5.153 mappings
# only where possible and use V5.144 counts for reconciliation.
#
expected_programme_rows = (
    programme_audit.get("rows", 0)
)

expected_unique_codes = (
    programme_audit.get(
        "identity",
        {}
    ).get(
        "uniqueNationalCodes",
        0
    )
)

expected_repeated_groups = (
    programme_audit.get(
        "identity",
        {}
    ).get(
        "repeatedCodeGroups",
        0
    )
)

expected_duplicate_occurrences = (
    programme_audit.get(
        "identity",
        {}
    ).get(
        "duplicateCodeOccurrences",
        0
    )
)

print("")
print("=== PROGRAMME REGISTRY BASELINE ===")

print(
    f"Programme rows:              {expected_programme_rows}"
)

print(
    f"Unique national codes:       {expected_unique_codes}"
)

print(
    f"Repeated code groups:        {expected_repeated_groups}"
)

print(
    f"Duplicate code occurrences:  {expected_duplicate_occurrences}"
)

providers = (
    mapping_state.get(
        "providers",
        []
    )
)

if (
    mapping_state.get("complete")
    is not True
):
    raise SystemExit(
        "❌ V5.153 mapping collection incomplete"
    )

print("")
print("=== PROVIDER MAPPING INPUT ===")

print(
    f"Providers:                  {len(providers)}"
)

print(
    f"Programme source rows:      {mapping_state.get('programmeSourceRows', 0)}"
)

print(
    f"Unique mapped codes:        {mapping_state.get('uniqueProgrammeCodes', 0)}"
)

print(
    f"Multi-provider code count:  {mapping_state.get('multiProviderCodeCount', 0)}"
)

#
# Build provider mapping by national code.
#
code_to_provider_rows = defaultdict(list)
all_mapping_rows = []

for provider_block in providers:
    provider = (
        provider_block.get(
            "provider",
            {}
        )
    )

    provider_title = (
        provider.get(
            "title",
            ""
        )
    )

    provider_key = str(
        provider.get(
            "aikosKey",
            ""
        )
    )

    legal_code = (
        provider.get(
            "legalEntityCode",
            ""
        )
    )

    address = (
        provider.get(
            "address",
            ""
        )
    )

    for row in provider_block.get(
        "rows",
        []
    ):
        codes = (
            row.get(
                "nationalCodes",
                []
            )
        )

        values = (
            row.get(
                "values",
                []
            )
        )

        programme_name = (
            values[1]
            if len(values) > 1
            else ""
        )

        for code in codes:
            record = {
                "nationalCode":
                    code,

                "programmeName":
                    programme_name,

                "providerTitle":
                    provider_title,

                "providerKey":
                    provider_key,

                "legalEntityCode":
                    legal_code,

                "address":
                    address,

                "sourceValues":
                    values,

                "sourceSheet":
                    row.get(
                        "sheet"
                    ),

                "sourceRow":
                    row.get(
                        "row"
                    ),
            }

            code_to_provider_rows[
                code
            ].append(
                record
            )

            all_mapping_rows.append(
                record
            )

#
# Unique provider identities per code.
#
code_to_unique_providers = {}

for code, rows in (
    code_to_provider_rows.items()
):
    seen = {}

    for row in rows:
        identity = (
            row[
                "providerKey"
            ]
        )

        seen[
            identity
        ] = {
            "providerKey":
                row[
                    "providerKey"
                ],

            "providerTitle":
                row[
                    "providerTitle"
                ],

            "legalEntityCode":
                row[
                    "legalEntityCode"
                ],

            "address":
                row[
                    "address"
                ],
        }

    code_to_unique_providers[
        code
    ] = list(
        seen.values()
    )

mapped_codes = set(
    code_to_unique_providers
)

#
# Coverage against the registry baseline.
#
mapped_unique_count = (
    len(mapped_codes)
)

missing_unique_count = (
    expected_unique_codes -
    mapped_unique_count
)

coverage_pct = (
    (
        mapped_unique_count
        / expected_unique_codes
        * 100
    )
    if expected_unique_codes
    else 0.0
)

print("")
print("=== CODE COVERAGE ===")

print(
    f"Registry unique codes:      {expected_unique_codes}"
)

print(
    f"Mapped unique codes:        {mapped_unique_count}"
)

print(
    f"Missing unique codes:       {missing_unique_count}"
)

print(
    f"Coverage:                   {coverage_pct:.2f}%"
)

#
# Provider cardinality.
#
cardinality = Counter(
    len(
        providers_for_code
    )
    for providers_for_code
    in code_to_unique_providers.values()
)

print("")
print("=== PROVIDER CARDINALITY ===")

for count, codes in sorted(
    cardinality.items()
):
    print(
        f"{codes:5} codes | {count} provider(s)"
    )

single_provider_codes = [
    code
    for code, rows
    in code_to_unique_providers.items()
    if len(rows) == 1
]

multi_provider_codes = [
    code
    for code, rows
    in code_to_unique_providers.items()
    if len(rows) > 1
]

print("")
print("=== INSTITUTIONAL ENRICHMENT ===")

print(
    f"Single-provider codes:      {len(single_provider_codes)}"
)

print(
    f"Multi-provider codes:       {len(multi_provider_codes)}"
)

#
# Source row duplication inside provider exports.
#
raw_identity = Counter(
    (
        row["nationalCode"],
        row["programmeName"],
        row["providerKey"],
        tuple(row["sourceValues"]),
    )
    for row in all_mapping_rows
)

duplicate_mapping_groups = {
    identity: count
    for identity, count
    in raw_identity.items()
    if count > 1
}

duplicate_mapping_occurrences = sum(
    count - 1
    for count
    in duplicate_mapping_groups.values()
)

print("")
print("=== PROVIDER EXPORT DUPLICATES ===")

print(
    f"Exact duplicate mapping groups:      {len(duplicate_mapping_groups)}"
)

print(
    f"Duplicate mapping occurrences:       {duplicate_mapping_occurrences}"
)

#
# Offering identities after removing exact source-row duplication.
#
offering_identities = {}

for row in all_mapping_rows:
    identity = (
        row["nationalCode"],
        row["providerKey"],
    )

    if identity not in offering_identities:
        offering_identities[
            identity
        ] = {
            "nationalCode":
                row[
                    "nationalCode"
                ],

            "programmeName":
                row[
                    "programmeName"
                ],

            "providerKey":
                row[
                    "providerKey"
                ],

            "providerTitle":
                row[
                    "providerTitle"
                ],

            "legalEntityCode":
                row[
                    "legalEntityCode"
                ],

            "address":
                row[
                    "address"
                ],
        }

offerings = list(
    offering_identities.values()
)

print("")
print("=== OFFERING IDENTITY ===")

print(
    f"Unique code×provider offerings:      {len(offerings)}"
)

print(
    f"Raw mapping rows:                    {len(all_mapping_rows)}"
)

#
# Name consistency for repeated appearances of same code.
#
name_by_code = defaultdict(set)

for row in all_mapping_rows:
    name = (
        row[
            "programmeName"
        ].strip()
    )

    if name:
        name_by_code[
            row[
                "nationalCode"
            ]
        ].add(
            name
        )

name_conflicts = {
    code:
        sorted(names)
    for code, names
    in name_by_code.items()
    if len(names) > 1
}

print("")
print("=== NAME CONSISTENCY ===")

print(
    f"Codes with >1 provider-export name: {len(name_conflicts)}"
)

for code, names in list(
    sorted(
        name_conflicts.items()
    )
)[:50]:
    print("")
    print(
        f"{code} | {len(names)} names"
    )

    for name in names:
        print(
            f"  - {name}"
        )

#
# Multi-provider sample.
#
print("")
print("=== MULTI-PROVIDER SAMPLE ===")

for code in sorted(
    multi_provider_codes
)[:50]:
    providers_for_code = (
        code_to_unique_providers[
            code
        ]
    )

    print("")
    print(
        f"{code} | {len(providers_for_code)} providers"
    )

    for provider in (
        providers_for_code
    ):
        print(
            f"  - {provider['providerTitle']} "
            f"[{provider['providerKey']}]"
        )

#
# Global interpretation.
#
#
# We do NOT require 100% provider coverage yet.
# V5.154 is only reconciliation.
#
mapping_structure_valid = (
    len(providers) == 52
    and mapped_unique_count > 0
    and len(offerings) > 0
)

coverage_high = (
    expected_unique_codes > 0
    and coverage_pct >= 95.0
)

if (
    mapping_structure_valid
    and missing_unique_count == 0
):
    status = (
        "LITHUANIA_PROVIDER_RECONCILIATION_COMPLETE"
    )
elif (
    mapping_structure_valid
    and coverage_high
):
    status = (
        "LITHUANIA_PROVIDER_RECONCILIATION_HIGH_COVERAGE"
    )
else:
    status = (
        "LITHUANIA_PROVIDER_RECONCILIATION_NEEDS_REVIEW"
    )

report = {
    "version":
        "V5.154",

    "generated_at":
        datetime.now(
            timezone.utc
        ).isoformat(),

    "countryCode":
        "LT",

    "country":
        "Lithuania",

    "programmeRegistry": {
        "rows":
            expected_programme_rows,

        "uniqueNationalCodes":
            expected_unique_codes,

        "repeatedCodeGroups":
            expected_repeated_groups,

        "duplicateCodeOccurrences":
            expected_duplicate_occurrences,
    },

    "providerMappings": {
        "providers":
            len(providers),

        "rawRows":
            len(
                all_mapping_rows
            ),

        "uniqueMappedCodes":
            mapped_unique_count,

        "uniqueOfferings":
            len(
                offerings
            ),

        "exactDuplicateGroups":
            len(
                duplicate_mapping_groups
            ),

        "duplicateOccurrences":
            duplicate_mapping_occurrences,
    },

    "coverage": {
        "mappedUniqueCodes":
            mapped_unique_count,

        "missingUniqueCodes":
            missing_unique_count,

        "percent":
            coverage_pct,
    },

    "providerCardinality":
        dict(
            sorted(
                cardinality.items()
            )
        ),

    "singleProviderCodes":
        len(
            single_provider_codes
        ),

    "multiProviderCodes":
        len(
            multi_provider_codes
        ),

    "nameConflictCount":
        len(
            name_conflicts
        ),

    "nameConflicts":
        name_conflicts,

    "multiProviderSample": {
        code:
            code_to_unique_providers[
                code
            ]
        for code in sorted(
            multi_provider_codes
        )[:100]
    },

    "mappingStructureValid":
        mapping_structure_valid,

    "coverageHigh":
        coverage_high,

    "networkRequests":
        0,

    "normalization":
        False,

    "automaticApproval":
        False,

    "status":
        status,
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
print(" V5.154 RESULT")
print("======================================")

print(
    f"Registry unique codes:  {expected_unique_codes}"
)

print(
    f"Mapped unique codes:    {mapped_unique_count}"
)

print(
    f"Missing unique codes:   {missing_unique_count}"
)

print(
    f"Coverage:               {coverage_pct:.2f}%"
)

print(
    f"Unique offerings:       {len(offerings)}"
)

print(
    f"Multi-provider codes:   {len(multi_provider_codes)}"
)

print(
    f"Name conflicts:         {len(name_conflicts)}"
)

print(
    f"Mapping valid:          {mapping_structure_valid}"
)

print(
    f"Status:                 {status}"
)

print("")
print(
    f"Created: {OUTPUT}"
)

print("")
print("🔒 OFFLINE ONLY")
print("🔒 ZERO NETWORK REQUESTS")
print("🔒 V5.153 RAW PRESERVED")
print("🔒 RECONCILIATION ONLY")
print("🔒 NO DEDUPLICATION WRITES")
print("🔒 NO NORMALIZATION")
print("🔒 NO APPROVAL")
print("🔒 PL/IT/NL/PT/BG/HR/CZ/RO/HU FROZEN")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
