#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.212 — BELGIUM FLANDERS ONDERWIJSAANBOD DISCOVERY
#
# OFFICIAL SOURCE:
# data-onderwijs.vlaanderen.be
# Vlaamse overheid — Onderwijsaanbod
#
# PURPOSE:
# Discover a current official higher-education structured path
# without returning to the stale Hogeronderwijsregister API.
#
# HARD GATES:
# - EXACTLY ONE HTTP GET
# - ZERO redirects
# - ZERO JS downloads
# - ZERO endpoint follow-ups
# - ZERO form submissions
# - ZERO pagination
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - FWB normalized branch untouched
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT ES
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = (
    "https://data-onderwijs.vlaanderen.be/"
    "onderwijsaanbod/lijst.aspx"
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5212-belgium-flanders-onderwijsaanbod-discovery.json"
)

MAX_BYTES = 5_000_000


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


def unique(values):
    seen = set()
    result = []

    for value in values:
        if not value:
            continue

        value = value.strip()

        if value not in seen:
            seen.add(value)
            result.append(value)

    return result


def attr(tag, name):
    match = re.search(
        rf'\b{name}\s*=\s*["\']([^"\']*)["\']',
        tag,
        flags=re.I,
    )

    if match:
        return match.group(1)

    return None


def compact(value):
    return " ".join(
        value.split()
    )


def main():
    print(
        "V5.212 — BELGIUM FLANDERS "
        "ONDERWIJSAANBOD DISCOVERY"
    )
    print("=" * 78)
    print(f"URL: {URL}")
    print()

    print("HARD GATE:")
    print("  HTTP GETs max:          1")
    print("  redirects:              0")
    print("  JS downloads:           0")
    print("  endpoint follow-ups:    0")
    print("  form submissions:       0")
    print("  pagination:             0")
    print("  collection:             0")
    print("  normalization:          0")
    print("  approval:               0")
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

    lower = text.lower()

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")

    # --------------------------------------------------------
    # Explicit higher-ed signals
    # --------------------------------------------------------

    signals = {
        "higher_education_text": (
            "hoger onderwijs" in lower
        ),
        "university_text": (
            "universiteit" in lower
        ),
        "hogeschool_text": (
            "hogeschool" in lower
        ),
        "api_text": (
            "/api/" in lower
            or "api." in lower
        ),
        "json_text": (
            ".json" in lower
            or "application/json" in lower
        ),
        "ajax_text": (
            "ajax" in lower
            or "xmlhttprequest" in lower
        ),
        "fetch_call": bool(
            re.search(
                r'\bfetch\s*\(',
                text,
                flags=re.I,
            )
        ),
    }

    # --------------------------------------------------------
    # JS sources — discovery only.
    # --------------------------------------------------------

    scripts = unique(
        urljoin(
            URL,
            src,
        )
        for src in re.findall(
            r'<script[^>]+src=["\']([^"\']+)["\']',
            text,
            flags=re.I,
        )
    )

    # --------------------------------------------------------
    # Forms and controls.
    # --------------------------------------------------------

    forms = []

    for form_match in re.finditer(
        r'<form\b([^>]*)>(.*?)</form>',
        text,
        flags=re.I | re.S,
    ):
        opening = (
            "<form"
            + form_match.group(1)
            + ">"
        )

        body = form_match.group(2)

        controls = []

        for input_tag in re.findall(
            r'<input\b[^>]*>',
            body,
            flags=re.I,
        ):
            name = attr(
                input_tag,
                "name",
            )

            value = attr(
                input_tag,
                "value",
            )

            input_id = attr(
                input_tag,
                "id",
            )

            context_lower = input_tag.lower()

            if (
                "hoger" in context_lower
                or name
                or value
                or input_id
            ):
                controls.append(
                    {
                        "tag": "input",
                        "type": attr(
                            input_tag,
                            "type",
                        ),
                        "name": name,
                        "id": input_id,
                        "value": value,
                    }
                )

        for select_match in re.finditer(
            r'<select\b([^>]*)>(.*?)</select>',
            body,
            flags=re.I | re.S,
        ):
            opening_select = (
                "<select"
                + select_match.group(1)
                + ">"
            )

            controls.append(
                {
                    "tag": "select",
                    "name": attr(
                        opening_select,
                        "name",
                    ),
                    "id": attr(
                        opening_select,
                        "id",
                    ),
                }
            )

        forms.append(
            {
                "method": attr(
                    opening,
                    "method",
                ),
                "action": (
                    urljoin(
                        URL,
                        attr(
                            opening,
                            "action",
                        ),
                    )
                    if attr(
                        opening,
                        "action",
                    )
                    else None
                ),
                "controls": controls,
            }
        )

    # --------------------------------------------------------
    # Search contexts around Hoger Onderwijs.
    # --------------------------------------------------------

    higher_ed_contexts = []

    for match in re.finditer(
        r"hoger\s+onderwijs",
        text,
        flags=re.I,
    ):
        start = max(
            0,
            match.start() - 1200,
        )

        end = min(
            len(text),
            match.end() + 1800,
        )

        higher_ed_contexts.append(
            compact(
                text[start:end]
            )[:4000]
        )

    # --------------------------------------------------------
    # Candidate internal paths.
    # --------------------------------------------------------

    candidate_urls = []

    for value in re.findall(
        r'''["']([^"'<>]{2,1200})["']''',
        text,
    ):
        value_lower = value.lower()

        if not (
            value.startswith("/")
            or value.startswith("http://")
            or value.startswith("https://")
        ):
            continue

        if any(
            token in value_lower
            for token in (
                "hoger",
                "onderwijsaanbod",
                "opleiding",
                "opleidingen",
                "instelling",
                "/api/",
                ".json",
                ".csv",
                ".xlsx",
            )
        ):
            candidate_urls.append(
                {
                    "raw": value,
                    "resolved": urljoin(
                        URL,
                        value,
                    ),
                }
            )

    deduped = []
    seen = set()

    for item in candidate_urls:
        key = (
            item["raw"],
            item["resolved"],
        )

        if key not in seen:
            seen.add(key)
            deduped.append(item)

    candidate_urls = deduped

    # --------------------------------------------------------
    # Hidden/config parameter inventory.
    # --------------------------------------------------------

    parameter_candidates = []

    for tag in re.findall(
        r'<input\b[^>]*>',
        text,
        flags=re.I,
    ):
        name = attr(
            tag,
            "name",
        )
        value = attr(
            tag,
            "value",
        )
        input_id = attr(
            tag,
            "id",
        )

        raw_lower = tag.lower()

        if any(
            token in raw_lower
            for token in (
                "hoger",
                "onderwijs",
                "ohs",
                "niveau",
                "type",
            )
        ):
            parameter_candidates.append(
                {
                    "name": name,
                    "id": input_id,
                    "value": value,
                    "raw": tag[:1200],
                }
            )

    # --------------------------------------------------------
    # Decision
    # --------------------------------------------------------

    if (
        signals["higher_education_text"]
        and (
            signals["api_text"]
            or signals["ajax_text"]
            or candidate_urls
            or parameter_candidates
        )
    ):
        status = (
            "BELGIUM_FLANDERS_ONDERWIJSAANBOD_PATH_FOUND"
        )

    elif signals["higher_education_text"]:
        status = (
            "BELGIUM_FLANDERS_ONDERWIJSAANBOD_NEEDS_ONE_JS_PROBE"
        )

    else:
        status = (
            "BELGIUM_FLANDERS_ALTERNATE_FAST_TRACK_BLOCKED"
        )

    report = {
        "version": "V5.212",
        "country": "Belgium",
        "countryCode": "BE",
        "community": "Flanders",
        "source": (
            "Vlaamse overheid — Onderwijsaanbod"
        ),
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
        },

        "signals": signals,
        "scriptSources": scripts,
        "forms": forms,
        "higherEducationContexts": (
            higher_ed_contexts
        ),
        "parameterCandidates": (
            parameter_candidates
        ),
        "candidateUrls": (
            candidate_urls
        ),

        "status": status,

        "constraints": {
            "httpGets": 1,
            "redirects": 0,
            "jsDownloads": 0,
            "endpointFollowups": 0,
            "formSubmissions": 0,
            "pagination": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
            "fwbBranchTouched": False,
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
    print("STRUCTURED SIGNALS")
    print("-" * 78)

    for key, value in (
        signals.items()
    ):
        print(
            f"{key}: {value}"
        )

    print()
    print("SCRIPT SOURCES")
    print("-" * 78)
    print(
        f"Count: {len(scripts)}"
    )

    for value in scripts:
        print(value)

    print()
    print("HIGHER-ED PARAMETER CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(parameter_candidates)}"
    )

    for item in (
        parameter_candidates[:30]
    ):
        print(
            json.dumps(
                item,
                ensure_ascii=False,
            )
        )

    print()
    print("CANDIDATE URLS")
    print("-" * 78)
    print(
        f"Count: {len(candidate_urls)}"
    )

    for index, item in enumerate(
        candidate_urls[:40],
        1,
    ):
        print(
            f"[{index}] raw={item['raw']!r}"
        )
        print(
            f"    resolved={item['resolved']}"
        )

    if not candidate_urls:
        print("(none)")

    print()
    print("HIGHER-ED CONTEXTS")
    print("-" * 78)
    print(
        f"Count: {len(higher_ed_contexts)}"
    )

    for index, value in enumerate(
        higher_ed_contexts[:10],
        1,
    ):
        print(
            f"[{index}] {value[:3000]}"
        )

    print()
    print("FORMS")
    print("-" * 78)
    print(
        f"Count: {len(forms)}"
    )

    for index, form in enumerate(
        forms[:10],
        1,
    ):
        print(
            f"[{index}] "
            f"method={form['method']!r} | "
            f"action={form['action']!r}"
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")

    print()
    print("NO JS downloaded.")
    print("NO endpoint called.")
    print("NO form submitted.")
    print("NO programmes collected.")
    print("NO FWB dataset touched.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
