#!/usr/bin/env python3

import json
import re
from pathlib import Path


OUT = Path(
    "scripts/data/v5-discovery/"
    "v5216-belgium-flanders-api-origin-offline-audit.json"
)

ROOTS = [
    Path("scripts/data/v5-raw"),
    Path("scripts/data/v5-staging"),
    Path("scripts"),
]

# Discovery reports are intentionally excluded:
# they contain URLs mechanically resolved by earlier scripts and
# would create false "absolute backend" evidence.
EXCLUDED_PARTS = {
    "v5-discovery",
}

TEXT_SUFFIXES = {
    ".js", ".html", ".htm", ".txt",
}

SIGNALS = [
    "APP_BASE_HREF",
    "base href",
    "basehref",
    "apiUrl",
    "apiURL",
    "baseUrl",
    "baseURL",
    "HttpInterceptor",
    "intercept(",
    "proxy",
    "/api/",
    "hogeronderwijsregister",
]

RADIUS = 2500


def files():
    seen = set()

    for root in ROOTS:
        if not root.exists():
            continue

        for p in root.rglob("*"):
            if not p.is_file():
                continue

            if p.suffix.lower() not in TEXT_SUFFIXES:
                continue

            if any(part in EXCLUDED_PARTS for part in p.parts):
                continue

            rp = p.resolve()

            if rp in seen:
                continue

            seen.add(rp)
            yield p


def read(p):
    try:
        return p.read_text(
            encoding="utf-8",
            errors="replace",
        )
    except Exception:
        return None


def contexts(text, needle, limit=20):
    low = text.lower()
    target = needle.lower()
    out = []
    pos = 0

    while len(out) < limit:
        i = low.find(target, pos)

        if i < 0:
            break

        left = max(0, i - RADIUS)
        right = min(
            len(text),
            i + len(needle) + RADIUS,
        )

        out.append({
            "offset": i,
            "context": text[left:right],
        })

        pos = i + len(needle)

    return out


def absolute_urls(text):
    pattern = (
        r'https?://'
        r'[A-Za-z0-9._~:/?#\[\]@!$&\'()*+,;=%-]+'
    )

    result = set()

    for url in re.findall(pattern, text):
        url = url.rstrip(
            "\"'),;}]>"
        )

        result.add(url)

    return sorted(result)


def main():
    print(
        "V5.216 — BELGIUM FLANDERS "
        "API ORIGIN OFFLINE AUDIT"
    )
    print("=" * 78)

    print()
    print("HARD GATE:")
    print("  network requests:       0")
    print("  HTTP requests:          0")
    print("  endpoint probes:        0")
    print("  collection:             0")
    print("  normalization:          0")
    print("  discovery reports:      EXCLUDED AS EVIDENCE")
    print("  FWB modification:       0")
    print("  frozen countries:       untouched")

    scanned = 0
    hits = []
    urls = set()

    for p in files():
        text = read(p)

        if text is None:
            continue

        scanned += 1

        file_hits = []

        for signal in SIGNALS:
            found = contexts(
                text,
                signal,
            )

            if found:
                file_hits.append({
                    "signal": signal,
                    "matches": len(found),
                    "contexts": found,
                })

        if not file_hits:
            continue

        found_urls = absolute_urls(text)

        urls.update(found_urls)

        hits.append({
            "file": str(p),
            "signals": file_hits,
            "absoluteUrls": found_urls,
        })

    # Ignore obvious third-party resources which cannot be the
    # application's programme backend.
    third_party_tokens = [
        "google.",
        "googletagmanager.",
        "gstatic.",
        "vlaanderen.be/widget",
        "schema.org",
        "w3.org",
    ]

    backend_candidates = []

    for url in sorted(urls):
        low = url.lower()

        if any(x in low for x in third_party_tokens):
            continue

        if (
            "/api/" in low
            or "api." in low
            or "hogeronderwijs" in low
            or "onderwijs" in low
        ):
            backend_candidates.append(url)

    # Critical distinction:
    # an absolute URL counts as backend evidence only because it
    # was literally present in source material scanned here.
    if backend_candidates:
        status = (
            "BELGIUM_FLANDERS_LITERAL_API_ORIGIN_CANDIDATE_FOUND"
        )
    elif hits:
        status = (
            "BELGIUM_FLANDERS_API_ORIGIN_NOT_EXPLICIT"
        )
    else:
        status = (
            "BELGIUM_FLANDERS_RUNTIME_CONFIG_NOT_AVAILABLE_LOCALLY"
        )

    report = {
        "version": "V5.216",
        "country": "Belgium",
        "countryCode": "BE",
        "community": "Flanders",
        "filesScanned": scanned,
        "hits": hits,
        "literalAbsoluteUrls": sorted(urls),
        "backendCandidates": backend_candidates,
        "status": status,
        "constraints": {
            "networkRequests": 0,
            "endpointProbes": 0,
            "collection": 0,
            "normalization": 0,
            "discoveryReportsUsedAsBackendEvidence": False,
            "fwbModified": False,
            "frozenCountriesTouched": False,
            "supabaseTouched": False,
            "appTsxTouched": False,
            "matchingTouched": False,
        },
    }

    OUT.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    OUT.write_text(
        json.dumps(
            report,
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )

    print()
    print("FILES")
    print("-" * 78)
    print(f"Scanned: {scanned}")
    print(f"Files with signals: {len(hits)}")

    for item in hits:
        print(item["file"])

    print()
    print("LITERAL BACKEND CANDIDATES")
    print("-" * 78)

    if backend_candidates:
        for url in backend_candidates:
            print(url)
    else:
        print("(none)")

    print()
    print("IMPORTANT CONTEXTS")
    print("-" * 78)

    number = 0

    priority = {
        "APP_BASE_HREF",
        "base href",
        "basehref",
        "apiUrl",
        "apiURL",
        "baseUrl",
        "baseURL",
        "HttpInterceptor",
        "intercept(",
        "proxy",
    }

    for item in hits:
        for signal in item["signals"]:
            if signal["signal"] not in priority:
                continue

            for ctx in signal["contexts"]:
                number += 1

                print()
                print(
                    f"[{number}] "
                    f"file={item['file']}"
                )
                print(
                    f"signal={signal['signal']!r} "
                    f"offset={ctx['offset']}"
                )
                print(ctx["context"])

    if number == 0:
        print("(none)")

    print()
    print(f"Status: {status}")
    print(f"Saved: {OUT}")

    print()
    print("NO network request performed.")
    print("NO endpoint called.")
    print("NO programmes collected.")
    print("NO normalization performed.")
    print("NO FWB dataset modified.")
    print("NO frozen country touched.")


if __name__ == "__main__":
    main()
