# Relic costs: mined currencies plus essence

**Project:** scavenger. **Approved** by the owner on 2026-12-23.

**Want:** relics cost a combination of the mined currencies (shards, crystals, prisms) and essences. The owner did not say why; the working assumption is that crafting should be a real spending choice.

**Found:** the old prism prices were almost free. When Glass Hammer comes within reach, its 15 prisms were worth 75,000 shards against a simulated income of 58 million a minute.

## Prices
Essence stays at 8 of each of the same two gems.

| Relic | Shards | Crystals | Prisms |
| --- | --- | --- | --- |
| Storm Chisel | 1M | 2,500 | 50 |
| Twin Fault | 1M | 20K | 400 |
| Glass Hammer | 50M | 500K | 20K |
| Hive Core | 100M | 5M | 40K |
| Echo Engine | 10B | 100M | 4M |

Each is about 2-8 minutes of simulated income when the relic's gems are first reached.

## Approaches
- *Fixed prices sized to each relic's stage (chosen):* easy to plan for, but cheap again for a player who returns much later.
- *Prices that rise with the furthest stage:* always matter, but the target moves and progress is punished.
- *Old prisms plus small amounts:* gentle, but the new costs would be decoration.

## Must not
Take away owned relics, reject existing saves, or change essence drops and relic effects.

## Builder's calls
`RELICS` holds a `price` keyed by currency. The card lists essences first, then currencies, each with held / needed and a tick.
