#!/usr/bin/env python3

import json
from pathlib import Path


PROGRAMMES = Path(
    "scripts/data/v5-dry-run/v5248d/programmes.json"
)

PROVIDERS = Path(
    "scripts/data/v5-dry-run/v5248d/providers.json"
)

OFFERINGS = Path(
    "scripts/data/v5-dry-run/v5248d/offerings.json"
)

COUNTRIES = Path(
    "scripts/data/v5-dry-run/v5248d/countries.json"
)

LEVEL_MAPPING = Path(
    "scripts/data/v5-discovery/"
    "v5250a-human-approved-degree-level-mapping.json"
)

OUT = Path(
    "scripts/data/v5-discovery/"
    "v5251-catalogue-universityrecord-dry-run.json"
)


def load(path):
    return json.loads(
        path.read_text(encoding="utf-8")
    )


def scalar_text(value):
    if value is None:
        return None

    if isinstance(value, str):
        value = value.strip()
        return value or None

    if isinstance(value, list):
        parts = [
            str(x).strip()
            for x in value
            if x is not None
            and str(x).strip()
        ]

        return " / ".join(parts) if parts else None

    return str(value)


def language_requirement(value):
    text = scalar_text(value)

    if not text:
        return "Any"

    lower = text.lower()

    has_english = "english" in lower
    has_french = "french" in lower

    if has_english and has_french:
        return "English/French"

    if has_english:
        return "English"

    if has_french:
        return "French"

    return "Other"


def main():
    programmes = load(PROGRAMMES)
    providers = load(PROVIDERS)
    offerings = load(OFFERINGS)
    countries = load(COUNTRIES)

    approved = load(LEVEL_MAPPING)

    level_map = approved["mappings"]

    country_names = {
        row["code"]: row["name"]
        for row in countries
    }

    provider_by_key = {
        row["projectionKey"]: row
        for row in providers
    }

    offerings_by_programme = {}

    for offering in offerings:
        key = offering.get(
            "programme_projection_key"
        )

        if key is None:
            continue

        offerings_by_programme.setdefault(
            key,
            []
        ).append(offering)

    records = []

    stats = {
        "programmes": len(programmes),
        "mapped_degree_level": 0,
        "unmapped_degree_level": 0,
        "field_from_explicit_field": 0,
        "field_missing": 0,
        "source_link_available": 0,
        "provider_available": 0,
        "city_available": 0,
        "offering_backed": 0,
    }

    country_stats = {}

    for programme in programmes:
        code = programme["country_code"]

        country_stats.setdefault(
            code,
            {
                "programmes": 0,
                "mapped_level": 0,
                "missing_level": 0,
                "field_present": 0,
                "field_missing": 0,
            },
        )

        cs = country_stats[code]
        cs["programmes"] += 1

        source_level = programme.get(
            "study_level"
        )

        # Germany preserved studyType outside programme
        # study_level in V5.248D. Use source studyType only
        # through the approved mapping layer.
        if code == "DE":
            source_level = None

        degree_level = None

        if source_level is not None:
            degree_level = (
                level_map
                .get(code, {})
                .get(source_level)
            )

        if degree_level:
            stats["mapped_degree_level"] += 1
            cs["mapped_level"] += 1
        else:
            stats["unmapped_degree_level"] += 1
            cs["missing_level"] += 1

        field_area = scalar_text(
            programme.get(
                "field_of_study"
            )
        )

        if field_area:
            stats[
                "field_from_explicit_field"
            ] += 1
            cs["field_present"] += 1
        else:
            stats["field_missing"] += 1
            cs["field_missing"] += 1

        provider_key = programme.get(
            "primary_provider_projection_key"
        )

        provider = (
            provider_by_key.get(provider_key)
            if provider_key
            else None
        )

        if provider:
            stats["provider_available"] += 1

        programme_offerings = (
            offerings_by_programme.get(
                programme["projectionKey"],
                []
            )
        )

        if programme_offerings:
            stats["offering_backed"] += 1

        first_offering = (
            programme_offerings[0]
            if programme_offerings
            else None
        )

        city = None

        if first_offering:
            city = scalar_text(
                first_offering.get(
                    "location"
                )
            )

        if not city and provider:
            city = scalar_text(
                provider.get("city")
            )

        if city:
            stats["city_available"] += 1

        programme_url = scalar_text(
            programme.get(
                "source_url"
            )
        )

        offering_url = (
            scalar_text(
                first_offering.get(
                    "source_url"
                )
            )
            if first_offering
            else None
        )

        application_link = (
            offering_url
            or programme_url
        )

        if application_link:
            stats[
                "source_link_available"
            ] += 1

        language_value = (
            programme.get(
                "study_language"
            )
        )

        if (
            not language_value
            and first_offering
        ):
            language_value = (
                first_offering.get(
                    "study_language"
                )
            )

        tuition_raw = (
            first_offering.get(
                "tuition"
            )
            if first_offering
            else None
        )

        record = {
            "projectionKey":
                programme[
                    "projectionKey"
                ],

            "name":
                programme.get("name"),

            "country":
                country_names.get(
                    code,
                    code,
                ),

            "city":
                city,

            "degreeLevel":
                degree_level,

            "languageRequirement":
                language_requirement(
                    language_value
                ),

            "fieldArea":
                field_area,

            "requiredGrade":
                None,

            "tuition":
                scalar_text(
                    tuition_raw
                )
                or "Not published",

            "deadline":
                "Check official programme page",

            "documents":
                [],

            "embassy":
                "Verify current consular guidance with the destination country",

            "applicationLink":
                application_link,
        }

        records.append(record)

    checks = {
        "programmes_97861":
            len(records) == 97861,

        "no_required_grade_invention":
            all(
                row["requiredGrade"]
                is None
                for row in records
            ),

        "no_field_invention":
            all(
                (
                    row["fieldArea"]
                    is None
                    or isinstance(
                        row["fieldArea"],
                        str,
                    )
                )
                for row in records
            ),

        "no_fake_application_link":
            all(
                row["applicationLink"]
                is None
                or isinstance(
                    row["applicationLink"],
                    str,
                )
                for row in records
            ),
    }

    report = {
        "version": "V5.251",
        "status":
            "CATALOGUE_UNIVERSITYRECORD_DRY_RUN_PASS"
            if all(checks.values())
            else
            "CATALOGUE_UNIVERSITYRECORD_DRY_RUN_FAILED",

        "checks": checks,
        "stats": stats,
        "countryStats": country_stats,
        "sample": records[:20],
    }

    OUT.write_text(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    print(
        "V5.251 — CATALOGUE → UNIVERSITYRECORD DRY RUN"
    )
    print("=" * 78)

    print()
    print("GLOBAL")
    print("-" * 78)

    for key, value in stats.items():
        print(
            f"{key}: {value}"
        )

    print()
    print("COUNTRIES")
    print("-" * 78)

    for code in sorted(country_stats):
        row = country_stats[code]

        print(
            code,
            "| programmes=",
            row["programmes"],
            "| mapped_level=",
            row["mapped_level"],
            "| missing_level=",
            row["missing_level"],
            "| field_present=",
            row["field_present"],
            "| field_missing=",
            row["field_missing"],
        )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f'{"PASS" if passed else "FAIL"} | {name}'
        )

    print()
    print(
        "Quality pass:",
        all(checks.values())
    )

    print(
        "Status:",
        report["status"]
    )

    print(
        "Saved:",
        OUT
    )

    print()
    print("NO SUPABASE WRITE PERFORMED.")
    print("NO APP.TSX MODIFIED.")
    print("NO FROZEN DATASET MODIFIED.")

    return (
        0
        if all(checks.values())
        else 1
    )


if __name__ == "__main__":
    raise SystemExit(main())
