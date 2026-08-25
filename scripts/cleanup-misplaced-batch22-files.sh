#!/usr/bin/env bash
set -euo pipefail

declare -A canonical
canonical["safe-write-provider-websites-batch22.py"]="scripts/safe-write-provider-websites-batch22.py"
canonical["safe-write-provider-websites-batch22-20260825.json"]="scripts/data/safe-write-provider-websites-batch22-20260825.json"
canonical["safe-write-provider-websites-batch22.yml"]=".github/workflows/safe-write-provider-websites-batch22.yml"

echo "=== Batch 22 duplicate-location cleanup ==="
deleted=0

for filename in "${!canonical[@]}"; do
  keep="${canonical[$filename]}"
  echo
  echo "File: $filename"
  echo "Keep: $keep"

  while IFS= read -r -d '' path; do
    path="${path#./}"
    if [[ "$path" == "$keep" ]]; then
      echo "KEEP   $path"
    else
      echo "DELETE $path"
      rm -- "$path"
      deleted=$((deleted + 1))
    fi
  done < <(find . -type f -name "$filename" -not -path "./.git/*" -print0)
done

echo
echo "Deleted: $deleted"

echo
echo "=== Canonical paths after cleanup ==="
for filename in "${!canonical[@]}"; do
  keep="${canonical[$filename]}"
  if [[ -f "$keep" ]]; then
    echo "PRESENT $keep"
  else
    echo "MISSING $keep"
  fi
done
