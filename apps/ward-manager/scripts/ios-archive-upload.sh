#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IOS_APP="$ROOT/ios/App"
ARCHIVE="$ROOT/ios/build/PocketSuite.xcarchive"
EXPORT_DIR="$ROOT/ios/build/export"
IPA="$EXPORT_DIR/PocketSuite.ipa"

# shellcheck source=/dev/null
if [[ -f "${HOME}/.appstoreconnect/handover.env" ]]; then
  # shellcheck source=/dev/null
  source "${HOME}/.appstoreconnect/handover.env"
fi

cd "$IOS_APP"
xcodebuild -project App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" \
  DEVELOPMENT_TEAM=M7S2LXWTDD \
  -allowProvisioningUpdates \
  archive

rm -rf "$EXPORT_DIR"
xcodebuild -exportArchive \
  -archivePath "$ARCHIVE" \
  -exportOptionsPlist "$ROOT/ios/ExportOptions.plist" \
  -exportPath "$EXPORT_DIR" \
  -allowProvisioningUpdates

IPA_PATH="$(find "$EXPORT_DIR" -name '*.ipa' -print -quit)"
if [[ -z "${IPA_PATH:-}" ]]; then
  echo "No IPA found in $EXPORT_DIR" >&2
  exit 1
fi

xcrun altool --upload-app --type ios --file "$IPA_PATH" \
  --apiKey "$ASC_KEY_ID" \
  --apiIssuer "$ASC_ISSUER_ID"

echo "Uploaded: $IPA_PATH"
echo "Wait 5–15 minutes in App Store Connect → TestFlight, then add testers."