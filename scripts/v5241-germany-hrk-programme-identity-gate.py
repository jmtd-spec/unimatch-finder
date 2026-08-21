#!/usr/bin/env python3

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlparse


# ============================================================
# V5.241 — GERMANY HRK PROGRAMME IDENTITY GATE
#
# PRECONDITION:
# V5.240A =
# GERMANY_HRK_TITLE_PARSER_AMBIGUITY_RESOLVED
#
# INPUT:
# scripts/data/v5-staging/
# germany-hrk-programmes-v5240a.json
#
# PURPOSE:
# Validate a lossless programme identity policy using only
# explicit Hochschulkompass source information.
#
# CANDIDATE PROGRAMME IDENTITY:
# - exact explicit HRK detailUrl
#
# IMPORTANT:
# - ZERO title-based merge
# - ZERO institution-based merge
# - ZERO fuzzy matching
# - ZERO row deletion
# - ZERO offering deduplication
# - provider = explicit institutionName only
# - provider code inference FORBIDDEN
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO normalization
# - ZERO programme merge
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO language inference
# - ZERO credits inference
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE FR
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================


INPUT_PATH = Path(
    "scripts/data/v5-staging/"
    "germany-hrk-programmes-v5240a.json"
)

PREVIOUS_REPORT = Path(
    "scripts/data/v5-discovery/"
    "v5240a-germany-hrk-title-parser-ambiguity-resolution.json"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5241-germany-hrk-programme-identity-gate.json"
)

EXPECTED_ROWS = 22686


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


def missing(value):
    return (
        value is None
        or (
            isinstance(value, str)
            and not value.strip()
        )
    )


def main():
    print(
        "V5.241 — GERMANY HRK "
        "PROGRAMME IDENTITY GATE"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:        0")
    print("  source modification:     0")
    print("  staging modification:    0")
    print("  normalization:           0")
    print("  programme merge:         0")
    print("  row deletion:            0")
    print("  offering deduplication:  0")
    print("  provider inference:      0")
    print("  study-level inference:   0")
    print("  language inference:      0")
    print("  credits inference:       0")
    print()

    try:
        payload = load_json(
            INPUT_PATH
        )

        previous = load_json(
            PREVIOUS_REPORT
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        previous.get("status")
        !=
        "GERMANY_HRK_TITLE_PARSER_AMBIGUITY_RESOLVED"
    ):
        print(
            "FAIL: V5.240A pass not confirmed."
        )
        return 1

    rows = payload.get(
        "rows"
    )

    if not isinstance(rows, list):
        print(
            "FAIL: staging rows array missing."
        )
        return 1

    # ========================================================
    # CORE IDENTITY
    # ========================================================

    detail_urls = [
        row.get(
            "detailUrl"
        )
        for row in rows
    ]

    detail_counter = Counter(
        detail_urls
    )

    duplicate_detail_urls = {
        url: count
        for url, count
        in detail_counter.items()
        if count > 1
    }

    missing_detail_urls = sum(
        1
        for value in detail_urls
        if missing(value)
    )

    unique_detail_urls = len(
        {
            value
            for value in detail_urls
            if not missing(value)
        }
    )

    # ========================================================
    # EXPLICIT PATH TOKEN AUDIT
    #
    # Audit only. Token is NOT substituted for detailUrl.
    # ========================================================

    path_tokens = []

    token_parse_failures = []

    for index, row in enumerate(
        rows
    ):
        url = row.get(
            "detailUrl"
        )

        if missing(url):
            token_parse_failures.append(
                index
            )
            path_tokens.append(
                None
            )
            continue

        path = urlparse(
            url
        ).path

        parts = [
            part
            for part in path.split("/")
            if part
        ]

        token = None

        if "pn" in parts:
            pn_index = parts.index(
                "pn"
            )

            if (
                pn_index + 1
                < len(parts)
            ):
                token = parts[
                    pn_index + 1
                ]

                if token.endswith(
                    ".html"
                ):
                    token = token[
                        :-5
                    ]

        if not token:
            token_parse_failures.append(
                index
            )

        path_tokens.append(
            token
        )

    token_counter = Counter(
        token
        for token in path_tokens
        if token
    )

    duplicate_tokens = {
        token: count
        for token, count
        in token_counter.items()
        if count > 1
    }

    # ========================================================
    # SOURCE FIELD COMPLETENESS
    # ========================================================

    missing_titles = sum(
        1
        for row in rows
        if missing(
            row.get(
                "programmeTitle"
            )
        )
    )

    missing_institutions = sum(
        1
        for row in rows
        if missing(
            row.get(
                "institutionName"
            )
        )
    )

    missing_locations = sum(
        1
        for row in rows
        if missing(
            row.get(
                "studyLocation"
            )
        )
    )

    missing_degrees = sum(
        1
        for row in rows
        if missing(
            row.get(
                "degree"
            )
        )
    )

    missing_study_types = sum(
        1
        for row in rows
        if missing(
            row.get(
                "studyType"
            )
        )
    )

    missing_study_forms = sum(
        1
        for row in rows
        if missing(
            row.get(
                "studyForm"
            )
        )
    )

    # ========================================================
    # TITLE / PROVIDER MULTIPLICITY
    #
    # This is descriptive only.
    # No merge is performed.
    # ========================================================

    title_groups = defaultdict(
        list
    )

    provider_groups = defaultdict(
        list
    )

    title_provider_groups = defaultdict(
        list
    )

    for index, row in enumerate(
        rows
    ):
        title = row.get(
            "programmeTitle"
        )

        provider = row.get(
            "institutionName"
        )

        title_groups[
            title
        ].append(
            index
        )

        provider_groups[
            provider
        ].append(
            index
        )

        title_provider_groups[
            (
                title,
                provider,
            )
        ].append(
            index
        )

    repeated_title_groups = sum(
        1
        for indexes in title_groups.values()
        if len(indexes) > 1
    )

    repeated_title_rows = sum(
        len(indexes)
        for indexes in title_groups.values()
        if len(indexes) > 1
    )

    repeated_title_provider_groups = sum(
        1
        for indexes
        in title_provider_groups.values()
        if len(indexes) > 1
    )

    repeated_title_provider_rows = sum(
        len(indexes)
        for indexes
        in title_provider_groups.values()
        if len(indexes) > 1
    )

    # Same title across multiple providers.
    providers_by_title = defaultdict(
        set
    )

    for row in rows:
        providers_by_title[
            row.get(
                "programmeTitle"
            )
        ].add(
            row.get(
                "institutionName"
            )
        )

    multi_provider_title_groups = sum(
        1
        for providers
        in providers_by_title.values()
        if len(providers) > 1
    )

    # ========================================================
    # PROVIDERS / LOCATIONS / DEGREES
    # ========================================================

    unique_institutions = len(
        {
            row.get(
                "institutionName"
            )
            for row in rows
            if not missing(
                row.get(
                    "institutionName"
                )
            )
        }
    )

    unique_locations = len(
        {
            row.get(
                "studyLocation"
            )
            for row in rows
            if not missing(
                row.get(
                    "studyLocation"
                )
            )
        }
    )

    degree_counts = Counter(
        row.get(
            "degree"
        )
        for row in rows
    )

    study_type_counts = Counter(
        row.get(
            "studyType"
        )
        for row in rows
    )

    study_form_counts = Counter(
        row.get(
            "studyForm"
        )
        for row in rows
    )

    # ========================================================
    # FINAL POLICY
    # ========================================================

    proposed_policy = {
        "programmeIdentity":
            "exact explicit HRK detailUrl",

        "programmeObjects":
            "one object per explicit detailUrl",

        "providerIdentity":
            "explicit institutionName only",

        "providerCode":
            None,

        "programmeMerge":
            "FORBIDDEN",

        "titleBasedMerge":
            "FORBIDDEN",

        "institutionBasedMerge":
            "FORBIDDEN",

        "offeringDeduplication":
            "FORBIDDEN",

        "studyLevel":
            "preserve explicit studyType exactly",

        "degree":
            "preserve explicit degree exactly",

        "studyForm":
            "preserve explicit studyForm exactly",

        "studyLanguage":
            None,

        "credits":
            None,
    }

    checks = {
        "rows_22686": (
            len(rows)
            == EXPECTED_ROWS
        ),

        "missing_detail_urls_0": (
            missing_detail_urls
            == 0
        ),

        "unique_detail_urls_22686": (
            unique_detail_urls
            == EXPECTED_ROWS
        ),

        "duplicate_detail_urls_0": (
            len(
                duplicate_detail_urls
            )
            == 0
        ),

        "missing_titles_0": (
            missing_titles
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

        "token_parse_failures_0": (
            len(
                token_parse_failures
            )
            == 0
        ),

        "unique_path_tokens_22686": (
            len(
                token_counter
            )
            == EXPECTED_ROWS
        ),

        "duplicate_path_tokens_0": (
            len(
                duplicate_tokens
            )
            == 0
        ),

        "detail_url_identity_safe": (
            unique_detail_urls
            == EXPECTED_ROWS
            and missing_detail_urls
            == 0
            and len(
                duplicate_detail_urls
            )
            == 0
        ),
    }

    failed = [
        key
        for key, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(failed)
        == 0
    )

    status = (
        "GERMANY_HRK_PROGRAMME_IDENTITY_GATE_PASS"
        if quality_pass
        else
        "GERMANY_HRK_PROGRAMME_IDENTITY_GATE_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.241",
        "country": "Germany",
        "countryCode": "DE",

        "input": str(
            INPUT_PATH
        ),

        "identity": {
            "rows": len(
                rows
            ),

            "uniqueDetailUrls": (
                unique_detail_urls
            ),

            "missingDetailUrls": (
                missing_detail_urls
            ),

            "duplicateDetailUrls": (
                len(
                    duplicate_detail_urls
                )
            ),

            "pathTokensParsed": (
                len(
                    token_counter
                )
            ),

            "tokenParseFailures": (
                len(
                    token_parse_failures
                )
            ),

            "duplicatePathTokens": (
                len(
                    duplicate_tokens
                )
            ),
        },

        "completeness": {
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

            "missingStudyTypes": (
                missing_study_types
            ),

            "missingStudyForms": (
                missing_study_forms
            ),
        },

        "multiplicity": {
            "uniqueInstitutions": (
                unique_institutions
            ),

            "uniqueLocations": (
                unique_locations
            ),

            "repeatedTitleGroups": (
                repeated_title_groups
            ),

            "repeatedTitleRows": (
                repeated_title_rows
            ),

            "repeatedTitleProviderGroups": (
                repeated_title_provider_groups
            ),

            "repeatedTitleProviderRows": (
                repeated_title_provider_rows
            ),

            "multiProviderTitleGroups": (
                multi_provider_title_groups
            ),
        },

        "degreeCounts": dict(
            degree_counts
        ),

        "studyTypeCounts": dict(
            study_type_counts
        ),

        "studyFormCounts": dict(
            study_form_counts
        ),

        "proposedPolicy": (
            proposed_policy
        ),

        "checks": checks,
        "failedChecks": failed,
        "qualityPass": quality_pass,
        "status": status,

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "stagingModified": False,
            "normalization": False,
            "programmeMerge": 0,
            "rowDeletion": 0,
            "offeringDeduplication": 0,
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

    OUT_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT_PATH.write_text(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    # ========================================================
    # TERMINAL
    # ========================================================

    print("IDENTITY")
    print("-" * 78)

    print(
        f"Rows: {len(rows)}"
    )

    print(
        "Unique detail URLs: "
        f"{unique_detail_urls}"
    )

    print(
        "Missing detail URLs: "
        f"{missing_detail_urls}"
    )

    print(
        "Duplicate detail URLs: "
        f"{len(duplicate_detail_urls)}"
    )

    print(
        "Parsed path tokens: "
        f"{len(token_counter)}"
    )

    print(
        "Token parse failures: "
        f"{len(token_parse_failures)}"
    )

    print(
        "Duplicate path tokens: "
        f"{len(duplicate_tokens)}"
    )

    print()
    print("SOURCE COMPLETENESS")
    print("-" * 78)

    print(
        f"Missing titles: {missing_titles}"
    )

    print(
        "Missing institutions: "
        f"{missing_institutions}"
    )

    print(
        f"Missing locations: {missing_locations}"
    )

    print(
        f"Missing degrees: {missing_degrees}"
    )

    print(
        f"Missing study types: {missing_study_types}"
    )

    print(
        f"Missing study forms: {missing_study_forms}"
    )

    print()
    print("MULTIPLICITY")
    print("-" * 78)

    print(
        f"Unique institutions: "
        f"{unique_institutions}"
    )

    print(
        f"Unique locations: "
        f"{unique_locations}"
    )

    print(
        "Repeated title groups: "
        f"{repeated_title_groups}"
    )

    print(
        "Repeated title/provider groups: "
        f"{repeated_title_provider_groups}"
    )

    print(
        "Same title across multiple providers: "
        f"{multi_provider_title_groups}"
    )

    print()
    print("PROPOSED POLICY")
    print("-" * 78)

    print(
        "Programme identity: exact explicit HRK detailUrl"
    )

    print(
        "Programme merge: FORBIDDEN"
    )

    print(
        "Provider identity: explicit institutionName only"
    )

    print(
        "Provider code inference: FORBIDDEN"
    )

    print(
        "Study type: preserve explicit value"
    )

    print(
        "Degree: preserve explicit value"
    )

    print(
        "Study form: preserve explicit value"
    )

    print(
        "Study language: null"
    )

    print(
        "Credits: null"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for key, passed in (
        checks.items()
    ):
        print(
            f"{'PASS' if passed else 'FAIL'} "
            f"| {key}"
        )

    print()
    print(
        f"Failed checks: {len(failed)}"
    )

    print(
        f"Quality pass: {quality_pass}"
    )

    print(
        f"Status: {status}"
    )

    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("NO NETWORK REQUEST PERFORMED.")
    print("NO PROGRAMME MERGED.")
    print("NO ROW DELETED.")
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
