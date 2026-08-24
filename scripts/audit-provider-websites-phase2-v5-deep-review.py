#!/usr/bin/env python3
"""
UniMatch provider website audit — Phase 2 v5 deep review of the 69 v4 REVIEW rows.

This workflow is deliberately narrow:
- exactly 69 pinned PHASE2_REVIEW rows from phase2 v4;
- current Supabase state is checked in READ ONLY mode;
- targeted OpenAlex search is used with OPENALEX_API_KEY (only ~69 searches);
- OpenAlex IDs can provide Wikidata IDs, whose P856 official website is used as
  an independent corroboration source when available;
- candidate site URLs are probed at their exact path AND homepage origin;
- a small same-host deep crawl looks for About / Contact / institution pages;
- no TLS verification is bypassed;
- no database writes occur.

Output classes:
- DEEP_STRONG: conservative candidate for a later SAFE_WRITE review.
- DEEP_REVIEW: plausible but still not safe enough.
- DEEP_REJECT: evidence points to a different institution / weak identity.
- DEEP_UNVERIFIED: network or source evidence is insufficient.
- CURRENTLY_FILLED: row is no longer missing a website; no action taken.

Nothing in this audit is automatically write-approved.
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
import time
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

import psycopg
import requests
from bs4 import BeautifulSoup
from psycopg.rows import dict_row


OPENALEX = "https://api.openalex.org/institutions"
TIMEOUT = 28
MAX_BYTES = 1_500_000
OPENALEX_RESULTS = 10
WORKERS = 6
MAX_CANDIDATE_URLS = 4
MAX_PAGES_PER_SITE = 5

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "facebook.com", "linkedin.com", "instagram.com",
    "twitter.com", "x.com", "youtube.com", "unirank.org", "4icu.org",
    "free-apply.com", "studyportals.com", "mastersportal.com",
    "bachelorsportal.com", "phdportal.com", "researchgate.net",
    "crunchbase.com",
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
    "of", "de", "der", "die", "des", "du", "da", "di", "della", "do", "dos",
    "the", "and", "et", "i", "im", "in", "zu", "fur", "für", "w", "u",
}

NAV_HINTS = (
    "about", "contact", "institution", "university", "school", "college",
    "who-we-are", "who we are", "presentation", "history", "campus",
    "o-nas", "uczelnia", "kontakt", "despre", "prezentare",
    "chi-siamo", "contatti", "uber-uns", "ueber-uns", "portrait",
    "a-propos", "nous-connaitre", "l-ecole", "lecole",
)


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


def load_manifest(path: Path):
    payload = json.loads(path.read_text(encoding="utf-8"))
    rows = payload.get("rows")
    if not isinstance(rows, list) or len(rows) != 69:
        raise RuntimeError("Deep-review manifest must contain exactly 69 rows")

    ids = set()
    for row in rows:
        pid = str(uuid.UUID(str(row["provider_id"])))
        if pid != row["provider_id"]:
            raise RuntimeError("Manifest UUID is not canonical")
        if pid in ids:
            raise RuntimeError("Duplicate provider UUID in manifest")
        ids.add(pid)

    return payload, rows


def load_current_db(conn, rows):
    ids = [uuid.UUID(r["provider_id"]) for r in rows]

    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("BEGIN TRANSACTION READ ONLY")

        cur.execute("""
            select id::text as provider_id, name as provider_name,
                   country_code, website
            from public.catalogue_providers
            where id = any(%s)
        """, (ids,))
        current = {r["provider_id"]: r for r in cur.fetchall()}

    return current


def request_json(session, url, *, params=None, retries=5):
    last = None
    for attempt in range(retries):
        try:
            response = session.get(url, params=params, timeout=TIMEOUT)

            if response.status_code == 429:
                wait = min(45, 2 ** (attempt + 1))
                time.sleep(wait)
                last = RuntimeError("HTTP 429")
                continue

            response.raise_for_status()
            return response.json()

        except Exception as exc:
            last = exc
            if attempt + 1 < retries:
                time.sleep(min(15, 2 ** attempt))

    raise last or RuntimeError("request failed")


def search_openalex(row, api_key):
    session = requests.Session()
    session.headers.update({
        "User-Agent": "UniMatch-provider-deep-review-v5/1.0",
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

        geo = item.get("geo") or {}
        candidates.append({
            "openalex_id": item.get("id"),
            "ror": item.get("ror"),
            "display_name": display,
            "names": clean_names,
            "homepage_url": item.get("homepage_url"),
            "country_code": item.get("country_code"),
            "city": geo.get("city"),
            "ids": item.get("ids") or {},
            "type": item.get("type"),
            "works_count": item.get("works_count"),
            "name_similarity": round(best_sim, 4),
            "exact_alias": exact_alias,
        })

    candidates.sort(
        key=lambda c: (
            c["exact_alias"],
            c["name_similarity"],
            bool(c.get("homepage_url")),
            c.get("works_count") or 0,
        ),
        reverse=True,
    )

    return candidates


def wikidata_official_websites(wikidata_url):
    if not wikidata_url:
        return []

    qid = str(wikidata_url).rstrip("/").split("/")[-1]
    if not re.fullmatch(r"Q\d+", qid):
        return []

    session = requests.Session()
    session.headers.update({
        "User-Agent": "UniMatch-provider-deep-review-v5/1.0",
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
    websites = []

    for claim in claims.get("P856") or []:
        try:
            value = claim["mainsnak"]["datavalue"]["value"]
        except Exception:
            continue
        if isinstance(value, str) and value.startswith(("http://", "https://")):
            websites.append(value)

    return websites[:5]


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


def canonical_candidate_url(url):
    if not isinstance(url, str) or not url.strip():
        return None

    try:
        p = urlparse(url.strip())
    except Exception:
        return None

    if not p.hostname:
        return None

    path = p.path or "/"
    if not path.startswith("/"):
        path = "/" + path

    # Try secure HTTPS only. No TLS bypass.
    return f"https://{p.hostname.lower()}{path}"


def origin(url):
    try:
        p = urlparse(url)
    except Exception:
        return None
    if not p.hostname:
        return None
    return f"https://{p.hostname.lower()}/"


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
                "User-Agent": "UniMatch-provider-deep-review-v5/1.0",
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
            h1_tag = soup.find("h1")
            h1 = h1_tag.get_text(" ", strip=True) if h1_tag else ""

            meta_names = []
            for attrs in (
                {"property": "og:site_name"},
                {"name": "application-name"},
                {"name": "apple-mobile-web-app-title"},
            ):
                tag = soup.find("meta", attrs=attrs)
                if tag and tag.get("content"):
                    meta_names.append(str(tag["content"]))

            links = []
            base_host = fp.hostname.lower()

            for a in soup.find_all("a", href=True):
                href = urljoin(final, str(a["href"]))
                ap = urlparse(href)
                if (
                    ap.scheme == "https"
                    and ap.hostname
                    and ap.hostname.lower() == base_host
                ):
                    label = " ".join([
                        a.get_text(" ", strip=True),
                        ap.path,
                    ]).casefold()

                    if any(h in label for h in NAV_HINTS):
                        links.append(href.split("#", 1)[0])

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
                "nav_links": list(dict.fromkeys(links))[:12],
            }, None

    except Exception as exc:
        return None, f"{type(exc).__name__}: {exc}"


def deep_probe(row, candidate_url):
    start = canonical_candidate_url(candidate_url)
    if not start:
        return {
            "candidate_url": candidate_url,
            "network_ok": False,
            "error": "invalid_candidate_url",
        }

    queue = []
    for u in (start, origin(start)):
        if u and u not in queue:
            queue.append(u)

    pages = []
    errors = []

    while queue and len(pages) < MAX_PAGES_PER_SITE:
        url = queue.pop(0)
        page, error = fetch_html(url)

        if error:
            errors.append({"url": url, "error": error})
            continue

        pages.append(page)

        for link in page.get("nav_links") or []:
            if link not in queue and all(
                p.get("requested_url") != link for p in pages
            ):
                queue.append(link)

    if not pages:
        return {
            "candidate_url": candidate_url,
            "network_ok": False,
            "errors": errors[:10],
        }

    corpus = " ".join(
        " ".join([
            p.get("title") or "",
            p.get("h1") or "",
            " ".join(p.get("meta_site_names") or []),
            p.get("visible_text") or "",
        ])
        for p in pages
    )

    metadata = " ".join(
        " ".join([
            p.get("title") or "",
            p.get("h1") or "",
            " ".join(p.get("meta_site_names") or []),
        ])
        for p in pages
    )

    pname = row["provider_name"]
    tokens = distinctive_tokens(pname)

    return {
        "candidate_url": candidate_url,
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
                token_coverage(pname, corpus),
                4,
            ),
            "distinctive_token_count": len(tokens),
        },
        "errors": errors[:10],
    }


def host_of(url):
    if not url:
        return None
    try:
        return urlparse(url).hostname.lower()
    except Exception:
        return None


def analyze_one(row, api_key):
    base_result = {
        "provider_id": row["provider_id"],
        "provider_name": row["provider_name"],
        "country_code": row["country_code"],
        "city": row.get("city"),
        "v4_reason": row.get("v4_reason"),
        "write_approved": False,
    }

    try:
        oa = search_openalex(row, api_key)
    except Exception as exc:
        return {
            **base_result,
            "deep_class": "DEEP_UNVERIFIED",
            "reason": "targeted_openalex_search_failed",
            "error": f"{type(exc).__name__}: {exc}",
        }

    best = oa[0] if oa else None
    second = oa[1] if len(oa) > 1 else None
    margin = (
        best["name_similarity"] - second["name_similarity"]
        if best and second
        else (1.0 if best else None)
    )

    urls = []
    sources = []

    def add_url(url, source):
        c = canonical_candidate_url(url)
        if not c:
            return
        if c not in urls:
            urls.append(c)
            sources.append({
                "url": c,
                "source": source,
            })

    add_url(row.get("v4_proposed_website"), "v4_proposed")
    add_url(row.get("v4_openalex_homepage"), "v4_openalex")

    if best:
        add_url(best.get("homepage_url"), "targeted_openalex")

        wikidata = (best.get("ids") or {}).get("wikidata")
        for url in wikidata_official_websites(wikidata):
            add_url(url, "wikidata_P856")

    urls = urls[:MAX_CANDIDATE_URLS]
    source_by_url = {x["url"]: x["source"] for x in sources}

    probes = []
    for url in urls:
        probe = deep_probe(row, url)
        probe["source"] = source_by_url.get(url)
        probes.append(probe)

    # Pick strongest live site identity.
    live = [p for p in probes if p.get("network_ok")]

    def probe_rank(p):
        ident = p.get("identity") or {}
        return (
            bool(ident.get("provider_exact_metadata")),
            bool(ident.get("provider_exact_corpus")),
            float(ident.get("provider_token_coverage") or 0),
            int(ident.get("pages_crawled") or p.get("pages_crawled") or 0),
        )

    live.sort(key=probe_rank, reverse=True)
    winning_probe = live[0] if live else None

    if not best:
        return {
            **base_result,
            "targeted_openalex_candidates": oa,
            "candidate_urls": sources,
            "probes": probes,
            "deep_class": "DEEP_UNVERIFIED",
            "reason": "no_same_country_openalex_candidate",
        }

    registry_strong = (
        best["exact_alias"]
        or best["name_similarity"] >= 0.94
    )
    registry_unique = (
        best["exact_alias"]
        or margin is None
        or margin >= 0.07
        or best["name_similarity"] >= 0.985
    )

    if not winning_probe:
        return {
            **base_result,
            "targeted_openalex_candidates": oa,
            "best_targeted_openalex": best,
            "targeted_margin": round(margin, 4) if margin is not None else None,
            "candidate_urls": sources,
            "probes": probes,
            "deep_class": (
                "DEEP_REVIEW"
                if registry_strong
                else "DEEP_UNVERIFIED"
            ),
            "reason": "no_live_https_site_verified",
        }

    ident = winning_probe.get("identity") or {}
    cov = float(ident.get("provider_token_coverage") or 0)
    token_count = int(ident.get("distinctive_token_count") or 0)

    # Independent/cross-source host agreement:
    target_host = host_of(best.get("homepage_url"))
    wikidata_hosts = {
        host_of(x["url"])
        for x in sources
        if x["source"] == "wikidata_P856"
    }
    wikidata_hosts.discard(None)

    winning_hosts = {
        host_of(u)
        for u in winning_probe.get("final_urls") or []
    }
    winning_hosts.discard(None)

    cross_source_agreement = bool(
        target_host
        and target_host in winning_hosts
        and (
            target_host in wikidata_hosts
            or host_of(row.get("v4_openalex_homepage")) == target_host
        )
    )

    site_strong = (
        ident.get("provider_exact_metadata")
        or ident.get("provider_exact_corpus")
        or (
            cov >= 0.95
            and token_count >= 3
        )
    )

    # Guard against generic two-token false positives such as school names
    # that merely resemble a different institution.
    generic_short_name_risk = (
        token_count <= 2
        and not ident.get("provider_exact_corpus")
        and not best["exact_alias"]
    )

    if (
        registry_strong
        and registry_unique
        and site_strong
        and not generic_short_name_risk
        and (
            best["exact_alias"]
            or cross_source_agreement
            or ident.get("provider_exact_metadata")
            or cov == 1.0
        )
    ):
        deep_class = "DEEP_STRONG"
        reason = "targeted_registry_plus_deep_live_site_identity"
    elif (
        best["name_similarity"] >= 0.88
        and (
            ident.get("provider_exact_corpus")
            or cov >= 0.70
        )
    ):
        deep_class = "DEEP_REVIEW"
        reason = "plausible_but_not_safe_enough"
    else:
        deep_class = "DEEP_REJECT"
        reason = "identity_or_registry_conflict"

    final_url = None
    if deep_class in {"DEEP_STRONG", "DEEP_REVIEW"}:
        finals = winning_probe.get("final_urls") or []
        final_url = origin(finals[0]) if finals else origin(
            winning_probe.get("candidate_url")
        )

    return {
        **base_result,
        "targeted_openalex_candidates": oa,
        "best_targeted_openalex": best,
        "targeted_margin": round(margin, 4) if margin is not None else None,
        "candidate_urls": sources,
        "probes": probes,
        "winning_probe": winning_probe,
        "cross_source_host_agreement": cross_source_agreement,
        "proposed_website": final_url,
        "deep_class": deep_class,
        "reason": reason,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", required=True)
    parser.add_argument(
        "--output-dir",
        default="scripts/data/provider-website-phase2-v5-deep-review",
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
    payload, manifest_rows = load_manifest(Path(args.manifest))

    with psycopg.connect(db_url, autocommit=False) as conn:
        current = load_current_db(conn, manifest_rows)
        conn.rollback()

    ready = []
    results = []

    for row in manifest_rows:
        actual = current.get(row["provider_id"])

        if not actual:
            results.append({
                "provider_id": row["provider_id"],
                "provider_name": row["provider_name"],
                "country_code": row["country_code"],
                "deep_class": "DEEP_UNVERIFIED",
                "reason": "provider_not_found_in_current_db",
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
                "deep_class": "DEEP_UNVERIFIED",
                "reason": "current_db_identity_changed",
                "write_approved": False,
            })
            continue

        if isinstance(actual.get("website"), str) and actual["website"].strip():
            results.append({
                "provider_id": row["provider_id"],
                "provider_name": row["provider_name"],
                "country_code": row["country_code"],
                "current_website": actual["website"],
                "deep_class": "CURRENTLY_FILLED",
                "reason": "website_already_filled_since_v4",
                "write_approved": False,
            })
            continue

        ready.append(row)

    print(f"Pinned REVIEW rows: {len(manifest_rows)}")
    print(f"Current rows eligible for deep review: {len(ready)}")

    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as pool:
        future_map = {
            pool.submit(analyze_one, row, api_key): row
            for row in ready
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
                    "deep_class": "DEEP_UNVERIFIED",
                    "reason": "worker_exception",
                    "error": f"{type(exc).__name__}: {exc}",
                    "write_approved": False,
                }

            results.append(result)
            done += 1

            if done % 10 == 0 or done == total:
                counts = Counter(r.get("deep_class") for r in results)
                print(f"[{done}/{total}] {dict(counts)}")

    order = {
        row["provider_id"]: i
        for i, row in enumerate(manifest_rows)
    }
    results.sort(key=lambda r: order.get(r["provider_id"], 10**9))

    counts = Counter(r.get("deep_class") for r in results)
    strong = [r for r in results if r.get("deep_class") == "DEEP_STRONG"]
    review = [r for r in results if r.get("deep_class") == "DEEP_REVIEW"]
    reject = [r for r in results if r.get("deep_class") == "DEEP_REJECT"]
    unresolved = [
        r for r in results
        if r.get("deep_class") in {"DEEP_UNVERIFIED", "CURRENTLY_FILLED"}
    ]

    summary = {
        "started_at": started.isoformat(),
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "source_manifest": payload["manifest"],
        "source_run_id": payload["source_run_id"],
        "database_transaction": "READ ONLY",
        "database_writes": 0,
        "write_approved_rows": 0,
        "pinned_review_rows": len(manifest_rows),
        "current_deep_review_rows": len(ready),
        "class_counts": dict(sorted(counts.items())),
        "deep_strong": len(strong),
        "deep_review": len(review),
        "deep_reject": len(reject),
        "next_gate": "ARTIFACT_REVIEW_BEFORE_ANY_SAFE_WRITE",
    }

    (output / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "deep-results.json").write_text(
        json.dumps(
            {"summary": summary, "rows": results},
            ensure_ascii=False,
            indent=2,
        ) + "\n",
        encoding="utf-8",
    )
    (output / "deep-strong-for-review.json").write_text(
        json.dumps(strong, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "deep-review.json").write_text(
        json.dumps(review, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "deep-reject.json").write_text(
        json.dumps(reject, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output / "deep-unresolved.json").write_text(
        json.dumps(unresolved, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== PHASE 2 V5 DEEP REVIEW 69 ===")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    import uuid
    raise SystemExit(main())
