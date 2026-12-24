# Scavenger: game design document

- **Date:** 2026-12-22
- **Code:** `/Users/achhoeun/src/dev/scavenger` (start with `HANDOFF.md`)
- **Updated:** 2026-12-23, for gem levels and materials
- **Status:** version 0.1 is playable. Each section below is marked **Built**, **Planned** (in the original idea, details proposed) or **Proposed** (suggested, not decided).

## 1. Summary

A browser clicker about cracking giant gems. A huge gem fills the middle of the screen. The player taps it to deal damage, every hit throws off shards, and each gem's shards buy a different kind of power. Breaking a gem brings its next, tougher level, and level 3 opens the next gem. Shards are refined into that gem's crystals, which pay for the biggest upgrades and for relics that change how the game plays.

- **Platform:** desktop and phone browsers, single player, saved on the device
- **Session (proposed):** 5-15 minutes active, with progress continuing while away

## 2. Design pillars (Proposed)

Use these to accept or reject features. They are working assumptions until the player feeling in section 12 is decided.

1. **Every hit feels good.** Cracks, shards, sound and numbers respond to each tap.
2. **Every layer adds a decision or a surprise.** A feature that only makes the same number rise faster is cut.
3. **Aim beats speed.** Accurate tapping should pay more than frantic tapping.
4. **Time away counts, but playing counts more.**

## 3. Core loop

    choose a gem -> tap it -> its shards -> its own upgrade -> more damage
       ^                         |                                |
       |                         +-> its crystals -> every 10th   |
       |                                 level, and relics        |
       +---- next level, or a new gem <- gem breaks <-------------+

| Timescale | What the player does |
| --- | --- |
| Seconds | Chase the weak point, keep the combo alive |
| Minutes | Reach the next fracture, break the gem, choose which gem's material is needed next |
| Hours | Open new gems, raise old ones, hunt a missing find, collect what drones mined while away |
| Days | Craft relics, prestige (Proposed) |

## 4. Mining (Built)

**Tapping.** Any tap on the gem deals tap damage. There is no miss penalty.

**Weak point.** One glowing crack is on the gem at a time. It moves when hit, or after 3.2 seconds. A hit deals 4x damage and adds 1 combo.

**Combo.** Each stack adds 2% tap damage, up to 25 stacks at first. It resets if no weak point is hit for 2.5 seconds. Ordinary taps neither build nor break it. Drones do not benefit.

**Fractures.** At 75%, 50% and 25% health the gem bursts, paying bonus shards worth 5% of its maximum health.

**Break.** At zero health the gem shatters and pays a further 25%. A new copy arrives after 1.1 seconds.

**Shards** paid = damage dealt x level multiplier x Rich veins bonus. They are always the shards of the gem that was hit. Shatter raises the fracture and break bonuses.

## 5. Gems and levels (Built)

There are ten gems, each with its own levels from 1 upward without limit.

| Rule | Value |
| --- | --- |
| Health | 300 x 7^(gem - 1) x 3^(level - 1) |
| Shards per damage | 1.25^(level - 1) |
| Next level | Arrives when the newest level of a gem is broken for the first time |
| Next gem | Opens when level 3 of the newest gem is broken |

The player chooses when to change gem and can step down to any level already reached. Below its top level, a gem comes back at the same level. Changing gem or level restores full health. Opening a gem does not move the player to it.

The gems, in order: Verdigris Geode, Amber Heart, Drowned Sapphire, Rust Garnet, Moss Peridot, Rose Relic, Glacier Core, Brass Idol, Violet Engine, Ember Crown.

Old gems stay worth visiting because each is the only source of its material, and its next level is always a fair fight.

**Gem traits.** Three gems have a trait, at every level. It lasts for the whole gem and is meant to make relic choice matter. The other seven have none.

| Gem | Trait | Rule | Suits |
| --- | --- | --- | --- |
| Glacier Core | Frozen | Taps and lightning deal 35%, drones deal double | Hive Core, Echo Engine |
| Brass Idol | Mirrored | Drones deal 25% | Storm Chisel, Glass Hammer |
| Ember Crown | Volatile | Triple break bonus if tapped and broken within 15 s | The strongest burst |

The Volatile timer starts at the first damage from any source. Traits do not affect combo, fracture bonuses, or pay from drones that are away.

**Known weakness:** at a Volatile gem's outgrown levels, a tap or two always earns its bonus. It adds at most 36% to that gem's pay before Shatter, and more as Shatter rises: about 66% at level 9.

## 6. Materials (Built)

Each gem has its own shards and its own crystals. 100 shards make 1 crystal of the same gem. Crystals never turn back, and materials are never traded between gems.

| Material | Source | Buys |
| --- | --- | --- |
| A gem's shards | Damage to that gem | That gem's upgrade (section 7) |
| A gem's crystals | 100 of its shards | Every 10th level of its upgrade, and relics (section 8) |

**The converter machine.** Exchange shows a reactor that plays each conversion, in the colour of the gem being converted: it charges, clamps and strikes, and the new crystal flies to the wallet. Bigger orders are more violent. The crystals are added at the click, so the show never makes the player wait. Drones keep mining out of sight. A rare find they free pauses the game until the player returns to the gem.

**Proposed:** automatic conversion as a later unlock, once doing it by hand becomes a chore.

## 7. Upgrades and drones (Built)

The cost of the next level is base x 7^(gem - 1) x growth^level, in that gem's shards. No upgrade has a maximum level.

| Gem | Upgrade | Base | Growth | Effect per level |
| --- | --- | --- | --- | --- |
| Verdigris Geode | Chisel | 20 | 1.32 | +1 tap damage |
| Amber Heart | Drone | 45 | 1.42 | +80 damage per volley |
| Drowned Sapphire | Fault lens | 130 | 1.56 | +1x weak-point damage |
| Rust Garnet | Rhythm | 130 | 1.49 | +5 maximum combo. +0.05 s combo time, up to level 25 |
| Moss Peridot | Resonance | 80 | 6 | All damage x1.25 (compounds) |
| Rose Relic | Rich veins | 340 | 4.1 | +25% shards from everything |
| Glacier Core | Overclock | 240 | 1.85 | Drones fire 15% faster (compounds) |
| Brass Idol | Night shift | 80 | 2 | +2 hours of pay while the game is closed |
| Violet Engine | Long haul | 40 | 1.6 | Closes a tenth of the gap between away pay and full pay |
| Ember Crown | Shatter | 30 | 1.8 | +20% shards from fractures and breaks |

**Crystal levels.** Every 10th level costs crystals, at twice the ordinary price, and is a bigger jump. It doubles Chisel and Drone damage. For the other upgrades it counts as three levels.

**Drones** start at one volley per second. They are either with the player or sent, all together, to one other open gem. Moving them is free.

- **With the player** they attack the gem the player is on.
- **Sent away** they earn that gem's shards at 70% of their normal rate, more with Long haul, at the pay of its best broken level. They do not damage it or raise its level. If the player goes there, they fight.
- **While the game is closed** the same rate applies, for up to 2 hours at first. It pays for the gem they were sent to, or the player's gem if they were not sent away. Absences under 1 minute do not use this rule.
- Traits, combo and relics do not affect either kind of away pay.

**Drone looks:** each of the first 12 levels adds a drone to the ring. Each level after that gives one drone the next look, so every purchase shows. This is visual only. After level 72 the look stays at Relic.

| Levels | Look | What changes |
| --- | --- | --- |
| 1-12 | Salvage | Lopsided scrap: one good fan, one borrowed, a copper tank |
| 13-24 | Plated | Armoured beetle with jaws and a split, glowing shell |
| 25-36 | Twin-barrel | Long gunship; two guns that take turns |
| 37-48 | Winged | Dark manta with fans sunk in its wings |
| 49-60 | Crystal-core | Split hull around a floating crystal, with loose shards |
| 61-72 | Relic | Ivory feathers edged in pale gold, two turning rings |

## 8. Relics and rare finds (Built)

**Relics.** Each is crafted once and kept. There are 3 slots, and swapping is free. A relic changes a rule rather than adding a percentage. Each costs the same number of crystals from both of its gems.

| Relic | Made from | Crystals of each | Effect | Suits |
| --- | --- | --- | --- | --- |
| Twin Fault | Geode + Peridot | 240K | Two weak points at once, each dealing 40% less | Fast aiming |
| Storm Chisel | Sapphire + Garnet | 45K | Every 10th tap also sends lightning to the weak point | Fast tapping |
| Hive Core | Amber + Brass Idol | 220M | Drones build combo and gain its bonus; taps deal half | Watching |
| Glass Hammer | Rose + Glacier | 55M | Weak points deal triple; a normal tap ends the combo | Careful aiming |
| Echo Engine | Violet Engine + Ember Crown | 30B | Drones deal triple, but only fire during a combo | Watching, with Hive Core |

**Prices** are about 2-8 minutes of simulated income when the relic's later gem first reaches level 3, so crafting competes with upgrades. They are fixed, so they become cheap for a player who returns much later.

Lightning counts as a weak-point hit but does not move the weak point. Relics do not affect away pay, and Hive Core and Echo Engine do nothing while the drones are at another gem.

**Balance,** simulated as total damage compared with no relics, before gem levels were added and not measured again since: Glass Hammer gives about 3x to a player who only hits weak points, Storm Chisel 3-7x to one who never aims, and Hive Core with Echo Engine 5-11x to one who only watches. Echo Engine alone does little for an active player. Every bonus is a fixed multiple or limited by the combo maximum, so none compounds.

**Collection.** Each gem can hide one rare find: a clearer, smaller stone with a lost object sealed inside. There are ten, kept in a drawer where the missing ones of open gems show as gem-shaped hollows. They give no damage or income; they are there to be proud of and to hunt.

| Rule | Value |
| --- | --- |
| Hunting | Mine any level of a gem whose find is missing |
| Average wait | About 4 minutes of mining for the first find ever, 13 for each later one |
| Guaranteed by | 10 minutes for the first, 30 for each later one |
| Health of a hiding gem | At least 18 seconds of the player's strength |

Luck depends on time spent mining, not on breaks, so an outgrown level is no faster a hunt than one the player breaks steadily. A level at the player's limit is slower, because luck is only tried when a new gem appears. The clock stops 60 seconds after the last tap. A hiding gem looks normal until its first crack, which leaks the wrong colour. When it breaks, the stone is revealed for 5 seconds before it flies to the drawer. After 1.5 seconds a tap skips the rest, but only after 0.75 seconds without tapping, so steady mining does not cut it short. A hiding find is kept if the player leaves or reloads.

| Gem | Object | Gem | Object |
| --- | --- | --- | --- |
| Verdigris Geode | Bell | Rose Relic | Ring |
| Amber Heart | Moth | Glacier Core | Pocket watch |
| Drowned Sapphire | Anchor | Brass Idol | Mask |
| Rust Garnet | Key | Violet Engine | Gear |
| Moss Peridot | Seedling | Ember Crown | Lantern |

A gem hiding a find is sized to take a typical player at least 18 seconds; slow tappers need longer. A hiding Ember Crown can outlast its 15-second Volatile timer, so its bonus is often missed.

## 9. Later layers

1. **Special rules and milestones (Planned).** Part 2 of gem levels. Each of the seven gems without a trait gets one, and every 5th level the gem visibly changes and its rule gets stronger. Design it after playing part 1.
2. **Prestige (Proposed).** Reset gems, materials and upgrades for a permanent currency and skill tree. Relics are kept.
3. **Boss artifacts (Proposed).** A timed gem at certain levels.

**Out of scope for now:** multiplayer, leaderboards, daily quests, accounts, cloud saves and purchases.

## 10. Pacing

From `npm run simulate`, which taps 4 times a second, hits the weak point on 30% of taps, wears no relics, and chooses gems and upgrades by what they are worth. After 2 hours:

| Gem | Opened at | Share of time | Level reached |
| --- | --- | --- | --- |
| Verdigris Geode | start | 25% | 19 |
| Amber Heart | 0.5 min | 3% | 16 |
| Drowned Sapphire | 1.1 min | 9% | 14 |
| Rust Garnet | 2.4 min | 8% | 12 |
| Moss Peridot | 6.1 min | 22% | 12 |
| Rose Relic | 11 min | 7% | 9 |
| Glacier Core | 19 min | 9% | 7 |
| Brass Idol | 37 min | 11% | 6 |
| Violet Engine | 55 min | 2% | 4 |
| Ember Crown | 101 min | 3% | 2 |

Always sending the drones away ends with about 0.8 to 1 times the damage of always keeping them, across five kinds of simulated player. Given the choice, the simulated player always keeps them.

Real players will be slower. **No one has playtested this pacing yet.**

**Balance rule:** income grows with damage, so upgrade costs must outgrow the power they buy. For each compounding damage upgrade, take ln(power gain) / ln(cost gain), and add them up along one damage path. Tougher levels also pay more, so multiply the sum by about 1.2. It must stay below 1. Taps are at about 0.48 (Chisel, Resonance) and drones at about 0.74 (Drone, Overclock, Resonance). Early versions broke this rule and reached infinite damage within 3 minutes.

## 11. Look, sound and controls (Built)

- **Look:** a dark cavern over a still lake, lit by a 3D crystal whose shape and colour set the mood. The cave brightens as the gem weakens and goes dark when it breaks. Each of the 10 gems has its own model. Amber is reserved for weak points, combos and the main action; drone lasers are cool blue so they never compete with it.
- **Feedback:** cracks spread from where the player hits, dark at first and glowing as the gem nears breaking; a chunk breaks off at each fracture; shards fly to the wallet; shake and flash are saved for weak points, fractures and breaks. Each hit also flickers on the cave walls and ripples the lake, more for bigger hits; broken pieces sink.
- **Sound:** generated in the browser. Weak-point hits climb a musical scale with the combo.
- **Layout:** the main area follows the tab. Exchange shows the converter machine; Workshop, Relics and Gems show the gem. Every section, and the collection, shows only what is open: anything tied to a gem stays hidden until that gem opens, and a relic until both of its gems do. The tabs sit beside it, or below it on phones.
- **Controls:** mouse, touch, or Space/Enter. Keyboard taps cannot hit weak points.
- **Accessibility:** the system's reduced-motion setting turns off shake and flash and thins out particles.

## 12. Open questions

1. **What should a player feel after ten minutes?** Satisfying smashing favours more work on hits and breaks; clever builds favours crafting and prestige. This decides the order of everything after crafting.
2. Is chasing the weak point still fun after five minutes, or tiring?
3. Should keyboard players get a way to hit weak points?
4. Should the game have an ending, or go on forever?
5. Is this a personal project or a public release? A release would need save backup and testing on real phones.
