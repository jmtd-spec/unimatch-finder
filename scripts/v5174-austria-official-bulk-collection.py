#!/usr/bin/env python3

import hashlib
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

# ============================================================
# V5.174 — AUSTRIA OFFICIAL BULK COLLECTION
#
# HUMAN GATE:
# AUSTRIA SOURCE APPROVED FOR COLLECTION
#
# APPROVED SOURCE:
# data.gv.at dataset:
# ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1
#
# Approved distribution:
# "Studiengänge (mit allen Details)"
#
# https://extapp.noc-science.at/apex/shibb/api/v1/studien
#
# HARD GATES:
# - EXACTLY ONE bulk HTTP GET max
# - ZERO pagination
# - ZERO follow-up HTTP requests
# - ZERO provider invention
# - ZERO study-level inference
# - ZERO study-language inference
# - ZERO semantic normalization
# - preserve explicit source values
# - preserve potential multi-provider/multidisciplinary data
# - frozen countries untouched
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

SOURCE_URL = (
    "https://extapp.noc-science.at/apex/shibb/api/v1/studien"
)

DATASET_UUID = (
    "ab7cf2a1-ccbd-4179-a78c-8934b3ae8ac1"
)

RAW_PATH = Path(
    "scripts/data/v5-raw/"
    "austria-studien-v5174.json"
)

STAGING_PATH = Path(
    "scripts/data/v5-staging/"
    "austria-programmes-v5174.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5174-austria-official-bulk-collection.json"
)


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(
        self,
        req,
        fp,
        code,
        msg,
        headers,
        newurl,
    ):
        # Hard gate:
        # redirect must not create a second request.
        return None


def sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def explicit(value):
    """
    Preserve explicit source value exactly.

    No trimming.
    No translation.
    No inference.
    No null replacement.
    """
    return value


def make_staging_record(record):
    """
    Canonical STAGING only.

    This is NOT final normalization.

    Fields are copied explicitly from the Austrian source.
    No inferred provider, level, language, discipline, etc.
    """

    return {
        "source_country": "AT",
        "source_dataset_uuid": DATASET_UUID,
        "source_distribution": (
            "Studiengänge (mit allen Details)"
        ),
        "source_programme_id": explicit(
            record.get("studium_id")
        ),

        # Programme names
        "programme_name_de": explicit(
            record.get("studium_de")
        ),
        "programme_name_en": explicit(
            record.get("studium_en")
        ),

        # Explicit source classification only
        "direction_de": explicit(
            record.get("richtung_de")
        ),
        "direction_en": explicit(
            record.get("richtung_en")
        ),
        "subdirection_de": explicit(
            record.get("subrichtung_de")
        ),
        "subdirection_en": explicit(
            record.get("subrichtung_en")
        ),
        "group_de": explicit(
            record.get("gruppe_de")
        ),
        "group_en": explicit(
            record.get("gruppe_en")
        ),
        "subgroup_de": explicit(
            record.get("subgruppe_de")
        ),
        "subgroup_en": explicit(
            record.get("subgruppe_en")
        ),

        # Explicit codes
        "kennzahl1": explicit(
            record.get("kennzahl1")
        ),
        "kennzahl2": explicit(
            record.get("kennzahl2")
        ),
        "kennzahl3": explicit(
            record.get("kennzahl3")
        ),

        # Explicit institution/provider fields only
        "higher_education_type_de": explicit(
            record.get("hochschule_de")
        ),
        "higher_education_type_en": explicit(
            record.get("hochschule_en")
        ),
        "institution_de": explicit(
            record.get("institution_de")
        ),
        "institution_en": explicit(
            record.get("institution_en")
        ),

        # Explicit programme type / level wording only.
        # NO mapping to Bachelor/Master/etc beyond source wording.
        "programme_type_de": explicit(
            record.get("typ_de")
        ),
        "programme_type_en": explicit(
            record.get("typ_en")
        ),

        # Explicit location
        "location_de": explicit(
            record.get("ort_de")
        ),
        "location_en": explicit(
            record.get("ort_en")
        ),

        # Explicit duration
        "duration_de": explicit(
            record.get("studiendauer_de")
        ),
        "duration_en": explicit(
            record.get("studiendauer_en")
        ),

        # Explicit language only.
        # Null remains null.
        "study_language_de": explicit(
            record.get("sprache_de")
        ),
        "study_language_en": explicit(
            record.get("sprache_en")
        ),

        # URLs
        "programme_info_url_de": explicit(
            record.get("studieninfourl_de")
        ),
        "programme_info_url_en": explicit(
            record.get("studieninfourl_en")
        ),
        "curriculum_url_de": explicit(
            record.get("studienplanurl_de")
        ),
        "curriculum_url_en": explicit(
            record.get("studienplanurl_en")
        ),
        "institution_url_de": explicit(
            record.get("uniurl_de")
        ),
        "institution_url_en": explicit(
            record.get("uniurl_en")
        ),
        "permeability_url_de": explicit(
            record.get("durchlaessigkeiturl_de")
        ),
        "permeability_url_en": explicit(
            record.get("durchlaessigkeiturl_en")
        ),

        # Explicit additional metadata
        "academic_degree_de": explicit(
            record.get("akadgrad_de")
        ),
        "academic_degree_en": explicit(
            record.get("akadgrad_en")
        ),
        "content_de": explicit(
            record.get("inhalt_de")
        ),
        "content_en": explicit(
            record.get("inhalt_en")
        ),
        "curriculum_de": explicit(
            record.get("curriculum_de")
        ),
        "curriculum_en": explicit(
            record.get("curriculum_en")
        ),
        "additional_info_de": explicit(
            record.get("zusatzinfo_de")
        ),
        "additional_info_en": explicit(
            record.get("zusatzinfo_en")
        ),
        "keywords_de": explicit(
            record.get("schlagworte_de")
        ),
        "keywords_en": explicit(
            record.get("schlagworte_en")
        ),
        "costs_de": explicit(
            record.get("kosten_de")
        ),
        "costs_en": explicit(
            record.get("kosten_en")
        ),
        "tuition_de": explicit(
            record.get("studienbeitrag_de")
        ),
        "tuition_en": explicit(
            record.get("studienbeitrag_en")
        ),
        "study_places_de": explicit(
            record.get("studienplaetze_de")
        ),
        "study_places_en": explicit(
            record.get("studienplaetze_en")
        ),
        "entrance_de": explicit(
            record.get("studieneingang_de")
        ),
        "entrance_en": explicit(
            record.get("studieneingang_en")
        ),
        "aptitude_test_de": explicit(
            record.get("eignungspruefung_de")
        ),
        "aptitude_test_en": explicit(
            record.get("eignungspruefung_en")
        ),
        "additional_exams_de": explicit(
            record.get("zusatzpruefungen_de")
        ),
        "additional_exams_en": explicit(
            record.get("zusatzpruefungen_en")
        ),
        "exams_de": explicit(
            record.get("pruefungen_de")
        ),
        "exams_en": explicit(
            record.get("pruefungen_en")
        ),
        "full_time_de": explicit(
            record.get("vollzeit_de")
        ),
        "full_time_en": explicit(
            record.get("vollzeit_en")
        ),
        "part_time_de": explicit(
            record.get("berufsbegl_de")
        ),
        "part_time_en": explicit(
            record.get("berufsbegl_en")
        ),
        "international_stay_de": explicit(
            record.get("auslandsauf_de")
        ),
        "international_stay_en": explicit(
            record.get("auslandsauf_en")
        ),
        "definition_de": explicit(
            record.get("studiendefinition_de")
        ),
        "definition_en": explicit(
            record.get("studiendefinition_en")
        ),
        "assignment_de": explicit(
            record.get("zuordnung_de")
        ),
        "assignment_en": explicit(
            record.get("zuordnung_en")
        ),

        "source_last_updated": explicit(
            record.get("lastupdated")
        ),

        # Preserve full source object for later audited normalization.
        "source_record": record,
    }


def main():
    RAW_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )
    STAGING_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )
    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    print(
        "V5.174 — AUSTRIA OFFICIAL BULK COLLECTION"
    )
    print("=" * 72)
    print(f"Source: {SOURCE_URL}")
    print(
        "Human gate: "
        "AUSTRIA SOURCE APPROVED FOR COLLECTION"
    )
    print()
    print("HARD GATE:")
    print("  bulk HTTP GET max:       1")
    print("  pagination:              0")
    print("  follow-up HTTP requests: 0")
    print("  semantic normalization:  0")
    print("  provider inference:      0")
    print("  study-level inference:   0")
    print("  language inference:      0")
    print()

    request = urllib.request.Request(
        SOURCE_URL,
        headers={
            "Accept": "application/json",
            "User-Agent": (
                "UniMatch-Finder-V5.174/1.0"
            ),
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    http_status = None
    headers = {}
    body = b""
    error = None

    # ========================================================
    # ONE AND ONLY NETWORK REQUEST
    # ========================================================
    try:
        with opener.open(
            request,
            timeout=120,
        ) as response:
            http_status = response.status
            headers = dict(
                response.headers.items()
            )
            body = response.read()

    except urllib.error.HTTPError as exc:
        http_status = exc.code

        if exc.headers:
            headers = dict(
                exc.headers.items()
            )

        try:
            body = exc.read()
        except Exception:
            body = b""

        if 300 <= exc.code < 400:
            error = (
                "Redirect refused by hard gate; "
                "no second request performed."
            )
        else:
            error = f"HTTPError: {exc}"

    except Exception as exc:
        error = (
            f"{type(exc).__name__}: {exc}"
        )

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(body)}")

    if http_status != 200:
        print(
            "COLLECTION FAILED: non-200 response."
        )
        return 1

    try:
        payload = json.loads(
            body.decode("utf-8")
        )
    except Exception as exc:
        print(
            "COLLECTION FAILED: invalid JSON: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if not isinstance(payload, dict):
        print(
            "COLLECTION FAILED: "
            "top-level JSON is not object."
        )
        return 1

    items = payload.get("items")

    if not isinstance(items, list):
        print(
            "COLLECTION FAILED: $.items missing "
            "or not an array."
        )
        return 1

    if not items:
        print(
            "COLLECTION FAILED: $.items empty."
        )
        return 1

    non_objects = [
        index
        for index, item in enumerate(items)
        if not isinstance(item, dict)
    ]

    if non_objects:
        print(
            "COLLECTION FAILED: non-object records "
            f"found: {len(non_objects)}"
        )
        return 1

    raw_sha256 = sha256_bytes(body)

    # --------------------------------------------------------
    # RAW OFFICIAL SNAPSHOT
    # --------------------------------------------------------

    RAW_PATH.write_bytes(body)

    # --------------------------------------------------------
    # STAGING COPY
    # No semantic normalization.
    # --------------------------------------------------------

    staging_records = [
        make_staging_record(record)
        for record in items
    ]

    staging_document = {
        "version": "V5.174",
        "country": "Austria",
        "country_code": "AT",
        "status": "STAGING_NOT_NORMALIZED",
        "source": {
            "catalog": "data.gv.at",
            "dataset_uuid": DATASET_UUID,
            "distribution_title": (
                "Studiengänge (mit allen Details)"
            ),
            "distribution_url": SOURCE_URL,
            "raw_sha256": raw_sha256,
        },
        "collection": {
            "human_source_approval": True,
            "network_requests": 1,
            "pagination": 0,
            "record_count": len(items),
        },
        "normalization": {
            "performed": False,
            "provider_inference": False,
            "study_level_inference": False,
            "study_language_inference": False,
        },
        "programmes": staging_records,
    }

    STAGING_PATH.write_text(
        json.dumps(
            staging_document,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    # --------------------------------------------------------
    # COLLECTION QA
    # --------------------------------------------------------

    programme_ids = [
        record.get("studium_id")
        for record in items
    ]

    missing_programme_id = sum(
        value is None
        for value in programme_ids
    )

    duplicate_programme_ids = (
        len(programme_ids)
        - len(set(programme_ids))
    )

    missing_names_de = sum(
        not record.get("studium_de")
        for record in items
    )

    missing_institution_de = sum(
        not record.get("institution_de")
        for record in items
    )

    missing_type_de = sum(
        not record.get("typ_de")
        for record in items
    )

    missing_language_de = sum(
        not record.get("sprache_de")
        for record in items
    )

    code_presence = {
        "kennzahl1_non_null": sum(
            record.get("kennzahl1") is not None
            for record in items
        ),
        "kennzahl2_non_null": sum(
            record.get("kennzahl2") is not None
            for record in items
        ),
        "kennzahl3_non_null": sum(
            record.get("kennzahl3") is not None
            for record in items
        ),
    }

    institutions = {
        record.get("institution_de")
        for record in items
        if record.get("institution_de")
    }

    programme_types = {
        record.get("typ_de")
        for record in items
        if record.get("typ_de")
    }

    all_keys = set()

    for record in items:
        all_keys.update(record.keys())

    report = {
        "version": "V5.174",
        "country": "Austria",
        "status": (
            "AUSTRIA_OFFICIAL_BULK_COLLECTED"
        ),
        "human_gate": (
            "AUSTRIA SOURCE APPROVED FOR COLLECTION"
        ),
        "source": {
            "dataset_uuid": DATASET_UUID,
            "url": SOURCE_URL,
            "http_status": http_status,
            "bytes": len(body),
            "sha256": raw_sha256,
            "content_type": headers.get(
                "Content-Type"
            ),
        },
        "collection": {
            "record_count": len(items),
            "object_record_count": len(items),
            "network_requests": 1,
            "pagination": 0,
        },
        "qa": {
            "missing_studium_id": (
                missing_programme_id
            ),
            "duplicate_studium_ids": (
                duplicate_programme_ids
            ),
            "missing_studium_de": (
                missing_names_de
            ),
            "missing_institution_de": (
                missing_institution_de
            ),
            "missing_typ_de": (
                missing_type_de
            ),
            "missing_sprache_de": (
                missing_language_de
            ),
            "unique_institutions_de": len(
                institutions
            ),
            "unique_programme_types_de": len(
                programme_types
            ),
            "code_presence": code_presence,
            "source_field_count": len(
                all_keys
            ),
            "source_fields": sorted(
                all_keys
            ),
        },
        "outputs": {
            "raw": str(RAW_PATH),
            "staging": str(STAGING_PATH),
        },
        "constraints": {
            "semantic_normalization": False,
            "provider_inference": False,
            "study_level_inference": False,
            "study_language_inference": False,
            "frozen_countries_touched": False,
            "supabase_touched": False,
            "app_tsx_touched": False,
            "matching_touched": False,
        },
        "collected_at_utc": (
            datetime.now(timezone.utc)
            .isoformat()
        ),
    }

    REPORT_PATH.write_text(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    print()
    print("COLLECTION")
    print("-" * 72)
    print(f"Records: {len(items)}")
    print(
        f"Raw SHA256: {raw_sha256}"
    )
    print(
        f"Unique institutions: {len(institutions)}"
    )
    print(
        "Unique explicit programme types: "
        f"{len(programme_types)}"
    )

    print()
    print("QA")
    print("-" * 72)
    print(
        "Missing studium_id: "
        f"{missing_programme_id}"
    )
    print(
        "Duplicate studium_id: "
        f"{duplicate_programme_ids}"
    )
    print(
        "Missing studium_de: "
        f"{missing_names_de}"
    )
    print(
        "Missing institution_de: "
        f"{missing_institution_de}"
    )
    print(
        "Missing typ_de: "
        f"{missing_type_de}"
    )
    print(
        "Missing sprache_de: "
        f"{missing_language_de}"
    )
    print(
        "kennzahl1 non-null: "
        f"{code_presence['kennzahl1_non_null']}"
    )
    print(
        "kennzahl2 non-null: "
        f"{code_presence['kennzahl2_non_null']}"
    )
    print(
        "kennzahl3 non-null: "
        f"{code_presence['kennzahl3_non_null']}"
    )

    print()
    print(
        "Status: AUSTRIA_OFFICIAL_BULK_COLLECTED"
    )
    print(f"Raw: {RAW_PATH}")
    print(f"Staging: {STAGING_PATH}")
    print(f"Report: {REPORT_PATH}")

    print()
    print("NO semantic normalization performed.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
