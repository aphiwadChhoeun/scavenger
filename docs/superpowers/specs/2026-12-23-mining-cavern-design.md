# Mining cavern

- **Status:** built 2026-12-23, approved by the owner. Speed on the AMD laptop is not measured yet
- **Code:** `/Users/achhoeun/src/dev/scavenger`
- **Mockup:** `.superpowers/mockups/mining.html#cavern` in the repo. Throwaway: a reference for the look, not code to copy in.
- **Parent:** GDD sections 4 and 11

**Why:** the gem is detailed but floats in an empty gradient, and the Exchange machine looks more finished than the main game. The mining view should look ambitious and still run smoothly in a browser.

**Done when**
- The gem hangs in a cave over a lake that reflects it, and its light is what shows the cave.
- A tap, a weak-point hit, a fracture and a break each change the cave visibly, in rising order.
- It holds 60 frames a second at 1360 x 820 on the integrated AMD laptop used for the machine.
- Every rule, number and saved field is unchanged.

## Decided by the owner
- The Cavern direction, picked over the two others below.
- It must stay feasible to run in a browser.

Everything else here is a proposal.

## Approaches

| Approach | For | Against |
| --- | --- | --- |
| **Cavern (picked)** | Most mood and depth, biggest-looking breaks | The cave reacts less between breaks |
| Salvage rig | Matches the Exchange machine | Busy; drones get lost against the metal |
| Living vein | The whole wall answers each hit | Flatter; bright veins compete with drones |

The cavern's weakness is dealt with in "What each hit does".

## The scene
- **Cave:** a faceted rock tunnel running away from the player, with hanging spikes, and boulders at the lake's edges. Built once. The same cave for every gem, recoloured by the gem's light.
- **Lake:** still water just below the gem, reflecting the cave, gem and drones.
- **Light:** the gem lights the cave in its own colour, brighter as it weakens. Two faint shafts of cold daylight keep the rock readable while the gem is dim or gone.
- **Small crystals** grow from the rock in the gem's colour and pulse with it.
- **Gem:** same shapes, facets and cracks, with highlights that now glow. Cracks go from dark to glowing as damage rises; the mockup's are too pale.

## What each hit does

| Event | Gem and air | Cave |
| --- | --- | --- |
| Drone shot | Glowing laser and a spark | None, so volleys stay calm |
| Tap | Sparks, a few shards | Light flickers on the walls, small ripple |
| Weak point or lightning | Amber burst, small shockwave | Walls flash amber, wide ripple, small crystals flare |
| Fracture | A chunk falls into the lake with a splash | Pebbles fall, light surges |
| Break | Shockwave, big pieces, smoke | Light bursts to the far end, stones fall, then it goes dark until the next gem lights it |

Shards still fly to the wallet. Broken pieces fall into the water and sink rather than piling up.

## What must not get worse
- **Weak point:** always the clearest thing on screen. It keeps its amber ring, countdown and dark outline on the flat canvas above the scene. Check it on Amber Heart, Brass Idol and Ember Crown, whose light is also warm.
- **Aim:** taps land exactly where they do now. The mockup's camera drift is left out, because it would shift the gem under the pointer.
- **Rare finds:** a hiding gem looks normal until its first crack. Only then may its light leak the wrong colour. The cave dims for the reveal.
- **Text:** a soft dark fade behind the wallet, name and health bar.
- **Reduced motion:** no shake, flash, shockwave, falling stones or light flicker. Ripples and light changes are slow.
- **Relics, traits, drone looks, returning from Exchange:** work as now.

## Speed
The mockup took about 3 ms a frame on an M3 Pro at roughly 880 x 1600. That says little about slower machines, so measure on the AMD laptop before polishing.

`quality.js` steps down when frames are slow: lower resolution first, then no reflection (the lake becomes dark, tinted water), then no glow pass. There are no shadows: in the dark cave they cost time and barely showed. The last step should cost about what the game does today.

The first draw happens behind the page load, as now, so the first break does not stall.

## How it fits the code
- New `src/cavern.js`: the cave, lake, small crystals and their light. It takes the gem's colour, damage and hits; it knows nothing about rules.
- `scene.js` keeps the gem, drones, hit testing and `play()`. It tells the cavern about events, and draws through `bloom.js` as the machine does.
- Sparks and smoke come from `particles.js`. Drone lasers move from the flat canvas into the scene so they glow. Numbers, the weak-point ring and reveal text stay flat.
- `crystal.js` gets an option for highlights brighter than white. The collection drawer and Exchange keep the current look.
- `scene.js` and `exchange.js` share one renderer, so each must leave its settings as the other expects.

## Not included
Rule or balance changes, new sounds, a different cave for each gem, and changes to Exchange, the drawer or the side panel.

## Checks
- `npm test` still passes, with new tests for any timing or quality rule that needs no browser.
- In the browser: all 10 gems, each event above, a rare find from leak to flight, all five relics, every drone look, switching to Exchange and back mid-break, reduced motion, a phone-sized layout, and no console errors.
- Frame time on the AMD laptop. Real phones, Safari and Firefox stay unchecked unless the owner can try them.
- Update `HANDOFF.md`, `README.md` and GDD section 11, including the owner's copy of the GDD.
