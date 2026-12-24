# Gem levels and materials

- **Date:** 2026-12-23
- **Status:** approved by the owner on 2026-12-23. **Part 1 built** on 2026-12-23; part 2 not designed yet
- **Final numbers:** the ones under Balance are starting points. What was built is in `src/config.js` and GDD sections 5-10. The main change is that drones away from the player earn 70%, not 50%
- **Code:** `/Users/achhoeun/src/dev/scavenger`. Read `HANDOFF.md` and `docs/GDD.md` first.
- **Replaces:** GDD sections 5 (stages) and 6 (currencies), the essence part of section 8, and the prices in [2026-12-23-relic-mixed-costs-design.md](2026-12-23-relic-mixed-costs-design.md)

Items marked **(call)** are the designer's proposals. Everything else in "Decided by the owner" was chosen by the owner.

## Why

The owner's words: "every gem feels the same, no reason to move up. and the outgrown stage feel too weak."

The code agrees. Each stage has 4x the health of the last but pays only 1.2x the shards per point of damage, in the same shards. Verdigris Geode does come back as stage 11, about a million times tougher, with nothing in between.

## Done when

1. A player can say what they get from each gem they have opened, and why they are mining this one now.
2. A player with several gems open still returns to the first ones, and finds them a fair fight.
3. Opening a gem gives a new power, not only a bigger number.

## Goals, non-goals and anti-goals

- **Goals:** each gem has its own material and levels; old gems stay useful; drones spare the player from constant switching.
- **Not in this part:** new special rules, milestones and gem looks (part 2), prestige, bosses, new relics, splitting the drones.
- **It has failed if** one gem takes most of the playing time, some gems are never worth returning to, switching gems feels like a chore, the economy runs away, or an old save is overwritten without a backup.

## Decided by the owner

- Every gem has its own levels. Breaking a gem brings a higher level.
- Each gem has its own shards and its own crystals. Each gem's material upgrades something different.
- Drones can be sent to another gem while the player taps.
- Every 5th level is a milestone where the gem changes and its special rule gets stronger.
- Build order: part 1 is levels, materials and drones. Part 2 is special rules and milestones.

## Approaches considered

| Choice | Picked | Not picked |
| --- | --- | --- |
| Structure | Levels for each gem: a reason to go up and to come back, at the cost of a full rebalance | Old gems scale to the player: getting stronger stops feeling strong. One ladder plus materials: outgrown stages stay weak |
| Currency | Shards and crystals for each gem | Materials on top of three currencies: too much to track. No converting: leaves the converter machine without a job |
| Drones | Sent together to one other gem | Always with the player: too much switching. Split across gems: more to manage, weakens drone relics |
| New levels | Milestones every 5th level | Numbers only: levels feel alike. Random twists: gems lose their identity |

# Part 1: levels, materials and drones

## Gems and levels

- The stage ladder goes away. There are ten gems, each with levels from 1 upward without limit.
- For each gem the game remembers the **current level** and the **best level**, the highest one broken.
- Breaking a level for the first time brings in the next level. **(call)**
- The player can step down to any broken level. A gem below its top level comes back at the same level until the player steps up. **(call)**
- Breaking **level 3** of the newest gem opens the next one, in the existing order. **(call)**
- Opening a gem does not move the player to it. A message names it and its power, and its entry lights up. **(call)**
- Changing gem or level restores full health, as changing stage does now.
- Fractures, breaks, combo, weak points and the three existing traits work as they do today, at every level.

## Materials

- Damage to a gem pays that gem's shards. Nothing else pays them.
- 100 shards of a gem make 1 crystal of the same gem. It never goes back, and materials are never traded between gems.
- Common shards, common crystals, prisms and essence are all removed.

| Gem | Upgrade | Effect per level |
| --- | --- | --- |
| Verdigris Geode | Chisel | +1 tap damage |
| Amber Heart | Drone | More drone damage |
| Drowned Sapphire | Fault lens | +1x weak-point damage |
| Rust Garnet | Rhythm | +5 maximum combo. Combos also last longer, up to level 25 |
| Moss Peridot | Resonance | All damage x1.25 |
| Rose Relic | Rich veins | +25% shards from everything |
| Glacier Core | Overclock | Drones fire 15% faster |
| Brass Idol | Night shift | +2 hours of pay while the game is closed |
| Violet Engine | **Long haul** (new, call) | Closes 10% of the remaining gap between away pay and full pay: 50%, 55%, 59.5%... It never reaches 100% |
| Ember Crown | **Shatter** (new, call) | Fracture and break bonuses +20% |

- The gem-to-upgrade mapping is a **(call)**, shown to the owner without objection.
- Ordinary levels cost shards. **Every 10th level costs crystals** and is a bigger jump. **(call)** Chisel and Drone double, as now. For the others, the 10th level counts as three.
- **No upgrade has a maximum level. (call)** Six have one today or would have had one, and a gem whose upgrade is finished would have nothing left to offer. Rising prices slow them instead.
- An upgrade is locked until its gem is open. Its row is hidden until then. (Changed by the owner on 2026-12-23; the row used to stay visible and say which gem opens it.)

**Relics** keep their effects and pairs of gems. Each costs crystals from both gems and nothing else. Price each at 2-8 minutes of simulated income when its later gem first reaches level 3.

## Drones

- Drones are either with the player or sent to one other open gem, all together. Moving them is free and instant.
- **With the player:** they work as today and follow the player between gems.
- **Sent away:** they earn that gem's shards at half their normal damage (more with Long haul), at the pay of its best level (level 1 if none is broken). They do not damage it, break it or raise its level.
- If the player goes to the gem the drones were sent to, the drones fight there. They stay when the player leaves.
- Traits, combo and relics do not affect away pay, as with pay while the game is closed. Hive Core and Echo Engine need the drones present; their cards say so while the drones are away.
- **Game closed:** the same rule, rate and Long haul bonus, wherever the drones were, for the Night shift limit. It pays for the gem they were sent to, or the player's gem if they were with the player. The message names the material.
- Rare finds only appear in the gem the player is tapping.

## What the player sees

```
+-----------------------------------+--------------------------------+
| Verdigris  12.4K shards   31 cryst| Workshop | Exchange | Relics | Gems
|                                   |--------------------------------|
|           < Level 7 >             | Verdigris Geode     Level 7    |
|          Verdigris Geode          |   Chisel      12.4K sh   31 cr |
|              (gem)                |   You are here                 |
|                                   | Amber Heart         Level 4    |
|                                   |   Drone        8.1K sh    2 cr |
|  Drones: at Amber Heart  [Recall] |   Drones here       [Recall]   |
|                                   | Drowned Sapphire    Level 1    |
|  [======health======        ]     |   Fault lens    220 sh    0 cr |
|                                   |   [Go]         [Send drones]   |
|                                   | Rust Garnet         Locked     |
|                                   |   Break Sapphire level 3       |
+-----------------------------------+--------------------------------+
```

- **Wallet:** the current gem's shards and crystals, in its colour.
- **Arrows by the gem** change level. The **Gems** tab, which replaces Stages, changes gem and shows each gem's level, power, materials and trait.
- **Workshop:** one row for each upgrade, tinted by its gem, with the cost and how much the player holds. A row whose gem is not the current one offers to go there. Affordable rows light up, so the player can buy without switching.
- **Exchange:** pick a gem, then make 1, 10 or the maximum. It opens on the current gem. The machine takes that gem's colour and makes a crystal in its shape. The second recipe is removed. The right-hand gauge shows crystals held against the next price that needs them.
- **Drones away** are not drawn around the player's gem. They fly off and back; with reduced motion they fade.
- **Relics tab:** the essence tally is removed. Prices show held / needed for both crystals.
- **Collection:** hunting text says levels instead of stages. "Go to" picks the toughest level of that gem the player breaks within a minute.
- Phones keep today's layout, with the tabs below the gem.

## Balance

Starting numbers, from a throwaway model. **The final numbers are the builder's**, tuned until the targets below are met.

| Number | Start |
| --- | --- |
| Health | 300 x 7^(gem - 1) x 3^(level - 1) |
| Shards per damage | 1.25^(level - 1), before Rich veins |
| Away drones | 50% |
| 10th-level price | Twice the ordinary price, in crystals |
| Drone damage per level | About 90, up from 3 |
| Resonance | x1.25 a level, down from x1.5 |

| Upgrade | Base price in shards, before x 7^(gem - 1) | Growth |
| --- | --- | --- |
| Chisel | 15 | 1.3 |
| Drone | 40 | 1.33 |
| Fault lens | 60 | 1.55 |
| Rhythm | 60 | 1.6 |
| Resonance | 150 | 6 |
| Rich veins | 150 | 5 |
| Overclock | 60 | 1.8 |
| Night shift, Long haul, Shatter | 100 | 2 |

**What the model showed** (4 taps a second, 30% on weak points, 2 hours):
- These numbers did not run away. Nine gems were open by about 60 minutes and the tenth at about 2 hours. Today a player sees all ten gems in under 4 minutes.
- With Resonance at x1.5, its gem took 51-57% of all playing time. At x1.25 it took about 24%.
- **Taps and drones compete.** They add together, so if one side is much stronger, the other side's gems become worthless. With richer levels (1.5 instead of 1.25), the player ignored Chisel and Sapphire completely.
- With no maximum levels, it still did not run away in 10 hours.
- **Not solved yet:** when the drones stayed with the player, Amber Heart got 0-2% of playing time and Glacier Core 1-4%, because taps outgrew drones. When the drones were always sent away, Amber got 13% and Glacier 21%. The builder must tune the two sides closer together.
- The model chooses greedily, leaves out relics, traits and the triple effect of 10th levels, and is not a playtest.

**Targets** for the real simulator over 2 hours, for a mixed player:

| Target | Value |
| --- | --- |
| Third gem opens | Within 3 minutes |
| Tenth gem opens | 90-150 minutes |
| Most time on one gem | 30% |
| Each gem open for 30 minutes or more | At least one upgrade bought from it in every later 30 minutes |
| Sending drones away | Within 25% of keeping them, measured by damage at 2 hours |
| Runaway | None in 10 hours |

Update the simulator to choose gems and send drones. It should pick damage and income upgrades by what they are worth. Night shift does nothing while the game is open, so for it the target only means affordable: buy it whenever its price is under 2 minutes of income. **(call)** The rule in the comment above `UPGRADES` still applies: the sum along one damage path must stay below 1. Higher levels now pay more, so multiply that sum by 1 + ln(pay growth) / ln(health growth), about 1.2.

## Existing saves

**Start fresh, decided by the owner.** Upgrade levels change in strength and price, so old levels cannot simply be copied. Converting them to equal strength was considered and not picked.

- `SAVE_VERSION` becomes 2. A version 1 save is copied to a second storage key before anything overwrites it, then a new game begins. Nothing carries over except the sound setting. **(call)**
- A one-time message says the game has changed and a new one has begun.
- The backup is not offered in the game. **(call)**

## Constraints

- No install or build step. `game.js` stays free of browser code and clocks. Balance numbers stay in `config.js`.
- Every new saved field goes in both `newState()` and `deserialize()`.
- Health overflowed at about stage 510 before. Levels must stay finite in ten hours of simulated play.
- Tests cover levels, opening gems, own materials, crystal levels, away pay, closed-game pay and how old saves are handled. Existing tests are updated, not deleted, unless their rule is gone.
- Update `docs/GDD.md`, its copy in this folder, and `HANDOFF.md`.

# Part 2: special rules and milestones

Outline only. It gets its own design after the owner has played part 1.

- Each of the seven gems without a trait gets a special rule.
- Every 5th level the gem visibly changes and its rule gets stronger.
- Part 1 only needs to pass a gem's level to the trait lookup, so rules can depend on it later. It must not promise milestones on screen.

## Left to the builder

Final numbers, wording, sounds, the drones' flight, exact layout, how state is stored, and the order of work inside part 1.
