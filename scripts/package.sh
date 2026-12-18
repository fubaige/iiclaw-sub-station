#!/usr/bin/env sh
# Build a distributable sub-station package.
# The archive intentionally excludes node_modules, data and .env.
set -e
cd "$(dirname "$0")/.."
OUT="../iiclaw-sub-station-$(date +%Y%m%d-%H%M).tar.gz"
tar -czf "$OUT" \
  --exclude='./node_modules' \
  --exclude='./data' \
  --exclude='./.env' \
  --exclude='./backup' \
  .
echo "created: $OUT"
