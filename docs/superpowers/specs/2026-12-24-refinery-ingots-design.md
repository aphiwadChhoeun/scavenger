# Refinery and ingots

- **Date:** 2026-12-24
- **Status:** approved 2026-12-24 and built
- **Size:** a small change

**Why:** the player breaks a crystal into shards, then presses the shards back into a crystal. The names go in a circle, and "Exchange" sounds like a trade when the step only goes one way.

**Goal:** the step reads as progress. Raw shards go in, a refined ingot comes out.

```
gem  --mine-->  shards  --refine-->  ingots  -->  big upgrades, relics, coatings
```

## Approaches

| Approach | Trade-off |
| --- | --- |
| **Refinery, ingots (chosen by the owner)** | Clearly raw to refined. "Ingot" suggests metal, so the bar must look like gem |
| Reactor, sparks | Fits the machine best, but light feels less solid as a price |
| Refinery, pure crystals | Least work, but still crystal to crystal |

## What the player sees

| Now | New |
| --- | --- |
| Exchange tab | Refinery tab |
| Wallet: Shards, Crystals | Wallet: Shards, Ingots |
| Verdigris Geode crystals | Verdigris Geode ingots |
| 100 shards make 1 | 100 shards refine into 1 ingot |
| Make crystals on the Exchange tab | Refine shards on the Refinery tab |
| Converter machine (screen reader label) | Refinery |

```
| Verdigris   12.4K shards   31 ingots | Workshop | Refinery | Relics | Gems
```

**The ingot:** a cast bar with sloping sides and bevelled edges, made of the same clear, glowing material as the gem, in its colour. It comes out hot, cools while it hangs in front of the machine, then flies to the wallet. Every gem has the same bar shape, so only colour tells them apart. Big orders throw out small bars instead of small crystals.

## Rules

- No change to the 100 to 1 rate, prices, balance, sounds, or how the machine moves.
- Shards keep their name.
- "Crystal" may still describe how a gem looks, such as the small crystals mastery grows on it. It is no longer a material.
- Saves keep working: crystals in an old save become the same number of ingots. The save version stays at 2, because a new version would throw old saves away.

## In the code

- `crystal` becomes `ingot` wherever it means the material: state, currency, `INGOT_COST`, `INGOT_LEVEL`, `nextIngotPrice()`. `convert()` becomes `refine()`.
- `exchange.js` becomes `refinery.js`. `conversion.js` becomes `refining.js`.
- `crystal.js`, the gem's shader, keeps its name.
- The GDD, README and HANDOFF are updated. Older specs and plans stay as records.

## Checks

- Tests: an old save's crystals load as ingots, a new save round-trips, and the ingot is a valid solid within `MAX_FACES`. Existing tests pass under the new names, with unchanged balance numbers.
- In the browser, away from the owner's save: 1, 10 and Max on several gems, the wallet, Workshop, Relics and Gems text, a phone-sized layout, reduced motion, and no console errors.
- A search finds no player-facing "Exchange", and no "crystal" meaning the material.

## Left to the builder

The bar's exact proportions and how bright it starts.
