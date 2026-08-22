#!/usr/bin/env python3
"""
Recovery audit for 38 provider websites that previously returned NO_LIVE_HTML.

This workflow:
- NEVER connects to Supabase
- NEVER writes provider data
- queries the already-pinned ROR ID for current website/domain metadata
- probes a small bounded set of public website candidates
- records title/H1/meta/JSON-LD/body identity evidence
- never marks any row write-approved

Candidate sources:
1) curated current official candidate(s), when present
2) current ROR v2 website links
3) current ROR domains
4) old proposed URL
5) deterministic HTTPS/root/legacy-subdomain cleanup variants

No TLS verification is bypassed.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import html
import ipaddress
import json
import re
import socket
import time
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import urljoin, urlparse, urlunparse

import requests
from bs4 import BeautifulSoup


EXPECTED = 38
ROR_API = "https://api.ror.org/v2/organizations"
TIMEOUT = 12
MAX_BYTES = 2_000_000
WORKERS = 10
MAX_WEBSITE_PROBES_PER_PROVIDER = 7

BLOCKED_HOST_PARTS = {
    "wikipedia.org", "facebook.com", "linkedin.com", "instagram.com",
    "twitter.com", "x.com", "youtube.com", "unirank.org", "4icu.org",
    "free-apply.com", "studyportals.com", "mastersportal.com",
    "bachelorsportal.com", "phdportal.com", "hotcoursesabroad.com",
    "radon.nauka.gov.pl", "polon.nauka.gov.pl",
}

GENERIC_TOKENS = {
    "university", "universitat", "universite", "universita", "universidade",
    "universitatea", "universitetas", "universitet", "college", "school",
    "hochschule", "akademia", "academy", "ecole", "escola", "instituto",
    "institute", "superior", "superiore", "superieure", "higher", "applied",
    "sciences", "science", "studies", "education", "technology", "technische",
    "technological", "national", "nationale", "nacional", "state", "public",
    "business", "music", "art", "arts",
    "of", "de", "der", "die", "des", "du", "da", "di", "della", "do", "dos",
    "the", "and", "et", "i", "im", "in", "zu", "fur", "für", "w", "u",
}

LEGACY_PREFIXES = {
    "www", "en", "eng", "english", "englishweb", "new", "old", "website",
}


def norm(value: str | None) -> str:
    if not value:
        return ""
    value = unicodedata.normalize("NFD", value)
    value = "".join(c for c in value if unicodedata.category(c) != "Mn")
    value = value.casefold().replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def compact(value: str | None, limit: int = 500) -> str | None:
    if not value:
        return None
    value = re.sub(r"\s+", " ", html.unescape(value)).strip()
    return value[:limit] if value else None


def distinctive_tokens(provider_name: str) -> list[str]:
    tokens = [
        t for t in norm(provider_name).split()
        if len(t) >= 3 and t not in GENERIC_TOKENS
    ]
    out = []
    for token in tokens:
        if token not in out:
            out.append(token)
    return out


def host_is_public(host: str) -> tuple[bool, str | None]:
    host = host.lower().rstrip(".")
    if any(part in host for part in BLOCKED_HOST_PARTS):
        return False, "blocked_host"
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        return False, "local_host"

    try:
        direct_ip = ipaddress.ip_address(host)
        if (
            direct_ip.is_private
            or direct_ip.is_loopback
            or direct_ip.is_link_local
            or direct_ip.is_reserved
            or direct_ip.is_multicast
        ):
            return False, "non_public_ip"
        return True, None
    except ValueError:
        pass

    try:
        infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except Exception:
        # DNS failure is a normal recovery outcome; let requests record the error.
        return True, None

    for info in infos:
        raw = info[4][0]
        try:
            ip = ipaddress.ip_address(raw)
        except ValueError:
            continue
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_reserved
            or ip.is_multicast
        ):
            return False, "resolves_to_non_public_ip"

    return True, None


def safe_url(url: str) -> tuple[bool, str | None]:
    try:
        p = urlparse(url)
    except Exception:
        return False, "invalid_url"

    if p.scheme not in {"http", "https"} or not p.hostname:
        return False, "invalid_scheme_or_host"
    if p.username or p.password:
        return False, "credentials_in_url"

    return host_is_public(p.hostname)


def add_candidate(out: list[dict], seen: set[str], url: str | None, source: str):
    if not isinstance(url, str):
        return
    url = url.strip()
    if not url:
        return
    try:
        p = urlparse(url)
    except Exception:
        return
    if p.scheme not in {"http", "https"} or not p.hostname:
        return

    # Drop fragments for deterministic probing.
    p = p._replace(fragment="")
    clean = urlunparse(p)

    if clean in seen:
        return
    seen.add(clean)
    out.append({"url": clean, "source": source})


def derived_candidates(old_url: str) -> list[dict]:
    out = []
    seen = set()

    try:
        p = urlparse(old_url)
    except Exception:
        return out

    if not p.hostname:
        return out

    host = p.hostname.lower()

    # Exact old proposal.
    add_candidate(out, seen, old_url, "old_proposed")

    # HTTPS-upgraded exact path.
    https_p = p._replace(scheme="https", netloc=host + (f":{p.port}" if p.port else ""))
    add_candidate(out, seen, urlunparse(https_p), "derived_https_upgrade")

    # Root of exact host.
    add_candidate(out, seen, f"https://{host}/", "derived_https_root")

    # Strip legacy leading labels (including combined www.en.* cases).
    labels = host.split(".")
    changed = False
    while len(labels) > 2 and labels[0] in LEGACY_PREFIXES:
        labels = labels[1:]
        changed = True
    if changed:
        stripped = ".".join(labels)
        add_candidate(out, seen, f"https://{stripped}/", "derived_stripped_root")
        add_candidate(out, seen, f"http://{stripped}/", "derived_stripped_http_root")

    # www <-> bare deterministic counterpart.
    if host.startswith("www."):
        bare = host[4:]
        add_candidate(out, seen, f"https://{bare}/", "derived_bare_root")
    else:
        add_candidate(out, seen, f"https://www.{host}/", "derived_www_root")

    return out


def walk_json(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk_json(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk_json(child)


def extract_signals(body: bytes, final_url: str) -> dict:
    text = body.decode("utf-8", errors="replace")
    soup = BeautifulSoup(text, "html.parser")

    title = compact(soup.title.get_text(" ", strip=True) if soup.title else None)
    h1_tag = soup.find("h1")
    h1 = compact(h1_tag.get_text(" ", strip=True) if h1_tag else None)

    meta_values = []
    for attrs in (
        {"property": "og:site_name"},
        {"name": "application-name"},
        {"name": "apple-mobile-web-app-title"},
    ):
        tag = soup.find("meta", attrs=attrs)
        if tag and tag.get("content"):
            value = compact(str(tag["content"]))
            if value and value not in meta_values:
                meta_values.append(value)

    jsonld_names = []
    for tag in soup.find_all("script", attrs={"type": "application/ld+json"}):
        raw = tag.string or tag.get_text(" ", strip=True)
        if not raw:
            continue
        try:
            payload = json.loads(raw)
        except Exception:
            continue
        for node in walk_json(payload):
            t = node.get("@type")
            types = t if isinstance(t, list) else [t]
            types = {str(x).lower() for x in types if x}
            if not types.intersection({
                "organization", "educationalorganization",
                "collegeoruniversity", "school",
            }):
                continue
            name = node.get("name")
            if isinstance(name, str):
                name = compact(name)
                if name and name not in jsonld_names:
                    jsonld_names.append(name)

    canonical = None
    for tag in soup.find_all("link"):
        rel = tag.get("rel") or []
        rel_values = [str(v).lower() for v in (rel if isinstance(rel, list) else [rel])]
        if "canonical" in rel_values and tag.get("href"):
            canonical = urljoin(final_url, str(tag["href"]).strip())
            break

    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    body_text = soup.get_text(" ", strip=True)
    body_text = re.sub(r"\s+", " ", body_text)[:200_000]

    return {
        "title": title,
        "h1": h1,
        "meta_site_names": meta_values,
        "jsonld_org_names": jsonld_names[:20],
        "canonical": canonical,
        "body_text": body_text,
    }


def identity_evidence(provider_name: str, signals: dict) -> dict:
    provider_norm = norm(provider_name)
    metadata_values = [
        signals.get("title"),
        signals.get("h1"),
        *(signals.get("meta_site_names") or []),
        *(signals.get("jsonld_org_names") or []),
    ]

    metadata_blob = " ".join(norm(v) for v in metadata_values if v)
    body_blob = norm(signals.get("body_text"))

    exact_metadata = bool(provider_norm and provider_norm in metadata_blob)
    exact_body = bool(provider_norm and provider_norm in body_blob)

    tokens = distinctive_tokens(provider_name)
    evidence_blob = f"{metadata_blob} {body_blob}"
    matched = [token for token in tokens if token in evidence_blob]
    coverage = len(matched) / len(tokens) if tokens else 0.0

    if exact_metadata:
        level = "STRONG_EXACT_METADATA"
    elif exact_body and len(tokens) >= 2 and coverage >= 0.8:
        level = "STRONG_EXACT_BODY"
    elif len(tokens) >= 2 and coverage >= 0.8:
        level = "STRONG_DISTINCTIVE_TOKENS"
    elif len(tokens) >= 2 and coverage >= 0.5:
        level = "MEDIUM_DISTINCTIVE_TOKENS"
    elif len(tokens) == 1 and coverage == 1.0:
        level = "MEDIUM_SINGLE_DISTINCTIVE_TOKEN"
    else:
        level = "WEAK_IDENTITY"

    return {
        "level": level,
        "exact_name_in_metadata": exact_metadata,
        "exact_name_in_body": exact_body,
        "distinctive_tokens": tokens,
        "matched_distinctive_tokens": matched,
        "distinctive_token_coverage": round(coverage, 4),
    }


def probe(url: str, provider_name: str) -> dict:
    started = time.monotonic()
    allowed, reason = safe_url(url)
    if not allowed:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": reason,
            "identity": {"level": "UNVERIFIED_BLOCKED_TARGET"},
        }

    headers = {
        "User-Agent": "UniMatch-provider-no-live-recovery/1.0",
        "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.2",
    }

    try:
        with requests.get(
            url,
            headers=headers,
            timeout=TIMEOUT,
            allow_redirects=True,
            stream=True,
        ) as response:
            final_url = response.url
            final_allowed, final_reason = safe_url(final_url)
            if not final_allowed:
                return {
                    "requested_url": url,
                    "network_ok": False,
                    "status": response.status_code,
                    "final_url": final_url,
                    "error": f"unsafe_final_target:{final_reason}",
                    "identity": {"level": "UNVERIFIED_BLOCKED_REDIRECT"},
                }

            chunks = []
            total = 0
            for chunk in response.iter_content(chunk_size=65536):
                if not chunk:
                    continue
                remaining = MAX_BYTES - total
                if remaining <= 0:
                    break
                chunks.append(chunk[:remaining])
                total += min(len(chunk), remaining)
                if total >= MAX_BYTES:
                    break

            body = b"".join(chunks)
            content_type = (response.headers.get("content-type") or "").lower()
            is_html = (
                "text/html" in content_type
                or "application/xhtml+xml" in content_type
                or b"<html" in body[:1000].lower()
            )

            signals = {
                "title": None,
                "h1": None,
                "meta_site_names": [],
                "jsonld_org_names": [],
                "canonical": None,
                "body_text": "",
            }
            if is_html:
                signals = extract_signals(body, final_url)

            identity = (
                identity_evidence(provider_name, signals)
                if is_html else
                {"level": "UNVERIFIED_NON_HTML"}
            )

            network_ok = (
                200 <= response.status_code < 400
                and urlparse(final_url).scheme.lower() == "https"
                and is_html
                and len(body) >= 500
            )

            public_signals = {k: v for k, v in signals.items() if k != "body_text"}

            return {
                "requested_url": url,
                "network_ok": network_ok,
                "status": response.status_code,
                "final_url": final_url,
                "redirect_count": len(response.history),
                "content_type": content_type or None,
                "bytes_sampled": len(body),
                "final_https": urlparse(final_url).scheme.lower() == "https",
                "signals": public_signals,
                "identity": identity,
                "elapsed_ms": int((time.monotonic() - started) * 1000),
                "error": None,
            }

    except Exception as exc:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": f"{type(exc).__name__}: {exc}",
            "identity": {"level": "UNVERIFIED_EXCEPTION"},
            "elapsed_ms": int((time.monotonic() - started) * 1000),
        }


def ror_current_candidates(row: dict, client_id: str | None) -> tuple[list[dict], dict]:
    ror_id = str(row["ror_id"]).rstrip("/").split("/")[-1]
    url = f"{ROR_API}/{ror_id}"

    headers = {
        "User-Agent": "UniMatch-provider-no-live-recovery/1.0",
        "Accept": "application/json",
    }
    if client_id:
        headers["Client-Id"] = client_id

    diag = {"request_url": url, "ok": False, "error": None}
    candidates = []

    try:
        response = requests.get(url, headers=headers, timeout=TIMEOUT)
        diag["status"] = response.status_code
        response.raise_for_status()
        org = response.json()
        diag["ok"] = True
        diag["returned_ror_id"] = org.get("id")
        diag["name"] = next(
            (
                n.get("value") for n in (org.get("names") or [])
                if n.get("types") and "ror_display" in n.get("types")
            ),
            None,
        )

        for link in org.get("links") or []:
            if link.get("type") == "website" and isinstance(link.get("value"), str):
                candidates.append({
                    "url": link["value"].strip(),
                    "source": "ror_current_website",
                })

        for domain in org.get("domains") or []:
            if isinstance(domain, str) and domain.strip():
                candidates.append({
                    "url": f"https://{domain.strip().lower()}/",
                    "source": "ror_current_domain",
                })

    except Exception as exc:
        diag["error"] = f"{type(exc).__name__}: {exc}"

    return candidates, diag


def source_priority(source: str) -> int:
    return {
        "curated_current": 50,
        "ror_current_website": 40,
        "ror_current_domain": 35,
        "derived_stripped_root": 25,
        "derived_bare_root": 24,
        "derived_www_root": 23,
        "derived_https_root": 22,
        "derived_https_upgrade": 20,
        "old_proposed": 10,
        "derived_stripped_http_root": 5,
    }.get(source, 0)


def identity_rank(level: str) -> int:
    return {
        "STRONG_EXACT_METADATA": 100,
        "STRONG_EXACT_BODY": 90,
        "STRONG_DISTINCTIVE_TOKENS": 80,
        "MEDIUM_DISTINCTIVE_TOKENS": 60,
        "MEDIUM_SINGLE_DISTINCTIVE_TOKEN": 50,
        "WEAK_IDENTITY": 10,
    }.get(level, 0)


def recover_one(row: dict, client_id: str | None) -> dict:
    candidates = []
    seen = set()

    for url in row.get("curated_current_candidates") or []:
        add_candidate(candidates, seen, url, "curated_current")

    ror_candidates, ror_diag = ror_current_candidates(row, client_id)
    for candidate in ror_candidates:
        add_candidate(candidates, seen, candidate["url"], candidate["source"])

    for candidate in derived_candidates(row["old_proposed_website"]):
        add_candidate(candidates, seen, candidate["url"], candidate["source"])

    candidates = candidates[:MAX_WEBSITE_PROBES_PER_PROVIDER]

    probes = []
    for candidate in candidates:
        result = probe(candidate["url"], row["provider_name"])
        probes.append({
            "candidate_source": candidate["source"],
            **result,
        })

    viable = [
        p for p in probes
        if p.get("network_ok")
    ]

    viable.sort(
        key=lambda p: (
            identity_rank((p.get("identity") or {}).get("level", "")),
            source_priority(p.get("candidate_source", "")),
        ),
        reverse=True,
    )

    best = viable[0] if viable else None
    level = (best.get("identity") or {}).get("level") if best else None

    if level and level.startswith("STRONG_"):
        recovery_class = "RECOVERED_STRONG_IDENTITY"
    elif level and level.startswith("MEDIUM_"):
        recovery_class = "RECOVERED_MEDIUM_IDENTITY"
    elif best:
        recovery_class = "RECOVERED_WEAK_IDENTITY"
    else:
        recovery_class = "UNRECOVERED"

    return {
        **row,
        "ror_refresh": ror_diag,
        "candidate_count": len(candidates),
        "probes": probes,
        "recovery_class": recovery_class,
        "best_candidate": (
            {
                "candidate_source": best.get("candidate_source"),
                "requested_url": best.get("requested_url"),
                "final_url": best.get("final_url"),
                "identity": best.get("identity"),
                "signals": best.get("signals"),
            }
            if best else None
        ),
        "write_approved": False,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--candidates", required=True)
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()

    payload = json.loads(Path(args.candidates).read_text(encoding="utf-8"))
    rows = payload.get("rows")
    if not isinstance(rows, list) or len(rows) != EXPECTED:
        raise SystemExit(f"Expected exactly {EXPECTED} candidates")

    ids = [row["provider_id"] for row in rows]
    if len(set(ids)) != EXPECTED:
        raise SystemExit("Duplicate provider IDs")

    for row in rows:
        if row.get("ror_name_similarity") != 1.0:
            raise SystemExit(f"ROR name identity is not exact: {row.get('provider_name')}")
        if row.get("ror_duplicate_accepted_count") != 1:
            raise SystemExit(f"ROR identity is not unique: {row.get('provider_name')}")

    import os
    client_id = os.environ.get("ROR_CLIENT_ID")

    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as executor:
        futures = {
            executor.submit(recover_one, row, client_id): row
            for row in rows
        }
        completed = 0
        for future in concurrent.futures.as_completed(futures):
            source = futures[future]
            try:
                result = future.result()
            except Exception as exc:
                result = {
                    **source,
                    "recovery_class": "RECOVERY_EXCEPTION",
                    "error": f"{type(exc).__name__}: {exc}",
                    "write_approved": False,
                }

            results.append(result)
            completed += 1
            print(
                f"[{completed}/{EXPECTED}] "
                f"{result.get('country_code')} | "
                f"{result.get('provider_name')} | "
                f"{result.get('recovery_class')}"
            )

    order = {row["provider_id"]: i for i, row in enumerate(rows)}
    results.sort(key=lambda row: order[row["provider_id"]])

    counts = Counter(row.get("recovery_class") for row in results)
    ror_ok = sum(1 for row in results if (row.get("ror_refresh") or {}).get("ok"))

    summary = {
        "batch": payload.get("batch"),
        "candidates": EXPECTED,
        "recovery_counts": dict(sorted(counts.items())),
        "ror_refresh_ok": ror_ok,
        "database_access": False,
        "database_writes": 0,
        "write_approved_rows": 0,
        "max_ror_requests": EXPECTED,
        "max_website_probes_per_provider": MAX_WEBSITE_PROBES_PER_PROVIDER,
        "max_website_requests": EXPECTED * MAX_WEBSITE_PROBES_PER_PROVIDER,
        "tls_verification_bypassed": False,
        "next_gate": "HUMAN_AUDIT_REQUIRED_BEFORE_ANY_SAFE_WRITE_BATCH6",
    }

    (output_dir / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "recovery-results.json").write_text(
        json.dumps({"summary": summary, "rows": results}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    strong = [
        row for row in results
        if row.get("recovery_class") == "RECOVERED_STRONG_IDENTITY"
    ]
    medium = [
        row for row in results
        if row.get("recovery_class") == "RECOVERED_MEDIUM_IDENTITY"
    ]
    unresolved = [
        row for row in results
        if row.get("recovery_class") not in {
            "RECOVERED_STRONG_IDENTITY",
            "RECOVERED_MEDIUM_IDENTITY",
        }
    ]

    (output_dir / "strong-recovered-for-review.json").write_text(
        json.dumps(strong, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "medium-recovered-for-review.json").write_text(
        json.dumps(medium, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "unresolved.json").write_text(
        json.dumps(unresolved, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== RECOVER 38 NO_LIVE_HTML PROVIDER WEBSITES ===")
    print(f"Candidates:          {EXPECTED}")
    for key, value in sorted(counts.items()):
        print(f"{key:30} {value}")
    print(f"ROR refresh OK:      {ror_ok}/{EXPECTED}")
    print("Database access:     False")
    print("Database writes:     0")
    print("Write approved:      0")
    print("TLS bypassed:        False")
    print(f"Output:              {output_dir}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
