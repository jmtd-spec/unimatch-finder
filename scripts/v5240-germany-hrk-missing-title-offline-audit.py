#!/usr/bin/env python3

import json
import sys
from pathlib import Path


# ============================================================
# V5.240 — GERMANY HRK MISSING TITLE OFFLINE AUDIT
#
# PRECONDITION:
# V5.239B =
# GERMANY_HRK_NATIONAL_COLLECTION_PASS_WITH_REVIEW
#
# KNOWN STATE:
# - 22,686 records
# - 22,686 unique detail URLs
# - structural pass = True
# - exactly 1 missing programme title
#
# PURPOSE:
# Identify and inspect ONLY the missing-title anomaly from
# the already-persisted staging dataset.
#
# HARD GATES:
# - ZERO network
# - ZERO HTTP
# - ZERO detail requests
# - ZERO source modification
# - ZERO staging modification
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


STAGING_PATH = Path(
    "scripts/data/v5-staging/"
    "germany-hrk-programmes-v5239b.json"
)

COLLECTION_REPORT = Path(
    "scripts/data/v5-discovery/"
    "v5239b-germany-hrk-resumable-collection.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5240-germany-hrk-missing-title-offline-audit.json"
)

EXPECTED_ROWS = 22686
EXPECTED_MISSING_TITLES = 1


def load_json(path):
    if not path.exists():
        raise RuntimeError(
            f"required local file missing: {path}"
        )

    return json.loads(
        path.read_text(
            encoding="utf-8"
        )
    )


def is_missing(value):
    if value is None:
        return True

    if isinstance(value, str):
        return not value.strip()

    return False


def main():
    print(
        "V5.240 — GERMANY HRK "
        "MISSING TITLE OFFLINE AUDIT"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  HTTP requests:          0")
    print("  detail requests:        0")
    print("  source modification:    0")
    print("  staging modification:   0")
    print("  row deletion:           0")
    print("  title inference:        0")
    print("  provider inference:     0")
    print("  level inference:        0")
    print("  language inference:     0")
    print("  credits inference:      0")
    print("  normalization:          0")
    print()

    try:
        staging = load_json(
            STAGING_PATH
        )

        report = load_json(
            COLLECTION_REPORT
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    rows = staging.get(
        "rows"
    )

    if not isinstance(rows, list):
        print(
            "FAIL: staging rows are not a list."
        )
        return 1

    # --------------------------------------------------------
    # VERIFY PRECONDITION
    # --------------------------------------------------------

    collection_status = report.get(
        "status"
    )

    structural_pass = report.get(
        "structuralPass"
    )

    print("PRECONDITION")
    print("-" * 78)

    print(
        f"Collection status: "
        f"{collection_status!r}"
    )

    print(
        f"Structural pass: "
        f"{structural_pass!r}"
    )

    print(
        f"Staging rows: "
        f"{len(rows)}"
    )

    print()

    # --------------------------------------------------------
    # LOCATE MISSING TITLE
    # --------------------------------------------------------

    anomalies = []

    for index, row in enumerate(
        rows
    ):
        if is_missing(
            row.get(
                "programmeTitle"
            )
        ):
            anomalies.append({
                "rowIndex": index,
                "recordNumber": (
                    index + 1
                ),
                "record": row,
            })

    print("MISSING TITLE AUDIT")
    print("-" * 78)

    print(
        f"Missing-title records: "
        f"{len(anomalies)}"
    )

    print()

    # --------------------------------------------------------
    # DISPLAY EXACT RECORD
    # --------------------------------------------------------

    for anomaly in anomalies:
        row = anomaly[
            "record"
        ]

        print(
            f"ROW INDEX: "
            f"{anomaly['rowIndex']}"
        )

        print(
            f"RECORD NUMBER: "
            f"{anomaly['recordNumber']}"
        )

        print(
            f"Source page: "
            f"{row.get('sourcePage')!r}"
        )

        print(
            f"Source position: "
            f"{row.get('sourcePosition')!r}"
        )

        print(
            f"Detail URL: "
            f"{row.get('detailUrl')!r}"
        )

        print(
            f"Programme title: "
            f"{row.get('programmeTitle')!r}"
        )

        print(
            f"Institution: "
            f"{row.get('institutionName')!r}"
        )

        print(
            f"Location: "
            f"{row.get('studyLocation')!r}"
        )

        print(
            f"Degree: "
            f"{row.get('degree')!r}"
        )

        print(
            f"Study type: "
            f"{row.get('studyType')!r}"
        )

        print(
            f"Study form: "
            f"{row.get('studyForm')!r}"
        )

        print(
            f"Admission: "
            f"{row.get('admission')!r}"
        )

        print(
            f"Parse complete: "
            f"{row.get('parseComplete')!r}"
        )

        print()
        print("SOURCE TEXT")
        print("-" * 78)

        print(
            row.get(
                "sourceText"
            )
        )

        print()
        print("FULL LOCAL RECORD")
        print("-" * 78)

        print(
            json.dumps(
                row,
                ensure_ascii=False,
                indent=2,
            )
        )

        print()

    # --------------------------------------------------------
    # CHECK WHETHER SOURCE TEXT ITSELF CONTAINS SOMETHING
    # THAT WAS NOT PARSED AS TITLE.
    #
    # IMPORTANT:
    # We report text only. We DO NOT promote anything to title.
    # --------------------------------------------------------

    source_text_signals = []

    for anomaly in anomalies:
        row = anomaly[
            "record"
        ]

        text = row.get(
            "sourceText"
        )

        if not isinstance(
            text,
            str
        ):
            text = ""

        lines = [
            line.strip()
            for line in text.splitlines()
            if line.strip()
        ]

        source_text_signals.append({
            "rowIndex": (
                anomaly[
                    "rowIndex"
                ]
            ),
            "nonEmptySourceLines": (
                lines
            ),
            "nonEmptySourceLineCount": (
                len(lines)
            ),
        })

    # --------------------------------------------------------
    # FINAL CHECKS
    # --------------------------------------------------------

    checks = {
        "collection_structural_pass": (
            structural_pass is True
        ),

        "rows_22686": (
            len(rows)
            == EXPECTED_ROWS
        ),

        "missing_titles_exactly_1": (
            len(anomalies)
            == EXPECTED_MISSING_TITLES
        ),

        "anomaly_has_detail_url": (
            len(anomalies)
            == 1
            and bool(
                anomalies[0][
                    "record"
                ].get(
                    "detailUrl"
                )
            )
        ),

        "anomaly_has_institution": (
            len(anomalies)
            == 1
            and bool(
                anomalies[0][
                    "record"
                ].get(
                    "institutionName"
                )
            )
        ),

        "anomaly_has_location": (
            len(anomalies)
            == 1
            and bool(
                anomalies[0][
                    "record"
                ].get(
                    "studyLocation"
                )
            )
        ),

        "anomaly_has_degree": (
            len(anomalies)
            == 1
            and bool(
                anomalies[0][
                    "record"
                ].get(
                    "degree"
                )
            )
        ),
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(failed) == 0
    )

    if quality_pass:
        status = (
            "GERMANY_HRK_MISSING_TITLE_"
            "OFFLINE_AUDIT_PASS"
        )
    else:
        status = (
            "GERMANY_HRK_MISSING_TITLE_"
            "OFFLINE_AUDIT_NEEDS_REVIEW"
        )

    output = {
        "version": "V5.240",
        "country": "Germany",
        "countryCode": "DE",

        "inputs": {
            "staging": str(
                STAGING_PATH
            ),
            "collectionReport": str(
                COLLECTION_REPORT
            ),
        },

        "rows": len(
            rows
        ),

        "missingTitleCount": len(
            anomalies
        ),

        "anomalies": anomalies,

        "sourceTextSignals": (
            source_text_signals
        ),

        "checks": checks,

        "failedChecks": (
            failed
        ),

        "qualityPass": (
            quality_pass
        ),

        "status": (
            status
        ),

        "constraints": {
            "networkRequests": 0,
            "httpRequests": 0,
            "detailRequests": 0,
            "sourceModified": False,
            "stagingModified": False,
            "rowDeleted": False,
            "titleInferred": False,
            "providerInferred": False,
            "studyLevelInferred": False,
            "studyLanguageInferred": False,
            "creditsInferred": False,
            "normalized": False,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
        },
    }

    OUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT_PATH.write_text(
        json.dumps(
            output,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in (
        checks.items()
    ):
        print(
            f"{'PASS' if passed else 'FAIL'} "
            f"| {name}"
        )

    print()

    print(
        f"Failed checks: "
        f"{len(failed)}"
    )

    print(
        f"Quality pass: "
        f"{quality_pass}"
    )

    print(
        f"Status: "
        f"{status}"
    )

    print(
        f"Saved: "
        f"{OUT_PATH}"
    )

    print()
    print("NO NETWORK REQUEST PERFORMED.")
    print("NO DATASET MODIFIED.")
    print("NO ROW DELETED.")
    print("NO TITLE INFERRED.")
    print("NO PROVIDER INFERRED.")
    print("NO STUDY LEVEL INFERRED.")
    print("NO STUDY LANGUAGE INFERRED.")
    print("NO CREDITS INFERRED.")
    print("NO NORMALIZATION PERFORMED.")
    print("NO FROZEN COUNTRY TOUCHED.")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(
        main()
    )
