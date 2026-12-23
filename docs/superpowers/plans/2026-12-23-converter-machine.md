# Converter machine plan

**Goal:** Exchange shows the Gyre reactor in the main area and animates every conversion.

**Spec:** [2026-12-23-converter-machine-design.md](../specs/2026-12-23-converter-machine-design.md)

**Architecture:** `main.js` picks which view runs. The gem view (`scene.js`) and the machine view (`exchange.js`) share one renderer. The timing of a conversion is plain logic with tests; everything else is visual and checked in the browser.

**Constraints:** no install or build step, no network, no change to prices, balance or saves. Under 16 ms a frame at 1360 x 820 on integrated AMD graphics.

**How it is run:** one person, in one session, straight after the owner's approval. Nothing is committed until the owner asks.

## Files

| File | Job |
| --- | --- |
| `src/conversion.js` (new) | Timing of blows and the final strike, repeated clicks, gauge levels. No browser code |
| `src/parts.js` (new) | Turned, plate and pipe shapes, metals, glass, and joining parts into few meshes |
| `src/reactor.js` (new) | The machine model and how it moves |
| `src/particles.js` (new) | Sparks, smoke, motes and lightning |
| `src/bloom.js` (new) | Glow, shockwave and the final picture |
| `src/quality.js` (new) | The resolution scaler, moved out of `scene.js` so both views use it |
| `src/exchange.js` (new) | The machine's scene: lights, floor, shards, finished crystals, camera |
| `src/main.js`, `ui.js`, `scene.js`, `audio.js`, `index.html`, `style.css` | Switching views, sounds, messages |
| `test/conversion.test.js` (new) | Tests for `conversion.js` |

## Tasks

- [x] **1. Timing.** `start(run, order)`, `advance(run, dt)` and `gaugeLevel(held, cost)`. Tests: one final strike per order however large the time step; 0, 2 and 5 earlier blows for Make 1, Make 10 and Max; a repeat click adds to the count without delaying the strike; a click for the other currency waits its turn and is not lost; the press stays within range; gauges handle nothing, huge and infinite amounts.
- [x] **2. Machine.** Model, materials, particles, glow and scene, joined into few meshes.
- [x] **3. Views.** The tab picks the view. Hidden gem effects are skipped, and the gem is tidied up on return.
- [x] **4. Sounds and messages.** Charge, clamp and strike sounds. A message when something has surfaced.
- [x] **5. Check and tune.** Everything under "Done when" in the spec.
- [x] **6. Docs.** `README.md`, `HANDOFF.md`, `docs/GDD.md`.

## Most likely to go wrong

1. Switching to Exchange halfway through a reveal: it must pause and carry on after.
2. Opening the collection drawer on Exchange while a find waits: the drawer must not show it early or mark it as seen.
3. Leaving Exchange during a conversion: nothing may be left on screen on return.
4. Clicking Crystals then Prisms quickly: both must play.
5. The gem being replaced while hidden: cracks and weak points must match the new one.
