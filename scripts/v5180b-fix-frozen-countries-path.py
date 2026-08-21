#!/usr/bin/env python3

from pathlib import Path
import sys

# ============================================================
# V5.180B — FIX FROZEN COUNTRIES PATH ONLY
#
# VALIDATED PATH FROM V5.180A:
# scripts/data/v5-bulk/frozen-countries.json
#
# HARD GATES:
# - ZERO network
# - ZERO dataset modification
# - ZERO frozen-countries modification
# - ZERO normalization
# - ZERO collection
# - ZERO Supabase
# - ZERO App.tsx
# - ZERO Matching
#
# Only modifies the V5.180 SCRIPT path constant.
# ============================================================

SCRIPT_PATH = Path(
    "scripts/v5180-austria-match-ready-freeze.py"
)

OLD = '''FROZEN_PATH = Path(
    "frozen-countries.json"
)'''

NEW = '''FROZEN_PATH = Path(
    "scripts/data/v5-bulk/"
    "frozen-countries.json"
)'''

if not SCRIPT_PATH.exists():
    print("FAIL: V5.180 script missing")
    sys.exit(1)

text = SCRIPT_PATH.read_text(
    encoding="utf-8"
)

count = text.count(OLD)

print("V5.180B — FIX FROZEN COUNTRIES PATH")
print("=" * 72)
print(f"Target script: {SCRIPT_PATH}")
print(f"Old path occurrences: {count}")

if count != 1:
    print(
        "FAIL: expected exactly one old "
        "FROZEN_PATH definition."
    )
    sys.exit(1)

updated = text.replace(
    OLD,
    NEW,
    1,
)

SCRIPT_PATH.write_text(
    updated,
    encoding="utf-8",
)

print(
    "New path: "
    "scripts/data/v5-bulk/frozen-countries.json"
)
print(
    "Status: V5180_FROZEN_PATH_FIXED"
)
print()
print("NO dataset modified.")
print("NO frozen country file modified.")
print("NO Austria data modified.")
