#!/usr/bin/env python3

import json
import sys
from pathlib import Path


# ============================================================
# V5.239A — GERMANY HRK MISSING TITLE OFFLINE AUDIT
#
# PRECONDITION:
# V5.239 collected:
# - 22,686 records
# - 22,686 unique detail URLs
# - exactly 1 missing title
#
# PURPOSE:
# Identify and inspect ONLY the missing-title anomaly using
# already-collected local data.
#
# HARD GATES:
# - ZERO network
# - ZERO HTTP
# - ZERO detail requests
# - ZERO source modification
# - ZERO row deletion
# - ZERO title inference
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO language inference
# - ZERO credits inference
# - ZERO normalization
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE FR
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================


DISCOVERY_REPORT = Path(
    "scripts/data/v5-discovery/"
    "v5239-germany-hrk-national-result-collection.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5239a-germany-hrk-missing-title-audit.json"
)


# Candidate locations only.
# We do NOT modify anything.
CANDIDATE_PATHS = [
    Path(
        "scripts/data/v5-staging/"
        "germany-hrk-programmes-v5239.json"
    ),
    Path(
        "scripts/data/v5-staging/"
        "germany-hrk-v5239.json"
    ),
    Path(
        "scripts/data/v5-raw/"
        "germany-hrk-v5239.json"
    ),
    Path(
        "scripts/data/v5-raw/"
        "germany-hrk-programmes-v5239.json"
    ),
]


def load_json(path):
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def find_collection_file():
    for path in CANDIDATE_PATHS:
        if path.exists():
            return path

    # If V5.239 stored the actual path in its report,
    # inspect explicit string values from the report.
    if DISCOVERY_REPORT.exists():
        report = load_json(DISCOVERY_REPORT)

        def walk(value):
            if isinstance(value, dict):
                for v in value.values():
                    yield from walk(v)

            elif isinstance(value, list):
                for v in value:
                    yield from walk(v)

            elif isinstance(value, str):
                yield value

        for value in walk(report):
            if (
                "germany" in value.lower()
                and value.lower().endswith(".json")
            ):
                p = Path(value)

                if (
                    p.exists()
                    and p != DISCOVERY_REPORT
                    and p != OUT_PATH
                ):
                    return p

    return None


def extract_records(payload):
    if isinstance(payload, list):
        return payload, "$"

    if not isinstance(payload, dict):
        return None, None

    # Common explicit containers.
    for key in (
        "records",
        "results",
        "programmes",
        "programs",
        "rows",
        "data",
        "items",
    ):
        value = payload.get(key)

        if (
            isinstance(value, list)
            and (
                not value
                or isinstance(value[0], dict)
            )
        ):
            return value, f"$.{key}"

    # Last resort: locate a list of dictionaries,
    # but do not infer or transform its contents.
    for key, value in payload.items():
        if (
            isinstance(value, list)
            and value
            and isinstance(value[0], dict)
        ):
            return value, f"$.{key}"

    return None, None


def normalized_key(key):
    return (
        str(key)
        .strip()
        .lower()
        .replace("-", "_")
        .replace(" ", "_")
    )


def title_fields(record):
    if not isinstance(record, dict):
        return []

    candidates = []

    for key in record:
        nk = normalized_key(key)

        if (
            nk == "title"
            or nk == "programme_title"
            or nk == "program_title"
            or nk == "study_title"
            or nk == "studiengang"
            or nk == "studiengang_title"
            or nk.endswith("_title")
        ):
            candidates.append(key)

    return candidates


def detail_url_fields(record):
    if not isinstance(record, dict):
        return []

    out = []

    for key in record:
        nk = normalized_key(key)

        if (
            nk in {
                "detail_url",
                "detailurl",
                "url",
                "href",
                "programme_url",
                "program_url",
            }
            or (
                "detail" in nk
                and "url" in nk
            )
        ):
            out.append(key)

    return out


def is_missing(value):
    if value is None:
        return True

    if isinstance(value, str):
        return not value.strip()

    return False


def compact_record(record):
    if not isinstance(record, dict):
        return record

    # Preserve explicit values exactly.
    return {
        key: value
        for key, value in record.items()
    }


def main():
    print(
        "V5.239A — GERMANY HRK MISSING TITLE OFFLINE AUDIT"
    )
    print("=" * 78)

    print("\nHARD GATE:")
    print("  network requests:       0")
    print("  HTTP requests:          0")
    print("  detail requests:        0")
    print("  source modification:    0")
    print("  row deletion:           0")
    print("  title inference:        0")
    print("  provider inference:     0")
    print("  level inference:        0")
    print("  language inference:     0")
    print("  credits inference:      0")
    print("  normalization:          0")

    if not DISCOVERY_REPORT.exists():
        print(
            f"\nFAIL: V5.239 report not found: "
            f"{DISCOVERY_REPORT}"
        )
        return 1

    report = load_json(DISCOVERY_REPORT)

    collection_path = find_collection_file()

    if collection_path is None:
        print(
            "\nFAIL: local V5.239 collection JSON "
            "could not be located."
        )
        print(
            "No network fallback permitted."
        )
        return 1

    print(f"\nCollection: {collection_path}")

    payload = load_json(collection_path)

    records, container = extract_records(payload)

    if records is None:
        print(
            "\nFAIL: could not locate collected record list."
        )
        return 1

    print(f"Record container: {container}")
    print(f"Records: {len(records)}")

    if len(records) != 22686:
        print(
            "\nFAIL: expected exactly 22686 collected records."
        )
        return 1

    all_title_fields = sorted(
        {
            field
            for record in records
            for field in title_fields(record)
        }
    )

    print("\nTITLE FIELD CANDIDATES")
    print("-" * 78)

    if all_title_fields:
        for field in all_title_fields:
            print(repr(field))
    else:
        print("(none)")

    if not all_title_fields:
        print(
            "\nFAIL: no explicit title field candidate found."
        )
        return 1

    # Prefer exact conventional names where available.
    preferred = [
        "title",
        "programme_title",
        "program_title",
        "study_title",
        "studiengang",
        "studiengang_title",
    ]

    title_field = None

    normalized_to_original = {
        normalized_key(field): field
        for field in all_title_fields
    }

    for candidate in preferred:
        if candidate in normalized_to_original:
            title_field = normalized_to_original[candidate]
            break

    if title_field is None and len(all_title_fields) == 1:
        title_field = all_title_fields[0]

    if title_field is None:
        print(
            "\nFAIL: multiple title candidates exist and "
            "no unambiguous explicit title field was found."
        )
        return 1

    print(f"\nSelected explicit title field: {title_field!r}")

    missing_indexes = []

    for i, record in enumerate(records):
        if not isinstance(record, dict):
            continue

        if is_missing(record.get(title_field)):
            missing_indexes.append(i)

    print("\nMISSING TITLE ACCOUNTING")
    print("-" * 78)
    print(f"Missing title records: {len(missing_indexes)}")

    if len(missing_indexes) != 1:
        print(
            "FAIL: expected exactly 1 missing-title record."
        )
        return 1

    idx = missing_indexes[0]
    record = records[idx]

    urls = detail_url_fields(record)

    detail_values = {
        key: record.get(key)
        for key in urls
    }

    print("\nMISSING TITLE RECORD")
    print("-" * 78)
    print(f"Zero-based index: {idx}")
    print(f"One-based position: {idx + 1}")
    print(
        json.dumps(
            compact_record(record),
            ensure_ascii=False,
            indent=2,
        )
    )

    print("\nDETAIL URL SIGNALS")
    print("-" * 78)

    if detail_values:
        for key, value in detail_values.items():
            print(f"{key!r}: {value!r}")
    else:
        print("(none)")

    previous_record = (
        records[idx - 1]
        if idx > 0
        else None
    )

    next_record = (
        records[idx + 1]
        if idx + 1 < len(records)
        else None
    )

    print("\nNEIGHBOURING RECORDS")
    print("-" * 78)

    print("PREVIOUS:")
    print(
        json.dumps(
            compact_record(previous_record),
            ensure_ascii=False,
            indent=2,
        )
        if previous_record is not None
        else "(none)"
    )

    print("\nCURRENT:")
    print(
        json.dumps(
            compact_record(record),
            ensure_ascii=False,
            indent=2,
        )
    )

    print("\nNEXT:")
    print(
        json.dumps(
            compact_record(next_record),
            ensure_ascii=False,
            indent=2,
        )
        if next_record is not None
        else "(none)"
    )

    # Audit URL uniqueness without changing records.
    url_field = None

    for key in urls:
        value = record.get(key)

        if not is_missing(value):
            url_field = key
            break

    detail_url_present = False
    detail_url_unique = None
    detail_url_occurrences = None

    if url_field:
        target = record.get(url_field)
        detail_url_present = True

        occurrences = sum(
            1
            for r in records
            if isinstance(r, dict)
            and r.get(url_field) == target
        )

        detail_url_occurrences = occurrences
        detail_url_unique = occurrences == 1

    print("\nIDENTITY")
    print("-" * 78)
    print(f"Detail URL field: {url_field!r}")
    print(f"Detail URL present: {detail_url_present}")
    print(
        "Detail URL occurrences: "
        f"{detail_url_occurrences}"
    )
    print(f"Detail URL unique: {detail_url_unique}")

    # Important:
    # This audit intentionally does NOT claim parser failure
    # or source-null semantics because the collected JSON alone
    # may not prove which one occurred.
    classification = (
        "LOCAL_RECORD_CONFIRMED_TITLE_MISSING_"
        "SOURCE_VS_PARSER_NOT_YET_PROVEN"
    )

    print("\nCLASSIFICATION")
    print("-" * 78)
    print(classification)

    checks = {
        "records_22686": len(records) == 22686,
        "missing_titles_exactly_1": len(missing_indexes) == 1,
        "missing_record_is_dict": isinstance(record, dict),
        "detail_url_present": detail_url_present,
        "detail_url_unique": detail_url_unique is True,
    }

    print("\nFINAL CHECKS")
    print("-" * 78)

    failed = 0

    for name, ok in checks.items():
        print(
            f"{'PASS' if ok else 'FAIL'} | {name}"
        )

        if not ok:
            failed += 1

    # This is an audit pass if we successfully isolate the anomaly.
    audit_pass = (
        checks["records_22686"]
        and checks["missing_titles_exactly_1"]
        and checks["missing_record_is_dict"]
        and checks["detail_url_present"]
        and checks["detail_url_unique"]
    )

    status = (
        "GERMANY_HRK_MISSING_TITLE_ANOMALY_ISOLATED"
        if audit_pass
        else
        "GERMANY_HRK_MISSING_TITLE_AUDIT_NEEDS_REVIEW"
    )

    result = {
        "version": "V5.239A",
        "country": "Germany",
        "source": "HRK Hochschulkompass",
        "input": str(collection_path),
        "record_container": container,
        "records": len(records),
        "title_field": title_field,
        "missing_title_count": len(missing_indexes),
        "missing_record_index": idx,
        "missing_record_position": idx + 1,
        "missing_record": compact_record(record),
        "previous_record": compact_record(previous_record),
        "next_record": compact_record(next_record),
        "detail_url_field": url_field,
        "detail_url_present": detail_url_present,
        "detail_url_occurrences": detail_url_occurrences,
        "detail_url_unique": detail_url_unique,
        "classification": classification,
        "checks": checks,
        "failed_checks": failed,
        "audit_pass": audit_pass,
        "status": status,
        "hard_gates": {
            "network_requests": 0,
            "http_requests": 0,
            "detail_requests": 0,
            "source_modification": 0,
            "row_deletion": 0,
            "title_inference": 0,
            "provider_inference": 0,
            "study_level_inference": 0,
            "study_language_inference": 0,
            "credits_inference": 0,
            "normalization": 0,
        },
    }

    OUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with OUT_PATH.open(
        "w",
        encoding="utf-8",
    ) as f:
        json.dump(
            result,
            f,
            ensure_ascii=False,
            indent=2,
        )
        f.write("\n")

    print(f"\nFailed checks: {failed}")
    print(f"Audit pass: {audit_pass}")
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print("\nNO NETWORK REQUEST PERFORMED.")
    print("NO DETAIL PAGE REQUESTED.")
    print("NO TITLE INVENTED.")
    print("NO ROW DELETED.")
    print("NO NORMALIZATION PERFORMED.")
    print("NO FROZEN COUNTRY TOUCHED.")

    return 0 if audit_pass else 1


if __name__ == "__main__":
    sys.exit(main())
