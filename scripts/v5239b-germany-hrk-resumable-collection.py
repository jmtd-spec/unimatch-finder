#!/usr/bin/env python3

import importlib.util
import json
import math
import sys
from pathlib import Path


# ============================================================
# V5.239B — GERMANY HRK RESUMABLE NATIONAL COLLECTION
#
# BASE:
# Reuses the validated V5.239 parser/network contract.
#
# CHANGES VS V5.239:
# - checkpoint every 10 completed pages
# - automatic resume
# - structurally complete dataset persisted even if
#   exactly one or more programme titles are null
# - title null DOES NOT delete row
# - title null DOES NOT trigger inference
#
# HARD GATES:
# - sequential explicit pagination ONLY
# - ZERO invented /pn/ tokens
# - ZERO redirects
# - ZERO retries
# - ZERO programme-detail requests
# - ZERO AJAX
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


BASE_SCRIPT = Path(
    "scripts/"
    "v5239-germany-hrk-national-result-collection.py"
)

CHECKPOINT_PATH = Path(
    "scripts/data/v5-state/"
    "germany-hrk-v5239b-checkpoint.json"
)

RAW_PATH = Path(
    "scripts/data/v5-raw/"
    "germany-hrk-v5239b.json"
)

STAGING_PATH = Path(
    "scripts/data/v5-staging/"
    "germany-hrk-programmes-v5239b.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5239b-germany-hrk-resumable-collection.json"
)

CHECKPOINT_EVERY = 10


def load_base_module():
    if not BASE_SCRIPT.exists():
        raise RuntimeError(
            f"missing validated base script: {BASE_SCRIPT}"
        )

    spec = importlib.util.spec_from_file_location(
        "v5239_base",
        BASE_SCRIPT,
    )

    if spec is None or spec.loader is None:
        raise RuntimeError(
            "could not load V5.239 module"
        )

    module = importlib.util.module_from_spec(
        spec
    )

    spec.loader.exec_module(
        module
    )

    return module


def write_json(path, payload):
    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    path.write_text(
        json.dumps(
            payload,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


def write_checkpoint(
    *,
    total_expected,
    pages_expected,
    last_completed_page,
    next_url,
    rows,
    page_reports,
):
    payload = {
        "version": "V5.239B",
        "country": "Germany",
        "countryCode": "DE",

        "totalExpected": (
            total_expected
        ),

        "pagesExpected": (
            pages_expected
        ),

        "lastCompletedPage": (
            last_completed_page
        ),

        "nextUrl": (
            next_url
        ),

        "rows": rows,

        "pageReports": (
            page_reports
        ),
    }

    write_json(
        CHECKPOINT_PATH,
        payload,
    )


def load_checkpoint():
    if not CHECKPOINT_PATH.exists():
        return None

    return json.loads(
        CHECKPOINT_PATH.read_text(
            encoding="utf-8"
        )
    )


def main():
    print(
        "V5.239B — GERMANY HRK "
        "RESUMABLE NATIONAL COLLECTION"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print(
        "  pagination tokens:       EXPLICIT HTML ONLY"
    )
    print(
        "  sequence:                CURRENT PAGE -> NEXT"
    )
    print(
        "  redirects:               0"
    )
    print(
        "  retries:                 0"
    )
    print(
        "  detail requests:         0"
    )
    print(
        "  AJAX requests:           0"
    )
    print(
        "  provider inference:      0"
    )
    print(
        "  level inference:         0"
    )
    print(
        "  language inference:      0"
    )
    print(
        "  credits inference:       0"
    )
    print(
        "  normalization:           0"
    )
    print(
        f"  checkpoint interval:     {CHECKPOINT_EVERY} pages"
    )
    print()

    try:
        base = load_base_module()

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    FIRST_URL = base.FIRST_URL
    PAGE_SIZE = base.PAGE_SIZE

    request_page = (
        base.request_page
    )

    parse_count = (
        base.parse_count
    )

    ResultParser = (
        base.ResultParser
    )

    explicit_fields = (
        base.explicit_fields
    )

    detail_url = (
        base.detail_url
    )

    next_page_url = (
        base.next_page_url
    )

    # ========================================================
    # RESUME OR FRESH START
    # ========================================================

    checkpoint = load_checkpoint()

    if checkpoint is not None:
        total_expected = int(
            checkpoint[
                "totalExpected"
            ]
        )

        pages_expected = int(
            checkpoint[
                "pagesExpected"
            ]
        )

        last_completed_page = int(
            checkpoint[
                "lastCompletedPage"
            ]
        )

        all_rows = checkpoint.get(
            "rows",
            [],
        )

        page_reports = (
            checkpoint.get(
                "pageReports",
                [],
            )
        )

        current_page = (
            last_completed_page
            + 1
        )

        current_url = checkpoint.get(
            "nextUrl"
        )

        if (
            current_page
            <= pages_expected
            and not current_url
        ):
            print(
                "FAIL: checkpoint has no nextUrl."
            )
            return 1

        print("RESUME")
        print("-" * 78)
        print(
            "Checkpoint: "
            f"{CHECKPOINT_PATH}"
        )
        print(
            "Last completed page: "
            f"{last_completed_page}"
        )
        print(
            "Resume page: "
            f"{current_page}"
        )
        print(
            "Existing rows: "
            f"{len(all_rows)}"
        )
        print(
            "Expected total: "
            f"{total_expected}"
        )
        print(
            "Expected pages: "
            f"{pages_expected}"
        )
        print()

        if (
            current_page
            > pages_expected
        ):
            current_html = None

        else:
            print(
                f"Loading resume page "
                f"{current_page}..."
            )

            current_html = (
                request_page(
                    current_url
                )
            )

    else:
        print("FRESH START")
        print("-" * 78)

        current_page = 1
        current_url = FIRST_URL

        current_html = (
            request_page(
                FIRST_URL
            )
        )

        first_count = (
            parse_count(
                current_html
            )
        )

        if not first_count:
            print(
                "FAIL: first-page count missing."
            )
            return 1

        total_expected = int(
            first_count[
                "total"
            ]
        )

        pages_expected = math.ceil(
            total_expected
            / PAGE_SIZE
        )

        all_rows = []
        page_reports = []

        print(
            f"Initial total: "
            f"{total_expected}"
        )

        print(
            f"Page size: "
            f"{PAGE_SIZE}"
        )

        print(
            f"Expected pages: "
            f"{pages_expected}"
        )

        print()

    # ========================================================
    # COLLECTION
    # ========================================================

    while (
        current_page
        <= pages_expected
    ):
        count = parse_count(
            current_html
        )

        if not count:
            print(
                "FAIL: count missing "
                f"on page {current_page}"
            )

            return 1

        if (
            int(count["total"])
            != total_expected
        ):
            print(
                "FAIL: catalogue total "
                "changed during collection: "
                f"{total_expected} -> "
                f"{count['total']}"
            )

            # Existing checkpoint remains untouched.
            return 1

        parser = ResultParser()

        parser.feed(
            current_html
        )

        cards = parser.results

        expected_this_page = (
            PAGE_SIZE
            if current_page
            < pages_expected
            else (
                total_expected
                - PAGE_SIZE
                * (
                    pages_expected
                    - 1
                )
            )
        )

        if (
            len(cards)
            != expected_this_page
        ):
            print(
                "FAIL: page "
                f"{current_page} "
                "expected "
                f"{expected_this_page} cards, "
                f"got {len(cards)}"
            )

            return 1

        page_start = len(
            all_rows
        )

        for index, card in enumerate(
            cards,
            1,
        ):
            url = detail_url(
                card
            )

            if url is None:
                print(
                    "FAIL: page "
                    f"{current_page} "
                    f"card {index} "
                    "has no unique detail URL"
                )

                return 1

            fields = explicit_fields(
                card[
                    "sourceText"
                ]
            )

            # IMPORTANT:
            # programmeTitle may remain None.
            # Nothing is invented here.
            all_rows.append({
                "sourcePage": (
                    current_page
                ),

                "sourcePosition": (
                    index
                ),

                "sourceText": (
                    card[
                        "sourceText"
                    ]
                ),

                "detailUrl": (
                    url
                ),

                **fields,
            })

        page_reports.append({
            "page": (
                current_page
            ),

            "url": (
                current_url
            ),

            "from": int(
                count[
                    "from"
                ]
            ),

            "to": int(
                count[
                    "to"
                ]
            ),

            "records": (
                len(cards)
            ),

            "rowOffset": (
                page_start
            ),
        })

        # ====================================================
        # DISCOVER NEXT EXPLICIT URL BEFORE CHECKPOINT
        # ====================================================

        if (
            current_page
            == pages_expected
        ):
            next_url = None

        else:
            next_url = next_page_url(
                current_html,
                current_page,
                current_url,
            )

            if next_url is None:
                print(
                    "FAIL: no unique explicit "
                    f"link for page "
                    f"{current_page + 1}"
                )

                return 1

        # ====================================================
        # CHECKPOINT
        # ====================================================

        if (
            current_page
            % CHECKPOINT_EVERY
            == 0
            or current_page
            == pages_expected
        ):
            write_checkpoint(
                total_expected=(
                    total_expected
                ),

                pages_expected=(
                    pages_expected
                ),

                last_completed_page=(
                    current_page
                ),

                next_url=(
                    next_url
                ),

                rows=(
                    all_rows
                ),

                page_reports=(
                    page_reports
                ),
            )

            print(
                "CHECKPOINT | "
                f"page="
                f"{current_page}/"
                f"{pages_expected} | "
                f"rows="
                f"{len(all_rows)}"
            )

        # ====================================================
        # FINISH OR FETCH NEXT PAGE
        # ====================================================

        if (
            current_page
            == pages_expected
        ):
            break

        current_page += 1
        current_url = (
            next_url
        )

        current_html = (
            request_page(
                current_url
            )
        )

    # ========================================================
    # FINAL QA
    # ========================================================

    detail_urls = [
        row[
            "detailUrl"
        ]
        for row in all_rows
    ]

    unique_detail_urls = set(
        detail_urls
    )

    duplicate_detail_excess = (
        len(detail_urls)
        - len(
            unique_detail_urls
        )
    )

    missing_titles = sum(
        1
        for row in all_rows
        if not row.get(
            "programmeTitle"
        )
    )

    missing_institutions = sum(
        1
        for row in all_rows
        if not row.get(
            "institutionName"
        )
    )

    missing_locations = sum(
        1
        for row in all_rows
        if not row.get(
            "studyLocation"
        )
    )

    missing_degrees = sum(
        1
        for row in all_rows
        if not row.get(
            "degree"
        )
    )

    incomplete_parses = sum(
        1
        for row in all_rows
        if not row.get(
            "parseComplete"
        )
    )

    # ========================================================
    # STRUCTURAL VS SEMANTIC QUALITY
    # ========================================================

    structural_checks = {
        "rows_match_initial_total": (
            len(all_rows)
            == total_expected
        ),

        "pages_match_expected": (
            len(page_reports)
            == pages_expected
        ),

        "detail_urls_unique": (
            len(
                unique_detail_urls
            )
            == total_expected
        ),

        "duplicate_detail_url_excess_0": (
            duplicate_detail_excess
            == 0
        ),

        "missing_institutions_0": (
            missing_institutions
            == 0
        ),

        "missing_locations_0": (
            missing_locations
            == 0
        ),

        "missing_degrees_0": (
            missing_degrees
            == 0
        ),

        "incomplete_card_parses_0": (
            incomplete_parses
            == 0
        ),
    }

    semantic_checks = {
        "missing_titles_0": (
            missing_titles
            == 0
        ),
    }

    structural_failed = [
        name
        for name, passed
        in structural_checks.items()
        if not passed
    ]

    semantic_failed = [
        name
        for name, passed
        in semantic_checks.items()
        if not passed
    ]

    structural_pass = (
        len(
            structural_failed
        )
        == 0
    )

    semantic_pass = (
        len(
            semantic_failed
        )
        == 0
    )

    # ========================================================
    # PERSIST COMPLETE STRUCTURAL DATASET
    # ========================================================

    if structural_pass:
        raw_payload = {
            "version": (
                "V5.239B"
            ),

            "country": (
                "Germany"
            ),

            "countryCode": (
                "DE"
            ),

            "source": {
                "producer": (
                    "Hochschulrektorenkonferenz (HRK)"
                ),

                "system": (
                    "Hochschulkompass"
                ),

                "firstUrl": (
                    FIRST_URL
                ),
            },

            "initialTotal": (
                total_expected
            ),

            "pages": (
                page_reports
            ),

            "rows": [
                {
                    "sourcePage": (
                        row[
                            "sourcePage"
                        ]
                    ),

                    "sourcePosition": (
                        row[
                            "sourcePosition"
                        ]
                    ),

                    "sourceText": (
                        row[
                            "sourceText"
                        ]
                    ),

                    "detailUrl": (
                        row[
                            "detailUrl"
                        ]
                    ),
                }
                for row in all_rows
            ],
        }

        staging_payload = {
            "version": (
                "V5.239B"
            ),

            "country": (
                "Germany"
            ),

            "countryCode": (
                "DE"
            ),

            "source": {
                "producer": (
                    "Hochschulrektorenkonferenz (HRK)"
                ),

                "system": (
                    "Hochschulkompass"
                ),
            },

            "rows": (
                all_rows
            ),
        }

        write_json(
            RAW_PATH,
            raw_payload,
        )

        write_json(
            STAGING_PATH,
            staging_payload,
        )

    # ========================================================
    # STATUS
    # ========================================================

    if (
        structural_pass
        and semantic_pass
    ):
        status = (
            "GERMANY_HRK_NATIONAL_COLLECTION_PASS"
        )

    elif structural_pass:
        status = (
            "GERMANY_HRK_NATIONAL_COLLECTION_PASS_WITH_REVIEW"
        )

    else:
        status = (
            "GERMANY_HRK_NATIONAL_COLLECTION_FAILED"
        )

    report = {
        "version": (
            "V5.239B"
        ),

        "country": (
            "Germany"
        ),

        "countryCode": (
            "DE"
        ),

        "collection": {
            "initialTotal": (
                total_expected
            ),

            "pagesExpected": (
                pages_expected
            ),

            "pagesCollected": (
                len(
                    page_reports
                )
            ),

            "records": (
                len(
                    all_rows
                )
            ),

            "uniqueDetailUrls": (
                len(
                    unique_detail_urls
                )
            ),

            "duplicateDetailUrlExcess": (
                duplicate_detail_excess
            ),
        },

        "qa": {
            "missingTitles": (
                missing_titles
            ),

            "missingInstitutions": (
                missing_institutions
            ),

            "missingLocations": (
                missing_locations
            ),

            "missingDegrees": (
                missing_degrees
            ),

            "incompleteCardParses": (
                incomplete_parses
            ),
        },

        "structuralChecks": (
            structural_checks
        ),

        "semanticChecks": (
            semantic_checks
        ),

        "structuralFailedChecks": (
            structural_failed
        ),

        "semanticFailedChecks": (
            semantic_failed
        ),

        "structuralPass": (
            structural_pass
        ),

        "semanticPass": (
            semantic_pass
        ),

        "status": (
            status
        ),

        "constraints": {
            "redirects": 0,
            "retries": 0,
            "inventedPaginationTokens": 0,
            "detailRequests": 0,
            "ajaxRequests": 0,
            "providerInference": False,
            "studyLevelInference": False,
            "studyLanguageInference": False,
            "creditsInference": False,
            "normalization": False,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
        },
    }

    write_json(
        REPORT_PATH,
        report,
    )

    # ========================================================
    # TERMINAL
    # ========================================================

    print()
    print("COLLECTION")
    print("-" * 78)

    print(
        f"Initial total: "
        f"{total_expected}"
    )

    print(
        f"Pages collected: "
        f"{len(page_reports)}"
    )

    print(
        f"Records: "
        f"{len(all_rows)}"
    )

    print(
        f"Unique detail URLs: "
        f"{len(unique_detail_urls)}"
    )

    print(
        "Duplicate detail URL excess: "
        f"{duplicate_detail_excess}"
    )

    print()
    print("CORE QA")
    print("-" * 78)

    print(
        f"Missing titles: "
        f"{missing_titles}"
    )

    print(
        f"Missing institutions: "
        f"{missing_institutions}"
    )

    print(
        f"Missing locations: "
        f"{missing_locations}"
    )

    print(
        f"Missing degrees: "
        f"{missing_degrees}"
    )

    print(
        f"Incomplete card parses: "
        f"{incomplete_parses}"
    )

    print()
    print("STRUCTURAL CHECKS")
    print("-" * 78)

    for name, passed in (
        structural_checks.items()
    ):
        print(
            f"{'PASS' if passed else 'FAIL'} "
            f"| {name}"
        )

    print()
    print("SEMANTIC CHECKS")
    print("-" * 78)

    for name, passed in (
        semantic_checks.items()
    ):
        print(
            f"{'PASS' if passed else 'FAIL'} "
            f"| {name}"
        )

    print()
    print(
        f"Structural pass: "
        f"{structural_pass}"
    )

    print(
        f"Semantic pass: "
        f"{semantic_pass}"
    )

    print(
        f"Status: "
        f"{status}"
    )

    if structural_pass:
        print(
            f"Raw: {RAW_PATH}"
        )

        print(
            f"Staging: {STAGING_PATH}"
        )

    print(
        f"Checkpoint: "
        f"{CHECKPOINT_PATH}"
    )

    print(
        f"Report: "
        f"{REPORT_PATH}"
    )

    print()
    print(
        "NO pagination token invented."
    )

    print(
        "NO programme detail requested."
    )

    print(
        "NO title inferred."
    )

    print(
        "NO row deleted."
    )

    print(
        "NO provider inferred."
    )

    print(
        "NO study level inferred."
    )

    print(
        "NO study language inferred."
    )

    print(
        "NO credits inferred."
    )

    print(
        "NO normalization performed."
    )

    print(
        "NO frozen country touched."
    )

    return (
        0
        if structural_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(
        main()
    )
