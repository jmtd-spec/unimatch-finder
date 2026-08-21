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


URL = (
    "https://www.hochschulkompass.de/"
    "studium/studiengangsuche/"
    "erweiterte-studiengangsuche/"
    "search/1/studtyp/3.html"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5238b-germany-hrk-resultbox-parser-correction.json"
)

MAX_BYTES = 8_000_000


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class ResultBoxParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)

        self.stack = []
        self.current = None
        self.results = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get("class", "").split()

        if self.current is not None:
            self.current["depth"] += 1

            if tag == "a":
                href = attrs.get("href")

                if href:
                    self.current["anchors"].append({
                        "href": href,
                        "textParts": [],
                    })

            self.stack.append(tag)
            return

        if "result-box" in classes:
            self.current = {
                "rootTag": tag,
                "depth": 1,
                "textParts": [],
                "anchors": [],
            }
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if self.current is None:
            return

        self.current["depth"] -= 1

        if self.stack:
            self.stack.pop()

        if self.current["depth"] == 0:
            item = self.current
            self.current = None

            anchors = []

            for anchor in item["anchors"]:
                href = anchor["href"]
                resolved = urljoin(URL, href)

                anchors.append({
                    "label": " ".join(
                        anchor["textParts"]
                    ).strip(),
                    "href": href,
                    "resolved": resolved,
                    "path": urlparse(resolved).path,
                })

            self.results.append({
                "rootTag": item["rootTag"],
                "text": " ".join(
                    item["textParts"]
                ).strip(),
                "anchors": anchors,
            })

    def handle_data(self, data):
        if self.current is None:
            return

        value = " ".join(data.split())

        if not value:
            return

        self.current["textParts"].append(value)

        if self.current["anchors"]:
            self.current["anchors"][-1]["textParts"].append(value)


def main():
    print(
        "V5.238B — GERMANY HRK "
        "RESULT-BOX PARSER CORRECTION"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  exact result page:      page 1 ONLY")
    print("  redirects:              0")
    print("  pagination follow-ups:  0")
    print("  detail follow-ups:      0")
    print("  AJAX requests:          0")
    print("  programme collection:   0")
    print("  normalization:          0")
    print("  approval:               0")
    print("  full HTML persisted:    NO")
    print()

    req = urllib.request.Request(
        URL,
        headers={
            "User-Agent":
                "Mozilla/5.0 UnimatchFinder-V5-Discovery",
            "Accept":
                "text/html,application/xhtml+xml,*/*",
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    try:
        with opener.open(req, timeout=90) as response:
            status = response.status
            content_type = response.headers.get("Content-Type")
            location = response.headers.get("Location")
            raw = response.read(MAX_BYTES + 1)

    except urllib.error.HTTPError as exc:
        status = exc.code
        content_type = exc.headers.get("Content-Type")
        location = exc.headers.get("Location")
        raw = exc.read(MAX_BYTES + 1)

    if len(raw) > MAX_BYTES:
        print("FAIL: byte gate exceeded.")
        return 1

    text = raw.decode("utf-8", errors="replace")

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    # --------------------------------------------------------
    # First establish which HTML tags actually carry result-box
    # --------------------------------------------------------

    tag_matches = re.findall(
        r'<([a-zA-Z0-9]+)\b[^>]*'
        r'class=["\'][^"\']*\bresult-box\b[^"\']*["\']',
        text,
        flags=re.I | re.S,
    )

    tag_counts = {}

    for tag in tag_matches:
        tag = tag.lower()
        tag_counts[tag] = tag_counts.get(tag, 0) + 1

    # --------------------------------------------------------
    # Parse result boxes without assuming DIV
    # --------------------------------------------------------

    parser = ResultBoxParser()
    parser.feed(text)

    results = parser.results

    # --------------------------------------------------------
    # Keep explicit links only; do not request them
    # --------------------------------------------------------

    for index, result in enumerate(results, 1):
        result["index"] = index

        result["internalAnchors"] = [
            anchor
            for anchor in result["anchors"]
            if (
                urlparse(anchor["resolved"]).netloc
                in (
                    "",
                    "www.hochschulkompass.de",
                    "hochschulkompass.de",
                )
            )
        ]

    checks = {
        "http_200": status == 200,
        "result_box_class_occurrences_10":
            len(tag_matches) == 10,
        "result_boxes_parsed_10":
            len(results) == 10,
        "each_result_has_text":
            len(results) == 10
            and all(
                bool(r["text"])
                for r in results
            ),
        "each_result_has_anchor":
            len(results) == 10
            and all(
                len(r["anchors"]) > 0
                for r in results
            ),
        "each_result_has_internal_anchor":
            len(results) == 10
            and all(
                len(r["internalAnchors"]) > 0
                for r in results
            ),
    }

    failed = [
        key
        for key, passed in checks.items()
        if not passed
    ]

    status_out = (
        "GERMANY_HRK_RESULTBOX_PARSER_CORRECTION_PASS"
        if not failed
        else
        "GERMANY_HRK_RESULTBOX_PARSER_CORRECTION_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.238B",
        "country": "Germany",
        "countryCode": "DE",

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
        },

        "resultBoxClassOccurrences":
            len(tag_matches),

        "resultBoxRootTags":
            tag_counts,

        "results":
            results,

        "checks":
            checks,

        "failedChecks":
            failed,

        "status":
            status_out,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "paginationFollowups": 0,
            "detailFollowups": 0,
            "ajaxRequests": 0,
            "programmeCollection": 0,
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
        ) + "\n",
        encoding="utf-8",
    )

    print()
    print("RESULT-BOX ROOT TAGS")
    print("-" * 78)
    print(
        json.dumps(
            tag_counts,
            ensure_ascii=False,
            indent=2,
        )
    )

    print()
    print("RESULT BOXES")
    print("-" * 78)
    print(f"Count: {len(results)}")

    for result in results:
        print()
        print(
            f"[{result['index']}] "
            f"root=<{result['rootTag']}>"
        )

        print(
            f"    text="
            f"{result['text'][:500]!r}"
        )

        print(
            f"    anchors="
            f"{len(result['anchors'])}"
        )

        print(
            f"    internal="
            f"{len(result['internalAnchors'])}"
        )

        for anchor in result["internalAnchors"][:8]:
            print(
                f"      label={anchor['label']!r}"
            )
            print(
                f"      {anchor['resolved']}"
            )

    print()
    print("FINAL CHECKS")
    print("-" * 78)

    for key, passed in checks.items():
        print(
            f"{'PASS' if passed else 'FAIL'} | {key}"
        )

    print()
    print(f"Failed checks: {len(failed)}")
    print(f"Status: {status_out}")
    print(f"Saved: {OUT_PATH}")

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
