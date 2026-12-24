# Mining cavern plan

**Goal:** the mining view shows the gem in a cave over a lake, and every hit changes the cave.

**Spec:** [2026-12-23-mining-cavern-design.md](../specs/2026-12-23-mining-cavern-design.md)

**Architecture:** `cavelight.js` decides how strongly the cave answers each event (no browser code, tested). `cavern.js` owns the rock, lake, small crystals and lights. `scene.js` tells it about events and draws through `bloom.js`.

**Constraints:** no install or build step; no change to rules, numbers, saves or where taps land; 60 frames a second at 1360 x 820 on integrated AMD graphics; reduced motion has no shake, flash, shockwave, falling stones or flicker.

**How it is run:** one session, straight after approval. Nothing is committed until the owner asks.

## Tasks
- [x] **1. Cave light rules.** `src/cavelight.js`: `HITS`, `answer(type, calm)`, `caveLevel({ damage, beat, surge, present })`. Tests: tap < weak < fracture < break for light and ripple; drones do nothing; reduced motion drops stones and shockwave; light rises with damage; dark once the gem is gone.
- [x] **2. Cave.** `src/cavern.js`: `createCavern()` with `setHue`, `hit`, `splash`, `update`, `light`, `reflect`, `settle`. Rock detail comes from one small noise texture, not noise worked out per pixel, to suit slow graphics.
- [x] **3. Scene.** Draw through `createBloom`; bright highlights as an option on `crystalMesh`; lasers in 3D; quality steps for resolution, reflection, then glow.
- [x] **4. Hits.** Map every event in `play()`; pieces splash and sink.
- [x] **5. Check** everything in the spec's list, measure, update docs. Left over: speed on the AMD laptop.

## Review focus
- A gem breaks while Exchange is showing: the cave is lit and calm on return.
- A hiding gem before its first crack looks like any other.
- Warm gems: the weak point still stands out.
- Very wide, very narrow and tiny panes: no gaps in the cave.
- Tapping fast for a long time: nothing piles up.
