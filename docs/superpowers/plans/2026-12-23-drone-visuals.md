# Drone visuals plan

**Goal:** six drones that look different, take the gem's light, and move and fire with weight.

**Spec:** [2026-12-23-drone-visuals-design.md](../specs/2026-12-23-drone-visuals-design.md)

**Architecture:** `dronemodels.js` builds the shapes (no browser code, tested). `dronelight.js` holds the shaders for hulls, flames and lasers. `drones.js` moves and places them. `scene.js` passes in the gem's light and lays the lasers.

**Constraints:** no install or build step; no change to rules, numbers or saves; `LOOKS`, `lookOf()`, `arrival()` and `createDrones()` keep their meaning; at most 1.5 ms a frame over the old drones; reduced motion as in the spec.

**How it is run:** one session, straight after approval. Nothing is committed until the owner asks.

## Tasks
- [x] **1. Models.** `createModels()` returns six of `{ body, fans, flames, tips, movers }`. Tests: every shape is finite, within reach of the old size and under a triangle limit; no two outlines overlap by more than 75% from above; lasers start in front of the hull; no look needs more than two fans, flames or tips.
- [x] **2. Motion.** `spring(state, dt)` in `drones.js` for recoil. Tests: settles, and never runs away at 0.1 s frames or under constant fire.
- [x] **3. Light.** `hullMaterial()`, `lightMaterial()`, `beamMaterial()`; `drones.light(color)` from `scene.js`. The gem's light follows the drones into the lake's reflection.
- [x] **4. Lasers** in `scene.js`, including the bounce off a mirrored gem.
- [x] **5. Check** the spec's list in the browser, measure, update docs, delete `mockups/`.

## Review focus
- Slow frames and very fast firing: recoil stays small.
- A long session: hull markings stay still rather than crawling.
- Drones sent away and recalled, or bought while away.
- Warm gems: the weak point still stands out.
- The first drone of each look: no stall.
