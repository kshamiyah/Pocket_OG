#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

npm run cap:sync
python3 scripts/asc_ensure_app.py
code=$?
if [[ "$code" -eq 2 ]]; then
  echo "Continue after creating the App Store Connect app record, then re-run this script."
  exit 0
fi
if [[ "$code" -ne 0 ]]; then
  exit "$code"
fi
bash scripts/ios-archive-upload.sh