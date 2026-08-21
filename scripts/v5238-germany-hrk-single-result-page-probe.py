#!/usr/bin/env python3

import html
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from urllib.parse import urljoin, urlparse, parse_qs


# ============================================================
# V5.238 — GERMANY HRK SINGLE RESULT-PAGE STRUCTURE PROBE
#
# PRECONDITION:
# V5.237 =
# GERMANY_HRK_DEFAULT_COUNT_POST_PASS
#
# V5.237 PROVED:
# - national default result count = 22,684
# - func = type-s
#
# PURPOSE:
# Submit the SAME default study search once via the official
# public result-page contract and inspect ONLY:
# - first result page
# - result-card structure
# - explicit programme/detail URLs
# - explicit programme identifiers
# - provider/university signals
# - pagination contract
#
# IMPORTANT:
# THIS IS NOT COLLECTION.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - default search ONLY
# - ZERO redirects
# - ZERO pagination follow-up
# - ZERO detail requests
# - ZERO AJAX requests
# - ZERO programme collection dataset
# - ZERO normalization
# - ZERO approval
# - full HTML NOT persisted
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES BE FR
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================


BASE = "https://www.hochschulkompass.de"

SEARCH_PATH = (
    "/studium/studiengangsuche/"
    "erweiterte-studiengangsuche.html"
)

PARAMS = [
    ("tx_szhrksearch_pi1[search]", "1"),
    ("tx_szhrksearch_pi1[studtyp]", "3"),
    ("tx_szhrksearch_pi1[QUICK]", "1"),
    ("LLkey", "0"),
    ("tx_szhrksearch_pi1[fach]", ""),
]

URL = (
    BASE
    + SEARCH_PATH
    + "?"
    + urllib.parse.urlencode(
        PARAMS
    )
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5238-germany-hrk-single-result-page-probe.json"
)

MAX_BYTES = 8_000_000
MAX_CONTEXT = 2500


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


def clean(value):
    return " ".join(
        value.split()
    )


def attr(tag, name):
    m = re.search(
        rf'\b{re.escape(name)}\s*=\s*["\']([^"\']*)["\']',
        tag,
        flags=re.I | re.S,
    )

    return (
        html.unescape(
            m.group(1)
        )
        if m
        else None
    )


def unique(items):
    seen = set()
    result = []

    for item in items:
        marker = json.dumps(
            item,
            ensure_ascii=False,
            sort_keys=True,
        )

        if marker in seen:
            continue

        seen.add(marker)
        result.append(item)

    return result


def main():
    print(
        "V5.238 — GERMANY HRK "
        "SINGLE RESULT-PAGE STRUCTURE PROBE"
    )
    print("=" * 78)

    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  search:                 default ONLY")
    print("  redirects:              0")
    print("  pagination follow-ups:  0")
    print("  detail requests:        0")
    print("  AJAX requests:          0")
    print("  collection dataset:     0")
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
            "Referer":
                BASE + SEARCH_PATH,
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

    except Exception as exc:
        print(
            f"FAIL: {type(exc).__name__}: {exc}"
        )
        return 1

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: response exceeded byte gate."
        )
        return 1

    text = html.unescape(
        raw.decode(
            "utf-8",
            errors="replace",
        )
    )

    print(f"HTTP: {status}")
    print(f"Bytes: {len(raw)}")
    print(
        f"Content-Type: {content_type}"
    )
    print(
        f"Location: {location!r}"
    )

    # ========================================================
    # RESULT COUNT SIGNALS
    # ========================================================

    result_count_contexts = []

    for pattern in (
        r'22[\.\s]?684',
        r'20[\.\s]?000',
        r'Treffer',
        r'Studiengänge',
        r'Studiengaenge',
    ):
        for m in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            left = max(
                0,
                m.start() - 600,
            )

            right = min(
                len(text),
                m.end() + 1000,
            )

            result_count_contexts.append({
                "signal": pattern,
                "context": clean(
                    text[left:right]
                )[:MAX_CONTEXT],
            })

            if len(
                result_count_contexts
            ) >= 20:
                break

        if len(
            result_count_contexts
        ) >= 20:
            break

    # ========================================================
    # LINKS
    # ========================================================

    links = []

    for m in re.finditer(
        r'<a\b([^>]*)>(.*?)</a>',
        text,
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

        label = clean(
            re.sub(
                r"<[^>]+>",
                " ",
                m.group(2),
            )
        )

        resolved = urljoin(
            URL,
            href,
        )

        parsed = urlparse(
            resolved
        )

        query = parse_qs(
            parsed.query
        )

        links.append({
            "label": label[:500],
            "href": href,
            "resolved": resolved,
            "path": parsed.path,
            "queryKeys": sorted(
                query.keys()
            ),
        })

    links = unique(
        links
    )

    # ========================================================
    # PROGRAMME / DETAIL CANDIDATES
    # ========================================================

    detail_candidates = []

    programme_tokens = (
        "studiengang",
        "studienangebot",
        "studium",
        "detail",
    )

    for item in links:
        combined = (
            item["label"]
            + " "
            + item["href"]
        ).lower()

        if any(
            token in combined
            for token in programme_tokens
        ):
            detail_candidates.append(
                item
            )

    detail_candidates = unique(
        detail_candidates
    )

    # ========================================================
    # PAGINATION
    # ========================================================

    pagination = []

    for item in links:
        lower = (
            item["href"]
            + " "
            + item["label"]
        ).lower()

        if any(
            token in lower
            for token in (
                "page",
                "seite",
                "pointer",
                "offset",
            )
        ):
            pagination.append(
                item
            )

    pagination = unique(
        pagination
    )

    # ========================================================
    # RESULT CLASSES
    # ========================================================

    class_counter = {}

    for value in re.findall(
        r'class=["\']([^"\']+)["\']',
        text,
        flags=re.I,
    ):
        for cls in value.split():
            low = cls.lower()

            if any(
                token in low
                for token in (
                    "result",
                    "search",
                    "study",
                    "studien",
                    "course",
                    "treffer",
                    "pagination",
                )
            ):
                class_counter[
                    cls
                ] = (
                    class_counter.get(
                        cls,
                        0
                    )
                    + 1
                )

    # ========================================================
    # IDENTITY PARAMETER CANDIDATES
    # ========================================================

    identity_query_keys = {}

    for item in detail_candidates:
        parsed = urlparse(
            item["resolved"]
        )

        query = parse_qs(
            parsed.query
        )

        for key in query:
            low = key.lower()

            if any(
                token in low
                for token in (
                    "id",
                    "uid",
                    "studien",
                    "course",
                    "sg",
                )
            ):
                identity_query_keys[
                    key
                ] = (
                    identity_query_keys.get(
                        key,
                        0
                    )
                    + 1
                )

    # ========================================================
    # DECISION
    # ========================================================

    if (
        status == 200
        and len(
            detail_candidates
        ) > 0
    ):
        status_out = (
            "GERMANY_HRK_RESULT_PAGE_STRUCTURE_PASS"
        )

    elif status == 200:
        status_out = (
            "GERMANY_HRK_RESULT_PAGE_NEEDS_REVIEW"
        )

    else:
        status_out = (
            "GERMANY_HRK_RESULT_PAGE_FAILED"
        )

    report = {
        "version": "V5.238",

        "country": "Germany",
        "countryCode": "DE",

        "http": {
            "status": status,
            "bytes": len(raw),
            "contentType": content_type,
            "location": location,
        },

        "request": {
            "method": "GET",
            "url": URL,
            "params": [
                {
                    "name": key,
                    "value": value,
                }
                for key, value
                in PARAMS
            ],
        },

        "structure": {
            "allLinks": len(
                links
            ),
            "detailCandidates": len(
                detail_candidates
            ),
            "paginationCandidates": len(
                pagination
            ),
        },

        "detailCandidates": (
            detail_candidates[:50]
        ),

        "paginationCandidates": (
            pagination[:50]
        ),

        "identityQueryKeys": (
            identity_query_keys
        ),

        "repeatedClasses": (
            dict(
                sorted(
                    class_counter.items(),
                    key=lambda x: (
                        -x[1],
                        x[0],
                    ),
                )
            )
        ),

        "resultCountContexts": (
            result_count_contexts
        ),

        "status": status_out,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "paginationFollowups": 0,
            "detailRequests": 0,
            "ajaxRequests": 0,
            "collectionDatasetWritten": False,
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
    print("STRUCTURE")
    print("-" * 78)
    print(
        f"All links: {len(links)}"
    )
    print(
        "Programme/detail candidates: "
        f"{len(detail_candidates)}"
    )
    print(
        "Pagination candidates: "
        f"{len(pagination)}"
    )

    print()
    print("DETAIL CANDIDATES")
    print("-" * 78)

    for index, item in enumerate(
        detail_candidates[:20],
        1,
    ):
        print(
            f"[{index}] "
            f"label={item['label']!r}"
        )
        print(
            f"    {item['resolved']}"
        )
        print(
            "    queryKeys="
            f"{item['queryKeys']}"
        )

    if not detail_candidates:
        print("(none)")

    print()
    print("IDENTITY QUERY KEYS")
    print("-" * 78)

    if identity_query_keys:
        for key, count in sorted(
            identity_query_keys.items(),
            key=lambda x: (
                -x[1],
                x[0],
            ),
        ):
            print(
                f"{key}: {count}"
            )
    else:
        print("(none)")

    print()
    print("PAGINATION")
    print("-" * 78)

    for index, item in enumerate(
        pagination[:20],
        1,
    ):
        print(
            f"[{index}] "
            f"{item['resolved']}"
        )

    if not pagination:
        print("(none)")

    print()
    print("REPEATED RESULT CLASSES")
    print("-" * 78)

    if class_counter:
        for key, count in sorted(
            class_counter.items(),
            key=lambda x: (
                -x[1],
                x[0],
            ),
        )[:30]:
            print(
                f"{key}: {count}"
            )
    else:
        print("(none)")

    print()
    print("COUNT CONTEXTS")
    print("-" * 78)

    for index, item in enumerate(
        result_count_contexts[:10],
        1,
    ):
        print()
        print(
            f"[{index}] "
            f"{item['context']}"
        )

    if not result_count_contexts:
        print("(none)")

    print()
    print(
        f"Status: {status_out}"
    )
    print(
        f"Saved: {OUT_PATH}"
    )

    print()
    print("FULL HTML NOT persisted.")
    print("NO pagination followed.")
    print("NO detail page requested.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
