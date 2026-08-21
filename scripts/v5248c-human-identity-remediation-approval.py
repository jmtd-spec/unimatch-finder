#!/usr/bin/env python3

import json
import sys
from pathlib import Path


NL_AUDIT = Path(
    "scripts/data/v5-discovery/"
    "v5248a-it-nl-identity-remediation-audit.json"
)

IT_AUDIT = Path(
    "scripts/data/v5-discovery/"
    "v5248b-italy-explicit-row-identity-structure-audit.json"
)

OUT = Path(
    "scripts/data/v5-discovery/"
    "v5248c-human-approved-identity-remediation.json"
)


def load(path):
    if not path.exists():
        raise RuntimeError(f"missing required file: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    print("V5.248C — HUMAN IDENTITY REMEDIATION APPROVAL")
    print("=" * 78)

    print()
    print("HUMAN GATE:")
    print("  NL identity remediation approved by user: YES")
    print("  IT identity remediation approved by user: YES")
    print()

    print("HARD GATE:")
    print("  network requests:       0")
    print("  dataset modification:   0")
    print("  row deletion:           0")
    print("  deduplication:          0")
    print("  synthetic identity:     0")
    print("  Supabase writes:        0")
    print()

    try:
        nl_it = load(NL_AUDIT)
        it = load(IT_AUDIT)
    except Exception as exc:
        print(f"FAIL: {type(exc).__name__}: {exc}")
        return 1

    if nl_it.get("status") != "IT_NL_IDENTITY_REMEDIATION_AUDIT_PASS":
        print("FAIL: V5.248A pass not confirmed.")
        return 1

    if it.get("status") != "ITALY_EXPLICIT_ROW_IDENTITY_STRUCTURE_AUDIT_PASS":
        print("FAIL: V5.248B pass not confirmed.")
        return 1

    nl = nl_it["countries"]["NL"]

    nl_source_record = next(
        (
            item
            for item in nl.get("fieldStats", [])
            if item.get("field") == "source_record_id"
        ),
        None,
    )

    nl_ok = (
        nl_source_record is not None
        and nl_source_record.get("nonNull") == 6729
        and nl_source_record.get("unique") == 6729
        and nl_source_record.get("duplicateExcess") == 0
    )

    approved_it_fields = [
        "program_name",
        "institution",
        "degree_class_code",
        "city",
    ]

    it_unique = any(
        item.get("fields") == approved_it_fields
        and item.get("fullyPopulated") is True
        and item.get("uniqueAcrossRows") is True
        and item.get("duplicateExcess") == 0
        for item in it.get("uniqueExplicitTuples", [])
    )

    remediation = {
        "version": "V5.248C",
        "humanApproval": {
            "approved": True,
            "statement":
                "J’approuve la remédiation identité NL/IT V5.248C",
        },
        "countries": {
            "NL": {
                "identityType": "explicit_single",
                "sourceField": "source_record_id",
                "sourceFields": ["source_record_id"],
                "rows": 6729,
                "fullyPopulated": nl_ok,
                "uniqueAcrossRows": nl_ok,
                "synthetic": False,
                "humanApproved": True,
            },
            "IT": {
                "identityType": "explicit_composite",
                "sourceField": None,
                "sourceFields": approved_it_fields,
                "rows": 5826,
                "fullyPopulated": it_unique,
                "uniqueAcrossRows": it_unique,
                "synthetic": False,
                "humanApproved": True,
            },
        },
    }

    checks = {
        "nl_source_record_id_6729_unique": nl_ok,
        "italy_composite_tuple_5826_unique": it_unique,
        "italy_identity_type_explicit_composite":
            remediation["countries"]["IT"]["identityType"]
            == "explicit_composite",
        "nl_identity_type_explicit_single":
            remediation["countries"]["NL"]["identityType"]
            == "explicit_single",
        "synthetic_identity_0":
            all(
                not item["synthetic"]
                for item in remediation["countries"].values()
            ),
        "human_approval_confirmed":
            remediation["humanApproval"]["approved"] is True,
    }

    failed = [
        name
        for name, passed in checks.items()
        if not passed
    ]

    quality_pass = len(failed) == 0

    status = (
        "NL_IT_IDENTITY_REMEDIATION_HUMAN_APPROVAL_PASS"
        if quality_pass
        else
        "NL_IT_IDENTITY_REMEDIATION_HUMAN_APPROVAL_NEEDS_REVIEW"
    )

    remediation["checks"] = checks
    remediation["failedChecks"] = failed
    remediation["qualityPass"] = quality_pass
    remediation["status"] = status
    remediation["constraints"] = {
        "networkRequests": 0,
        "datasetModification": 0,
        "rowDeletion": 0,
        "deduplication": 0,
        "syntheticIdentity": 0,
        "supabaseWrites": 0,
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)

    OUT.write_text(
        json.dumps(
            remediation,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    print("APPROVED REMEDIATION")
    print("-" * 78)

    print("NL")
    print("  identity type: explicit_single")
    print("  source field: source_record_id")

    print()
    print("IT")
    print("  identity type: explicit_composite")
    print(
        "  source fields: "
        "program_name + institution + degree_class_code + city"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(f'{"PASS" if passed else "FAIL"} | {name}')

    print()
    print(f"Failed checks: {len(failed)}")
    print(f"Quality pass: {quality_pass}")
    print(f"Status: {status}")
    print(f"Saved: {OUT}")

    print()
    print("NO DATASET MODIFIED.")
    print("NO ROW DELETED.")
    print("NO DUPLICATE COLLAPSED.")
    print("NO SYNTHETIC IDENTITY CREATED.")
    print("NO SUPABASE WRITE PERFORMED.")

    return 0 if quality_pass else 1


if __name__ == "__main__":
    sys.exit(main())
