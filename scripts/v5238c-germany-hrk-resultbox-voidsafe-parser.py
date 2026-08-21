#!/usr/bin/env python3

import html
import json
import re
import sys
import urllib.error
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse


# ============================================================
# V5.238C — GERMANY HRK RESULT-BOX VOID-SAFE PARSER
#
# PRECONDITIONS:
#
# V5.238:
# - result-box class occurrences = 10
#
# V5.238A:
# - total = 22686
# - pages = 2269
# - pagination uses explicit opaque /pn/<token>.html URLs
#
# V5.238B:
# - all 10 result-box roots are <section>
# - parser failed because generic depth accounting included
#   HTML void elements which never emit closing tags
#
# PURPOSE:
# Parse the 10 explicit <section class="result-box"> elements
# safely and inspect their explicit source fields/links.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - page 1 ONLY
# - ZERO redirects
# - ZERO pagination follow-up
# - ZERO detail follow-up
# - ZERO AJAX
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - full HTML NOT persisted
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE FR
# ============================================================


URL = (
    "https://www.hochschulkompass.de/"
    "studium/studiengangsuche/"
    "erweiterte-studiengangsuche/"
    "search/1/studtyp/3.html"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5238c-germany-hrk-resultbox-voidsafe-parser.json"
)

MAX_BYTES = 8_000_000


class NoRedirectHandler(
    urllib.request.HTTPRedirectHandler
):
    def redirect_request(
        self,
        req,
        fp,
        code,
        msg,
        headers,
        newurl,
    ):
        return None


VOID_TAGS = {
    "area",
    "base",
    "br",
    "col",
    "embed",
    "hr",
    "img",
    "input",
    "link",
    "meta",
    "param",
    "source",
    "track",
    "wbr",
}


class ResultBoxParser(HTMLParser):
    def __init__(self):
        super().__init__(
            convert_charrefs=True
        )

        self.current = None
        self.results = []

    def attrs_dict(self, attrs):
        return {
            str(k): (
                v
                if v is not None
                else ""
            )
            for k, v in attrs
        }

    def handle_starttag(
        self,
        tag,
        attrs,
    ):
        tag = tag.lower()

        attrs = self.attrs_dict(
            attrs
        )

        classes = attrs.get(
            "class",
            "",
        ).split()

        # Start a result box.
        if (
            self.current is None
            and tag == "section"
            and "result-box" in classes
        ):
            self.current = {
                "depth": 1,
                "textParts": [],
                "anchors": [],
                "activeAnchor": None,
                "startAttrs": attrs,
            }

            return

        if self.current is None:
            return

        # Only non-void elements participate in nesting depth.
        if tag not in VOID_TAGS:
            self.current[
                "depth"
            ] += 1

        if tag == "a":
            href = attrs.get(
                "href"
            )

            if href:
                anchor = {
                    "href": href,
                    "class": attrs.get(
                        "class"
                    ),
                    "title": attrs.get(
                        "title"
                    ),
                    "textParts": [],
                }

                self.current[
                    "anchors"
                ].append(
                    anchor
                )

                self.current[
                    "activeAnchor"
                ] = anchor

    def handle_startendtag(
        self,
        tag,
        attrs,
    ):
        # Explicit self-closing element:
        # process metadata but never alter nesting.
        if self.current is None:
            return

        tag = tag.lower()
        attrs = self.attrs_dict(
            attrs
        )

        if tag == "a":
            href = attrs.get(
                "href"
            )

            if href:
                self.current[
                    "anchors"
                ].append({
                    "href": href,
                    "class": attrs.get(
                        "class"
                    ),
                    "title": attrs.get(
                        "title"
                    ),
                    "textParts": [],
                })

    def handle_endtag(
        self,
        tag,
    ):
        if self.current is None:
            return

        tag = tag.lower()

        if tag == "a":
            self.current[
                "activeAnchor"
            ] = None

        # Void elements never have meaningful closing depth.
        if tag in VOID_TAGS:
            return

        self.current[
            "depth"
        ] -= 1

        if (
            self.current[
                "depth"
            ]
            == 0
        ):
            current = self.current
            self.current = None

            anchors = []

            for anchor in current[
                "anchors"
            ]:
                href = anchor[
                    "href"
                ]

                resolved = urljoin(
                    URL,
                    href,
                )

                parsed = urlparse(
                    resolved
                )

                anchors.append({
                    "label": " ".join(
                        anchor[
                            "textParts"
                        ]
                    ).strip(),
                    "href": href,
                    "resolved": resolved,
                    "path": parsed.path,
                    "class": anchor.get(
                        "class"
                    ),
                    "title": anchor.get(
                        "title"
                    ),
                })

            self.results.append({
                "text": " ".join(
                    current[
                        "textParts"
                    ]
                ).strip(),

                "anchors": anchors,

                "rootAttrs": current[
                    "startAttrs"
                ],
            })

    def handle_data(
        self,
        data,
    ):
        if self.current is None:
            return

        value = " ".join(
            data.split()
        )

        if not value:
            return

        self.current[
            "textParts"
        ].append(
            value
        )

        active = self.current.get(
            "activeAnchor"
        )

        if active is not None:
            active[
                "textParts"
            ].append(
                value
            )


def unique(items):
    seen = set()
    output = []

    for item in items:
        marker = json.dumps(
            item,
            ensure_ascii=False,
            sort_keys=True,
        )

        if marker in seen:
            continue

        seen.add(
            marker
        )
        output.append(
            item
        )

    return output


def main():
    print(
        "V5.238C — GERMANY HRK "
        "RESULT-BOX VOID-SAFE PARSER"
    )
    print("=" * 78)

    print(
        f"URL: {URL}"
    )
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  result page:            page 1 ONLY")
    print("  redirects:              0")
    print("  pagination follow-ups:  0")
    print("  detail follow-ups:      0")
    print("  AJAX requests:          0")
    print("  collection:             0")
    print("  normalization:          0")
    print("  approval:               0")
    print("  full HTML persisted:    NO")
    print()

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": (
                "text/html,"
                "application/xhtml+xml,*/*"
            ),
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    try:
        with opener.open(
            request,
            timeout=90,
        ) as response:
            status = response.status

            content_type = (
                response.headers.get(
                    "Content-Type"
                )
            )

            location = (
                response.headers.get(
                    "Location"
                )
            )

            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        status = exc.code

        content_type = (
            exc.headers.get(
                "Content-Type"
            )
        )

        location = (
            exc.headers.get(
                "Location"
            )
        )

        raw = exc.read(
            MAX_BYTES + 1
        )

    except Exception as exc:
        print(
            "FAIL: "
            f"{type(exc).__name__}: {exc}"
        )

        return 1

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: byte gate exceeded."
        )

        return 1

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    print(
        f"HTTP: {status}"
    )
    print(
        f"Bytes: {len(raw)}"
    )
    print(
        f"Content-Type: {content_type}"
    )
    print(
        f"Location: {location!r}"
    )

    # ========================================================
    # SOURCE OCCURRENCE CHECK
    # ========================================================

    source_occurrences = len(
        re.findall(
            r'<section\b[^>]*'
            r'class=["\'][^"\']*'
            r'\bresult-box\b'
            r'[^"\']*["\']',
            text,
            flags=re.I | re.S,
        )
    )

    # ========================================================
    # PARSE
    # ========================================================

    parser = ResultBoxParser()

    parser.feed(
        text
    )

    results = (
        parser.results
    )

    # ========================================================
    # LINK ANALYSIS
    # ========================================================

    all_internal_paths = []

    for index, result in enumerate(
        results,
        1,
    ):
        result[
            "index"
        ] = index

        internal = []

        for anchor in result[
            "anchors"
        ]:
            parsed = urlparse(
                anchor[
                    "resolved"
                ]
            )

            if parsed.netloc not in {
                "",
                "hochschulkompass.de",
                "www.hochschulkompass.de",
            }:
                continue

            internal.append(
                anchor
            )

            all_internal_paths.append(
                parsed.path
            )

        result[
            "internalAnchors"
        ] = unique(
            internal
        )

    # ========================================================
    # SHARED PATH PATTERNS
    # ========================================================

    path_prefixes = {}

    for path in (
        all_internal_paths
    ):
        components = [
            component
            for component
            in path.split("/")
            if component
        ]

        if not components:
            continue

        # retain first few path components only;
        # no semantic identity inference.
        prefix = (
            "/"
            + "/".join(
                components[:6]
            )
        )

        path_prefixes[
            prefix
        ] = (
            path_prefixes.get(
                prefix,
                0,
            )
            + 1
        )

    # ========================================================
    # CHECKS
    # ========================================================

    checks = {
        "http_200": (
            status == 200
        ),

        "source_result_sections_10": (
            source_occurrences
            == 10
        ),

        "parsed_result_sections_10": (
            len(results)
            == 10
        ),

        "each_result_has_text": (
            len(results)
            == 10
            and all(
                bool(
                    item[
                        "text"
                    ]
                )
                for item in results
            )
        ),

        "each_result_has_internal_link": (
            len(results)
            == 10
            and all(
                bool(
                    item[
                        "internalAnchors"
                    ]
                )
                for item in results
            )
        ),
    }

    failed = [
        key
        for key, passed
        in checks.items()
        if not passed
    ]

    status_out = (
        "GERMANY_HRK_RESULTBOX_VOIDSAFE_PARSER_PASS"
        if not failed
        else
        "GERMANY_HRK_RESULTBOX_VOIDSAFE_PARSER_NEEDS_REVIEW"
    )

    # ========================================================
    # REPORT
    # ========================================================

    report = {
        "version": "V5.238C",

        "country": "Germany",
        "countryCode": "DE",

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
            "location": (
                location
            ),
        },

        "sourceResultBoxOccurrences": (
            source_occurrences
        ),

        "parsedResults": (
            results
        ),

        "internalPathPrefixes": (
            dict(
                sorted(
                    path_prefixes.items(),
                    key=lambda item: (
                        -item[1],
                        item[0],
                    ),
                )
            )
        ),

        "checks": checks,
        "failedChecks": failed,
        "status": status_out,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "paginationFollowups": 0,
            "detailFollowups": 0,
            "ajaxRequests": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "fullHtmlPersisted": False,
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

    print()
    print("RESULT BOX ACCOUNTING")
    print("-" * 78)

    print(
        "Source <section result-box>: "
        f"{source_occurrences}"
    )

    print(
        "Parsed result boxes: "
        f"{len(results)}"
    )

    print()
    print("RESULT BOXES")
    print("-" * 78)

    for result in results:
        print()
        print(
            f"[{result['index']}]"
        )

        print(
            "  text: "
            f"{result['text'][:700]}"
        )

        print(
            "  internal anchors: "
            f"{len(result['internalAnchors'])}"
        )

        for anchor in (
            result[
                "internalAnchors"
            ][:10]
        ):
            print(
                "    label="
                f"{anchor['label']!r}"
            )

            print(
                "    href="
                f"{anchor['href']!r}"
            )

            print(
                "    resolved="
                f"{anchor['resolved']}"
            )

    print()
    print("INTERNAL PATH PREFIXES")
    print("-" * 78)

    for prefix, count in sorted(
        path_prefixes.items(),
        key=lambda item: (
            -item[1],
            item[0],
        ),
    )[:30]:
        print(
            f"{count}: {prefix}"
        )

    if not path_prefixes:
        print("(none)")

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for key, passed in checks.items():
        print(
            f"{'PASS' if passed else 'FAIL'} | {key}"
        )

    print()
    print(
        f"Failed checks: {len(failed)}"
    )

    print(
        f"Status: {status_out}"
    )

    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("FULL HTML NOT persisted.")
    print("NO pagination followed.")
    print("NO programme detail followed.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
