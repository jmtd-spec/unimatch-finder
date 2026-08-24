#!/usr/bin/env python3
"""
UniMatch provider website audit — Phase 3 priority countries.

Priority countries:
- Portugal (PT)
- Poland (PL)
- Croatia (HR)
- Germany (DE)
- Netherlands (NL)

Why this phase
--------------
France is intentionally excluded from enrichment priority. UniMatch now excludes
French matches that have no resolved official URL. This workflow instead spends
the enrichment budget on countries where official provider links are more useful.

Strategy
--------
1. Read CURRENT rows still missing website from Supabase (READ ONLY).
2. Extract any plausible URL hints already present in source_metadata.
3. Run one targeted OpenAlex institution search per provider using the existing
   OPENALEX_API_KEY and a same-country filter.
4. Use Wikidata P856 when the strongest OpenAlex candidates expose Wikidata IDs.
5. Probe only plausible HTTPS candidates and crawl a few same-host institutional
   pages for identity evidence.
6. Produce STRONG / REVIEW / REJECT / UNVERIFIED artifacts.
7. ZERO database writes. Nothing is write-approved automatically.

This is deliberately a single bulk workflow: no static 1,393-row JSON is needed.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import difflib
import html
import ipaddress
import json
import os
import re
import socket
import threading
import time
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

import psycopg
import requests
from bs4 import BeautifulSoup
from psycopg.rows import dict_row


TARGET_COUNTRIES = ("PT", "PL", "HR", "DE", "NL")
EXPECTED_FROM_RECONCILIATION = {
    "PT": 628,
    "PL": 409,
    "HR": 154,
    "DE": 137,
    "NL": 65,
}

OPENALEX = "https://api.openalex.org/institutions"
TIMEOUT = 26
OPENALEX_RESULTS = 6
SEARCH_WORKERS = 5
SITE_WORKERS = 8
MAX_BYTES = 1_500_000
MAX_SITE_PAGES = 4
MAX_CANDIDATES_TO_PROBE = 4

# Keep OpenAlex below a conservative request rate even with concurrent workers.
OA_LOCK = threading.Lock()
OA_LAST_REQUEST = 0.0
OA_MIN_INTERVAL = 0.14

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "wikidata.org", "facebook.com", "linkedin.com",
    "instagram.com", "twitter.com", "x.com", "youtube.com",
    "unirank.org", "4icu.org", "free-apply.com", "studyportals.com",
    "mastersportal.com", "bachelorsportal.com", "phdportal.com",
    "hotcoursesabroad.com", "researchgate.net", "crunchbase.com",
    "duckduckgo.com", "google.", "bing.com", "yahoo.com",
}

GENERIC_TOKENS = {
    "university", "universitat", "universite", "universita", "universidade",
    "universitatea", "universitetas", "universitet", "college", "school",
    "hochschule", "fachhochschule", "akademia", "academy", "ecole", "escola",
    "instituto", "institute", "institut", "superior", "superiore", "superieure",
    "higher", "applied", "sciences", "science", "studies", "education",
    "technology", "technische", "technological", "national", "nationale",
    "nacional", "state", "public", "private", "business", "arts", "art",
    "music", "design", "medical", "medicine", "gmbh", "ltd", "inc",
    "stichting", "hogeschool", "polytechnic", "faculty", "department",
    "universidade", "universidade", "szkola", "szkoła", "uczelnia",
    "of", "de", "der", "die", "des", "du", "da", "di", "della", "do", "dos",
    "the", "and", "et", "i", "im", "in", "zu", "fur", "für", "w", "u",
}

NAV_HINTS = (
    "about", "contact", "institution", "university", "school", "college",
    "who-we-are", "who we are", "presentation", "history", "campus",
    "o-nas", "uczelnia", "kontakt", "uber-uns", "ueber-uns",
    "a-propos", "mission", "organisation", "organization",
    "sobre", "institucional", "contactos", "contato",
)

COUNTRY_TEXT_HINTS = {
    "PT": ("portugal", "portugues", "português"),
    "PL": ("poland", "polska", "polski"),
    "HR": ("croatia", "hrvatska", "hrvatski"),
    "DE": ("germany", "deutschland", "deutsch"),
    "NL": ("netherlands", "nederland", "nederlandse"),
}


def norm(value):
    if not value:
        return ""
    value = unicodedata.normalize("NFD", str(value))
    value = "".join(c for c in value if unicodedata.category(c) != "Mn")
    value = value.casefold().replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def similarity(a, b):
    return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()


def distinctive_tokens(name):
    out = []
    for token in norm(name).split():
        if len(token) >= 3 and token not in GENERIC_TOKENS and token not in out:
            out.append(token)
    return out


def token_coverage(name, text):
    tokens = distinctive_tokens(name)
    if not tokens:
        return 0.0
    hay = norm(text)
    return sum(1 for token in tokens if token in hay) / len(tokens)


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def load_current_missing(conn):
    placeholders = ",".join(["%s"] * len(TARGET_COUNTRIES))

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("BEGIN TRANSACTION READ ONLY")

        cur.execute("""
            select column_name
            from information_schema.columns
            where table_schema='public'
              and table_name='catalogue_providers'
        """)
        columns = {r["column_name"] for r in cur.fetchall()}

        required = {
            "id", "name", "country_code", "website", "source_metadata"
        }
        missing = required - columns
        if missing:
            raise RuntimeError(
                f"catalogue_providers missing columns: {sorted(missing)}"
            )

        city_expr = "city" if "city" in columns else "NULL::text AS city"

        cur.execute(f"""
            select
                id::text as provider_id,
                name as provider_name,
                country_code,
                {city_expr},
                source_metadata
            from public.catalogue_providers
            where country_code in ({placeholders})
              and name is not null
              and btrim(name) <> ''
              and (website is null or btrim(website) = '')
            order by country_code, name, id
        """, TARGET_COUNTRIES)

        return cur.fetchall()


def recursive_urls(value):
    found = []

    def walk(node):
        if isinstance(node, dict):
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)
        elif isinstance(node, str):
            for match in re.findall(r"https?://[^\s\"'<>]+", node):
                found.append(match.rstrip(".,);]}"))

    walk(value)
    return list(dict.fromkeys(found))


def safe_host(host):
    host = host.lower().rstrip(".")

    if any(part in host for part in BLOCKED_HOST_PARTS):
        return False, "blocked_host"

    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        return False, "local_host"

    try:
        ip = ipaddress.ip_address(host)
        if (
            ip.is_private or ip.is_loopback or ip.is_link_local
            or ip.is_reserved or ip.is_multicast
        ):
            return False, "non_public_ip"
        return True, None
    except ValueError:
        pass

    try:
        infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except Exception:
        return True, None

    for info in infos:
        try:
            ip = ipaddress.ip_address(info[4][0])
        except ValueError:
            continue

        if (
            ip.is_private or ip.is_loopback or ip.is_link_local
            or ip.is_reserved or ip.is_multicast
        ):
            return False, "resolves_to_non_public_ip"

    return True, None


def candidate_url(url):
    if not nonempty(url):
        return None

    try:
        parsed = urlparse(url.strip())
    except Exception:
        return None

    if not parsed.hostname:
        return None

    allowed, _ = safe_host(parsed.hostname)
    if not allowed:
        return None

    path = parsed.path or "/"
    if not path.startswith("/"):
        path = "/" + path

    return f"https://{parsed.hostname.lower()}{path}"


def origin(url):
    if not url:
        return None
    try:
        p = urlparse(url)
    except Exception:
        return None
    if not p.hostname:
        return None
    return f"https://{p.hostname.lower()}/"


def request_json(session, url, *, params=None, retries=6, throttle_openalex=False):
    global OA_LAST_REQUEST
    last = None

    for attempt in range(retries):
        if throttle_openalex:
            with OA_LOCK:
                delay = OA_MIN_INTERVAL - (time.monotonic() - OA_LAST_REQUEST)
                if delay > 0:
                    time.sleep(delay)
                OA_LAST_REQUEST = time.monotonic()

        try:
            response = session.get(url, params=params, timeout=TIMEOUT)

            if response.status_code == 429:
                wait = min(60, 2 ** (attempt + 1))
                reset = response.headers.get("X-RateLimit-Reset")
                print(
                    f"OpenAlex 429; reset={reset}; retrying in {wait}s"
                )
                time.sleep(wait)
                last = RuntimeError("HTTP 429")
                continue

            response.raise_for_status()
            return response.json()

        except Exception as exc:
            last = exc
            if attempt + 1 < retries:
                time.sleep(min(20, 2 ** attempt))

    raise last or RuntimeError("request failed")


def targeted_openalex(row, api_key):
    session = requests.Session()
    session.headers.update({
        "User-Agent": "UniMatch-priority-country-audit/1.0",
        "Accept": "application/json",
    })

    payload = request_json(
        session,
        OPENALEX,
        params={
            "api_key": api_key,
            "search": row["provider_name"],
            "filter": f"country_code:{row['country_code']}",
            "per_page": OPENALEX_RESULTS,
            "select": (
                "id,ror,display_name,display_name_acronyms,"
                "display_name_alternatives,country_code,homepage_url,"
                "geo,ids,type,works_count"
            ),
        },
        throttle_openalex=True,
    )

    candidates = []

    for item in payload.get("results") or []:
        names = []
        display = str(item.get("display_name") or "").strip()
        if display:
            names.append(display)

        for key in ("display_name_acronyms", "display_name_alternatives"):
            values = item.get(key)
            if isinstance(values, list):
                names.extend(str(v).strip() for v in values if str(v).strip())

        seen = set()
        clean_names = []
        for name in names:
            nn = norm(name)
            if nn and nn not in seen:
                seen.add(nn)
                clean_names.append(name)

        best_name = ""
        best_sim = 0.0
        exact = False

        for name in clean_names:
            sim = similarity(row["provider_name"], name)
            if sim > best_sim:
                best_sim = sim
                best_name = name
            if norm(row["provider_name"]) == norm(name):
                exact = True

        geo = item.get("geo") or {}
        city_sim = None
        if row.get("city") and geo.get("city"):
            city_sim = similarity(row["city"], geo.get("city"))

        candidates.append({
            "openalex_id": item.get("id"),
            "ror": item.get("ror"),
            "display_name": display,
            "names": clean_names,
            "best_registry_name": best_name,
            "name_similarity": round(best_sim, 4),
            "exact_alias": exact,
            "homepage_url": item.get("homepage_url"),
            "city": geo.get("city"),
            "city_similarity": (
                round(city_sim, 4) if city_sim is not None else None
            ),
            "ids": item.get("ids") or {},
            "type": item.get("type"),
            "works_count": item.get("works_count"),
        })

    candidates.sort(
        key=lambda c: (
            c["exact_alias"],
            c["name_similarity"],
            bool(c.get("homepage_url")),
            c.get("city_similarity") or 0,
            c.get("works_count") or 0,
        ),
        reverse=True,
    )

    return candidates


def wikidata_websites(wikidata_url):
    if not wikidata_url:
        return []

    qid = str(wikidata_url).rstrip("/").split("/")[-1]
    if not re.fullmatch(r"Q\d+", qid):
        return []

    session = requests.Session()
    session.headers.update({
        "User-Agent": "UniMatch-priority-country-audit/1.0",
        "Accept": "application/json",
    })

    try:
        payload = request_json(
            session,
            f"https://www.wikidata.org/wiki/Special:EntityData/{qid}.json",
            retries=3,
        )
    except Exception:
        return []

    entity = (payload.get("entities") or {}).get(qid) or {}
    claims = entity.get("claims") or {}
    out = []

    for claim in claims.get("P856") or []:
        try:
            value = claim["mainsnak"]["datavalue"]["value"]
        except Exception:
            continue

        c = candidate_url(value)
        if c and c not in out:
            out.append(c)

    return out[:4]


def fetch_html(url):
    try:
        parsed = urlparse(url)
    except Exception:
        return None, "invalid_url"

    if parsed.scheme != "https" or not parsed.hostname:
        return None, "not_https"

    allowed, reason = safe_host(parsed.hostname)
    if not allowed:
        return None, reason

    try:
        with requests.get(
            url,
            headers={
                "User-Agent": "UniMatch-priority-country-audit/1.0",
                "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.2",
            },
            timeout=TIMEOUT,
            allow_redirects=True,
            stream=True,
        ) as response:
            final = response.url
            fp = urlparse(final)

            if fp.scheme.lower() != "https" or not fp.hostname:
                return None, "final_not_https"

            allowed, reason = safe_host(fp.hostname)
            if not allowed:
                return None, f"unsafe_final:{reason}"

            chunks = []
            total = 0

            for chunk in response.iter_content(65536):
                if not chunk:
                    continue
                remaining = MAX_BYTES - total
                if remaining <= 0:
                    break
                chunks.append(chunk[:remaining])
                total += min(len(chunk), remaining)

            body = b"".join(chunks)
            ctype = (response.headers.get("content-type") or "").lower()

            if not (
                "text/html" in ctype
                or "application/xhtml+xml" in ctype
                or b"<html" in body[:1500].lower()
            ):
                return None, "non_html"

            soup = BeautifulSoup(
                body.decode("utf-8", errors="replace"),
                "html.parser",
            )

            title = soup.title.get_text(" ", strip=True) if soup.title else ""
            h1tag = soup.find("h1")
            h1 = h1tag.get_text(" ", strip=True) if h1tag else ""

            meta_names = []
            for attrs in (
                {"property": "og:site_name"},
                {"name": "application-name"},
                {"name": "apple-mobile-web-app-title"},
            ):
                tag = soup.find("meta", attrs=attrs)
                if tag and tag.get("content"):
                    meta_names.append(str(tag["content"]))

            nav_links = []
            final_host = fp.hostname.lower()

            for a in soup.find_all("a", href=True):
                href = urljoin(final, str(a["href"]))
                ap = urlparse(href)

                if (
                    ap.scheme == "https"
                    and ap.hostname
                    and ap.hostname.lower() == final_host
                ):
                    label = (
                        a.get_text(" ", strip=True)
                        + " "
                        + ap.path
                    ).casefold()

                    if any(h in label for h in NAV_HINTS):
                        href = href.split("#", 1)[0]
                        if href not in nav_links:
                            nav_links.append(href)

            for tag in soup(["script", "style", "noscript", "svg"]):
                tag.decompose()

            visible = re.sub(
                r"\s+",
                " ",
                soup.get_text(" ", strip=True),
            )[:220_000]

            return {
                "requested_url": url,
                "final_url": final,
                "status": response.status_code,
                "title": re.sub(r"\s+", " ", html.unescape(title))[:600],
                "h1": re.sub(r"\s+", " ", html.unescape(h1))[:600],
                "meta_site_names": meta_names[:10],
                "visible_text": visible,
                "nav_links": nav_links[:12],
            }, None

    except Exception as exc:
        return None, f"{type(exc).__name__}: {exc}"


def deep_probe(row, url):
    start = candidate_url(url)
    if not start:
        return {
            "candidate_url": url,
            "network_ok": False,
            "error": "invalid_candidate",
        }

    queue = []
    for initial in (start, origin(start)):
        if initial and initial not in queue:
            queue.append(initial)

    pages = []
    errors = []

    while queue and len(pages) < MAX_SITE_PAGES:
        current = queue.pop(0)
        page, error = fetch_html(current)

        if error:
            errors.append({"url": current, "error": error})
            continue

        pages.append(page)

        for link in page.get("nav_links") or []:
            if link not in queue and all(
                p["requested_url"] != link for p in pages
            ):
                queue.append(link)

    if not pages:
        return {
            "candidate_url": start,
            "network_ok": False,
            "errors": errors[:10],
        }

    metadata = " ".join(
        " ".join([
            p.get("title") or "",
            p.get("h1") or "",
            " ".join(p.get("meta_site_names") or []),
        ])
        for p in pages
    )

    corpus = " ".join(
        (p.get("title") or "")
        + " "
        + (p.get("h1") or "")
        + " "
        + " ".join(p.get("meta_site_names") or [])
        + " "
        + (p.get("visible_text") or "")
        for p in pages
    )

    pname = row["provider_name"]
    tokens = distinctive_tokens(pname)
    hints = COUNTRY_TEXT_HINTS.get(row["country_code"], ())

    return {
        "candidate_url": start,
        "network_ok": True,
        "pages_crawled": len(pages),
        "final_urls": list(dict.fromkeys(
            p.get("final_url") for p in pages if p.get("final_url")
        )),
        "titles": [p.get("title") for p in pages if p.get("title")][:10],
        "h1s": [p.get("h1") for p in pages if p.get("h1")][:10],
        "identity": {
            "provider_exact_metadata": (
                bool(norm(pname)) and norm(pname) in norm(metadata)
            ),
            "provider_exact_corpus": (
                bool(norm(pname)) and norm(pname) in norm(corpus)
            ),
            "provider_token_coverage": round(
                token_coverage(pname, corpus), 4
            ),
            "distinctive_token_count": len(tokens),
            "city_present": bool(
                row.get("city")
                and norm(row["city"]) in norm(corpus)
            ),
            "country_hint_present": any(
                norm(hint) in norm(corpus) for hint in hints
            ),
        },
        "errors": errors[:10],
    }


def search_one(row, api_key):
    result = {
        "provider_id": row["provider_id"],
        "provider_name": row["provider_name"],
        "country_code": row["country_code"],
        "city": row.get("city"),
        "write_approved": False,
    }

    try:
        oa = targeted_openalex(row, api_key)
    except Exception as exc:
        oa = []
        result["openalex_error"] = f"{type(exc).__name__}: {exc}"

    result["openalex_candidates"] = oa

    candidate_map = {}

    def add(url, source, registry=None):
        c = candidate_url(url)
        if not c:
            return

        existing = candidate_map.get(c)
        priority = {
            "wikidata_P856": 4,
            "source_metadata": 3,
            "openalex_homepage": 2,
        }

        item = {
            "url": c,
            "source": source,
        }
        if registry:
            item["registry"] = registry

        if (
            existing is None
            or priority.get(source, 0) > priority.get(existing["source"], 0)
        ):
            candidate_map[c] = item

    for url in recursive_urls(row.get("source_metadata")):
        add(url, "source_metadata")

    for candidate in oa[:2]:
        if (
            candidate["exact_alias"]
            or candidate["name_similarity"] >= 0.76
        ):
            add(
                candidate.get("homepage_url"),
                "openalex_homepage",
                registry=candidate,
            )

            wikidata = (candidate.get("ids") or {}).get("wikidata")
            for url in wikidata_websites(wikidata):
                add(
                    url,
                    "wikidata_P856",
                    registry=candidate,
                )

    # Keep only a few plausible candidates per row.
    candidates = list(candidate_map.values())[:MAX_CANDIDATES_TO_PROBE]
    result["candidate_urls"] = candidates

    if not candidates:
        result["priority_class"] = "PRIORITY_UNVERIFIED"
        result["reason"] = "no_registry_or_metadata_candidate"
        return result

    return result


def score_candidate(row, item):
    probe = item.get("probe") or {}
    ident = probe.get("identity") or {}
    registry = item.get("registry") or {}

    cov = float(ident.get("provider_token_coverage") or 0)
    token_count = int(ident.get("distinctive_token_count") or 0)
    reg_sim = float(registry.get("name_similarity") or 0)
    reg_exact = bool(registry.get("exact_alias"))

    score = 0.0

    if ident.get("provider_exact_metadata"):
        score += 5.0
    if ident.get("provider_exact_corpus"):
        score += 3.0

    score += min(3.0, cov * 3.0)

    if ident.get("city_present"):
        score += 0.6
    if ident.get("country_hint_present"):
        score += 0.2

    if item["source"] == "wikidata_P856":
        score += 2.2
    elif item["source"] == "source_metadata":
        score += 1.4
    elif item["source"] == "openalex_homepage":
        score += 1.0

    if reg_exact:
        score += 1.5
    elif reg_sim >= 0.94:
        score += 1.0
    elif reg_sim >= 0.86:
        score += 0.5

    # Short generic names need more evidence.
    if token_count <= 1 and not ident.get("provider_exact_metadata"):
        score -= 1.0

    return round(score, 4)


def finalize_one(result):
    candidates = result.get("candidate_urls") or []

    live = []
    for item in candidates:
        if (item.get("probe") or {}).get("network_ok"):
            item["score"] = score_candidate(result, item)
            live.append(item)

    if not live:
        result["priority_class"] = "PRIORITY_UNVERIFIED"
        result["reason"] = "candidate_sites_not_live_verified"
        return result

    live.sort(key=lambda x: x.get("score", 0), reverse=True)
    best = live[0]
    second = live[1] if len(live) > 1 else None

    score = float(best.get("score") or 0)
    second_score = float(second.get("score") or 0) if second else 0.0
    margin = score - second_score

    ident = (best.get("probe") or {}).get("identity") or {}
    registry = best.get("registry") or {}

    cov = float(ident.get("provider_token_coverage") or 0)
    token_count = int(ident.get("distinctive_token_count") or 0)
    reg_sim = float(registry.get("name_similarity") or 0)
    reg_exact = bool(registry.get("exact_alias"))
    official_source = best["source"] in {
        "wikidata_P856",
        "source_metadata",
        "openalex_homepage",
    }

    strong_identity = (
        ident.get("provider_exact_metadata")
        or (
            ident.get("provider_exact_corpus")
            and cov >= 0.88
        )
        or (
            cov == 1.0
            and token_count >= 3
            and (
                ident.get("city_present")
                or reg_exact
                or reg_sim >= 0.96
            )
        )
    )

    strong_registry = (
        reg_exact
        or reg_sim >= 0.94
        or (
            best["source"] == "source_metadata"
            and ident.get("provider_exact_metadata")
        )
    )

    if (
        score >= 7.0
        and strong_identity
        and official_source
        and strong_registry
        and margin >= 0.8
    ):
        result["priority_class"] = "PRIORITY_STRONG"
        result["reason"] = "targeted_registry_plus_live_official_site_identity"
    elif (
        score >= 4.6
        and (
            ident.get("provider_exact_corpus")
            or cov >= 0.68
        )
    ):
        result["priority_class"] = "PRIORITY_REVIEW"
        result["reason"] = "plausible_but_not_safe_enough"
    else:
        result["priority_class"] = "PRIORITY_REJECT"
        result["reason"] = "identity_or_registry_evidence_too_weak"

    result["winning_candidate"] = best
    result["score_margin"] = round(margin, 4)

    if result["priority_class"] in {"PRIORITY_STRONG", "PRIORITY_REVIEW"}:
        finals = (best.get("probe") or {}).get("final_urls") or []
        result["proposed_website"] = origin(
            finals[0] if finals else best["url"]
        )

    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--output-dir",
        default="scripts/data/provider-website-phase3-priority-countries",
    )
    args = parser.parse_args()

    db_url = os.environ.get("SUPABASE_DB_URL")
    api_key = os.environ.get("OPENALEX_API_KEY")

    if not db_url:
        raise SystemExit("SUPABASE_DB_URL is required")
    if not api_key:
        raise SystemExit("OPENALEX_API_KEY is required")

    output = Path(args.output_dir)
    output.mkdir(parents=True, exist_ok=True)

    started = datetime.now(timezone.utc)

    with psycopg.connect(db_url, autocommit=False) as conn:
        rows = load_current_missing(conn)
        conn.rollback()

    country_counts = Counter(r["country_code"] for r in rows)

    print("=== PHASE 3 PRIORITY COUNTRIES ===")
    print("Countries:", ", ".join(TARGET_COUNTRIES))
    print("Current missing rows:", len(rows))
    for cc in TARGET_COUNTRIES:
        print(
            f"{cc}: {country_counts.get(cc, 0)} "
            f"(reconciliation expected {EXPECTED_FROM_RECONCILIATION[cc]})"
        )
    print("Database: READ ONLY")
    print("Database writes: 0")

    searched = []

    with concurrent.futures.ThreadPoolExecutor(
        max_workers=SEARCH_WORKERS
    ) as pool:
        future_map = {
            pool.submit(search_one, row, api_key): row
            for row in rows
        }

        done = 0
        total = len(future_map)

        for future in concurrent.futures.as_completed(future_map):
            row = future_map[future]

            try:
                result = future.result()
            except Exception as exc:
                result = {
                    "provider_id": row["provider_id"],
                    "provider_name": row["provider_name"],
                    "country_code": row["country_code"],
                    "city": row.get("city"),
                    "priority_class": "PRIORITY_UNVERIFIED",
                    "reason": "search_worker_exception",
                    "error": f"{type(exc).__name__}: {exc}",
                    "write_approved": False,
                    "candidate_urls": [],
                }

            searched.append(result)
            done += 1

            if done % 100 == 0 or done == total:
                print(f"Registry search: {done}/{total}")

    # Probe all candidate URLs in a separate bounded pool.
    probe_jobs = []

    for result in searched:
        for item in result.get("candidate_urls") or []:
            probe_jobs.append((result, item))

    print(f"Candidate website probes scheduled: {len(probe_jobs)}")

    with concurrent.futures.ThreadPoolExecutor(
        max_workers=SITE_WORKERS
    ) as pool:
        future_map = {
            pool.submit(
                deep_probe,
                result,
                item["url"],
            ): (result, item)
            for result, item in probe_jobs
        }

        done = 0
        total = len(future_map)

        for future in concurrent.futures.as_completed(future_map):
            result, item = future_map[future]

            try:
                item["probe"] = future.result()
            except Exception as exc:
                item["probe"] = {
                    "network_ok": False,
                    "error": f"{type(exc).__name__}: {exc}",
                }

            done += 1

            if done % 100 == 0 or done == total:
                print(f"Site probes: {done}/{total}")

    results = [finalize_one(r) for r in searched]

    results.sort(
        key=lambda r: (
            TARGET_COUNTRIES.index(r["country_code"]),
            r["provider_name"],
            r["provider_id"],
        )
    )

    classes = Counter(r["priority_class"] for r in results)
    strong = [
        r for r in results
        if r["priority_class"] == "PRIORITY_STRONG"
    ]
    review = [
        r for r in results
        if r["priority_class"] == "PRIORITY_REVIEW"
    ]
    reject = [
        r for r in results
        if r["priority_class"] == "PRIORITY_REJECT"
    ]
    unresolved = [
        r for r in results
        if r["priority_class"] == "PRIORITY_UNVERIFIED"
    ]

    per_country = {}
    for cc in TARGET_COUNTRIES:
        subset = [r for r in results if r["country_code"] == cc]
        cc_classes = Counter(r["priority_class"] for r in subset)
        per_country[cc] = {
            "missing_rows_scanned": len(subset),
            "class_counts": dict(sorted(cc_classes.items())),
            "strong": cc_classes.get("PRIORITY_STRONG", 0),
            "review": cc_classes.get("PRIORITY_REVIEW", 0),
        }

    summary = {
        "started_at": started.isoformat(),
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "target_countries": list(TARGET_COUNTRIES),
        "database_transaction": "READ ONLY",
        "database_writes": 0,
        "write_approved_rows": 0,
        "current_missing_rows_scanned": len(rows),
        "reconciliation_expected_rows": sum(
            EXPECTED_FROM_RECONCILIATION.values()
        ),
        "current_country_counts": {
            cc: country_counts.get(cc, 0)
            for cc in TARGET_COUNTRIES
        },
        "expected_country_counts": EXPECTED_FROM_RECONCILIATION,
        "counts_match_reconciliation": all(
            country_counts.get(cc, 0)
            == EXPECTED_FROM_RECONCILIATION[cc]
            for cc in TARGET_COUNTRIES
        ),
        "candidate_site_probes": len(probe_jobs),
        "class_counts": dict(sorted(classes.items())),
        "priority_strong": len(strong),
        "priority_review": len(review),
        "priority_reject": len(reject),
        "priority_unverified": len(unresolved),
        "per_country": per_country,
        "next_gate": "HUMAN_ARTIFACT_REVIEW_BEFORE_ANY_SAFE_WRITE",
    }

    (output / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "priority-results.json").write_text(
        json.dumps(
            {"summary": summary, "rows": results},
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )
    (output / "priority-strong-for-review.json").write_text(
        json.dumps(strong, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "priority-review.json").write_text(
        json.dumps(review, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "priority-reject.json").write_text(
        json.dumps(reject, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "priority-unverified.json").write_text(
        json.dumps(unresolved, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== PHASE 3 SUMMARY ===")
    print(json.dumps(summary, ensure_ascii=False, indent=2))

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
