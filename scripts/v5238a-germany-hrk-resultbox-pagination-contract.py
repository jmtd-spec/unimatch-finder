#!/usr/bin/env python3

import html
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin, urlparse, parse_qs


# ============================================================
# V5.238A — GERMANY HRK RESULT-BOX + PAGINATION CONTRACT
#
# PRECONDITION:
# V5.238 = GERMANY_HRK_RESULT_PAGE_STRUCTURE_PASS
#
# V5.238 PROVED:
# - result page exists
# - first page = Treffer 1 bis 10
# - result-box count = 10
# - pagination container exists
#
# PURPOSE:
# Inspect ONE explicitly resolved result page and extract ONLY:
# - the 10 actual result-box structures
# - actual programme/detail hrefs
# - explicit IDs/query/path identities
# - actual pagination hrefs
# - page-number/path contract
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - exact page 1 result URL ONLY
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
    "v5238a-germany-hrk-resultbox-pagination-contract.json"
)

MAX_BYTES = 8_000_000


class NoRedirectHandler(
    urllib.request.HTTPRedirectHandler
):
    def redirect_request(
        self, req, fp, code, msg, headers, newurl
    ):
        return None


def attr(tag, name):
    m = re.search(
        rf'\b{re.escape(name)}\s*=\s*["\']([^"\']*)["\']',
        tag,
        flags=re.I | re.S,
    )
    return html.unescape(m.group(1)) if m else None


def text_only(value):
    return " ".join(
        html.unescape(
            re.sub(r"<[^>]+>", " ", value)
        ).split()
    )


def unique(items):
    seen = set()
    out = []

    for item in items:
        marker = json.dumps(
            item,
            ensure_ascii=False,
            sort_keys=True,
        )

        if marker not in seen:
            seen.add(marker)
            out.append(item)

    return out


def balanced_div_blocks(text, class_name):
    """
    Extract DIV blocks whose opening class contains class_name,
    using simple div depth accounting.
    """
    blocks = []

    opening_re = re.compile(
        r'<div\b[^>]*class=["\'][^"\']*\b'
        + re.escape(class_name)
        + r'\b[^"\']*["\'][^>]*>',
        flags=re.I | re.S,
    )

    div_token = re.compile(
        r'<div\b[^>]*>|</div\s*>',
        flags=re.I | re.S,
    )

    for opening in opening_re.finditer(text):
        depth = 0
        end = None

        for token in div_token.finditer(
            text,
            opening.start(),
        ):
            lower = token.group(0).lower()

            if lower.startswith("<div"):
                depth += 1
            else:
                depth -= 1

                if depth == 0:
                    end = token.end()
                    break

        if end is not None:
            blocks.append(
                text[
                    opening.start():end
                ]
            )

    return blocks


def main():
    print(
        "V5.238A — GERMANY HRK "
        "RESULT-BOX + PAGINATION CONTRACT"
    )
    print("=" * 78)
    print(f"URL: {URL}")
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
        with opener.open(
            req,
            timeout=90,
        ) as response:
            status = response.status
            content_type = response.headers.get(
                "Content-Type"
            )
            location = response.headers.get(
                "Location"
            )
            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )
        location = exc.headers.get(
            "Location"
        )
        raw = exc.read(
            MAX_BYTES + 1
        )

    if len(raw) > MAX_BYTES:
        print("FAIL: byte gate exceeded.")
        return 1

    text = html.unescape(
        raw.decode(
            "utf-8",
            errors="replace",
        )
    )

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"Location: {location!r}")

    # ========================================================
    # COUNT
    # ========================================================

    count_match = re.search(
        r'Treffer\s+(\d+)\s+bis\s+(\d+)'
        r'\s+von\s+[^0-9]*([\d\.\s]+)\s+Treff',
        text,
        flags=re.I,
    )

    count_info = None

    if count_match:
        total_raw = (
            count_match.group(3)
            .replace(".", "")
            .replace(" ", "")
        )

        count_info = {
            "from": int(
                count_match.group(1)
            ),
            "to": int(
                count_match.group(2)
            ),
            "total": int(
                total_raw
            ),
        }

    # ========================================================
    # EXACT RESULT BOXES
    # ========================================================

    boxes = balanced_div_blocks(
        text,
        "result-box",
    )

    result_boxes = []

    for index, block in enumerate(
        boxes,
        1,
    ):
        anchors = []

        for m in re.finditer(
            r'<a\b([^>]*)>(.*?)</a>',
            block,
            flags=re.I | re.S,
        ):
            opening = (
                "<a"
                + m.group(1)
                + ">"
            )

            href = attr(
                opening,
                "href",
            )

            if not href:
                continue

            label = text_only(
                m.group(2)
            )

            resolved = urljoin(
                URL,
                href,
            )

            parsed = urlparse(
                resolved
            )

            anchors.append({
                "label": label,
                "href": href,
                "resolved": resolved,
                "path": parsed.path,
                "query": parse_qs(
                    parsed.query
                ),
            })

        anchors = unique(
            anchors
        )

        # Prefer internal Hochschulkompass links that are not
        # generic navigation fragments.
        detail_candidates = []

        for anchor in anchors:
            resolved = anchor[
                "resolved"
            ]

            if (
                "hochschulkompass.de"
                not in resolved
            ):
                continue

            low = (
                anchor["href"]
                + " "
                + anchor["label"]
            ).lower()

            if any(
                token in low
                for token in (
                    "studiengang",
                    "studienangebot",
                    "detail",
                    "/study/",
                    "id=",
                )
            ):
                detail_candidates.append(
                    anchor
                )

        result_boxes.append({
            "index": index,
            "text": (
                text_only(
                    block
                )[:1800]
            ),
            "anchors": anchors,
            "detailCandidates": (
                detail_candidates
            ),
        })

    # ========================================================
    # PAGINATION CONTAINER
    # ========================================================

    pagination_blocks = (
        balanced_div_blocks(
            text,
            "pagination-holder",
        )
    )

    pagination_links = []

    for block in pagination_blocks:
        for m in re.finditer(
            r'<a\b([^>]*)>(.*?)</a>',
            block,
            flags=re.I | re.S,
        ):
            opening = (
                "<a"
                + m.group(1)
                + ">"
            )

            href = attr(
                opening,
                "href",
            )

            if not href:
                continue

            resolved = urljoin(
                URL,
                href,
            )

            parsed = urlparse(
                resolved
            )

            pagination_links.append({
                "label": text_only(
                    m.group(2)
                ),
                "href": href,
                "resolved": resolved,
                "path": parsed.path,
                "query": parse_qs(
                    parsed.query
                ),
            })

    pagination_links = unique(
        pagination_links
    )

    # ========================================================
    # PATH NUMBER SIGNALS
    # ========================================================

    page_patterns = {}

    for item in pagination_links:
        path = item["path"]

        matches = re.findall(
            r'/(?:page|seite|pointer|search)/(\d+)(?:/|\.|$)',
            path,
            flags=re.I,
        )

        for value in matches:
            page_patterns[
                value
            ] = path

    # ========================================================
    # QUALITY
    # ========================================================

    boxes_with_detail = sum(
        1
        for box in result_boxes
        if box["detailCandidates"]
    )

    checks = {
        "http_200": (
            status == 200
        ),
        "result_boxes_10": (
            len(result_boxes)
            == 10
        ),
        "count_range_1_10": (
            count_info is not None
            and count_info["from"] == 1
            and count_info["to"] == 10
        ),
        "result_boxes_have_links": (
            all(
                len(box["anchors"]) > 0
                for box in result_boxes
            )
        ),
        "detail_contract_found": (
            boxes_with_detail > 0
        ),
        "pagination_container_found": (
            len(pagination_blocks)
            > 0
        ),
        "pagination_links_found": (
            len(pagination_links)
            > 0
        ),
    }

    failed = [
        key
        for key, passed
        in checks.items()
        if not passed
    ]

    status_out = (
        "GERMANY_HRK_RESULTBOX_PAGINATION_CONTRACT_PASS"
        if not failed
        else
        "GERMANY_HRK_RESULTBOX_PAGINATION_CONTRACT_NEEDS_REVIEW"
    )

    report = {
        "version": "V5.238A",
        "country": "Germany",
        "countryCode": "DE",

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
        },

        "count": count_info,

        "resultBoxes": result_boxes,

        "pagination": {
            "containers": len(
                pagination_blocks
            ),
            "links": pagination_links,
            "pagePatterns": (
                page_patterns
            ),
        },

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

    print()
    print("COUNT")
    print("-" * 78)
    print(
        json.dumps(
            count_info,
            ensure_ascii=False,
        )
        if count_info
        else "(none)"
    )

    print()
    print("RESULT BOXES")
    print("-" * 78)
    print(
        f"Count: {len(result_boxes)}"
    )

    for box in result_boxes:
        print()
        print(
            f"[{box['index']}] "
            f"{box['text'][:500]}"
        )

        print(
            "  anchors: "
            f"{len(box['anchors'])}"
        )

        print(
            "  detail candidates: "
            f"{len(box['detailCandidates'])}"
        )

        for item in (
            box[
                "detailCandidates"
            ][:5]
        ):
            print(
                f"    {item['label']!r}"
            )
            print(
                f"    {item['resolved']}"
            )

    print()
    print("PAGINATION")
    print("-" * 78)
    print(
        f"Containers: {len(pagination_blocks)}"
    )
    print(
        f"Links: {len(pagination_links)}"
    )

    for index, item in enumerate(
        pagination_links[:30],
        1,
    ):
        print(
            f"[{index}] "
            f"label={item['label']!r}"
        )
        print(
            f"    {item['resolved']}"
        )

    print()
    print("PAGE PATTERNS")
    print("-" * 78)

    if page_patterns:
        for page, path in sorted(
            page_patterns.items(),
            key=lambda x: int(
                x[0]
            ),
        ):
            print(
                f"{page}: {path}"
            )
    else:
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
