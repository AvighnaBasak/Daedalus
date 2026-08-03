#!/usr/bin/env bash
#
# Build the Linux installers (.deb / .rpm / .AppImage) for Daedalus from WSL
# (or any Debian/Ubuntu machine). Tauri cannot cross-compile from Windows, so
# this runs a real native Linux build.
#
# Usage, from inside WSL Ubuntu:
#     bash /mnt/c/_C_/Users/daedalus/scripts/build-linux-wsl.sh
#
# It will:
#   1. apt-install the WebKitGTK/GTK build dependencies  (needs your sudo password)
#   2. install Rust (rustup) and Node 20 if they are missing              (no sudo)
#   3. copy the source into the Linux filesystem (~/daedalus-build) so it does
#      not clobber your Windows node_modules and builds at native speed
#   4. run `npm ci` + `npm run tauri build`
#   5. copy the finished installers to  C:\_C_\Users\daedalus\linux-dist\
#
set -euo pipefail

WIN_REPO="/mnt/c/_C_/Users/daedalus"
BUILD_DIR="$HOME/daedalus-build"
OUT_WIN="$WIN_REPO/linux-dist"

echo "==> [1/5] Installing system build dependencies (sudo apt)…"
sudo apt-get update
sudo apt-get install -y \
  libwebkit2gtk-4.1-dev \
  libgtk-3-dev \
  libappindicator3-dev \
  librsvg2-dev \
  patchelf \
  libssl-dev \
  build-essential \
  curl wget file rsync \
  libfuse2   # AppImage runtime

echo "==> [2/5] Ensuring Rust + Node 20 are present…"
if ! command -v cargo >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  # shellcheck source=/dev/null
  source "$HOME/.cargo/env"
fi
source "$HOME/.cargo/env" 2>/dev/null || true

NODE_MAJOR="$(node --version 2>/dev/null | sed 's/v\([0-9]*\).*/\1/' || echo 0)"
if [ "${NODE_MAJOR:-0}" -lt 20 ]; then
  echo "    Node < 20 (found '${NODE_MAJOR}') — installing Node 20 via NodeSource…"
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "    node: $(node --version)   cargo: $(cargo --version)"

echo "==> [3/5] Syncing source into $BUILD_DIR (excluding node_modules/target/.git)…"
mkdir -p "$BUILD_DIR"
rsync -a --delete \
  --exclude 'node_modules' \
  --exclude 'dist' \
  --exclude 'src-tauri/target' \
  --exclude '.git' \
  --exclude 'daedalus-web' \
  --exclude 'linux-dist' \
  "$WIN_REPO/" "$BUILD_DIR/"

echo "==> [4/5] Building (npm ci + npm run tauri build)…"
cd "$BUILD_DIR"
npm ci
npm run tauri build

echo "==> [5/5] Copying installers to $OUT_WIN …"
mkdir -p "$OUT_WIN"
BUNDLE="$BUILD_DIR/src-tauri/target/release/bundle"
find "$BUNDLE" -type f \( -name '*.deb' -o -name '*.rpm' -o -name '*.AppImage' \) -print -exec cp {} "$OUT_WIN/" \;

echo ""
echo "Done. Linux installers are in:  $OUT_WIN"
echo "(that is  C:\\_C_\\Users\\daedalus\\linux-dist\\  on the Windows side)"
ls -lh "$OUT_WIN"
