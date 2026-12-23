# Converter machine

**Why:** converting currency is three buttons and a beep. The owner wants Exchange to show an impressive machine in the main area, as good as a browser can comfortably run. The owner chose the Gyre reactor from three live mockups on 2026-12-23.

**Status:** approved by the owner and built on 2026-12-23. Points marked * were the builder's proposals.

## What the player sees

The main area follows the tab. Exchange shows the machine. Workshop, Relics* and Stages* show the gem.

**The machine:** a burning core inside three spinning brass and steel rings, held by a yoke on a round plinth. A glass funnel sits on top and a gauge tube stands on each side. It is reflected in a wet floor.

| Moment | What happens |
| --- | --- |
| Idle | The rings turn slowly, a few shards drift down the funnel, and the gauges show the shards and crystals held |
| Converting | Shards swirl in, the rings speed up, the core flares, and two jaws crush it into a crystal |
| Finished | The crystal hangs in front of the rings*, then flies to its place in the wallet |

- **Size:** Make 1 is a pulse, Make 10 a surge, and Max an overload with lightning and a shockwave. Make 10 and Max get several blows*, borrowed from the Foundry press mockup.
- **Colour:** crystals burn amber and prisms pink.
- **Sound:*** a rising hum, a heavy clamp, then a chime. All synthesized, like the rest.

## Rules

- The currency converts at the click. The animation never makes the player wait, and clicking again during one adds to it.
- The buttons stay in the side panel. Tapping the machine only nudges the rings and never spends anything.*
- Stage, health, combo and the gem's hint hide on Exchange. The wallet, Collection and Sound stay.
- Drones keep mining out of sight, without their sounds or effects.*
- A rare find waits until the player returns to the gem, as it already does behind the collection drawer. The game pauses meanwhile, and Exchange shows a message saying something has surfaced.*
- The game always opens on Workshop.*

**Unchanged:** prices, balance, saves, and how the gem looks and plays.

**Must not:** add an install or build step, need a network connection, delay a conversion, or slow the gem down.

## Approaches

- *A second scene in the game's existing 3D renderer (chosen):* only the gem or the machine is drawn at a time, so each gets the whole frame. It can reuse the crystal shader.
- *One full-screen shader:* could look richer, but is too slow for phones and hard to change.
- *Pre-rendered video:* cannot react to clicks, and adds large files.

## Speed

The mockup takes about 25 ms a frame on a laptop with integrated AMD graphics at 1360 x 820. The target is 60 frames a second there, so under 16 ms.

- Join fixed parts into a few meshes, and leave small parts out of the reflection.
- Build the machine and its shaders before they are first needed, so opening Exchange does not stall.
- Keep lowering the resolution on slow devices, and drop the reflection next if that is not enough.
- Reduced motion turns off shake, flash, lightning and the shockwave, and slows the rings.

## Done when

- Switching tabs swaps the view at once, both ways, with no leftover effects.
- All six buttons play the right animation, including fast repeated clicks and switching tabs midway.
- A find freed by drones during Exchange is revealed in full on return.
- The rules tests still pass, and the target speed is measured in a visible tab.
- It is checked at phone size and with reduced motion.
- `HANDOFF.md`, `README.md` and `docs/GDD.md` are updated. The GDD now says the gem is always visible, which stops being true.

**Left to the builder:** exact shapes, timings, particle counts and how the code is split into files. The mockup code is a reference, not a starting point to paste in.
