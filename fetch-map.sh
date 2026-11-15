#!/usr/bin/env bash
# Rebuild ./map (offline Singapore map: tiles, fonts, sprites). Needs the pmtiles CLI:
# https://github.com/protomaps/go-pmtiles/releases
# Usage: ./fetch-map.sh [path/to/pmtiles] [YYYYMMDD build]
set -euo pipefail
PMTILES=${1:-pmtiles}
BUILD=${2:-$(curl -s https://build-metadata.protomaps.dev/builds.json | jq -r '.[-1].key')}
R=https://raw.githubusercontent.com/protomaps/basemaps-assets/main

cd "$(dirname "$0")"
mkdir -p map/sprites map/fonts
"$PMTILES" extract "https://build.protomaps.com/${BUILD%.pmtiles}.pmtiles" map/singapore.pmtiles --bbox=103.59,1.16,104.10,1.48

for f in light.json light.png light@2x.json light@2x.png; do
  curl -sSf "$R/sprites/v4/$f" -o "map/sprites/$f"
done
curl -sSf "$R/fonts/OFL.txt" -o map/fonts/OFL.txt
for font in "Noto Sans Regular" "Noto Sans Medium" "Noto Sans Italic"; do
  mkdir -p "map/fonts/$font"
  for r in 0-255 256-511 512-767 768-1023 8192-8447; do
    curl -sSf "$R/fonts/${font// /%20}/$r.pbf" -o "map/fonts/$font/$r.pbf"
  done
done
echo "map ready: $(du -sh map | cut -f1)"
