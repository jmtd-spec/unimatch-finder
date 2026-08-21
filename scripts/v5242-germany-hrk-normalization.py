#!/usr/bin/env python3

import json
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse


# ============================================================
# V5.242 — GERMANY HRK NORMALIZATION
#
# PRECONDITION:
# V5.241 =
# GERMANY_HRK_PROGRAMME_IDENTITY_GATE_PASS
#
# POLICY:
# - programme identity = exact explicit HRK detailUrl
# - one programme object per HRK detailUrl
# - programme merge FORBIDDEN
# - title merge FORBIDDEN
# - provider identity = explicit institutionName
# - provider code = null
# - study location preserved explicitly
# - degree preserved exactly
# - studyType preserved exactly
# - studyForm preserved exactly
# - study language = null
# - credits = null
# - provider inference FORBIDDEN
# - study-level inference FORBIDDEN
# - language inference FORBIDDEN
# - credits inference FORBIDDEN
#
# HARD GATES:
# - ZERO network
# - ZERO source modification
# - ZERO staging modification
# - ZERO row deletion
# - ZERO programme merge
# - ZERO provider inference
# - ZERO study-level inference
# - ZERO study-language inference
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

IDENTITY_REPORT = Path(
    "scripts/data/v5-discovery/"
    "v5241-germany-hrk-programme-identity-gate.json"
)

OUTPUT_PATH = Path(
    "scripts/data/v5-normalized/"
    "germany-programmes-v5242.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5242-germany-hrk-normalization-report.json"
)

EXPECTED_PROGRAMMES = 22686
EXPECTED_PROVIDERS = 424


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


def source_token(detail_url):
    """
    Extract explicit HRK /pn/<token>.html component.

    This is preserved as source metadata only.
    Canonical programme identity remains the exact detailUrl.
    """

    if missing(detail_url):
        return None

    parts = [
        part
        for part in urlparse(
            detail_url
        ).path.split("/")
        if part
    ]

    if "pn" not in parts:
        return None

    index = parts.index(
        "pn"
    )

    if index + 1 >= len(parts):
        return None

    token = parts[
        index + 1
    ]

    if token.endswith(
        ".html"
    ):
        token = token[
            :-5
        ]

    return (
        token
        if token
        else None
    )


def main():
    print(
        "V5.242 — GERMANY HRK NORMALIZATION"
    )
    print("=" * 78)

    print()
    print("NORMALIZATION RULES:")
    print(
        "  programme identity:       exact explicit HRK detailUrl"
    )
    print(
        "  programmes expected:      22686"
    )
    print(
        "  programme merge:          FORBIDDEN"
    )
    print(
        "  provider identity:        explicit institutionName"
    )
    print(
        "  provider code inference:  FORBIDDEN"
    )
    print(
        "  study-level inference:    FORBIDDEN"
    )
    print(
        "  study-language inference: FORBIDDEN"
    )
    print(
        "  credits inference:        FORBIDDEN"
    )
    print(
        "  Germany freeze:           FORBIDDEN HERE"
    )
    print()

    try:
        staging = load_json(
            INPUT_PATH
        )

        identity = load_json(
            IDENTITY_REPORT
        )

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if (
        identity.get("status")
        !=
        "GERMANY_HRK_PROGRAMME_IDENTITY_GATE_PASS"
    ):
        print(
            "FAIL: V5.241 identity gate not confirmed."
        )
        return 1

    rows = staging.get(
        "rows"
    )

    if not isinstance(
        rows,
        list,
    ):
        print(
            "FAIL: staging rows array missing."
        )
        return 1

    # ========================================================
    # NORMALIZE LOSSLESSLY
    # ========================================================

    programmes = []

    for row in rows:
        detail_url = row.get(
            "detailUrl"
        )

        programme = {
            # Canonical identity = explicit source identity.
            "programmeId": (
                detail_url
            ),

            "countryCode": "DE",
            "country": "Germany",

            "name": row.get(
                "programmeTitle"
            ),

            # Preserve explicit source classification only.
            "degree": row.get(
                "degree"
            ),

            "studyType": row.get(
                "studyType"
            ),

            "studyForm": row.get(
                "studyForm"
            ),

            # Explicitly not inferred.
            "studyLevel": None,
            "studyLanguage": None,
            "credits": None,

            "provider": {
                "providerId": None,
                "name": row.get(
                    "institutionName"
                ),
                "sourceIdentityType":
                    "explicit_name",
            },

            "location": {
                "name": row.get(
                    "studyLocation"
                ),
                "countryCode": "DE",
            },

            "source": {
                "producer":
                    "Hochschulrektorenkonferenz (HRK)",

                "system":
                    "Hochschulkompass",

                "detailUrl":
                    detail_url,

                "pathToken":
                    source_token(
                        detail_url
                    ),

                "sourcePage":
                    row.get(
                        "sourcePage"
                    ),

                "sourcePosition":
                    row.get(
                        "sourcePosition"
                    ),

                "sourceText":
                    row.get(
                        "sourceText"
                    ),
            },

            # One explicit HRK result represents the explicit
            # programme/provider/location occurrence shown in
            # Hochschulkompass. No additional offering is
            # invented from external data.
            "offerings": [
                {
                    "offeringId":
                        detail_url,

                    "provider": {
                        "providerId":
                            None,

                        "name":
                            row.get(
                                "institutionName"
                            ),
                    },

                    "location": {
                        "name":
                            row.get(
                                "studyLocation"
                            ),

                        "countryCode":
                            "DE",
                    },

                    "degree":
                        row.get(
                            "degree"
                        ),

                    "studyType":
                        row.get(
                            "studyType"
                        ),

                    "studyForm":
                        row.get(
                            "studyForm"
                        ),

                    "studyLevel":
                        None,

                    "studyLanguage":
                        None,

                    "credits":
                        None,

                    "source": {
                        "detailUrl":
                            detail_url,

                        "pathToken":
                            source_token(
                                detail_url
                            ),
                    },
                }
            ],
        }

        programmes.append(
            programme
        )

    # ========================================================
    # QA
    # ========================================================

    programme_ids = [
        programme[
            "programmeId"
        ]
        for programme in programmes
    ]

    programme_counter = Counter(
        programme_ids
    )

    duplicate_programme_ids = {
        programme_id: count
        for programme_id, count
        in programme_counter.items()
        if count > 1
    }

    offerings = [
        offering
        for programme in programmes
        for offering
        in programme[
            "offerings"
        ]
    ]

    offering_ids = [
        offering[
            "offeringId"
        ]
        for offering in offerings
    ]

    duplicate_offering_ids = {
        offering_id: count
        for offering_id, count
        in Counter(
            offering_ids
        ).items()
        if count > 1
    }

    providers = {
        programme[
            "provider"
        ][
            "name"
        ]
        for programme in programmes
    }

    missing_names = sum(
        1
        for programme in programmes
        if missing(
            programme[
                "name"
            ]
        )
    )

    missing_providers = sum(
        1
        for programme in programmes
        if missing(
            programme[
                "provider"
            ][
                "name"
            ]
        )
    )

    missing_locations = sum(
        1
        for programme in programmes
        if missing(
            programme[
                "location"
            ][
                "name"
            ]
        )
    )

    missing_degrees = sum(
        1
        for programme in programmes
        if missing(
            programme[
                "degree"
            ]
        )
    )

    missing_study_types = sum(
        1
        for programme in programmes
        if missing(
            programme[
                "studyType"
            ]
        )
    )

    missing_study_forms = sum(
        1
        for programme in programmes
        if missing(
            programme[
                "studyForm"
            ]
        )
    )

    programme_languages_populated = sum(
        1
        for programme in programmes
        if programme[
            "studyLanguage"
        ] is not None
    )

    programme_credits_populated = sum(
        1
        for programme in programmes
        if programme[
            "credits"
        ] is not None
    )

    programme_levels_populated = sum(
        1
        for programme in programmes
        if programme[
            "studyLevel"
        ] is not None
    )

    offering_languages_populated = sum(
        1
        for offering in offerings
        if offering[
            "studyLanguage"
        ] is not None
    )

    offering_credits_populated = sum(
        1
        for offering in offerings
        if offering[
            "credits"
        ] is not None
    )

    offering_levels_populated = sum(
        1
        for offering in offerings
        if offering[
            "studyLevel"
        ] is not None
    )

    # ========================================================
    # SOURCE PRESERVATION
    # ========================================================

    source_by_id = {
        row[
            "detailUrl"
        ]: row
        for row in rows
    }

    field_mismatches = 0

    for programme in programmes:
        row = source_by_id[
            programme[
                "programmeId"
            ]
        ]

        if (
            programme[
                "name"
            ]
            != row.get(
                "programmeTitle"
            )
            or programme[
                "provider"
            ][
                "name"
            ]
            != row.get(
                "institutionName"
            )
            or programme[
                "location"
            ][
                "name"
            ]
            != row.get(
                "studyLocation"
            )
            or programme[
                "degree"
            ]
            != row.get(
                "degree"
            )
            or programme[
                "studyType"
            ]
            != row.get(
                "studyType"
            )
            or programme[
                "studyForm"
            ]
            != row.get(
                "studyForm"
            )
        ):
            field_mismatches += 1

    # ========================================================
    # CHECKS
    # ========================================================

    checks = {
        "programmes_22686": (
            len(programmes)
            == EXPECTED_PROGRAMMES
        ),

        "programme_ids_unique": (
            len(
                duplicate_programme_ids
            )
            == 0
        ),

        "same_programme_id_set": (
            set(
                programme_ids
            )
            ==
            set(
                source_by_id
            )
        ),

        "offerings_22686": (
            len(offerings)
            == EXPECTED_PROGRAMMES
        ),

        "offering_ids_unique": (
            len(
                duplicate_offering_ids
            )
            == 0
        ),

        "providers_424": (
            len(
                providers
            )
            == EXPECTED_PROVIDERS
        ),

        "missing_names_0": (
            missing_names
            == 0
        ),

        "missing_providers_0": (
            missing_providers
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

        "missing_study_types_0": (
            missing_study_types
            == 0
        ),

        "missing_study_forms_0": (
            missing_study_forms
            == 0
        ),

        "source_field_mismatches_0": (
            field_mismatches
            == 0
        ),

        "programme_languages_populated_0": (
            programme_languages_populated
            == 0
        ),

        "programme_credits_populated_0": (
            programme_credits_populated
            == 0
        ),

        "programme_levels_populated_0": (
            programme_levels_populated
            == 0
        ),

        "offering_languages_populated_0": (
            offering_languages_populated
            == 0
        ),

        "offering_credits_populated_0": (
            offering_credits_populated
            == 0
        ),

        "offering_levels_populated_0": (
            offering_levels_populated
            == 0
        ),
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    quality_pass = (
        len(
            failed
        )
        == 0
    )

    status = (
        "GERMANY_HRK_NORMALIZATION_PASS"
        if quality_pass
        else
        "GERMANY_HRK_NORMALIZATION_NEEDS_REVIEW"
    )

    # ========================================================
    # WRITE ONLY IF QUALITY PASS
    # ========================================================

    normalized = {
        "version":
            "V5.242",

        "country":
            "Germany",

        "countryCode":
            "DE",

        "coverage": {
            "scope":
                "Hochschulkompass national result catalogue",

            "nationalCoverageComplete":
                True,

            "source":
                "Hochschulrektorenkonferenz (HRK)",
        },

        "identityPolicy": {
            "programmeIdentity":
                "exact explicit HRK detailUrl",

            "providerIdentity":
                "explicit institutionName",

            "programmeMerge":
                False,

            "providerInference":
                False,

            "studyLevelInference":
                False,

            "studyLanguageInference":
                False,

            "creditsInference":
                False,
        },

        "programmes":
            programmes,
    }

    if quality_pass:
        OUTPUT_PATH.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        OUTPUT_PATH.write_text(
            json.dumps(
                normalized,
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

    report = {
        "version":
            "V5.242",

        "country":
            "Germany",

        "countryCode":
            "DE",

        "input":
            str(
                INPUT_PATH
            ),

        "output": (
            str(
                OUTPUT_PATH
            )
            if quality_pass
            else None
        ),

        "normalization": {
            "programmes":
                len(
                    programmes
                ),

            "offerings":
                len(
                    offerings
                ),

            "explicitProviders":
                len(
                    providers
                ),

            "missingNames":
                missing_names,

            "missingProviders":
                missing_providers,

            "missingLocations":
                missing_locations,

            "missingDegrees":
                missing_degrees,

            "missingStudyTypes":
                missing_study_types,

            "missingStudyForms":
                missing_study_forms,

            "sourceFieldMismatches":
                field_mismatches,
        },

        "nullSafety": {
            "programmeStudyLanguagesPopulated":
                programme_languages_populated,

            "programmeCreditsPopulated":
                programme_credits_populated,

            "programmeStudyLevelsPopulated":
                programme_levels_populated,

            "offeringStudyLanguagesPopulated":
                offering_languages_populated,

            "offeringCreditsPopulated":
                offering_credits_populated,

            "offeringStudyLevelsPopulated":
                offering_levels_populated,
        },

        "checks":
            checks,

        "failedChecks":
            failed,

        "qualityPass":
            quality_pass,

        "status":
            status,

        "constraints": {
            "networkRequests": 0,
            "sourceModified": False,
            "stagingModified": False,
            "rowDeletion": 0,
            "programmeMerge": 0,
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

    # ========================================================
    # TERMINAL
    # ========================================================

    print("NORMALIZATION")
    print("-" * 78)

    print(
        f"Programmes: {len(programmes)}"
    )

    print(
        f"Offerings: {len(offerings)}"
    )

    print(
        f"Explicit providers: {len(providers)}"
    )

    print()
    print("SOURCE INTEGRITY")
    print("-" * 78)

    print(
        f"Missing names: {missing_names}"
    )

    print(
        f"Missing providers: {missing_providers}"
    )

    print(
        f"Missing locations: {missing_locations}"
    )

    print(
        f"Missing degrees: {missing_degrees}"
    )

    print(
        "Missing study types: "
        f"{missing_study_types}"
    )

    print(
        "Missing study forms: "
        f"{missing_study_forms}"
    )

    print(
        "Source field mismatches: "
        f"{field_mismatches}"
    )

    print()
    print("NULL / INFERENCE SAFETY")
    print("-" * 78)

    print(
        "Programme study languages populated: "
        f"{programme_languages_populated}"
    )

    print(
        "Programme credits populated: "
        f"{programme_credits_populated}"
    )

    print(
        "Programme inferred study levels populated: "
        f"{programme_levels_populated}"
    )

    print(
        "Offering study languages populated: "
        f"{offering_languages_populated}"
    )

    print(
        "Offering credits populated: "
        f"{offering_credits_populated}"
    )

    print(
        "Offering inferred study levels populated: "
        f"{offering_levels_populated}"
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
        f"Failed checks: {len(failed)}"
    )

    print(
        f"Quality pass: {quality_pass}"
    )

    print(
        f"Status: {status}"
    )

    if quality_pass:
        print(
            f"Normalized: {OUTPUT_PATH}"
        )

    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print("NO RAW DATASET MODIFIED.")
    print("NO STAGING DATASET MODIFIED.")
    print("NO PROGRAMME MERGED.")
    print("NO ROW DELETED.")
    print("NO PROVIDER INFERRED.")
    print("NO STUDY LEVEL INFERRED.")
    print("NO STUDY LANGUAGE INFERRED.")
    print("NO CREDITS INFERRED.")
    print("NO FROZEN COUNTRY TOUCHED.")
    print("Supabase: NOT TOUCHED")
    print("App.tsx: NOT TOUCHED")
    print("Matching: NOT TOUCHED")

    return (
        0
        if quality_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(
        main()
    )
