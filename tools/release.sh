#!/usr/bin/env bash
# Build a signed release APK and publish it as a GitHub release (tag v<versionName>), which the
# in-app updater (Updater.kt) then offers. Run from anywhere:
#   tools/release.sh notes.md      # release notes from a file
# Needs: App/keystore.properties (release key, not in git), gh signed in, a clean tree that's pushed.
set -euo pipefail
cd "$(dirname "$0")/../App"

[ -f keystore.properties ] || { echo "App/keystore.properties missing: no release key"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Uncommitted changes: commit first"; exit 1; }
git fetch -q origin
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "main isn't pushed (or is behind)"; exit 1; }

v=$(sed -n 's/.*versionName = "\([^"]*\)".*/\1/p' app/build.gradle.kts)
notes="${1:?release notes file}"
./gradlew.bat assembleRelease -q
mkdir -p build
apk="build/OmoriDualSpace-v$v.apk"
cp app/build/outputs/apk/release/app-release.apk "$apk"
gh release create "v$v" "$apk" --repo jvdwijk/Omori-Dual-Space --target main --title "v$v" --notes-file "$notes"
echo "Released v$v"
