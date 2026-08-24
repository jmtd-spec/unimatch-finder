#!/usr/bin/env python3
"""
UniMatch provider website audit — Phase 2 v6, final Wikidata + targeted web pass.

Scope:
- exactly 44 providers classified DEEP_UNVERIFIED in phase2 v5.
- READ ONLY Supabase access.
- ZERO database writes.
- no existing website is overwritten.
- address is never written.

Evidence sources:
1. URL/domain hints already stored in catalogue_providers.source_metadata.
2. Wikidata entity search + P856 official website claims.
3. A bounded DuckDuckGo HTML search fallback, only for rows that still need a
   candidate after metadata + Wikidata. This is 44 rows max, not a 7k crawl.
4. Live HTTPS identity verification on candidate sites, including a small
   same-host crawl for About / Contact / institution pages.

Output:
- WEB_STRONG: conservative candidate for a later human-reviewed SAFE_WRITE.
- WEB_REVIEW: plausible but still not safe enough.
- WEB_REJECT: candidate evidence conflicts with provider identity.
- WEB_UNVERIFIED: no reliable candidate or network/search failure.
- CURRENTLY_FILLED: DB website is no longer empty; no action needed.

Nothing is write-approved by this workflow.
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
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, unquote, urljoin, urlparse

import psycopg
import requests
from bs4 import BeautifulSoup
from psycopg.rows import dict_row


TIMEOUT = 28
MAX_BYTES = 1_500_000
WORKERS = 5
MAX_WIKIDATA_RESULTS = 8
MAX_SEARCH_RESULTS = 8
MAX_CANDIDATES = 8
MAX_PAGES_PER_SITE = 5

WIKIDATA_API = "https://www.wikidata.org/w/api.php"
DDG_HTML = "https://html.duckduckgo.com/html/"

SEARCH_LOCK = threading.Lock()
LAST_SEARCH_AT = 0.0
SEARCH_MIN_INTERVAL = 1.15

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "wikidata.org", "facebook.com", "linkedin.com",
    "instagram.com", "twitter.com", "x.com", "youtube.com",
    "unirank.org", "4icu.org", "free-apply.com", "studyportals.com",
    "mastersportal.com", "bachelorsportal.com", "phdportal.com",
    "hotcoursesabroad.com", "researchgate.net", "crunchbase.com",
    "yelp.", "tripadvisor.", "pinterest.", "tiktok.",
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
    "observatory", "lycee", "lycée",
    "of", "de", "der", "die", "des", "du", "da", "di", "della", "do", "dos",
    "the", "and", "et", "i", "im", "in", "zu", "fur", "für", "w", "u",
}

NAV_HINTS = (
    "about", "contact", "institution", "university", "school", "college",
    "who-we-are", "who we are", "presentation", "history", "campus",
    "o-nas", "uczelnia", "kontakt", "despre", "prezentare",
    "chi-siamo", "contatti", "uber-uns", "ueber-uns", "portrait",
    "a-propos", "nous-connaitre", "l-ecole", "lecole",
    "mission", "organisation", "organization",
)

COUNTRY_HINTS = {
    "AT": ["austria", "osterreich", "österreich"],
    "BG": ["bulgaria", "bulgarian"],
    "CZ": ["czech", "czechia", "praha", "prague"],
    "DE": ["germany", "deutschland", "deutsch"],
    "FR": ["france", "francais", "français"],
    "IT": ["italy", "italia", "italiano"],
    "LT": ["lithuania", "lietuva"],
    "PL": ["poland", "polska", "polski"],
    "PT": ["portugal", "portugues", "português"],
    "RO": ["romania", "românia", "romanian"],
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
    return sum(1 for t in tokens if t in hay) / len(tokens)


def load_manifest(path):
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    rows = payload.get("rows")
    if not isinstance(rows, list) or len(rows) != 44:
        raise RuntimeError("v6 manifest must contain exactly 44 rows")

    ids = set()
    for row in rows:
        pid = str(uuid.UUID(str(row["provider_id"])))
        if pid != row["provider_id"]:
            raise RuntimeError("Non-canonical UUID in manifest")
        if pid in ids:
            raise RuntimeError("Duplicate provider UUID in manifest")
        ids.add(pid)

    return payload, rows


def load_current_db(conn, rows):
    ids = [uuid.UUID(r["provider_id"]) for r in rows]

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("BEGIN TRANSACTION READ ONLY")
        cur.execute("""
            select
              id::text as provider_id,
              name as provider_name,
              country_code,
              website,
              source_metadata
            from public.catalogue_providers
            where id = any(%s)
        """, (ids,))
        return {r["provider_id"]: r for r in cur.fetchall()}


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

    if any(x in host for x in BLOCKED_HOST_PARTS):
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
    if not isinstance(url, str) or not url.strip():
        return None

    try:
        p = urlparse(url.strip())
    except Exception:
        return None

    if not p.hostname:
        return None

    allowed, _ = safe_host(p.hostname)
    if not allowed:
        return None

    path = p.path or "/"
    if not path.startswith("/"):
        path = "/" + path

    return f"https://{p.hostname.lower()}{path}"


def origin(url):
    try:
        p = urlparse(url)
    except Exception:
        return None
    if not p.hostname:
        return None
    return f"https://{p.hostname.lower()}/"


def get_json(session, url, *, params=None, retries=4):
    last = None

    for attempt in range(retries):
        try:
            response = session.get(url, params=params, timeout=TIMEOUT)
            if response.status_code == 429:
                time.sleep(min(20, 2 ** (attempt + 1)))
                last = RuntimeError("HTTP 429")
                continue
            response.raise_for_status()
            return response.json()
        except Exception as exc:
            last = exc
            if attempt + 1 < retries:
                time.sleep(min(10, 2 ** attempt))

    raise last or RuntimeError("request failed")


def wikidata_candidates(row):
    session = requests.Session()
    session.headers.update({
        "User-Agent": "UniMatch-provider-v6/1.0",
        "Accept": "application/json",
    })

    queries = [row["provider_name"]]
    stripped = re.sub(
        r"\b(site de|site of|s\.r\.o\.|gmbh|din bucuresti|din bucurești)\b",
        " ",
        row["provider_name"],
        flags=re.I,
    )
    stripped = re.sub(r"\s+", " ", stripped).strip()
    if norm(stripped) != norm(row["provider_name"]):
        queries.append(stripped)

    entities = {}

    for query in queries[:2]:
        try:
            payload = get_json(
                session,
                WIKIDATA_API,
                params={
                    "action": "wbsearchentities",
                    "search": query,
                    "language": "en",
                    "uselang": "en",
                    "type": "item",
                    "limit": MAX_WIKIDATA_RESULTS,
                    "format": "json",
                    "origin": "*",
                },
            )
        except Exception:
            continue

        for hit in payload.get("search") or []:
            qid = hit.get("id")
            if qid and qid not in entities:
                entities[qid] = {
                    "qid": qid,
                    "search_label": hit.get("label"),
                    "search_description": hit.get("description"),
                    "search_match": (hit.get("match") or {}).get("text"),
                }

    out = []

    for qid, hit in list(entities.items())[:12]:
        try:
            payload = get_json(
                session,
                f"https://www.wikidata.org/wiki/Special:EntityData/{qid}.json",
                retries=3,
            )
        except Exception:
            continue

        entity = (payload.get("entities") or {}).get(qid) or {}
        labels = entity.get("labels") or {}
        aliases = entity.get("aliases") or {}
        claims = entity.get("claims") or {}

        names = []
        for lang in ("en", "fr", "de", "it", "pl", "pt", "ro", "bg", "cs", "lt"):
            label = (labels.get(lang) or {}).get("value")
            if label:
                names.append(label)
            for alias in aliases.get(lang) or []:
                value = alias.get("value")
                if value:
                    names.append(value)

        if hit.get("search_label"):
            names.append(hit["search_label"])
        if hit.get("search_match"):
            names.append(hit["search_match"])

        clean_names = []
        seen = set()
        for name in names:
            nn = norm(name)
            if nn and nn not in seen:
                seen.add(nn)
                clean_names.append(name)

        best_sim = max(
            (similarity(row["provider_name"], n) for n in clean_names),
            default=0.0,
        )
        exact_alias = any(
            norm(row["provider_name"]) == norm(n)
            for n in clean_names
        )

        websites = []
        for claim in claims.get("P856") or []:
            try:
                value = claim["mainsnak"]["datavalue"]["value"]
            except Exception:
                continue
            c = candidate_url(value)
            if c and c not in websites:
                websites.append(c)

        if websites:
            out.append({
                "qid": qid,
                "names": clean_names[:40],
                "description": hit.get("search_description"),
                "name_similarity": round(best_sim, 4),
                "exact_alias": exact_alias,
                "official_websites": websites[:5],
            })

    out.sort(
        key=lambda x: (
            x["exact_alias"],
            x["name_similarity"],
            len(x["official_websites"]),
        ),
        reverse=True,
    )
    return out


def ddg_search(row):
    global LAST_SEARCH_AT

    query = f'"{row["provider_name"]}" official website'

    with SEARCH_LOCK:
        delay = SEARCH_MIN_INTERVAL - (time.monotonic() - LAST_SEARCH_AT)
        if delay > 0:
            time.sleep(delay)

        try:
            response = requests.post(
                DDG_HTML,
                data={"q": query},
                headers={
                    "User-Agent": (
                        "Mozilla/5.0 (X11; Linux x86_64) "
                        "AppleWebKit/537.36 Chrome/124 Safari/537.36"
                    ),
                    "Accept": "text/html,application/xhtml+xml",
                },
                timeout=TIMEOUT,
            )
            LAST_SEARCH_AT = time.monotonic()
            response.raise_for_status()
        except Exception as exc:
            LAST_SEARCH_AT = time.monotonic()
            return [], f"{type(exc).__name__}: {exc}"

    soup = BeautifulSoup(response.text, "html.parser")
    results = []

    for result in soup.select(".result"):
        a = result.select_one(".result__a")
        if not a or not a.get("href"):
            continue

        raw = str(a["href"])
        parsed = urlparse(raw)

        if "duckduckgo.com" in (parsed.hostname or ""):
            uddg = parse_qs(parsed.query).get("uddg")
            if uddg:
                raw = unquote(uddg[0])

        c = candidate_url(raw)
        if not c:
            continue

        title = a.get_text(" ", strip=True)
        snippet_tag = result.select_one(".result__snippet")
        snippet = (
            snippet_tag.get_text(" ", strip=True)
            if snippet_tag else ""
        )

        host = urlparse(c).hostname
        if not host:
            continue

        if c not in [x["url"] for x in results]:
            results.append({
                "url": c,
                "title": title,
                "snippet": snippet,
            })

        if len(results) >= MAX_SEARCH_RESULTS:
            break

    return results, None


def fetch_html(url):
    try:
        p = urlparse(url)
    except Exception:
        return None, "invalid_url"

    if p.scheme != "https" or not p.hostname:
        return None, "not_https"

    allowed, reason = safe_host(p.hostname)
    if not allowed:
        return None, reason

    try:
        with requests.get(
            url,
            headers={
                "User-Agent": "UniMatch-provider-v6/1.0",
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
            )[:250_000]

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
    for u in (start, origin(start)):
        if u and u not in queue:
            queue.append(u)

    pages = []
    errors = []

    while queue and len(pages) < MAX_PAGES_PER_SITE:
        current = queue.pop(0)
        page, error = fetch_html(current)

        if error:
            errors.append({"url": current, "error": error})
            continue

        pages.append(page)

        for link in page.get("nav_links") or []:
            if link not in queue and all(
                p["requested_url"] != link
                for p in pages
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
        metadata + " " + (p.get("visible_text") or "")
        for p in pages
    )

    provider_name = row["provider_name"]
    tokens = distinctive_tokens(provider_name)
    country_hints = COUNTRY_HINTS.get(row["country_code"], [])

    return {
        "candidate_url": start,
        "network_ok": True,
        "pages_crawled": len(pages),
        "final_urls": list(dict.fromkeys(
            p["final_url"] for p in pages if p.get("final_url")
        )),
        "titles": [p.get("title") for p in pages if p.get("title")][:10],
        "h1s": [p.get("h1") for p in pages if p.get("h1")][:10],
        "identity": {
            "provider_exact_metadata": (
                bool(norm(provider_name))
                and norm(provider_name) in norm(metadata)
            ),
            "provider_exact_corpus": (
                bool(norm(provider_name))
                and norm(provider_name) in norm(corpus)
            ),
            "provider_token_coverage": round(
                token_coverage(provider_name, corpus),
                4,
            ),
            "distinctive_token_count": len(tokens),
            "city_present": bool(
                row.get("city")
                and norm(row["city"]) in norm(corpus)
            ),
            "country_hint_present": any(
                norm(hint) in norm(corpus)
                for hint in country_hints
            ),
        },
        "errors": errors[:10],
    }


def score_probe(row, candidate):
    probe = candidate["probe"]
    ident = probe.get("identity") or {}
    cov = float(ident.get("provider_token_coverage") or 0.0)
    source = candidate["source"]
    registry_sim = float(candidate.get("registry_name_similarity") or 0.0)
    exact_registry = bool(candidate.get("registry_exact_alias"))

    score = 0.0

    if ident.get("provider_exact_metadata"):
        score += 5.0
    if ident.get("provider_exact_corpus"):
        score += 3.0

    score += min(3.0, cov * 3.0)

    if ident.get("city_present"):
        score += 0.7
    if ident.get("country_hint_present"):
        score += 0.3

    if source == "wikidata_P856":
        score += 2.2
    elif source == "source_metadata":
        score += 1.5
    elif source == "v5_candidate":
        score += 0.8
    elif source == "web_search":
        score += 0.2

    if exact_registry:
        score += 1.3
    elif registry_sim >= 0.92:
        score += 0.8
    elif registry_sim >= 0.80:
        score += 0.3

    return round(score, 4)


def analyze_one(row, source_metadata):
    result = {
        "provider_id": row["provider_id"],
        "provider_name": row["provider_name"],
        "country_code": row["country_code"],
        "city": row.get("city"),
        "v5_reason": row.get("v5_reason"),
        "write_approved": False,
    }

    candidates = {}

    def add(url, source, **extra):
        c = candidate_url(url)
        if not c:
            return
        key = c
        if key not in candidates:
            candidates[key] = {
                "url": c,
                "source": source,
                **extra,
            }
        else:
            # Prefer stronger source if same URL appears twice.
            priority = {
                "wikidata_P856": 4,
                "source_metadata": 3,
                "v5_candidate": 2,
                "web_search": 1,
            }
            if priority.get(source, 0) > priority.get(
                candidates[key]["source"], 0
            ):
                candidates[key].update({
                    "source": source,
                    **extra,
                })

    for url in recursive_urls(source_metadata):
        add(url, "source_metadata")

    for item in row.get("v5_candidate_urls") or []:
        if isinstance(item, dict):
            add(item.get("url"), "v5_candidate")
        elif isinstance(item, str):
            add(item, "v5_candidate")

    add(row.get("v5_proposed_website"), "v5_candidate")

    try:
        wd = wikidata_candidates(row)
    except Exception as exc:
        wd = []
        result["wikidata_error"] = f"{type(exc).__name__}: {exc}"

    result["wikidata_candidates"] = wd

    for entity in wd:
        for url in entity.get("official_websites") or []:
            add(
                url,
                "wikidata_P856",
                wikidata_qid=entity["qid"],
                registry_name_similarity=entity["name_similarity"],
                registry_exact_alias=entity["exact_alias"],
            )

    # Probe stronger registry/metadata candidates before web search.
    presearch = list(candidates.values())[:MAX_CANDIDATES]
    probed = []

    for candidate in presearch:
        candidate = dict(candidate)
        candidate["probe"] = deep_probe(row, candidate["url"])
        candidate["score"] = score_probe(row, candidate)
        probed.append(candidate)

    def is_prelim_strong(c):
        p = c.get("probe") or {}
        ident = p.get("identity") or {}
        return (
            p.get("network_ok")
            and (
                ident.get("provider_exact_metadata")
                or (
                    ident.get("provider_exact_corpus")
                    and float(ident.get("provider_token_coverage") or 0) >= 0.85
                )
            )
            and c.get("score", 0) >= 7.0
        )

    search_results = []
    search_error = None

    if not any(is_prelim_strong(c) for c in probed):
        search_results, search_error = ddg_search(row)
        result["web_search_results"] = search_results
        if search_error:
            result["web_search_error"] = search_error

        for hit in search_results:
            add(hit["url"], "web_search", search_title=hit["title"])

        already = {c["url"] for c in probed}

        for candidate in list(candidates.values()):
            if candidate["url"] in already:
                continue
            if len(probed) >= MAX_CANDIDATES:
                break

            candidate = dict(candidate)
            candidate["probe"] = deep_probe(row, candidate["url"])
            candidate["score"] = score_probe(row, candidate)
            probed.append(candidate)

    probed.sort(key=lambda c: c.get("score", 0), reverse=True)
    result["candidate_evidence"] = probed

    live = [
        c for c in probed
        if (c.get("probe") or {}).get("network_ok")
    ]

    if not live:
        result["web_class"] = "WEB_UNVERIFIED"
        result["reason"] = "no_live_candidate_site"
        return result

    best = live[0]
    second = live[1] if len(live) > 1 else None
    best_ident = best["probe"].get("identity") or {}
    best_score = float(best.get("score") or 0)
    second_score = float(second.get("score") or 0) if second else 0.0
    margin = best_score - second_score

    cov = float(best_ident.get("provider_token_coverage") or 0)
    token_count = int(best_ident.get("distinctive_token_count") or 0)

    exact_site = (
        best_ident.get("provider_exact_metadata")
        or best_ident.get("provider_exact_corpus")
    )

    official_source = best["source"] in {
        "wikidata_P856",
        "source_metadata",
    }

    short_generic_risk = (
        token_count <= 1
        and not best_ident.get("provider_exact_metadata")
    )

    strong = (
        best_score >= 7.0
        and margin >= 1.0
        and not short_generic_risk
        and (
            best_ident.get("provider_exact_metadata")
            or (
                best_ident.get("provider_exact_corpus")
                and cov >= 0.85
                and (
                    official_source
                    or best_ident.get("city_present")
                    or best.get("registry_exact_alias")
                )
            )
            or (
                cov == 1.0
                and token_count >= 3
                and official_source
            )
        )
    )

    if strong:
        result["web_class"] = "WEB_STRONG"
        result["reason"] = "official_or_unique_web_source_plus_live_site_identity"
        finals = best["probe"].get("final_urls") or []
        result["proposed_website"] = origin(
            finals[0] if finals else best["url"]
        )
    elif (
        best_score >= 4.5
        and (
            exact_site
            or cov >= 0.65
        )
    ):
        result["web_class"] = "WEB_REVIEW"
        result["reason"] = "plausible_web_identity_but_not_safe_auto"
        finals = best["probe"].get("final_urls") or []
        result["proposed_website"] = origin(
            finals[0] if finals else best["url"]
        )
    else:
        result["web_class"] = "WEB_REJECT"
        result["reason"] = "candidate_identity_too_weak_or_conflicting"

    result["winning_candidate"] = best
    result["score_margin"] = round(margin, 4)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", required=True)
    parser.add_argument(
        "--output-dir",
        default="scripts/data/provider-website-phase2-v6-wikidata-web",
    )
    args = parser.parse_args()

    db_url = os.environ.get("SUPABASE_DB_URL")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL is required")

    output = Path(args.output_dir)
    output.mkdir(parents=True, exist_ok=True)

    started = datetime.now(timezone.utc)
    payload, rows = load_manifest(args.manifest)

    with psycopg.connect(db_url, autocommit=False) as conn:
        current = load_current_db(conn, rows)
        conn.rollback()

    ready = []
    results = []

    for row in rows:
        actual = current.get(row["provider_id"])

        if not actual:
            results.append({
                "provider_id": row["provider_id"],
                "provider_name": row["provider_name"],
                "country_code": row["country_code"],
                "web_class": "WEB_UNVERIFIED",
                "reason": "provider_not_found",
                "write_approved": False,
            })
            continue

        if (
            actual["provider_name"] != row["provider_name"]
            or actual["country_code"] != row["country_code"]
        ):
            results.append({
                "provider_id": row["provider_id"],
                "provider_name": row["provider_name"],
                "country_code": row["country_code"],
                "web_class": "WEB_UNVERIFIED",
                "reason": "current_db_identity_changed",
                "write_approved": False,
            })
            continue

        website = actual.get("website")
        if isinstance(website, str) and website.strip():
            results.append({
                "provider_id": row["provider_id"],
                "provider_name": row["provider_name"],
                "country_code": row["country_code"],
                "current_website": website,
                "web_class": "CURRENTLY_FILLED",
                "reason": "website_already_filled",
                "write_approved": False,
            })
            continue

        ready.append((row, actual.get("source_metadata")))

    print(f"Pinned rows: {len(rows)}")
    print(f"Current rows for final web audit: {len(ready)}")
    print("Database mode: READ ONLY")
    print("Database writes: 0")

    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as pool:
        future_map = {
            pool.submit(analyze_one, row, metadata): row
            for row, metadata in ready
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
                    "web_class": "WEB_UNVERIFIED",
                    "reason": "worker_exception",
                    "error": f"{type(exc).__name__}: {exc}",
                    "write_approved": False,
                }

            results.append(result)
            done += 1

            if done % 5 == 0 or done == total:
                counts = Counter(r.get("web_class") for r in results)
                print(f"[{done}/{total}] {dict(counts)}")

    order = {
        row["provider_id"]: i
        for i, row in enumerate(rows)
    }
    results.sort(key=lambda r: order.get(r["provider_id"], 10**9))

    counts = Counter(r.get("web_class") for r in results)
    strong = [r for r in results if r.get("web_class") == "WEB_STRONG"]
    review = [r for r in results if r.get("web_class") == "WEB_REVIEW"]
    reject = [r for r in results if r.get("web_class") == "WEB_REJECT"]
    unresolved = [
        r for r in results
        if r.get("web_class") in {"WEB_UNVERIFIED", "CURRENTLY_FILLED"}
    ]

    summary = {
        "started_at": started.isoformat(),
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "source_manifest": payload["manifest"],
        "source_v5_run_id": payload["source_v5_run_id"],
        "database_transaction": "READ ONLY",
        "database_writes": 0,
        "write_approved_rows": 0,
        "pinned_rows": len(rows),
        "current_audit_rows": len(ready),
        "class_counts": dict(sorted(counts.items())),
        "web_strong": len(strong),
        "web_review": len(review),
        "web_reject": len(reject),
        "next_gate": "HUMAN_ARTIFACT_REVIEW_BEFORE_ANY_SAFE_WRITE",
    }

    (output / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "web-results.json").write_text(
        json.dumps(
            {"summary": summary, "rows": results},
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )
    (output / "web-strong-for-review.json").write_text(
        json.dumps(strong, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "web-review.json").write_text(
        json.dumps(review, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "web-reject.json").write_text(
        json.dumps(reject, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "web-unresolved.json").write_text(
        json.dumps(unresolved, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== PHASE 2 V6 WIKIDATA + WEB FINAL PASS ===")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
