#!/usr/bin/env python3

import copy
import json
import re
import sys
from pathlib import Path


# ============================================================
# V5.240A — GERMANY HRK TITLE PARSER AMBIGUITY RESOLUTION
#
# PRECONDITION:
# V5.240 =
# GERMANY_HRK_MISSING_TITLE_OFFLINE_AUDIT_PASS
#
# PROVEN ANOMALY:
#
# sourceText begins:
# "Hochschule, Wissenschaft und Gesellschaft Hochschule
#  Gottfried Wilhelm Leibniz Universität Hannover ..."
#
# The first "Hochschule" belongs to the programme title.
# The later "Hochschule" is the explicit HRK field delimiter.
#
# POLICY:
# - ZERO network
# - ZERO source modification
# - ZERO original staging modification
# - ZERO title invention
# - ZERO provider inference
# - resolve ONLY explicit field-boundary ambiguity
# - derived corrected staging written separately
# ============================================================


INPUT_PATH = Path(
    "scripts/data/v5-staging/"
    "germany-hrk-programmes-v5239b.json"
)

AUDIT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5240-germany-hrk-missing-title-offline-audit.json"
)

OUTPUT_PATH = Path(
    "scripts/data/v5-staging/"
    "germany-hrk-programmes-v5240a.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5240a-germany-hrk-title-parser-ambiguity-resolution.json"
)


def load_json(path):
    if not path.exists():
        raise RuntimeError(
            f"missing required file: {path}"
        )

    return json.loads(
        path.read_text(
            encoding="utf-8"
        )
    )


def find_all(text, token):
    positions = []
    start = 0

    while True:
        index = text.find(
            token,
            start,
        )

        if index < 0:
            break

        positions.append(
            index
        )

        start = (
            index
            + len(token)
        )

    return positions


def resolve_boundary(source_text):
    """
    Resolve the explicit boundary:

      <programme title>
      Hochschule
      <institution>
      Studienort
      <location>
      ...

    No external knowledge is used.

    Candidate boundary requirements:
    - title non-empty
    - institution non-empty
    - institution does not begin with punctuation
    - explicit later markers exist
    """

    loc_marker = "Studienort"
    degree_marker = "Abschluss"
    type_marker = "Studientyp"

    loc_pos = source_text.find(
        loc_marker
    )

    degree_pos = source_text.find(
        degree_marker
    )

    type_pos = source_text.find(
        type_marker
    )

    if (
        loc_pos < 0
        or degree_pos < 0
        or type_pos < 0
    ):
        return None

    candidates = []

    for h_pos in find_all(
        source_text,
        "Hochschule",
    ):
        if h_pos >= loc_pos:
            continue

        title = source_text[
            :h_pos
        ].strip()

        institution = source_text[
            h_pos + len("Hochschule"):
            loc_pos
        ].strip()

        if not title:
            continue

        if not institution:
            continue

        # Structural sanity only:
        # a parsed field should not begin with punctuation.
        if re.match(
            r'^[,;:.)\]}]',
            institution,
        ):
            continue

        candidates.append({
            "boundary": h_pos,
            "programmeTitle": title,
            "institutionName": institution,
        })

    if len(candidates) != 1:
        return {
            "resolved": False,
            "candidates": candidates,
        }

    return {
        "resolved": True,
        "candidate": candidates[0],
        "candidates": candidates,
    }


def main():
    print(
        "V5.240A — GERMANY HRK "
        "TITLE PARSER AMBIGUITY RESOLUTION"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:         0")
    print("  source modification:      0")
    print("  original staging edit:    0")
    print("  row deletion:             0")
    print("  title invention:          0")
    print("  provider inference:       0")
    print("  study-level inference:    0")
    print("  language inference:       0")
    print("  credits inference:        0")
    print()

    try:
        payload = load_json(
            INPUT_PATH
        )

        audit = load_json(
            AUDIT_PATH
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        audit.get("status")
        !=
        "GERMANY_HRK_MISSING_TITLE_OFFLINE_AUDIT_PASS"
    ):
        print(
            "FAIL: V5.240 audit pass not confirmed."
        )
        return 1

    rows = payload.get(
        "rows"
    )

    if not isinstance(rows, list):
        print(
            "FAIL: rows array missing."
        )
        return 1

    missing_indexes = [
        index
        for index, row
        in enumerate(rows)
        if not row.get(
            "programmeTitle"
        )
    ]

    if len(missing_indexes) != 1:
        print(
            "FAIL: expected exactly one missing title."
        )
        return 1

    index = missing_indexes[0]
    original = rows[index]

    source_text = original.get(
        "sourceText"
    )

    if not isinstance(
        source_text,
        str,
    ):
        print(
            "FAIL: anomaly sourceText missing."
        )
        return 1

    resolution = resolve_boundary(
        source_text
    )

    print("ANOMALY")
    print("-" * 78)

    print(
        f"Row index: {index}"
    )

    print(
        f"Detail URL: "
        f"{original.get('detailUrl')}"
    )

    print(
        f"Original title: "
        f"{original.get('programmeTitle')!r}"
    )

    print(
        f"Original institution: "
        f"{original.get('institutionName')!r}"
    )

    print()
    print("BOUNDARY CANDIDATES")
    print("-" * 78)

    for candidate in (
        resolution.get(
            "candidates",
            []
        )
        if resolution
        else []
    ):
        print(
            f"boundary={candidate['boundary']}"
        )
        print(
            f"title={candidate['programmeTitle']!r}"
        )
        print(
            f"institution={candidate['institutionName']!r}"
        )
        print()

    resolved = bool(
        resolution
        and resolution.get(
            "resolved"
        )
    )

    if resolved:
        candidate = resolution[
            "candidate"
        ]

        corrected_title = candidate[
            "programmeTitle"
        ]

        corrected_institution = candidate[
            "institutionName"
        ]

    else:
        corrected_title = None
        corrected_institution = None

    print("RESOLUTION")
    print("-" * 78)

    print(
        f"Resolved: {resolved}"
    )

    print(
        f"Programme title: "
        f"{corrected_title!r}"
    )

    print(
        f"Institution: "
        f"{corrected_institution!r}"
    )

    # ========================================================
    # DERIVED STAGING
    # ========================================================

    corrected_payload = copy.deepcopy(
        payload
    )

    corrected_rows = corrected_payload[
        "rows"
    ]

    if resolved:
        corrected_rows[
            index
        ][
            "programmeTitle"
        ] = corrected_title

        corrected_rows[
            index
        ][
            "institutionName"
        ] = corrected_institution

    remaining_missing_titles = sum(
        1
        for row in corrected_rows
        if not row.get(
            "programmeTitle"
        )
    )

    remaining_missing_institutions = sum(
        1
        for row in corrected_rows
        if not row.get(
            "institutionName"
        )
    )

    detail_urls = [
        row.get(
            "detailUrl"
        )
        for row in corrected_rows
    ]

    checks = {
        "rows_22686": (
            len(corrected_rows)
            == 22686
        ),

        "original_missing_titles_1": (
            len(missing_indexes)
            == 1
        ),

        "boundary_uniquely_resolved": (
            resolved
        ),

        "corrected_title_nonempty": (
            bool(
                corrected_title
            )
        ),

        "corrected_institution_nonempty": (
            bool(
                corrected_institution
            )
        ),

        "remaining_missing_titles_0": (
            remaining_missing_titles
            == 0
        ),

        "remaining_missing_institutions_0": (
            remaining_missing_institutions
            == 0
        ),

        "detail_urls_22686": (
            len(detail_urls)
            == 22686
        ),

        "unique_detail_urls_22686": (
            len(
                set(
                    detail_urls
                )
            )
            == 22686
        ),
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(failed)
        == 0
    )

    status = (
        "GERMANY_HRK_TITLE_PARSER_AMBIGUITY_RESOLVED"
        if quality_pass
        else
        "GERMANY_HRK_TITLE_PARSER_AMBIGUITY_NEEDS_REVIEW"
    )

    if quality_pass:
        corrected_payload[
            "version"
        ] = "V5.240A"

        corrected_payload[
            "parserCorrections"
        ] = [
            {
                "rowIndex": index,
                "detailUrl": original.get(
                    "detailUrl"
                ),
                "reason":
                    "explicit Hochschule field-boundary ambiguity",
                "originalProgrammeTitle":
                    original.get(
                        "programmeTitle"
                    ),
                "originalInstitutionName":
                    original.get(
                        "institutionName"
                    ),
                "correctedProgrammeTitle":
                    corrected_title,
                "correctedInstitutionName":
                    corrected_institution,
                "inference":
                    False,
            }
        ]

        OUTPUT_PATH.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        OUTPUT_PATH.write_text(
            json.dumps(
                corrected_payload,
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

    report = {
        "version": "V5.240A",
        "country": "Germany",
        "countryCode": "DE",

        "input": str(
            INPUT_PATH
        ),

        "output": (
            str(
                OUTPUT_PATH
            )
            if quality_pass
            else None
        ),

        "anomaly": {
            "rowIndex": index,
            "detailUrl":
                original.get(
                    "detailUrl"
                ),
            "sourceText":
                source_text,
            "originalProgrammeTitle":
                original.get(
                    "programmeTitle"
                ),
            "originalInstitutionName":
                original.get(
                    "institutionName"
                ),
        },

        "resolution": (
            resolution
        ),

        "correctedProgrammeTitle": (
            corrected_title
        ),

        "correctedInstitutionName": (
            corrected_institution
        ),

        "remainingMissingTitles": (
            remaining_missing_titles
        ),

        "remainingMissingInstitutions": (
            remaining_missing_institutions
        ),

        "checks": checks,
        "failedChecks": failed,
        "qualityPass": quality_pass,
        "status": status,

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "originalStagingModified": False,
            "rowDeletion": 0,
            "titleInvention": 0,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "creditsInference": False,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
        },
    }

    REPORT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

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

    if quality_pass:
        print(
            f"Corrected staging: "
            f"{OUTPUT_PATH}"
        )

    print(
        f"Report: "
        f"{REPORT_PATH}"
    )

    print()
    print("NO NETWORK REQUEST PERFORMED.")
    print("NO ORIGINAL DATASET MODIFIED.")
    print("NO ROW DELETED.")
    print("NO TITLE INVENTED.")
    print("NO PROVIDER INFERRED.")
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
