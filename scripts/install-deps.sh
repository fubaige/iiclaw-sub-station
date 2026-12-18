#!/usr/bin/env sh
# Install sub-station dependencies.
#
# sqlite3 is a native module. Some servers cannot download its prebuilt binary
# (registry/proxy restrictions) and fall back to a source build. If that build
# fails, we install JS packages without lifecycle scripts and expect a working
# Node-22 binding to be provided via SQLITE3_BINDING.
set -e
cd "$(dirname "$0")/.."

echo "[install] npm install"
rm -rf node_modules
if npm install --omit=dev --no-audit --no-fund; then
  echo "[install] normal install ok"
else
  echo "[install] normal install failed; retrying with --ignore-scripts"
  rm -rf node_modules
  npm install --omit=dev --ignore-scripts --no-audit --no-fund
fi

BINDING="node_modules/sqlite3/build/Release/node_sqlite3.node"
if [ ! -f "$BINDING" ]; then
  if [ -n "$SQLITE3_BINDING" ] && [ -f "$SQLITE3_BINDING" ]; then
    mkdir -p "$(dirname "$BINDING")"
    cp "$SQLITE3_BINDING" "$BINDING"
    chmod 755 "$BINDING"
    echo "[install] copied sqlite3 binding from $SQLITE3_BINDING"
  else
    echo "[install] WARN: sqlite3 native binding is missing."
    echo "  Fix with one of:"
    echo "    1) apt install -y build-essential python3 && npm rebuild sqlite3 --build-from-source"
    echo "    2) copy a Node-22 node_sqlite3.node to: $BINDING"
    echo "       or run: SQLITE3_BINDING=/path/to/node_sqlite3.node sh scripts/install-deps.sh"
  fi
fi

node -e "require('sqlite3'); require('sqlite'); console.log('[install] sqlite3 ok')"
echo "[install] done"
