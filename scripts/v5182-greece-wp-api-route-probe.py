#!/usr/bin/env python3

import json
import sys
import urllib.request
import urllib.error
from pathlib import Path

# ============================================================
# V5.182 — GREECE WP REST API ROUTE PROBE
#
# OFFICIAL TARGET DISCOVERED BY V5.181:
# https://studies.minedu.gov.gr/wp-json/
#
# FINAL GREECE FAST-TRACK PROBE.
#
# HARD GATES:
# - EXACTLY ONE HTTP request max
# - ZERO redirects
# - ZERO endpoint follow-up
# - ZERO pagination
# - ZERO programme collection
# - ZERO normalization
# - ZERO approval
# - ZERO production dataset writes
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

URL = "https://studies.minedu.gov.gr/wp-json/"

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5182-greece-wp-api-route-probe.json"
)

MAX_BYTES = 5_000_000

SIGNALS = (
    "program",
    "programme",
    "programmes",
    "study",
    "studies",
    "degree",
    "course",
    "university",
    "universities",
    "institution",
)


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


def main():
    print("V5.182 — GREECE WP REST API ROUTE PROBE")
    print("=" * 76)
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP requests max:       1")
    print("  redirects:               0")
    print("  endpoint follow-ups:     0")
    print("  pagination:              0")
    print("  collection:              0")
    print("  normalization:           0")
    print("  approval:                0")
    print()

    opener = urllib.request.build_opener(
        NoRedirectHandler()
    )

    request = urllib.request.Request(
        URL,
        headers={
            "User-Agent": (
                "Mozilla/5.0 "
                "UnimatchFinder-V5-Discovery"
            ),
            "Accept": "application/json,*/*",
        },
    )

    try:
        with opener.open(
            request,
            timeout=30,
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
        raw = exc.read(
            MAX_BYTES + 1
        )

    except Exception as exc:
        print(
            "FAIL: request error: "
            f"{type(exc).__name__}: {exc}"
        )
        return 1

    truncated = len(raw) > MAX_BYTES

    if truncated:
        raw = raw[:MAX_BYTES]

    try:
        payload = json.loads(
            raw.decode(
                "utf-8",
                errors="strict",
            )
        )
        json_valid = True
    except Exception:
        payload = None
        json_valid = False

    routes = {}

    if isinstance(payload, dict):
        candidate_routes = payload.get(
            "routes"
        )

        if isinstance(candidate_routes, dict):
            routes = candidate_routes

    route_names = sorted(
        str(route)
        for route in routes.keys()
    )

    relevant_routes = []

    for route in route_names:
        lower = route.lower()

        matched_signals = [
            signal
            for signal in SIGNALS
            if signal in lower
        ]

        if matched_signals:
            route_info = routes.get(route)

            methods = []

            if isinstance(route_info, dict):
                endpoints = route_info.get(
                    "endpoints"
                )

                if isinstance(endpoints, list):
                    for endpoint in endpoints:
                        if not isinstance(
                            endpoint,
                            dict,
                        ):
                            continue

                        method_values = endpoint.get(
                            "methods"
                        )

                        if isinstance(
                            method_values,
                            list,
                        ):
                            for method in method_values:
                                if method not in methods:
                                    methods.append(method)

            relevant_routes.append(
                {
                    "route": route,
                    "signals": matched_signals,
                    "methods": methods,
                }
            )

    # Stronger classification:
    # generic WP routes containing words such as "post"
    # do not count. Route itself must explicitly signal
    # programmes/studies/degrees/courses/universities/etc.

    programme_routes = [
        item
        for item in relevant_routes
        if any(
            signal in item["signals"]
            for signal in (
                "program",
                "programme",
                "programmes",
                "study",
                "studies",
                "degree",
                "course",
            )
        )
    ]

    if (
        http_status == 200
        and json_valid
        and programme_routes
    ):
        status = (
            "GREECE_WP_API_PROGRAMME_ROUTE_FOUND"
        )

    elif (
        http_status == 200
        and json_valid
    ):
        status = (
            "GREECE_FAST_TRACK_ABANDONED"
        )

    else:
        status = (
            "GREECE_FAST_TRACK_ABANDONED"
        )

    report = {
        "version": "V5.182",
        "country": "Greece",
        "countryCode": "GR",
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
            "jsonValid": json_valid,
        },

        "routes": {
            "total": len(route_names),
            "relevantCount": len(
                relevant_routes
            ),
            "programmeRouteCount": len(
                programme_routes
            ),
            "relevant": relevant_routes,
            "programmeRoutes": (
                programme_routes
            ),
        },

        "status": status,

        "constraints": {
            "httpRequests": 1,
            "redirects": 0,
            "endpointFollowups": 0,
            "pagination": 0,
            "collection": 0,
            "normalization": 0,
            "approval": 0,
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

    print(f"HTTP: {http_status}")
    print(f"Bytes: {len(raw)}")
    print(f"Content-Type: {content_type}")
    print(f"JSON valid: {json_valid}")

    print()
    print("ROUTES")
    print("-" * 76)
    print(f"Total routes: {len(route_names)}")
    print(
        "Relevant routes: "
        f"{len(relevant_routes)}"
    )
    print(
        "Programme routes: "
        f"{len(programme_routes)}"
    )

    print()
    print("RELEVANT ROUTES")
    print("-" * 76)

    if not relevant_routes:
        print("(none)")
    else:
        for item in relevant_routes:
            print(
                f"{item['route']} | "
                f"signals={item['signals']} | "
                f"methods={item['methods']}"
            )

    print()
    print("PROGRAMME ROUTES")
    print("-" * 76)

    if not programme_routes:
        print("(none)")
    else:
        for item in programme_routes:
            print(
                f"{item['route']} | "
                f"methods={item['methods']}"
            )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO endpoint follow-up performed.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
