#!/bin/bash
# Builds Habitual from the command line.
# Build products go outside the source tree because Swift's Makefile-style
# dependency files cannot parse paths containing ':' (this workspace path
# contains one).
set -euo pipefail

cd "$(dirname "$0")"

BUILD_DIR="${BUILD_DIR:-${TMPDIR:-/tmp}/HabitualBuild}"
DESTINATION="${DESTINATION:-platform=iOS Simulator,name=iPhone 18 Pro}"

xcodegen generate

xcodebuild \
  -project Habitual.xcodeproj \
  -scheme Habitual \
  -sdk iphonesimulator \
  -destination "$DESTINATION" \
  -configuration Debug \
  -derivedDataPath "$BUILD_DIR" \
  build

APP_PATH="$BUILD_DIR/Build/Products/Debug-iphonesimulator/Habitual.app"
echo "Built app: $APP_PATH"

if [[ "${1:-}" == "--run" ]]; then
  xcrun simctl boot "iPhone 18 Pro" 2>/dev/null || true
  xcrun simctl bootstatus "iPhone 18 Pro" -b
  xcrun simctl install booted "$APP_PATH"
  xcrun simctl launch booted com.kyle.Habitual
fi