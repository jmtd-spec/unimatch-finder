#!/usr/bin/env python3

from pathlib import Path

# ============================================================
# V5.180A — LOCATE frozen-countries.json
#
# ZERO network
# ZERO writes
# ZERO dataset modification
# ZERO freeze
# ============================================================

ROOT = Path(".")

matches = sorted(
    path
    for path in ROOT.rglob("frozen-countries.json")
    if path.is_file()
)

print("V5.180A — LOCATE FROZEN COUNTRIES")
print("=" * 72)
print(f"Matches: {len(matches)}")

for path in matches:
    print(path)

if len(matches) == 1:
    print()
    print(f"Status: FROZEN_COUNTRIES_PATH_FOUND")
    print(f"Path: {matches[0]}")
elif len(matches) == 0:
    print()
    print("Status: FROZEN_COUNTRIES_PATH_NOT_FOUND")
else:
    print()
    print("Status: MULTIPLE_FROZEN_COUNTRIES_FILES_FOUND")
