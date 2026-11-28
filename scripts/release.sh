#!/usr/bin/env bash
# Publish a HopeDeck release to GitHub: the Foundry module (module.json + hopedeck.zip)
# and the Stream Deck plugin (.streamDeckPlugin).
#
#   scripts/release.sh 0.1.1
#
# Foundry/The Forge install from:
#   https://github.com/darquelf138/hopedeck/releases/latest/download/module.json
set -euo pipefail

VERSION="${1:?usage: scripts/release.sh <version>  e.g. 0.1.1}"
REPO="darquelf138/hopedeck"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist"
rm -rf "$OUT" && mkdir -p "$OUT"

# 1. Stamp the version and this release's download URL into module.json.
python3 -I - "$ROOT/foundry-module/module.json" "$VERSION" "$REPO" <<'PY'
import json, sys
path, version, repo = sys.argv[1:4]
m = json.load(open(path))
m["version"] = version
m["download"] = f"https://github.com/{repo}/releases/download/v{version}/hopedeck.zip"
with open(path, "w") as f:
    json.dump(m, f, indent=2, ensure_ascii=False)
    f.write("\n")
PY

# 2. Stamp the plugin manifest version (Stream Deck wants four parts).
python3 -I - "$ROOT/streamdeck-plugin/com.hopedeck.foundry.sdPlugin/manifest.json" "$VERSION" <<'PY'
import json, sys
path, version = sys.argv[1:3]
m = json.load(open(path))
m["Version"] = version + ".0"
with open(path, "w") as f:
    json.dump(m, f, indent=2, ensure_ascii=False)
    f.write("\n")
PY

# 3. Zip the Foundry module (contents at the zip root, as Foundry expects).
(cd "$ROOT/foundry-module" && zip -qr "$OUT/hopedeck.zip" . -x '.*')
cp "$ROOT/foundry-module/module.json" "$OUT/module.json"

# 4. Build and pack the Stream Deck plugin.
(cd "$ROOT/streamdeck-plugin" && npm run build --silent && npx streamdeck pack com.hopedeck.foundry.sdPlugin --output "$OUT" --force)

# 5. Commit the version bump, tag, push, and publish the release.
cd "$ROOT"
git add foundry-module/module.json streamdeck-plugin/com.hopedeck.foundry.sdPlugin/manifest.json
git diff --cached --quiet || git commit -m "Release v$VERSION"
git tag -a "v$VERSION" -m "HopeDeck v$VERSION"
git push origin HEAD "v$VERSION"
gh release create "v$VERSION" --repo "$REPO" --title "HopeDeck v$VERSION" --generate-notes \
  "$OUT/module.json" "$OUT/hopedeck.zip" "$OUT"/*.streamDeckPlugin

echo "Released v$VERSION"
echo "Foundry manifest: https://github.com/$REPO/releases/latest/download/module.json"
