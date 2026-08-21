#!/usr/bin/env python3

from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path


MAX_WORKERS = 5

CHECKPOINT = Path(
    "scripts/data/v5-state/"
    "germany-hrk-v5239b-checkpoint.json"
)

NDJSON = Path(
    "scripts/data/v5-raw/"
    "germany-hrk-v5239b.ndjson"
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


def fetch(url):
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
            timeout=60,
        ) as response:
            if response.status != 200:
                raise RuntimeError(
                    f"HTTP {response.status}"
                )

            if response.headers.get("Location"):
                raise RuntimeError(
                    "redirect forbidden"
                )

            return response.read().decode(
                "utf-8",
                errors="replace",
            )

    except urllib.error.HTTPError as exc:
        if exc.code == 429:
            raise RuntimeError(
                "RATE_LIMIT_429"
            )

        raise


def parse_result_boxes(html):
    # TODO:
    # reprendre ici exactement le parser validé dans V5.238C
    #
    # Cette fonction doit retourner une liste de records.
    return []


def parse_explicit_pagination_links(html, current_url):
    # TODO:
    # reprendre ici exactement le parser pagination validé.
    #
    # IMPORTANT:
    # aucune URL /pn/ ne doit être fabriquée.
    # chaque URL doit venir explicitement du HTML.
    return []


def save_rows(rows):
    NDJSON.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with NDJSON.open(
        "a",
        encoding="utf-8",
    ) as f:
        for row in rows:
            f.write(
                json.dumps(
                    row,
                    ensure_ascii=False,
                )
                + "\n"
            )


def write_checkpoint(
    visited,
    queued,
    rows_count,
):
    CHECKPOINT.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    payload = {
        "visited": sorted(
            visited
        ),
        "queued": sorted(
            queued
        ),
        "rowsCount": rows_count,
    }

    CHECKPOINT.write_text(
        json.dumps(
            payload,
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


def main():
    print(
        "V5.239B — GERMANY HRK FAST RESUMABLE COLLECTION"
    )
    print("=" * 78)

    print(
        "WARNING: skeleton only — "
        "parsers must be copied from V5.238C/V5.239."
    )

    return 1


if __name__ == "__main__":
    sys.exit(main())
