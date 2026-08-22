#!/usr/bin/env python3
"""
Deep identity verification for 35 live provider-site candidates.

Network audit only:
- NO Supabase/database access
- NO writes
- NO ROR requests
- at most two HTTP targets per candidate: proposed URL and HTTPS root

Evidence collected:
- redirect/final URL
- title / H1
- meta application-name / og:site_name
- JSON-LD Organization/EducationalOrganization names
- normalized body-text evidence
- distinctive provider-token coverage
- exact normalized provider-name occurrence

The script produces evidence categories only. It never approves a database write.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import html
import ipaddress
import json
import re
import time
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup


EXPECTED = 35
TIMEOUT = 18
MAX_BYTES = 2_500_000
WORKERS = 8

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
    "of", "de", "der", "die", "des", "du", "da", "di", "della", "do", "dos",
    "the", "and", "et", "i", "im", "in", "zu", "fur", "für", "w", "u",
}

BOT_OR_ERROR_MARKERS = (
    "making sure you're not a bot",
    "page not found",
    "seite nicht gefunden",
    "404 not found",
    "fehler 404",
)


def norm(value: str | None) -> str:
    if not value:
        return ""
    value = unicodedata.normalize("NFD", value)
    value = "".join(c for c in value if unicodedata.category(c) != "Mn")
    value = value.casefold().replace("&", " and ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def same_site(a: str, b: str) -> bool:
    ha = (urlparse(a).hostname or "").lower().removeprefix("www.")
    hb = (urlparse(b).hostname or "").lower().removeprefix("www.")
    return bool(ha and hb and (ha == hb or ha.endswith("." + hb) or hb.endswith("." + ha)))


def safe_target(url: str) -> tuple[bool, str | None]:
    try:
        p = urlparse(url)
    except Exception:
        return False, "invalid_url"

    if p.scheme not in {"http", "https"} or not p.hostname:
        return False, "invalid_scheme_or_host"

    host = p.hostname.lower()
    if any(part in host for part in BLOCKED_HOST_PARTS):
        return False, "blocked_host"
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local"):
        return False, "local_host"

    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return False, "non_public_ip"
    except ValueError:
        pass

    return True, None


def compact(value: str | None, limit: int = 500) -> str | None:
    if not value:
        return None
    value = re.sub(r"\s+", " ", html.unescape(value)).strip()
    return value[:limit] if value else None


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
            val = compact(str(tag["content"]))
            if val and val not in meta_values:
                meta_values.append(val)

    canonical = None
    for tag in soup.find_all("link"):
        rel = tag.get("rel") or []
        rel_values = [str(v).lower() for v in (rel if isinstance(rel, list) else [rel])]
        if "canonical" in rel_values and tag.get("href"):
            canonical = urljoin(final_url, str(tag["href"]).strip())
            break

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
            name = compact(node.get("name") if isinstance(node.get("name"), str) else None)
            if name and name not in jsonld_names:
                jsonld_names.append(name)

    # Remove non-visible/irrelevant content before body identity search.
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    body_text = compact(soup.get_text(" ", strip=True), limit=200_000) or ""

    return {
        "title": title,
        "h1": h1,
        "meta_site_names": meta_values,
        "jsonld_org_names": jsonld_names[:20],
        "canonical": canonical,
        "body_text": body_text,
    }


def distinctive_tokens(provider_name: str) -> list[str]:
    tokens = [t for t in norm(provider_name).split() if len(t) >= 3 and t not in GENERIC_TOKENS]
    # preserve order, remove duplicates
    out = []
    for token in tokens:
        if token not in out:
            out.append(token)
    return out


def evaluate_identity(provider_name: str, signals: dict) -> dict:
    provider_norm = norm(provider_name)
    metadata_values = [
        signals.get("title"),
        signals.get("h1"),
        *(signals.get("meta_site_names") or []),
        *(signals.get("jsonld_org_names") or []),
    ]
    metadata_norm = " ".join(norm(v) for v in metadata_values if v)
    body_norm = norm(signals.get("body_text"))

    exact_metadata = bool(provider_norm and provider_norm in metadata_norm)
    exact_body = bool(provider_norm and provider_norm in body_norm)

    tokens = distinctive_tokens(provider_name)
    evidence_blob = f"{metadata_norm} {body_norm}"
    matched = [token for token in tokens if token in evidence_blob]
    coverage = len(matched) / len(tokens) if tokens else 0.0

    strong_distinctive = len(tokens) >= 2 and coverage >= 0.8
    single_distinctive = len(tokens) == 1 and coverage == 1.0

    text_for_errors = metadata_norm[:3000]
    bot_or_error = any(marker in text_for_errors for marker in BOT_OR_ERROR_MARKERS)

    if bot_or_error:
        category = "UNVERIFIED_ERROR_OR_BOT"
    elif exact_metadata:
        category = "STRONG_EXACT_METADATA"
    elif exact_body and strong_distinctive:
        category = "STRONG_EXACT_BODY"
    elif strong_distinctive:
        category = "STRONG_DISTINCTIVE_TOKENS"
    elif single_distinctive:
        category = "MEDIUM_SINGLE_DISTINCTIVE_TOKEN"
    else:
        category = "WEAK_IDENTITY"

    return {
        "category": category,
        "exact_name_in_metadata": exact_metadata,
        "exact_name_in_body": exact_body,
        "distinctive_tokens": tokens,
        "matched_distinctive_tokens": matched,
        "distinctive_token_coverage": round(coverage, 4),
    }


def probe(url: str, provider_name: str, original_site: str) -> dict:
    started = time.monotonic()
    allowed, reason = safe_target(url)
    if not allowed:
        return {
            "requested_url": url,
            "network_ok": False,
            "error": reason,
            "identity": {"category": "UNVERIFIED_TARGET_BLOCKED"},
        }

    headers = {
        "User-Agent": "UniMatch-provider-deep-verify/1.0",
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
            final_url = response.url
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

            identity = evaluate_identity(provider_name, signals) if is_html else {
                "category": "UNVERIFIED_NON_HTML"
            }

            network_ok = (
                200 <= response.status_code < 400
                and urlparse(final_url).scheme.lower() == "https"
                and same_site(original_site, final_url)
                and is_html
                and len(body) >= 500
            )

            # Do not put the huge body into the artifact.
            public_signals = {k: v for k, v in signals.items() if k != "body_text"}

            return {
                "requested_url": url,
                "network_ok": network_ok,
                "status": response.status_code,
                "final_url": final_url,
                "redirect_count": len(response.history),
                "content_type": content_type or None,
                "bytes_sampled": len(body),
                "same_site": same_site(original_site, final_url),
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
            "identity": {"category": "UNVERIFIED_EXCEPTION"},
            "elapsed_ms": int((time.monotonic() - started) * 1000),
        }


def choose_evidence(row: dict, original_probe: dict, root_probe: dict) -> dict:
    rank = {
        "STRONG_EXACT_METADATA": 5,
        "STRONG_EXACT_BODY": 4,
        "STRONG_DISTINCTIVE_TOKENS": 3,
        "MEDIUM_SINGLE_DISTINCTIVE_TOKEN": 2,
        "WEAK_IDENTITY": 1,
    }

    candidates = []
    for source, probe in (("root", root_probe), ("original", original_probe)):
        category = (probe.get("identity") or {}).get("category")
        if probe.get("network_ok") and category in rank:
            candidates.append((rank[category], 1 if source == "root" else 0, source, probe))

    if not candidates:
        return {
            "evidence_class": "UNVERIFIED",
            "recommended_url_for_review": None,
            "selected_source": None,
        }

    candidates.sort(reverse=True, key=lambda x: (x[0], x[1]))
    _, _, source, probe = candidates[0]
    category = probe["identity"]["category"]

    if category.startswith("STRONG_"):
        evidence_class = "STRONG_IDENTITY_EVIDENCE"
    elif category.startswith("MEDIUM_"):
        evidence_class = "MEDIUM_IDENTITY_EVIDENCE"
    else:
        evidence_class = "WEAK_IDENTITY_EVIDENCE"

    return {
        "evidence_class": evidence_class,
        "recommended_url_for_review": probe.get("final_url"),
        "selected_source": source,
        "selected_identity_category": category,
    }


def verify_one(row: dict) -> dict:
    proposed = row["proposed_website"]
    root = row["root_candidate"]

    original_probe = probe(proposed, row["provider_name"], proposed)
    root_probe = probe(root, row["provider_name"], proposed)
    decision = choose_evidence(row, original_probe, root_probe)

    return {
        **row,
        **decision,
        "original_probe": original_probe,
        "root_probe": root_probe,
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
        raise SystemExit("Duplicate candidate provider IDs")

    for row in rows:
        if row.get("ror_name_similarity") != 1.0:
            raise SystemExit(f"ROR identity not exact: {row.get('provider_name')}")

    started = datetime.now(timezone.utc)
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as executor:
        futures = {executor.submit(verify_one, row): row for row in rows}
        done = 0
        for future in concurrent.futures.as_completed(futures):
            source = futures[future]
            try:
                result = future.result()
            except Exception as exc:
                result = {
                    **source,
                    "evidence_class": "UNVERIFIED",
                    "error": f"{type(exc).__name__}: {exc}",
                    "write_approved": False,
                }
            results.append(result)
            done += 1
            print(
                f"[{done}/{EXPECTED}] {result['country_code']} | "
                f"{result['provider_name']} | {result.get('evidence_class')}"
            )

    order = {row["provider_id"]: i for i, row in enumerate(rows)}
    results.sort(key=lambda row: order[row["provider_id"]])

    counts = Counter(row.get("evidence_class") for row in results)
    summary = {
        "batch": payload.get("batch"),
        "started_at": started.isoformat(),
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "candidates": EXPECTED,
        "evidence_counts": dict(sorted(counts.items())),
        "database_access": False,
        "database_writes": 0,
        "ror_requests": 0,
        "write_approved_rows": 0,
        "max_requests": EXPECTED * 2,
        "next_gate": "HUMAN_AUDIT_REQUIRED_BEFORE_ANY_BATCH3_ALLOWLIST",
    }

    (output_dir / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "deep-verify-results.json").write_text(
        json.dumps({"summary": summary, "rows": results}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    strong = [r for r in results if r.get("evidence_class") == "STRONG_IDENTITY_EVIDENCE"]
    others = [r for r in results if r.get("evidence_class") != "STRONG_IDENTITY_EVIDENCE"]

    (output_dir / "strong-identity-for-review.json").write_text(
        json.dumps(strong, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (output_dir / "still-review.json").write_text(
        json.dumps(others, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print("")
    print("=== DEEP VERIFY 35 PROVIDER URLS ===")
    print(f"Candidates:        {EXPECTED}")
    for key, value in sorted(counts.items()):
        print(f"{key:28} {value}")
    print("Database access:   False")
    print("Database writes:   0")
    print("Write approved:    0")
    print(f"Output:            {output_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
