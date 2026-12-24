# Scavenger: game design document

- **Date:** 2026-12-22
- **Code:** `/Users/achhoeun/src/dev/scavenger` (start with `HANDOFF.md`)
- **Status:** version 0.1 is playable. Each section below is marked **Built**, **Planned** (in the original idea, details proposed) or **Proposed** (suggested, not decided).

## 1. Summary

A browser clicker about cracking giant gems. A huge gem fills the middle of the screen. The player taps it to deal damage, every hit throws off shards, and shards are refined into rarer currencies that buy ways to earn faster. Breaking a gem unlocks a tougher one. Each gem also drops its own essence, used to craft relics that change how the game plays.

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
| Hours | Push stages, hunt a missing find, collect what drones mined while away |
| Days | Craft relics, prestige (Proposed) |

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

Old stages are worth revisiting for their essence (section 8), until the relic that uses it is made.

**Gem traits.** Three gems always have a trait, on every lap. It lasts for the whole gem and is meant to make relic choice matter. The other seven have none.

| Gem | Trait | Rule | Suits |
| --- | --- | --- | --- |
| Glacier Core | Frozen | Taps and lightning deal 35%, drones deal double | Hive Core, Echo Engine |
| Brass Idol | Mirrored | Drones deal 25% | Storm Chisel, Glass Hammer |
| Ember Crown | Volatile | Triple break bonus if tapped and broken within 15 s | The strongest burst |

The Volatile timer starts at the first damage from any source. Traits do not affect combo, essence, fracture bonuses or pay while away. Simulated minutes on stage 17 (Frozen) and 18 (Mirrored): Hive Core with Echo Engine 16 and 32, Storm Chisel with Twin Fault 29 and 22, no relics 24 and 18.

**Known weakness:** once the player outgrows a Volatile gem, a tap or two always earns its bonus. It adds at most 36% to that gem's pay.

## 6. Currencies (Built)

| Currency | Source | Buys |
| --- | --- | --- |
| Shards | All damage | Tapping power |
| Crystals | 100 shards | Drones and weak-point damage |
| Prisms | 50 crystals | Boosts to everything |

Exchange only goes upward. Each currency buys a different kind of power so that converting is a choice. A new tier should be added only with its own purpose.

**The converter machine.** Exchange shows a reactor that plays each conversion: it charges, clamps and strikes, and the new crystal flies to the wallet. Bigger orders are more violent. The currency changes at the click, so the show never makes the player wait. Drones keep mining out of sight. A rare find they free pauses the game until the player returns to the gem.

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

## 8. Special drops and crafting (Built)

**Essence.** Each of the 10 gems drops its own. A break has a 10% chance, guaranteed on the 10th break of that gem without one. The first break of the newest stage always drops one. Drone breaks count, and stages 11 and up drop the same ten.

**Relics.** Each is crafted once and kept. There are 3 slots, and swapping is free. A relic changes a rule rather than adding a percentage. Each costs 8 of both essences, plus shards, crystals and prisms.

| Relic | Made from | Shards | Crystals | Prisms | Effect | Suits |
| --- | --- | --- | --- | --- | --- | --- |
| Twin Fault | Geode + Peridot | 1M | 20K | 400 | Two weak points at once, each dealing 40% less | Fast aiming |
| Storm Chisel | Sapphire + Garnet | 1M | 2,500 | 50 | Every 10th tap also sends lightning to the weak point | Fast tapping |
| Hive Core | Amber + Brass Idol | 100M | 5M | 40K | Drones build combo and gain its bonus; taps deal half | Watching |
| Glass Hammer | Rose + Glacier | 50M | 500K | 20K | Weak points deal triple; a normal tap ends the combo | Careful aiming |
| Echo Engine | Violet Engine + Ember Crown | 10B | 100M | 4M | Drones deal triple, but only fire during a combo | Watching, with Hive Core |

**Prices** are about 2-8 minutes of simulated income when the relic's gems are first reached, so crafting competes with upgrades. They are fixed, so they become cheap for a player who returns much later; the essence still takes time.

Lightning counts as a weak-point hit but does not move the weak point. Relics do not affect pay while away.

**Balance,** simulated as total damage compared with no relics: Glass Hammer gives about 3x to a player who only hits weak points, Storm Chisel 3-7x to one who never aims, and Hive Core with Echo Engine 5-11x to one who only watches. Echo Engine alone does little for an active player. Every bonus is a fixed multiple or limited by the combo maximum, so none compounds.

**Known weakness:** essence has no use once its relic is made.

**Collection.** Each gem can hide one rare find: a clearer, smaller stone with a lost object sealed inside. There are ten, kept in a drawer where missing ones show as gem-shaped hollows. They give no damage or income; they are there to be proud of and to hunt.

| Rule | Value |
| --- | --- |
| Hunting | Mine any stage of a gem whose find is missing |
| Average wait | About 4 minutes of mining for the first find ever, 13 for each later one |
| Guaranteed by | 10 minutes for the first, 30 for each later one |
| Health of a hiding gem | At least 18 seconds of the player's strength |

Luck depends on time spent mining, not on breaks, so an outgrown stage is no faster a hunt than one the player breaks steadily. A stage at the player's limit is slower, because luck is only tried when a new gem appears: 34 minutes on average in one simulation. The clock stops 60 seconds after the last tap. A hiding gem looks normal until its first crack, which leaks the wrong colour. When it breaks, the stone is revealed for 5 seconds before it flies to the drawer. After 1.5 seconds a tap skips the rest, but only after 0.75 seconds without tapping, so steady mining does not cut it short. A hiding find is kept if the player leaves or reloads.

| Gem | Object | Gem | Object |
| --- | --- | --- | --- |
| Verdigris Geode | Bell | Rose Relic | Ring |
| Amber Heart | Moth | Glacier Core | Pocket watch |
| Drowned Sapphire | Anchor | Brass Idol | Mask |
| Rust Garnet | Key | Violet Engine | Gear |
| Moss Peridot | Seedling | Ember Crown | Lantern |

Simulated: finding Moss Peridot's took 13.4 minutes on stage 5 and 12.7 on stage 15, for a player with an hour behind them. Hiding gems take that player about 30 seconds without relics, 9-10 if they arrive with a full combo, and 23-41 when watching with Hive Core and Echo Engine. Someone with no relics who taps once a second needs 1-2 minutes, and one tap every 5 seconds can take over 10. A hiding Ember Crown can outlast its 15-second Volatile timer, so its bonus is often missed.

## 9. Later layers (Proposed)

1. **Prestige.** Reset stages, currencies and upgrades for a permanent currency and skill tree. Relics are kept. Pacing slows sharply around stages 17-20, which is where it should unlock.
2. **Boss artifacts.** A timed gem every 10 stages.

**Out of scope for now:** multiplayer, leaderboards, daily quests, accounts, cloud saves and purchases.

## 10. Pacing

From `npm run simulate`, which taps 4 times a second, hits the weak point on 30% of taps and shops every 3 seconds:

| Stage | Cleared at | Time on that stage |
| --- | --- | --- |
| 1 | 0.2 min | 11 s |
| 5 | 1.2 min | 24 s |
| 10 | 3.7 min | 27 s |
| 15 | 11 min | 3.5 min |
| 17 | 41 min | 24 min |
| 20 | 138 min | 55 min |

Stage 17 is slow because it is Frozen and this player wears no relics.

Real players will be slower. **No one has playtested this pacing yet.**

**Balance rule:** income grows with damage, so upgrade costs must outgrow the power they buy. For each compounding damage upgrade, take ln(power gain) / ln(cost gain). The sum along one damage path must stay below 1. Taps are at about 0.49 (Chisel 0.26, Resonance 0.23). Early versions broke this rule and reached infinite damage within 3 minutes.

## 11. Look, sound and controls (Built)

- **Look:** a dark cavern over a still lake, lit by a 3D crystal whose shape and colour set the mood of each stage. The cave brightens as the gem weakens and goes dark when it breaks. Each of the 10 gems has its own model. Amber is reserved for weak points, combos and the main action; drone lasers are cool blue so they never compete with it.
- **Feedback:** cracks spread from where the player hits, dark at first and glowing as the gem nears breaking; a chunk breaks off at each fracture; shards fly to the wallet; shake and flash are saved for weak points, fractures and breaks. Each hit also flickers on the cave walls and ripples the lake, more for bigger hits; broken pieces sink.
- **Sound:** generated in the browser. Weak-point hits climb a musical scale with the combo.
- **Layout:** the main area follows the tab. Exchange shows the converter machine; Workshop, Relics and Stages show the gem. The tabs sit beside it, or below it on phones.
- **Controls:** mouse, touch, or Space/Enter. Keyboard taps cannot hit weak points.
- **Accessibility:** the system's reduced-motion setting turns off shake and flash and thins out particles.

## 12. Open questions

1. **What should a player feel after ten minutes?** Satisfying smashing favours more work on hits and breaks; clever builds favours crafting and prestige. This decides the order of everything after crafting.
2. Is chasing the weak point still fun after five minutes, or tiring?
3. Should keyboard players get a way to hit weak points?
4. Should the game have an ending, or go on forever?
5. Is this a personal project or a public release? A release would need save backup and testing on real phones.
