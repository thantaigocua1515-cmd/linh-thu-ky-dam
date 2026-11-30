#!/bin/bash
# Runs vfxkinds.mjs in small batches (fresh browser each) — SwiftShader crashes on very long sessions.
cd "$(dirname "$0")/.."
mkdir -p artifacts/qa/vfx2
for k in ${KINDS_LIST:-"bolt,buff" "dash,strike" "vortex,rain" "nova,shield" "quake,chain" "beam,heal"}; do KINDS=$k HERO= node scripts/vfxkinds.mjs 2>&1 | grep -v '^$'; done
for h in ${HERO_LIST:-"0,1,2,3" "4,5,6,7"}; do KINDS=none HERO=$h node scripts/vfxkinds.mjs 2>&1 | grep -v '^$'; done
