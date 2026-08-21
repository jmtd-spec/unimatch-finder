#!/usr/bin/env python3

import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

# ============================================================
# V5.185 — SPAIN NATIONAL BULK DISCOVERY
#
# OFFICIAL CATALOG:
# https://datos.gob.es/
#
# PURPOSE:
# Find a NATIONAL programme-level RUCT / titulaciones dataset.
#
# HARD GATES:
# - EXACTLY ONE HTTP request max
# - ZERO redirects
# - ZERO dataset-page follow-ups
# - ZERO distribution downloads
# - ZERO API follow-ups
# - ZERO pagination
# - ZERO collection
# - ZERO normalization
# - ZERO approval
# - regional/university-specific datasets NOT accepted as
#   national coverage
# - frozen countries untouched:
#   PL IT NL PT BG HR CZ RO HU LT AT
# - Supabase untouched
# - App.tsx untouched
# - Matching untouched
# ============================================================

QUERY = "RUCT titulaciones"

URL = (
    "https://datos.gob.es/es/catalogo/"
    "conjuntos-datos?"
    + urllib.parse.urlencode({
        "q": QUERY
    })
)

OUT_PATH = Path(
    "scripts/data/v5-discovery/"
    "v5185-spain-national-bulk-discovery.json"
)

MAX_BYTES = 5_000_000

NATIONAL_SIGNALS = (
    "ministerio",
    "administración del estado",
    "administracion del estado",
    "registro de universidades",
    "registro de universidades, centros y títulos",
    "registro de universidades, centros y titulos",
    "ruct",
)

PROGRAMME_SIGNALS = (
    "titulaciones",
    "titulación",
    "titulacion",
    "títulos universitarios",
    "titulos universitarios",
    "grados",
    "máster",
    "master",
    "doctorado",
    "programas",
)

STRUCTURED_SIGNALS = (
    "csv",
    "json",
    "xlsx",
    "xls",
    "xml",
    "zip",
    "rdf",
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


def compact(value):
    return " ".join(
        re.sub(
            r"<[^>]+>",
            " ",
            value,
        ).split()
    )


def main():
    print(
        "V5.185 — SPAIN NATIONAL BULK DISCOVERY"
    )
    print("=" * 78)
    print(f"Query: {QUERY}")
    print(f"URL: {URL}")
    print()
    print("HARD GATE:")
    print("  HTTP requests max:         1")
    print("  redirects:                 0")
    print("  dataset follow-ups:        0")
    print("  distribution downloads:    0")
    print("  API follow-ups:            0")
    print("  pagination:                0")
    print("  collection:                0")
    print("  normalization:             0")
    print("  approval:                  0")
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
            "Accept": "text/html,*/*",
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

    truncated = len(raw) > MAX_BYTES

    if truncated:
        raw = raw[:MAX_BYTES]

    text = raw.decode(
        "utf-8",
        errors="replace",
    )

    lower = text.lower()

    # --------------------------------------------------------
    # Overall signals
    # --------------------------------------------------------

    signals = {
        "ruct": (
            "ruct" in lower
        ),
        "registro_universidades": (
            "registro de universidades"
            in lower
        ),
        "titulaciones": (
            "titulacion" in lower
            or "titulación" in lower
        ),
        "ministerio": (
            "ministerio" in lower
        ),
        "administracion_estado": (
            "administración del estado"
            in lower
            or "administracion del estado"
            in lower
        ),
        "csv": (
            "csv" in lower
        ),
        "json": (
            "json" in lower
        ),
        "xlsx": (
            "xlsx" in lower
        ),
    }

    # --------------------------------------------------------
    # Dataset links from search result HTML
    # --------------------------------------------------------

    links = []

    for href, label in re.findall(
        r'<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>'
        r'(.*?)</a>',
        text,
        flags=re.I | re.S,
    ):
        absolute = urljoin(
            URL,
            href,
        )

        label_clean = compact(label)

        if (
            "/catalogo/" in absolute
            and label_clean
        ):
            links.append(
                {
                    "url": absolute,
                    "label": label_clean[:500],
                }
            )

    # Deduplicate by URL + label.
    deduped_links = []
    seen = set()

    for item in links:
        key = (
            item["url"],
            item["label"],
        )

        if key not in seen:
            seen.add(key)
            deduped_links.append(item)

    links = deduped_links

    # --------------------------------------------------------
    # Context around RUCT / programme-related occurrences
    # --------------------------------------------------------

    contexts = []

    patterns = (
        r"RUCT",
        r"Registro de Universidades",
        r"titulaciones",
        r"titulación",
    )

    for pattern in patterns:
        for match in re.finditer(
            pattern,
            text,
            flags=re.I,
        ):
            start = max(
                0,
                match.start() - 1000,
            )

            end = min(
                len(text),
                match.end() + 1500,
            )

            raw_context = text[start:end]
            context = compact(raw_context)

            if context:
                contexts.append(context)

            if len(contexts) >= 30:
                break

        if len(contexts) >= 30:
            break

    contexts = unique(contexts)

    # --------------------------------------------------------
    # Classify contexts.
    #
    # This is discovery classification only.
    # NO dataset is approved automatically.
    # --------------------------------------------------------

    candidates = []

    for context in contexts:
        context_lower = context.lower()

        national = any(
            signal in context_lower
            for signal in NATIONAL_SIGNALS
        )

        programme = any(
            signal in context_lower
            for signal in PROGRAMME_SIGNALS
        )

        structured = any(
            signal in context_lower
            for signal in STRUCTURED_SIGNALS
        )

        # Explicitly flag obvious non-national publishers.
        regional_signal = any(
            signal in context_lower
            for signal in (
                "administración autonómica",
                "administracion autonomica",
                "instituto canario",
                "gobierno de canarias",
            )
        )

        university_specific = (
            "nivel de administración universidades"
            in context_lower
            or
            "nivel de administracion universidades"
            in context_lower
        )

        if programme or "ruct" in context_lower:
            candidates.append(
                {
                    "nationalSignal": national,
                    "programmeSignal": programme,
                    "structuredSignal": structured,
                    "regionalSignal": regional_signal,
                    "universitySpecificSignal": (
                        university_specific
                    ),
                    "context": context[:2000],
                }
            )

    # --------------------------------------------------------
    # Strong candidate requires:
    # national + programme + structured
    # and no obvious regional/university-specific signal.
    # --------------------------------------------------------

    strong_candidates = [
        item
        for item in candidates
        if (
            item["nationalSignal"]
            and item["programmeSignal"]
            and item["structuredSignal"]
            and not item["regionalSignal"]
            and not item[
                "universitySpecificSignal"
            ]
        )
    ]

    if strong_candidates:
        status = (
            "SPAIN_NATIONAL_STRUCTURED_CANDIDATE_FOUND"
        )
    else:
        status = (
            "SPAIN_NATIONAL_BULK_NEEDS_FINAL_DECISION"
        )

    report = {
        "version": "V5.185",
        "country": "Spain",
        "countryCode": "ES",
        "query": QUERY,
        "url": URL,

        "http": {
            "status": http_status,
            "bytes": len(raw),
            "contentType": content_type,
            "truncated": truncated,
        },

        "signals": signals,

        "datasetLinks": links[:100],

        "candidateContexts": candidates[:50],

        "strongCandidates": (
            strong_candidates[:20]
        ),

        "status": status,

        "constraints": {
            "httpRequests": 1,
            "redirects": 0,
            "datasetFollowups": 0,
            "distributionDownloads": 0,
            "apiFollowups": 0,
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

    print()
    print("NATIONAL / STRUCTURED SIGNALS")
    print("-" * 78)

    for key, value in signals.items():
        print(f"{key}: {value}")

    print()
    print("DATASET LINKS")
    print("-" * 78)
    print(f"Count: {len(links)}")

    for index, item in enumerate(
        links[:30],
        1,
    ):
        print(
            f"[{index}] {item['label']}"
        )
        print(
            f"    {item['url']}"
        )

    print()
    print("CANDIDATE CONTEXTS")
    print("-" * 78)
    print(f"Count: {len(candidates)}")

    for index, item in enumerate(
        candidates[:15],
        1,
    ):
        print(
            f"[{index}] "
            f"national={item['nationalSignal']} | "
            f"programme={item['programmeSignal']} | "
            f"structured={item['structuredSignal']} | "
            f"regional={item['regionalSignal']} | "
            "university-specific="
            f"{item['universitySpecificSignal']}"
        )

        print(
            "    "
            + item["context"][:1000]
        )

    print()
    print("STRONG NATIONAL CANDIDATES")
    print("-" * 78)
    print(
        f"Count: {len(strong_candidates)}"
    )

    for index, item in enumerate(
        strong_candidates[:10],
        1,
    ):
        print(
            f"[{index}] "
            + item["context"][:1200]
        )

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT_PATH}")
    print()
    print("NO dataset page followed.")
    print("NO distribution downloaded.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO frozen country touched.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
