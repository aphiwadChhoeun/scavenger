# Drone visuals

- **Status:** built 2026-12-23, approved by the owner from working mockups
- **Parent:** GDD sections 7 and 11

**Why:** drones are about 85 pixels wide in play. At that size the six looks read as the same two-fan cross, the gem beside them barely lights them, and they all move alike. An upgrade should be obvious at a glance.

**Done when**
- Each look has its own outline, easy to tell apart in a mixed fleet at game size.
- Hulls take the gem's colour on the side facing it, brighter as it cracks.
- Drones bank, drift, steady themselves before firing, recoil, and visibly gather energy.
- A frame with 12 drones costs at most 1.5 ms more than before on integrated AMD graphics. Before, at 1024 x 768: 4.8 ms with none, 7.2 to 7.9 ms with twelve.
- Rules, numbers, saves, firing rate, the ring of 12 and the level for each look are unchanged.

## Looks

| Look | Outline |
| --- | --- |
| Salvage | Lopsided scrap: one good fan, one borrowed, a copper tank across the tail. Hull colour varies by drone |
| Plated | Armoured beetle: split shell with light between, jaws, short heavy barrel |
| Twin-barrel | Long gunship: two guns whose coils light as they charge |
| Winged | Manta: fans sunk in swept wings, glowing front edge |
| Crystal-core | Two hull halves around a floating crystal, loose shards alongside |
| Relic | Ivory and gold feathers behind a lance, two turning rings |

## Light, motion and lasers
- **Hull:** panel lines, worn edges, and lamps in laser blue. Panel lines fade out when too small to draw cleanly.
- **New look:** the parts fly together. The existing ring and sparks stay.
- **Laser:** energy gathers at the muzzle, then a white-blue core in a soft sheath. Two-gun drones alternate.

## What must not get worse
- The weak point stays the clearest thing on screen. Lasers and lamps stay cool blue; amber is for weak points.
- Volleys stay calm: no new effect on the cave.
- **Reduced motion:** less sway and recoil, no flying parts, no flame flicker. Drones still shrink away rather than fly.
- The first use of any look does not stall.

## Approaches

| Approach | For | Against |
| --- | --- | --- |
| **Built in code (picked)** | Fits the faceted style; no files or loader | Shapes are written by hand |
| Downloaded models | Finer detail | A loader, licences, and a clash of styles |
| New materials only | Quick | Looks would still share one outline |

## Not included
New sounds, rule changes, workshop icons.
