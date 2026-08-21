from urllib.request import Request, urlopen
from pathlib import Path
import re
import json
from html import unescape
from datetime import datetime, timezone

PAGE = (
    "https://enda.ehis.ee/"
    "avalik/avalik/oppekava/OppekavaOtsi.faces"
)

OUTPUT = Path(
    "scripts/data/v5-discovery/"
    "v5166b-estonia-jsf-controls-probe.json"
)

print("")
print("======================================")
print(" V5.166B ESTONIA JSF CONTROLS")
print("======================================")

req = Request(
    PAGE,
    headers={"User-Agent": "UniMatch-V5.166B/1.0"}
)

with urlopen(req, timeout=30) as r:
    raw = r.read()
    status = r.status
    final_url = r.geturl()

html = raw.decode("utf-8", errors="replace")

print("")
print("=== PAGE ===")
print(f"HTTP:  {status}")
print(f"Final: {final_url}")
print(f"Bytes: {len(raw)}")

def attrs(tag):
    out = {}

    for m in re.finditer(
        r'''([:\w.-]+)\s*=\s*(["'])(.*?)\2''',
        tag,
        re.I | re.S
    ):
        out[m.group(1).lower()] = unescape(m.group(3))

    return out

# --------------------------------------------------
# ALL POTENTIALLY ACTIONABLE CONTROLS
# --------------------------------------------------

controls = []

patterns = [
    r'<input\b[^>]*>',
    r'<button\b[^>]*>.*?</button>',
    r'<a\b[^>]*>.*?</a>',
    r'<select\b[^>]*>',
]

for pattern in patterns:
    for m in re.finditer(
        pattern,
        html,
        re.I | re.S
    ):
        tag = m.group(0)
        a = attrs(tag)

        text = re.sub(
            r'<[^>]+>',
            ' ',
            tag
        )

        text = unescape(
            re.sub(r'\s+', ' ', text)
        ).strip()

        controls.append({
            "tag": re.match(
                r'<\s*(\w+)',
                tag
            ).group(1).lower(),
            "id": a.get("id", ""),
            "name": a.get("name", ""),
            "type": a.get("type", ""),
            "value": a.get("value", ""),
            "href": a.get("href", ""),
            "onclick": a.get("onclick", ""),
            "text": text[:300]
        })

print("")
print("=== ALL CONTROLS ===")
print(f"Count: {len(controls)}")

# --------------------------------------------------
# RELEVANT CONTROLS
# --------------------------------------------------

terms = re.compile(
    r'otsi|search|oppekava|'
    r'focusForm|submit|'
    r'command|button',
    re.I
)

relevant = []

for c in controls:
    haystack = " ".join([
        c["id"],
        c["name"],
        c["type"],
        c["value"],
        c["href"],
        c["onclick"],
        c["text"]
    ])

    if terms.search(haystack):
        relevant.append(c)

print("")
print("=== RELEVANT CONTROLS ===")
print(f"Count: {len(relevant)}")

for c in relevant[:100]:
    print(json.dumps(
        c,
        ensure_ascii=False
    ))

# --------------------------------------------------
# JAVASCRIPT / JSF SUBMIT SIGNALS
# --------------------------------------------------

submit_signals = sorted(set(
    unescape(x)
    for x in re.findall(
        r'''(?:onclick|href)\s*=\s*["']([^"']*(?:submit|jsf|ajax|focusForm)[^"']*)["']''',
        html,
        re.I
    )
))

print("")
print("=== SUBMIT SIGNALS ===")
print(f"Count: {len(submit_signals)}")

for s in submit_signals[:100]:
    print(s[:1000])

# --------------------------------------------------
# focusForm FIELD NAMES
# --------------------------------------------------

focus_names = sorted(set(
    unescape(x)
    for x in re.findall(
        r'''name=["'](focusForm:[^"']+)["']''',
        html,
        re.I
    )
))

focus_ids = sorted(set(
    unescape(x)
    for x in re.findall(
        r'''id=["'](focusForm:[^"']+)["']''',
        html,
        re.I
    )
))

print("")
print("=== focusForm NAMES ===")
print(f"Count: {len(focus_names)}")

for x in focus_names:
    print(x)

print("")
print("=== focusForm IDS ===")
print(f"Count: {len(focus_ids)}")

for x in focus_ids:
    print(x)

# --------------------------------------------------
# SEARCH TEXT CONTEXT
# --------------------------------------------------

contexts = []

for match in re.finditer(
    r'otsi|search',
    html,
    re.I
):
    start = max(0, match.start() - 500)
    end = min(len(html), match.end() + 500)

    context = re.sub(
        r'\s+',
        ' ',
        html[start:end]
    ).strip()

    if context not in contexts:
        contexts.append(context)

print("")
print("=== OTSI / SEARCH CONTEXTS ===")
print(f"Count: {len(contexts)}")

for i, c in enumerate(contexts[:20], 1):
    print("")
    print(f"--- CONTEXT {i} ---")
    print(c)

# --------------------------------------------------
# CANDIDATE ACTION CONTROLS
# --------------------------------------------------

action_candidates = []

for c in relevant:
    haystack = " ".join([
        c["id"],
        c["name"],
        c["value"],
        c["onclick"],
        c["text"]
    ])

    score = 0

    if re.search(r'otsi|search', haystack, re.I):
        score += 5

    if c["tag"] in ("input", "button", "a"):
        score += 2

    if re.search(
        r'submit|ajax|jsf',
        c["onclick"] + " " + c["href"],
        re.I
    ):
        score += 3

    if c["name"].startswith("focusForm:"):
        score += 2

    if score:
        action_candidates.append({
            **c,
            "score": score
        })

action_candidates.sort(
    key=lambda x: (
        -x["score"],
        x["name"],
        x["id"]
    )
)

print("")
print("=== ACTION CANDIDATES ===")
print(f"Count: {len(action_candidates)}")

for c in action_candidates[:30]:
    print(json.dumps(
        c,
        ensure_ascii=False
    ))

deterministic = bool(
    action_candidates
    and action_candidates[0]["score"] >= 7
)

status_name = (
    "ESTONIA_JSF_ACTION_CANDIDATE_FOUND"
    if deterministic
    else
    "ESTONIA_JSF_ACTION_NEEDS_REVIEW"
)

report = {
    "version": "V5.166B",
    "generatedAt": datetime.now(
        timezone.utc
    ).isoformat(),
    "countryCode": "EE",
    "country": "Estonia",
    "http": status,
    "url": final_url,
    "controls": len(controls),
    "relevantControls": relevant,
    "focusFormNames": focus_names,
    "focusFormIds": focus_ids,
    "submitSignals": submit_signals,
    "actionCandidates": action_candidates[:50],
    "deterministicCandidate": deterministic,
    "status": status_name
}

OUTPUT.parent.mkdir(
    parents=True,
    exist_ok=True
)

OUTPUT.write_text(
    json.dumps(
        report,
        ensure_ascii=False,
        indent=2
    ) + "\n",
    encoding="utf-8"
)

print("")
print("======================================")
print(" V5.166B RESULT")
print("======================================")
print(f"Controls:        {len(controls)}")
print(f"Relevant:        {len(relevant)}")
print(f"focusForm names: {len(focus_names)}")
print(f"Submit signals:  {len(submit_signals)}")
print(f"Candidates:      {len(action_candidates)}")
print(f"Deterministic:   {deterministic}")
print(f"Status:          {status_name}")

print("")
print(f"Created: {OUTPUT}")

print("")
print("🔒 ONE EHIS GET ONLY")
print("🔒 ZERO SEARCH EXECUTION")
print("🔒 ZERO POST REQUESTS")
print("🔒 ZERO PAGINATION")
print("🔒 ZERO PROGRAMME DETAILS")
print("🔒 ZERO COLLECTION")
print("🔒 ZERO NORMALIZATION")
print("🔒 ZERO APPROVAL")
print("🔒 FROZEN COUNTRIES NOT TOUCHED")
print("🔒 Supabase NOT TOUCHED")
print("🔒 App.tsx NOT TOUCHED")
print("🔒 Matching NOT TOUCHED")
