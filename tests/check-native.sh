#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node tests/journal-400.js "$tmp/score.bin"
for source in app/src/main/cpp/pwa/*.cpp; do
  g++ -O3 -std=c++17 -pthread -c "$source" -o "$tmp/$(basename "$source").o"
done
for test in pwa_dsp_test pwa_400_test pwa_studio_test; do
  g++ -O3 -std=c++17 -pthread "tests/cpp/$test.cpp" "$tmp"/*.o -o "$tmp/$test"
  if [[ $test == pwa_studio_test ]]; then node tests/journal-450.js "$tmp/score.bin"; fi
  "$tmp/$test" "$tmp/score.bin"
done
g++ -O3 -std=c++17 -pthread tools/render.cpp "$tmp"/*.o -o "$tmp/render"
PWA_RENDER="$tmp/render" node tools/stress-128.cjs
PWA_RENDER="$tmp/render" node tools/accord-452.mjs
PWA_RENDER="$tmp/render" node tools/test-emotion.cjs
FEEL=1 PWA_RENDER="$tmp/render" node tools/stress-128.cjs
