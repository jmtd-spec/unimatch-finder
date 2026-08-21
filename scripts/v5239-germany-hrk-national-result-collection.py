#!/usr/bin/env python3

import json
import math
import re
import sys
import urllib.error
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse


# ============================================================
# V5.239 — GERMANY HRK NATIONAL RESULT COLLECTION
#
# HUMAN GATE:
# GERMANY = FINAL UNIVERSITY COUNTRY
# USER APPROVED CONTINUATION THROUGH COLLECTION/FREEZE.
#
# OFFICIAL SOURCE:
# Hochschulkompass / Hochschulrektorenkonferenz (HRK)
#
# V5.238C PROVED:
# - 10 explicit result cards per normal page
# - cards contain programme/provider/location/degree/type/form
# - each card exposes explicit detail URL
#
# COLLECTION POLICY:
# - page 1 = explicitly resolved URL
# - every later page URL MUST be extracted from current HTML
# - NEVER construct /pn/<token>
# - NEVER request detail pages
# - preserve every source card
#
# HARD GATES:
# - GET requests: page-count derived from page 1 ONLY
# - ZERO redirects
# - ZERO retries
# - ZERO invented pagination tokens
# - ZERO detail requests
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


FIRST_URL = (
    "https://www.hochschulkompass.de/"
    "studium/studiengangsuche/"
    "erweiterte-studiengangsuche/"
    "search/1/studtyp/3.html"
)

RAW_PATH = Path(
    "scripts/data/v5-raw/"
    "germany-hrk-v5239.json"
)

STAGING_PATH = Path(
    "scripts/data/v5-staging/"
    "germany-hrk-programmes-v5239.json"
)

REPORT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5239-germany-hrk-national-result-collection.json"
)

MAX_PAGE_BYTES = 8_000_000
PAGE_SIZE = 10


class NoRedirectHandler(
    urllib.request.HTTPRedirectHandler
):
    def redirect_request(
        self, req, fp, code, msg, headers, newurl
    ):
        return None


VOID_TAGS = {
    "area", "base", "br", "col", "embed", "hr",
    "img", "input", "link", "meta", "param",
    "source", "track", "wbr",
}


class ResultParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.current = None
        self.results = []

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        attrs = dict(attrs)

        classes = (
            attrs.get("class") or ""
        ).split()

        if (
            self.current is None
            and tag == "section"
            and "result-box" in classes
        ):
            self.current = {
                "depth": 1,
                "text": [],
                "anchors": [],
                "activeAnchor": None,
            }
            return

        if self.current is None:
            return

        if tag not in VOID_TAGS:
            self.current["depth"] += 1

        if tag == "a" and attrs.get("href"):
            anchor = {
                "href": attrs["href"],
                "text": [],
            }

            self.current["anchors"].append(
                anchor
            )
            self.current["activeAnchor"] = (
                anchor
            )

    def handle_endtag(self, tag):
        if self.current is None:
            return

        tag = tag.lower()

        if tag == "a":
            self.current["activeAnchor"] = None

        if tag in VOID_TAGS:
            return

        self.current["depth"] -= 1

        if self.current["depth"] == 0:
            item = self.current
            self.current = None

            self.results.append({
                "sourceText": " ".join(
                    item["text"]
                ).strip(),
                "anchors": [
                    {
                        "label": " ".join(
                            anchor["text"]
                        ).strip(),
                        "href": anchor["href"],
                        "resolved": urljoin(
                            FIRST_URL,
                            anchor["href"],
                        ),
                    }
                    for anchor
                    in item["anchors"]
                ],
            })

    def handle_data(self, data):
        if self.current is None:
            return

        value = " ".join(
            data.split()
        )

        if not value:
            return

        self.current["text"].append(
            value
        )

        if self.current["activeAnchor"]:
            self.current[
                "activeAnchor"
            ]["text"].append(
                value
            )


class PaginationParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.inside = False
        self.anchor = None
        self.links = []

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        attrs = dict(attrs)

        classes = (
            attrs.get("class") or ""
        ).split()

        if (
            not self.inside
            and "pagination-holder" in classes
        ):
            self.inside = True
            self.depth = 1
            return

        if not self.inside:
            return

        if tag not in VOID_TAGS:
            self.depth += 1

        if tag == "a" and attrs.get("href"):
            self.anchor = {
                "href": attrs["href"],
                "text": [],
            }

    def handle_endtag(self, tag):
        if not self.inside:
            return

        tag = tag.lower()

        if tag == "a" and self.anchor:
            self.links.append({
                "label": " ".join(
                    self.anchor["text"]
                ).strip(),
                "href": self.anchor["href"],
            })
            self.anchor = None

        if tag not in VOID_TAGS:
            self.depth -= 1

        if self.depth == 0:
            self.inside = False

    def handle_data(self, data):
        if self.anchor:
            value = " ".join(
                data.split()
            )
            if value:
                self.anchor["text"].append(
                    value
                )


def request_page(url):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent":
                "Mozilla/5.0 UnimatchFinder-V5-Collection",
            "Accept":
                "text/html,application/xhtml+xml,*/*",
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    try:
        with opener.open(
            req,
            timeout=90,
        ) as response:
            status = response.status
            location = response.headers.get(
                "Location"
            )
            raw = response.read(
                MAX_PAGE_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        status = exc.code
        location = exc.headers.get(
            "Location"
        )
        raw = exc.read(
            MAX_PAGE_BYTES + 1
        )

    if len(raw) > MAX_PAGE_BYTES:
        raise RuntimeError(
            "page exceeded byte gate"
        )

    if status != 200:
        raise RuntimeError(
            f"HTTP {status}"
        )

    if location:
        raise RuntimeError(
            f"unexpected redirect Location={location!r}"
        )

    return raw.decode(
        "utf-8",
        errors="replace",
    )


def parse_count(text):
    match = re.search(
        r'Treffer\s+(\d+)\s+bis\s+(\d+)'
        r'\s+von\s+[^0-9]*([\d\.\s]+)\s+Treff',
        text,
        flags=re.I,
    )

    if not match:
        return None

    return {
        "from": int(match.group(1)),
        "to": int(match.group(2)),
        "total": int(
            match.group(3)
            .replace(".", "")
            .replace(" ", "")
        ),
    }


def explicit_fields(source_text):
    """
    Extract only labels explicitly rendered in each card.
    No semantic conversion or inference.
    """

    markers = [
        "Hochschule",
        "Studienort",
        "Abschluss",
        "Studientyp",
        "Studienform",
    ]

    positions = []

    cursor = 0

    for marker in markers:
        index = source_text.find(
            marker,
            cursor,
        )

        if index < 0:
            positions.append(
                None
            )
        else:
            positions.append(
                index
            )
            cursor = (
                index
                + len(marker)
            )

    if any(
        value is None
        for value in positions[:4]
    ):
        return {
            "programmeTitle": None,
            "institutionName": None,
            "studyLocation": None,
            "degree": None,
            "studyType": None,
            "studyForm": None,
            "parseComplete": False,
        }

    h, loc, deg, typ, form = (
        positions
    )

    title = source_text[:h].strip()

    institution = source_text[
        h + len("Hochschule"):
        loc
    ].strip()

    location = source_text[
        loc + len("Studienort"):
        deg
    ].strip()

    degree = source_text[
        deg + len("Abschluss"):
        typ
    ].strip()

    if form is not None:
        study_type = source_text[
            typ + len("Studientyp"):
            form
        ].strip()

        tail = source_text[
            form + len("Studienform"):
        ]

        stop_candidates = [
            value
            for value in (
                tail.find("SIT-Passung"),
                tail.find("Mehr Erfahren"),
                tail.find("Zur Merkliste"),
            )
            if value >= 0
        ]

        stop = (
            min(stop_candidates)
            if stop_candidates
            else len(tail)
        )

        study_form = tail[:stop].strip()

    else:
        tail = source_text[
            typ + len("Studientyp"):
        ]

        stop = tail.find(
            "Mehr Erfahren"
        )

        if stop < 0:
            stop = len(tail)

        study_type = tail[:stop].strip()
        study_form = None

    return {
        "programmeTitle": (
            title or None
        ),
        "institutionName": (
            institution or None
        ),
        "studyLocation": (
            location or None
        ),
        "degree": (
            degree or None
        ),
        "studyType": (
            study_type or None
        ),
        "studyForm": (
            study_form or None
        ),
        "parseComplete": True,
    }


def detail_url(result):
    candidates = [
        anchor["resolved"]
        for anchor in result["anchors"]
        if (
            anchor["label"] == "Mehr Erfahren"
            and "/detail/" in anchor[
                "resolved"
            ]
        )
    ]

    if len(candidates) != 1:
        return None

    return candidates[0]


def next_page_url(
    current_html,
    current_page,
    current_url,
):
    parser = PaginationParser()
    parser.feed(
        current_html
    )

    expected_label = str(
        current_page + 1
    )

    candidates = [
        urljoin(
            current_url,
            item["href"],
        )
        for item in parser.links
        if item["label"]
        == expected_label
    ]

    # The URL itself MUST originate from current HTML.
    if len(candidates) != 1:
        return None

    url = candidates[0]

    if "/pn/" not in url:
        return None

    return url


def main():
    print(
        "V5.239 — GERMANY HRK "
        "NATIONAL RESULT COLLECTION"
    )
    print("=" * 78)

    print(
        "Human gate: "
        "GERMANY FINAL UNIVERSITY COUNTRY APPROVED"
    )

    print()
    print("HARD GATE:")
    print("  pagination tokens:       EXPLICIT HTML ONLY")
    print("  redirects:               0")
    print("  retries:                 0")
    print("  detail requests:         0")
    print("  AJAX requests:           0")
    print("  provider inference:      0")
    print("  level inference:         0")
    print("  language inference:      0")
    print("  credits inference:       0")
    print("  normalization:           0")
    print()

    first_html = request_page(
        FIRST_URL
    )

    first_count = parse_count(
        first_html
    )

    if not first_count:
        print(
            "FAIL: first-page count missing."
        )
        return 1

    total_expected = first_count[
        "total"
    ]

    pages_expected = math.ceil(
        total_expected
        / PAGE_SIZE
    )

    print("COLLECTION CONTRACT")
    print("-" * 78)
    print(
        f"Initial total: {total_expected}"
    )
    print(
        f"Page size: {PAGE_SIZE}"
    )
    print(
        f"Expected pages: {pages_expected}"
    )

    all_rows = []
    page_reports = []

    current_page = 1
    current_url = FIRST_URL
    current_html = first_html

    while True:
        count = parse_count(
            current_html
        )

        if not count:
            print(
                f"FAIL: count missing on page {current_page}"
            )
            return 1

        if (
            count["total"]
            != total_expected
        ):
            print(
                "FAIL: catalogue total changed "
                f"during collection: "
                f"{total_expected} -> {count['total']}"
            )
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
                    pages_expected - 1
                )
            )
        )

        if (
            len(cards)
            != expected_this_page
        ):
            print(
                f"FAIL: page {current_page} "
                f"expected {expected_this_page} cards, "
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
                    f"FAIL: page {current_page} "
                    f"card {index} has no unique detail URL"
                )
                return 1

            fields = explicit_fields(
                card[
                    "sourceText"
                ]
            )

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
                "detailUrl": url,
                **fields,
            })

        page_reports.append({
            "page": current_page,
            "url": current_url,
            "from": count[
                "from"
            ],
            "to": count[
                "to"
            ],
            "records": len(
                cards
            ),
            "rowOffset": (
                page_start
            ),
        })

        if (
            current_page
            == pages_expected
        ):
            break

        next_url = next_page_url(
            current_html,
            current_page,
            current_url,
        )

        if next_url is None:
            print(
                "FAIL: no unique explicit link "
                f"for page {current_page + 1}"
            )
            return 1

        current_page += 1
        current_url = next_url

        current_html = request_page(
            current_url
        )

        if (
            current_page % 100
            == 0
            or current_page
            == pages_expected
        ):
            print(
                f"Pages collected: "
                f"{current_page}/{pages_expected} | "
                f"rows={len(all_rows)}"
            )

    # ========================================================
    # QA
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

    missing_titles = sum(
        1
        for row in all_rows
        if not row[
            "programmeTitle"
        ]
    )

    missing_institutions = sum(
        1
        for row in all_rows
        if not row[
            "institutionName"
        ]
    )

    missing_locations = sum(
        1
        for row in all_rows
        if not row[
            "studyLocation"
        ]
    )

    missing_degrees = sum(
        1
        for row in all_rows
        if not row[
            "degree"
        ]
    )

    incomplete_parses = sum(
        1
        for row in all_rows
        if not row[
            "parseComplete"
        ]
    )

    duplicate_detail_excess = (
        len(detail_urls)
        - len(
            unique_detail_urls
        )
    )

    checks = {
        "rows_match_initial_total": (
            len(all_rows)
            == total_expected
        ),
        "pages_match_expected": (
            len(page_reports)
            == pages_expected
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
        "incomplete_card_parses_0": (
            incomplete_parses
            == 0
        ),
    }

    failed = [
        name
        for name, passed
        in checks.items()
        if not passed
    ]

    collection_pass = (
        len(failed)
        == 0
    )

    status = (
        "GERMANY_HRK_NATIONAL_COLLECTION_PASS"
        if collection_pass
        else
        "GERMANY_HRK_NATIONAL_COLLECTION_NEEDS_REVIEW"
    )

    # ========================================================
    # PERSIST
    # ========================================================

    if collection_pass:
        RAW_PATH.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        STAGING_PATH.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        raw_payload = {
            "version": "V5.239",
            "country": "Germany",
            "countryCode": "DE",
            "source": {
                "producer":
                    "Hochschulrektorenkonferenz (HRK)",
                "system":
                    "Hochschulkompass",
                "firstUrl":
                    FIRST_URL,
            },
            "initialTotal":
                total_expected,
            "pages":
                page_reports,
            "rows": [
                {
                    "sourcePage":
                        row["sourcePage"],
                    "sourcePosition":
                        row["sourcePosition"],
                    "sourceText":
                        row["sourceText"],
                    "detailUrl":
                        row["detailUrl"],
                }
                for row in all_rows
            ],
        }

        RAW_PATH.write_text(
            json.dumps(
                raw_payload,
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

        staging_payload = {
            "version": "V5.239",
            "country": "Germany",
            "countryCode": "DE",
            "source": {
                "producer":
                    "Hochschulrektorenkonferenz (HRK)",
                "system":
                    "Hochschulkompass",
            },
            "rows":
                all_rows,
        }

        STAGING_PATH.write_text(
            json.dumps(
                staging_payload,
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

    report = {
        "version": "V5.239",
        "country": "Germany",
        "countryCode": "DE",

        "collection": {
            "initialTotal":
                total_expected,
            "pagesExpected":
                pages_expected,
            "pagesCollected":
                len(page_reports),
            "records":
                len(all_rows),
            "uniqueDetailUrls":
                len(unique_detail_urls),
            "duplicateDetailUrlExcess":
                duplicate_detail_excess,
        },

        "qa": {
            "missingTitles":
                missing_titles,
            "missingInstitutions":
                missing_institutions,
            "missingLocations":
                missing_locations,
            "missingDegrees":
                missing_degrees,
            "incompleteCardParses":
                incomplete_parses,
        },

        "checks":
            checks,
        "failedChecks":
            failed,
        "collectionPass":
            collection_pass,
        "status":
            status,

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

    print()
    print("COLLECTION")
    print("-" * 78)
    print(
        f"Initial total: {total_expected}"
    )
    print(
        f"Pages collected: {len(page_reports)}"
    )
    print(
        f"Records: {len(all_rows)}"
    )
    print(
        "Unique detail URLs: "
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
        "Incomplete card parses: "
        f"{incomplete_parses}"
    )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for name, passed in checks.items():
        print(
            f"{'PASS' if passed else 'FAIL'} | {name}"
        )

    print()
    print(
        f"Failed checks: {len(failed)}"
    )
    print(
        f"Collection pass: {collection_pass}"
    )
    print(
        f"Status: {status}"
    )

    if collection_pass:
        print(
            f"Raw: {RAW_PATH}"
        )
        print(
            f"Staging: {STAGING_PATH}"
        )

    print(
        f"Report: {REPORT_PATH}"
    )

    print()
    print("NO pagination token invented.")
    print("NO programme detail requested.")
    print("NO provider inferred.")
    print("NO study level inferred.")
    print("NO study language inferred.")
    print("NO credits inferred.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return (
        0
        if collection_pass
        else 1
    )


if __name__ == "__main__":
    sys.exit(main())
