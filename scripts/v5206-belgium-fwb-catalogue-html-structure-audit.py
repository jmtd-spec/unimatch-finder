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
# V5.206 — BELGIUM FWB CATALOGUE HTML STRUCTURE AUDIT
#
# PRECONDITIONS:
# V5.203:
# - /catalogue is the official study catalogue
# - server-rendered HTML
# - many catalogue/detail links
# - TYPO3 Solr filters
#
# V5.205:
# - type=7384 is NOT independently exploitable
# - pseudo-API path abandoned
#
# PURPOSE:
# Determine whether the official server-rendered catalogue
# itself can support a controlled programme collection.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - /catalogue ONLY
# - ZERO redirects
# - ZERO pagination
# - ZERO detail requests
# - ZERO search submissions
# - ZERO programme collection dataset
# - ZERO normalization
# - ZERO approval
# - full HTML NOT persisted
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = "https://mesetudes.be/catalogue"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5206-belgium-fwb-catalogue-html-structure-audit.json"
)

MAX_BYTES = 8_000_000
MAX_SAMPLES = 20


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


def compact(value):
    value = re.sub(
        r"<[^>]+>",
        " ",
        value,
    )

    value = html.unescape(
        value
    )

    return " ".join(
        value.split()
    )


def unique_preserve(values):
    result = []
    seen = set()

    for value in values:
        if value in seen:
            continue

        seen.add(value)
        result.append(value)

    return result


def main():
    print(
        "V5.206 — BELGIUM FWB "
        "CATALOGUE HTML STRUCTURE AUDIT"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  redirects:              0")
    print("  pagination:             0")
    print("  detail requests:        0")
    print("  search submissions:     0")
    print("  collection dataset:     0")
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
            "Accept": "text/html,*/*",
        },
        method="GET",
    )

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    try:
        with opener.open(
            request,
            timeout=45,
        ) as response:
            http_status = response.status
            content_type = response.headers.get(
                "Content-Type"
            )

            raw = response.read(
                MAX_BYTES + 1
            )

    except urllib.error.HTTPError as exc:
        http_status = exc.code
        content_type = exc.headers.get(
            "Content-Type"
        )

        try:
            raw = exc.read(
                MAX_BYTES + 1
            )
        except Exception:
            raw = b""

    except Exception as exc:
        print(
            "FAIL: request error: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    if len(raw) > MAX_BYTES:
        print(
            "FAIL: response exceeded hard safety limit."
        )
        return 1

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")

    # --------------------------------------------------------
    # ALL links
    # --------------------------------------------------------

    links = []

    for match in re.finditer(
        r'<a\b([^>]*)href=["\']([^"\']+)["\']([^>]*)>(.*?)</a>',
        text,
        flags=re.I | re.S,
    ):
        href = html.unescape(
            match.group(2)
        )

        label = compact(
            match.group(4)
        )

        absolute = urljoin(
            URL,
            href,
        )

        links.append(
            {
                "href": href,
                "url": absolute,
                "label": label,
            }
        )

    # --------------------------------------------------------
    # Candidate programme/detail links.
    #
    # No assumed identity yet.
    # We only look for repeated catalogue-specific URL
    # structures and TYPO3 plugin parameters.
    # --------------------------------------------------------

    catalogue_links = [
        item
        for item in links
        if (
            "mesetudes.be/catalogue"
            in item["url"]
        )
    ]

    detail_candidates = []

    for item in catalogue_links:
        parsed = urlparse(
            item["url"]
        )

        query = parse_qs(
            parsed.query,
            keep_blank_values=True,
        )

        href_lower = (
            item["href"].lower()
        )

        # Exclude obvious search/filter-only links.
        filter_only = (
            "tx_solr%5bfilter%5d" in href_lower
            or "tx_solr[filter]" in href_lower
        )

        pagination_only = (
            "tx_solr%5bpage%5d" in href_lower
            or "tx_solr[page]" in href_lower
            or re.search(
                r'(?:^|[?&])page=\d+',
                href_lower,
            )
        )

        if filter_only or pagination_only:
            continue

        # Candidate detail link if it has additional query
        # identity-like parameters or catalogue subpath.
        has_query_identity = bool(
            query
        )

        is_subpath = (
            parsed.path.rstrip("/")
            != "/catalogue"
        )

        if (
            has_query_identity
            or is_subpath
        ):
            detail_candidates.append(
                item
            )

    # --------------------------------------------------------
    # Group links by normalized URL pattern.
    # --------------------------------------------------------

    pattern_counts = {}

    for item in catalogue_links:
        parsed = urlparse(
            item["url"]
        )

        query = parse_qs(
            parsed.query,
            keep_blank_values=True,
        )

        keys = tuple(
            sorted(query.keys())
        )

        pattern = {
            "path": parsed.path,
            "queryKeys": keys,
        }

        key = (
            pattern["path"],
            pattern["queryKeys"],
        )

        pattern_counts[key] = (
            pattern_counts.get(
                key,
                0,
            )
            + 1
        )

    pattern_rows = [
        {
            "path": key[0],
            "queryKeys": list(
                key[1]
            ),
            "count": count,
        }
        for key, count
        in pattern_counts.items()
    ]

    pattern_rows.sort(
        key=lambda item: (
            -item["count"],
            item["path"],
            item["queryKeys"],
        )
    )

    # --------------------------------------------------------
    # Pagination links
    # --------------------------------------------------------

    pagination_links = []

    for item in links:
        href_lower = (
            item["href"].lower()
        )

        label_lower = (
            item["label"].lower()
        )

        if (
            "tx_solr%5bpage%5d"
            in href_lower
            or "tx_solr[page]"
            in href_lower
            or re.search(
                r'(?:^|[?&])page=\d+',
                href_lower,
            )
            or label_lower in {
                "suivant",
                "suivante",
                "précédent",
                "précédente",
                "next",
                "previous",
            }
        ):
            pagination_links.append(
                item
            )

    pagination_links = unique_preserve(
        [
            item["url"]
            for item in pagination_links
        ]
    )

    # --------------------------------------------------------
    # Search for explicit result counts.
    # --------------------------------------------------------

    result_count_candidates = []

    count_patterns = (
        r'([0-9][0-9 .]*)\s+résultat(?:s)?',
        r'([0-9][0-9 .]*)\s+formation(?:s)?',
        r'([0-9][0-9 .]*)\s+étude(?:s)?',
    )

    for pattern in count_patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            context_start = max(
                0,
                match.start() - 250,
            )

            context_end = min(
                len(text),
                match.end() + 250,
            )

            result_count_candidates.append(
                {
                    "matched": compact(
                        match.group(0)
                    ),
                    "context": compact(
                        text[
                            context_start:
                            context_end
                        ]
                    ),
                }
            )

    # --------------------------------------------------------
    # Look for repeated result/card containers.
    # --------------------------------------------------------

    class_counts = {}

    for match in re.finditer(
        r'class=["\']([^"\']+)["\']',
        text,
        flags=re.I,
    ):
        classes = match.group(1).split()

        for class_name in classes:
            lower = (
                class_name.lower()
            )

            if any(
                token in lower
                for token in (
                    "result",
                    "search",
                    "catalog",
                    "formation",
                    "study",
                    "card",
                )
            ):
                class_counts[
                    class_name
                ] = (
                    class_counts.get(
                        class_name,
                        0,
                    )
                    + 1
                )

    repeated_result_classes = [
        {
            "class": key,
            "count": value,
        }
        for key, value
        in class_counts.items()
        if value >= 2
    ]

    repeated_result_classes.sort(
        key=lambda item: (
            -item["count"],
            item["class"],
        )
    )

    # --------------------------------------------------------
    # Unique candidate detail URLs
    # --------------------------------------------------------

    candidate_urls = (
        unique_preserve(
            [
                item["url"]
                for item
                in detail_candidates
            ]
        )
    )

    candidate_samples = []

    seen_candidate_urls = set()

    for item in detail_candidates:
        if (
            item["url"]
            in seen_candidate_urls
        ):
            continue

        seen_candidate_urls.add(
            item["url"]
        )

        candidate_samples.append(
            item
        )

        if (
            len(candidate_samples)
            >= MAX_SAMPLES
        ):
            break

    # --------------------------------------------------------
    # Decision
    # --------------------------------------------------------

    if (
        len(candidate_urls) >= 50
        and (
            pagination_links
            or result_count_candidates
            or repeated_result_classes
        )
    ):
        status = (
            "BELGIUM_FWB_HTML_COLLECTION_PATH_FOUND"
        )

    elif len(candidate_urls) >= 10:
        status = (
            "BELGIUM_FWB_HTML_STRUCTURE_NEEDS_REVIEW"
        )

    else:
        status = (
            "BELGIUM_FWB_HTML_FAST_TRACK_BLOCKED"
        )

    report = {
        "version": "V5.206",
        "country": "Belgium",
        "countryCode": "BE",
        "community": (
            "Federation Wallonie-Bruxelles"
        ),
        "source": "mesetudes.be",
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": (
                content_type
            ),
        },

        "links": {
            "all": len(links),
            "catalogue": len(
                catalogue_links
            ),
            "candidateDetailUnique": len(
                candidate_urls
            ),
            "paginationUnique": len(
                pagination_links
            ),
        },

        "urlPatterns": (
            pattern_rows[:50]
        ),

        "paginationLinks": (
            pagination_links[:50]
        ),

        "resultCountCandidates": (
            result_count_candidates[:20]
        ),

        "repeatedResultClasses": (
            repeated_result_classes[:50]
        ),

        "candidateDetailSamples": (
            candidate_samples
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "paginationRequests": 0,
            "detailRequests": 0,
            "searchSubmissions": 0,
            "collectionDataset": 0,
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
    print("LINK STRUCTURE")
    print("-" * 78)
    print(
        f"All links: {len(links)}"
    )
    print(
        "Catalogue links: "
        f"{len(catalogue_links)}"
    )
    print(
        "Unique candidate detail URLs: "
        f"{len(candidate_urls)}"
    )
    print(
        "Unique pagination URLs: "
        f"{len(pagination_links)}"
    )

    print()
    print("URL PATTERNS")
    print("-" * 78)

    for index, item in enumerate(
        pattern_rows[:20],
        1,
    ):
        print(
            f"[{index}] count={item['count']} | "
            f"path={item['path']!r} | "
            f"queryKeys={item['queryKeys']}"
        )

    print()
    print("RESULT COUNT SIGNALS")
    print("-" * 78)

    if result_count_candidates:
        for item in (
            result_count_candidates[:10]
        ):
            print(
                f"matched={item['matched']!r}"
            )
            print(
                "    "
                + item["context"][:700]
            )
    else:
        print("(none)")

    print()
    print("REPEATED RESULT CLASSES")
    print("-" * 78)

    if repeated_result_classes:
        for item in (
            repeated_result_classes[:30]
        ):
            print(
                f"{item['class']}: "
                f"{item['count']}"
            )
    else:
        print("(none)")

    print()
    print("PAGINATION LINKS")
    print("-" * 78)

    if pagination_links:
        for value in (
            pagination_links[:30]
        ):
            print(value)
    else:
        print("(none)")

    print()
    print("CANDIDATE DETAIL SAMPLES")
    print("-" * 78)

    if candidate_samples:
        for index, item in enumerate(
            candidate_samples,
            1,
        ):
            print(
                f"[{index}] "
                f"label={item['label']!r}"
            )
            print(
                f"    {item['url']}"
            )
    else:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO pagination request performed.")
    print("NO detail page requested.")
    print("NO programme dataset collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
