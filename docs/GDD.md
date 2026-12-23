# Scavenger: game design document

- **Date:** 2026-12-22
- **Code:** `/Users/achhoeun/src/dev/scavenger` (start with `HANDOFF.md`)
- **Status:** version 0.1 is playable. Each section below is marked **Built**, **Planned** (in the original idea, details proposed) or **Proposed** (suggested, not decided).

## 1. Summary

A browser clicker about cracking giant gems. A huge gem fills the middle of the screen. The player taps it to deal damage, every hit throws off shards, and shards are refined into rarer currencies that buy ways to earn faster. Breaking a gem unlocks a tougher one. Some gems will also drop special materials for crafting.

- **Platform:** desktop and phone browsers, single player, saved on the device
- **Session (proposed):** 5-15 minutes active, with progress continuing while away

## 2. Design pillars (Proposed)

Use these to accept or reject features. They are working assumptions until the player feeling in section 12 is decided.

1. **Every hit feels good.** Cracks, shards, sound and numbers respond to each tap.
2. **Every layer adds a decision or a surprise.** A feature that only makes the same number rise faster is cut.
3. **Aim beats speed.** Accurate tapping should pay more than frantic tapping.
4. **Time away counts, but playing counts more.**

## 3. Core loop

    tap gem -> shards -> exchange for crystals and prisms -> buy upgrades
       ^                                                         |
       +------ next stage unlocked <- gem breaks <- more damage --+

| Timescale | What the player does |
| --- | --- |
| Seconds | Chase the weak point, keep the combo alive |
| Minutes | Reach the next fracture, buy upgrades, break the gem |
| Hours | Push stages, collect what drones mined while away |
| Days | Craft relics (Planned), prestige (Proposed) |

## 4. Mining (Built)

**Tapping.** Any tap on the gem deals tap damage. There is no miss penalty.

**Weak point.** One glowing crack is on the gem at a time. It moves when hit, or after 3.2 seconds. A hit deals 4x damage and adds 1 combo.

**Combo.** Each stack adds 2% tap damage, up to 25 stacks at first. It resets if no weak point is hit for 2.5 seconds. Ordinary taps neither build nor break it. Drones do not benefit.

**Fractures.** At 75%, 50% and 25% health the gem bursts, paying bonus shards worth 5% of its maximum health.

**Break.** At zero health the gem shatters and pays a further 25%. A new copy arrives after 1.1 seconds.

**Shards** paid = damage dealt x stage multiplier x Rich veins bonus.

## 5. Stages (Built)

| Rule | Value |
| --- | --- |
| Health | 300 x 4^(stage - 1) |
| Shards per damage | 1.2^(stage - 1) |

The first break of the newest stage unlocks the next one. The player chooses when to move and can visit any unlocked stage. Changing stage restores the gem to full health.

There are 10 gems, which repeat after stage 10 with a "+1" in the name: Verdigris Geode, Amber Heart, Drowned Sapphire, Rust Garnet, Moss Peridot, Rose Relic, Glacier Core, Brass Idol, Violet Engine, Ember Crown.

**Known weakness:** old stages have no reward of their own, so there is little reason to return. Special drops (section 8) are meant to fix this.

## 6. Currencies (Built)

| Currency | Source | Buys |
| --- | --- | --- |
| Shards | All damage | Tapping power |
| Crystals | 100 shards | Drones and weak-point damage |
| Prisms | 50 crystals | Boosts to everything |

Exchange only goes upward. Each currency buys a different kind of power so that converting is a choice. A new tier should be added only with its own purpose.

**Proposed:** automatic conversion as a later unlock, once doing it by hand becomes a chore.

## 7. Upgrades (Built)

The cost of the next level is base x growth^level.

| Upgrade | Currency | Base | Growth | Max level | Effect per level |
| --- | --- | --- | --- | --- | --- |
| Chisel | Shards | 15 | 1.3 | none | +1 tap damage, doubled every 10 levels |
| Rhythm | Shards | 150 | 1.6 | 25 | +5 maximum combo, +0.05 s combo time |
| Drone | Crystals | 3 | 1.33 | none | +3 damage per volley, doubled every 10 levels |
| Fault lens | Crystals | 6 | 1.55 | 30 | +1x weak-point damage |
| Overclock | Crystals | 20 | 1.8 | 15 | Drones fire 15% faster (compounds) |
| Resonance | Prisms | 3 | 6 | none | All damage x1.5 (compounds) |
| Rich veins | Prisms | 3 | 5 | none | +25% shards |
| Night shift | Prisms | 2 | 2 | 10 | +2 hours of pay while away |

**Drones** start at one volley per second. While the player is away they earn shards at 50% of their normal rate, for up to 2 hours at first, but do not damage the gem. Absences under 1 minute do not use this rule.

**Drone looks:** each of the first 12 levels adds a drone to the ring. Each level after that gives one drone the next look, so every purchase shows. This is visual only. After level 72 the look stays at Relic.

| Levels | Look | What changes |
| --- | --- | --- |
| 1-12 | Salvage | Mismatched painted panels |
| 13-24 | Plated | Clean armour and fan guards |
| 25-36 | Twin-barrel | Second barrel and engine |
| 37-48 | Winged | Swept wings, dark hull |
| 49-60 | Crystal-core | Glowing blue crystal on its back |
| 61-72 | Relic | Ivory hull, pale gold trim, halo ring |

## 8. Special drops and crafting (Planned, next)

Special drops and crafting are part of the original idea. The details here are proposals.

- **Essence:** each of the 10 gems drops its own essence, so each stage stays worth visiting.
- **Drop chance:** 10% per break, guaranteed by the 10th break without one. The first break of a new stage always drops one.
- **Relics:** crafted from several essences plus prisms. A relic changes a rule rather than adding a percentage.
- **Slots:** 3 at first. Relics can be swapped freely, so experimenting costs nothing.

| Example relic | Made from | Effect |
| --- | --- | --- |
| Storm Chisel | Sapphire + Garnet | Every 10th tap chains lightning to the weak point |
| Twin Fault | Geode + Peridot | Two weak points at once, each dealing less |
| Hive Core | Brass Idol + Amber | Drones build combo, but taps deal half damage |
| Glass Hammer | Glacier + Rose | Weak points deal triple, but a normal tap ends the combo |

**Done when** a player can choose between at least two setups that feel different, and has a reason to revisit an old stage.

## 9. Later layers (Proposed)

1. **Gem traits.** *Frozen* resists taps but not drones; *Volatile* pays more if broken quickly. Makes relic choice matter.
2. **Prestige.** Reset stages, currencies and upgrades for a permanent currency and skill tree. Relics are kept. Pacing slows sharply around stages 17-20, which is where it should unlock.
3. **Collection book.** Rare gem variants and set bonuses.
4. **Boss artifacts.** A timed gem every 10 stages.

**Out of scope for now:** multiplayer, leaderboards, daily quests, accounts, cloud saves and purchases.

## 10. Pacing

From `npm run simulate`, which taps 4 times a second, hits the weak point on 30% of taps and shops every 3 seconds:

| Stage | Cleared at | Time on that stage |
| --- | --- | --- |
| 1 | 0.2 min | 11 s |
| 5 | 1.2 min | 24 s |
| 10 | 3.2 min | 27 s |
| 15 | 11 min | 3.5 min |
| 17 | 26 min | 9 min |
| 20 | 122 min | 55 min |

Real players will be slower. **No one has playtested this pacing yet.**

**Balance rule:** income grows with damage, so upgrade costs must outgrow the power they buy. For each compounding damage upgrade, take ln(power gain) / ln(cost gain). The sum along one damage path must stay below 1. Taps are at about 0.49 (Chisel 0.26, Resonance 0.23). Early versions broke this rule and reached infinite damage within 3 minutes.

## 11. Look, sound and controls (Built)

- **Look:** a dark salvage-yard background, with a 3D crystal whose shape and colour set the mood of each stage. Each of the 10 gems has its own model. Amber is reserved for weak points, combos and the main action; drone lasers are cool blue so they never compete with it.
- **Feedback:** cracks spread from where the player hits, dark at first and glowing as the gem nears breaking; a chunk breaks off at each fracture; shards fly to the wallet; shake and flash are saved for weak points, fractures and breaks.
- **Sound:** generated in the browser. Weak-point hits climb a musical scale with the combo.
- **Layout:** the gem is always visible. Workshop, Exchange and Stages are tabs beside it, or below it on phones.
- **Controls:** mouse, touch, or Space/Enter. Keyboard taps cannot hit weak points.
- **Accessibility:** the system's reduced-motion setting turns off shake and flash and thins out particles.

## 12. Open questions

1. **What should a player feel after ten minutes?** Satisfying smashing favours more work on hits and breaks; clever builds favours crafting, traits and prestige. This decides the order of everything after crafting.
2. Is chasing the weak point still fun after five minutes, or tiring?
3. Should keyboard players get a way to hit weak points?
4. Should the game have an ending, or go on forever?
5. Is this a personal project or a public release? A release would need save backup and testing on real phones.
