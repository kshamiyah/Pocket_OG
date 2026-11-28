#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EXPORT_DIR="$ROOT/ios/build/export"

# shellcheck source=/dev/null
source "${HOME}/.appstoreconnect/handover.env"

IPA_PATH="$(find "$EXPORT_DIR" -name '*.ipa' -print -quit)"
if [[ -z "${IPA_PATH:-}" ]]; then
  echo "No IPA in $EXPORT_DIR. Run: npm run ios:release -w apps/ward-manager" >&2
  exit 1
fi

xcrun altool --upload-app --type ios --file "$IPA_PATH" \
  --apiKey "$ASC_KEY_ID" \
  --apiIssuer "$ASC_ISSUER_ID"

echo "Uploaded $IPA_PATH. Check TestFlight in ~10 minutes."