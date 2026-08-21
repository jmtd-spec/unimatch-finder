#!/usr/bin/env python3

import csv
import json
import uuid
from pathlib import Path


PROGRAMMES_JSON = Path(
    "scripts/data/v5-dry-run/v5248d/programmes.json"
)

PROVIDERS_JSON = Path(
    "scripts/data/v5-dry-run/v5248d/providers.json"
)

OUT_CSV = Path(
    "scripts/data/v5-import/"
    "v5249d-programmes.csv"
)

EXPECTED_PROGRAMMES = 97861

PROGRAMME_NAMESPACE = uuid.uuid5(
    uuid.NAMESPACE_URL,
    "unimatch-dai/catalogue/programme/v1"
)

PROVIDER_NAMESPACE = uuid.uuid5(
    uuid.NAMESPACE_URL,
    "unimatch-dai/catalogue/provider/v1"
)


def programme_uuid(projection_key):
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


def main():
    print(
        "V5.249D — PREPARE PROGRAMMES IMPORT"
    )
    print("=" * 78)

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

    provider_keys = {
        row["projectionKey"]
        for row in providers
    }

    missing_provider_refs = 0
    programme_ids = set()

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
            "source_programme_id",
            "source_identity_type",
            "source_identity",
            "primary_provider_id",
            "name",
            "degree",
            "study_level",
            "field_of_study",
            "credits",
            "study_language",
            "source_url",
            "source_metadata",
        ])

        for row in programmes:
            projection_key = row[
                "projectionKey"
            ]

            pid = programme_uuid(
                projection_key
            )

            programme_ids.add(
                pid
            )

            provider_projection_key = (
                row.get(
                    "primary_provider_projection_key"
                )
            )

            if (
                provider_projection_key
                is not None
                and provider_projection_key
                not in provider_keys
            ):
                missing_provider_refs += 1

            primary_provider_id = (
                provider_uuid(
                    provider_projection_key
                )
                if provider_projection_key
                is not None
                else ""
            )

            writer.writerow([
                pid,
                row.get(
                    "country_code"
                ),
                row.get(
                    "source_programme_id"
                ) or "",
                row.get(
                    "source_identity_type"
                ),
                json.dumps(
                    row.get(
                        "source_identity"
                    ),
                    ensure_ascii=False,
                    separators=(",", ":"),
                ),
                primary_provider_id,
                row.get("name") or "",
                row.get("degree") or "",
                row.get("study_level") or "",
                json.dumps(
                    row.get("field_of_study"),
                    ensure_ascii=False,
                    separators=(",", ":"),
                )
                if row.get(
                    "field_of_study"
                ) is not None
                else "",
                row.get("credits")
                if row.get("credits")
                is not None
                else "",
                json.dumps(
                    row.get("study_language"),
                    ensure_ascii=False,
                    separators=(",", ":"),
                )
                if row.get(
                    "study_language"
                ) is not None
                else "",
                row.get("source_url") or "",
                json.dumps(
                    {
                        "projectionKey":
                            projection_key,
                        "projectionVersion":
                            "V5.248D",
                    },
                    ensure_ascii=False,
                    separators=(",", ":"),
                ),
            ])

    checks = {
        "programmes_97861":
            len(programmes)
            == EXPECTED_PROGRAMMES,

        "programme_internal_uuids_unique":
            len(programme_ids)
            == EXPECTED_PROGRAMMES,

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
        f"CSV: {OUT_CSV}"
    )

    print()
    print("NO SUPABASE WRITE PERFORMED.")

    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
