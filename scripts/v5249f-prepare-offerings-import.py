#!/usr/bin/env python3

import csv
import json
import uuid
from pathlib import Path


OFFERINGS_JSON = Path(
    "scripts/data/v5-dry-run/v5248d/offerings.json"
)

PROGRAMMES_JSON = Path(
    "scripts/data/v5-dry-run/v5248d/programmes.json"
)

PROVIDERS_JSON = Path(
    "scripts/data/v5-dry-run/v5248d/providers.json"
)

OUT_CSV = Path(
    "scripts/data/v5-import/"
    "v5249f-offerings.csv"
)

EXPECTED_OFFERINGS = 52861

PROGRAMME_NAMESPACE = uuid.uuid5(
    uuid.NAMESPACE_URL,
    "unimatch-dai/catalogue/programme/v1"
)

PROVIDER_NAMESPACE = uuid.uuid5(
    uuid.NAMESPACE_URL,
    "unimatch-dai/catalogue/provider/v1"
)

OFFERING_NAMESPACE = uuid.uuid5(
    uuid.NAMESPACE_URL,
    "unimatch-dai/catalogue/offering/v1"
)


def programme_uuid(projection_key):
    if projection_key is None:
        return None
    return str(
        uuid.uuid5(
            PROGRAMME_NAMESPACE,
            projection_key,
        )
    )


def provider_uuid(projection_key):
    if projection_key is None:
        return None
    return str(
        uuid.uuid5(
            PROVIDER_NAMESPACE,
            projection_key,
        )
    )


def offering_uuid(country_code, source_offering_id):
    return str(
        uuid.uuid5(
            OFFERING_NAMESPACE,
            f"{country_code}:{source_offering_id}",
        )
    )


def parse_numeric(value):
    if value is None:
        return None

    if isinstance(value, (int, float)):
        return value

    if isinstance(value, str):
        text = value.strip()

        if not text:
            return None

        try:
            return float(
                text.replace(",", ".")
            )
        except ValueError:
            return None

    return None


def main():
    print(
        "V5.249F — PREPARE OFFERINGS IMPORT"
    )
    print("=" * 78)

    offerings = json.loads(
        OFFERINGS_JSON.read_text(
            encoding="utf-8"
        )
    )

    programmes = json.loads(
        PROGRAMMES_JSON.read_text(
            encoding="utf-8"
        )
    )

    providers = json.loads(
        PROVIDERS_JSON.read_text(
            encoding="utf-8"
        )
    )

    programme_keys = {
        row["projectionKey"]
        for row in programmes
    }

    provider_keys = {
        row["projectionKey"]
        for row in providers
    }

    missing_programme_refs = 0
    missing_provider_refs = 0

    offering_ids = set()

    non_numeric_credits = 0
    non_numeric_tuition = 0

    OUT_CSV.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with OUT_CSV.open(
        "w",
        newline="",
        encoding="utf-8",
    ) as f:
        writer = csv.writer(f)

        writer.writerow([
            "id",
            "country_code",
            "programme_id",
            "provider_id",
            "source_offering_id",
            "location",
            "degree",
            "study_level",
            "study_language",
            "credits_numeric",
            "credits_raw",
            "tuition_numeric",
            "tuition_raw",
            "source_url",
            "source_metadata",
        ])

        for row in offerings:
            code = row.get(
                "country_code"
            )

            source_offering_id = str(
                row.get(
                    "source_offering_id"
                )
            )

            oid = offering_uuid(
                code,
                source_offering_id,
            )

            offering_ids.add(
                oid
            )

            programme_projection_key = (
                row.get(
                    "programme_projection_key"
                )
            )

            provider_projection_key = (
                row.get(
                    "provider_projection_key"
                )
            )

            if (
                programme_projection_key
                is not None
                and programme_projection_key
                not in programme_keys
            ):
                missing_programme_refs += 1

            if (
                provider_projection_key
                is not None
                and provider_projection_key
                not in provider_keys
            ):
                missing_provider_refs += 1

            credits = row.get(
                "credits"
            )

            credits_numeric = (
                parse_numeric(
                    credits
                )
            )

            credits_raw = (
                ""
                if credits is None
                else str(credits)
            )

            if (
                credits is not None
                and credits_numeric
                is None
            ):
                non_numeric_credits += 1

            tuition = row.get(
                "tuition"
            )

            tuition_numeric = (
                parse_numeric(
                    tuition
                )
            )

            tuition_raw = (
                ""
                if tuition is None
                else str(tuition)
            )

            if (
                tuition is not None
                and tuition_numeric
                is None
            ):
                non_numeric_tuition += 1

            writer.writerow([
                oid,
                code,
                (
                    programme_uuid(
                        programme_projection_key
                    )
                    if programme_projection_key
                    is not None
                    else ""
                ),
                (
                    provider_uuid(
                        provider_projection_key
                    )
                    if provider_projection_key
                    is not None
                    else ""
                ),
                source_offering_id,
                row.get(
                    "location"
                ) or "",
                row.get(
                    "degree"
                ) or "",
                row.get(
                    "study_level"
                ) or "",
                (
                    json.dumps(
                        row.get(
                            "study_language"
                        ),
                        ensure_ascii=False,
                        separators=(",", ":"),
                    )
                    if row.get(
                        "study_language"
                    )
                    is not None
                    else ""
                ),
                (
                    credits_numeric
                    if credits_numeric
                    is not None
                    else ""
                ),
                credits_raw,
                (
                    tuition_numeric
                    if tuition_numeric
                    is not None
                    else ""
                ),
                tuition_raw,
                row.get(
                    "source_url"
                ) or "",
                json.dumps(
                    {
                        "projectionVersion":
                            "V5.248D",
                    },
                    ensure_ascii=False,
                    separators=(",", ":"),
                ),
            ])

    checks = {
        "offerings_52861":
            len(offerings)
            == EXPECTED_OFFERINGS,

        "offering_internal_uuids_unique":
            len(offering_ids)
            == EXPECTED_OFFERINGS,

        "missing_programme_refs_0":
            missing_programme_refs
            == 0,

        "missing_provider_refs_0":
            missing_provider_refs
            == 0,
    }

    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f'{"PASS" if passed else "FAIL"} | {name}'
        )

    print()
    print(
        "Non-numeric credits preserved raw:",
        non_numeric_credits,
    )

    print(
        "Non-numeric tuition preserved raw:",
        non_numeric_tuition,
    )

    print()
    print(
        f"CSV: {OUT_CSV}"
    )

    print()
    print("NO SUPABASE WRITE PERFORMED.")

    return (
        0
        if all(checks.values())
        else 1
    )


if __name__ == "__main__":
    raise SystemExit(main())
