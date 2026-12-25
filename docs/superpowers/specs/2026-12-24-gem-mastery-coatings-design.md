# Gem mastery and coatings

- **Status:** approved by the owner on 2026-12-24. **Both parts built** the same day. Part 2 followed [this plan](../plans/2026-12-24-gem-coatings.md); see "Changed while building part 2" at the end
- **Replaces:** part 2 of [2026-12-23-gem-levels-materials-design.md](2026-12-23-gem-levels-materials-design.md), which was only an outline
- **Read first:** `HANDOFF.md` and `docs/GDD.md`

Items marked **(call)** are the designer's proposals. The owner can change any of them.

## Why

The owner played gem levels and said: "it feels better than no leveling, however no special taste other than it generate more materials." They like Melvor Idle, and chose two things to borrow from it: mastery unlocks, and gems that feed each other.

## Done when

1. With the names hidden, a player can tell which gem they are mining from how it plays.
2. A player can say what the next unlock is on the gem they are mining.
3. A player goes back to an old gem to supply a coating for another one, by choice.

## Goals, non-goals and anti-goals

- **Goals:** every gem plays differently from its first tap; mastery deepens that; mastered gems help with other gems.
- **Not included:** prestige, bosses, new relics, new gems, goals with time estimates, longer time away.
- **It has failed if** a taste feels like a chore, a gem is unpleasant without a coating, keeping a coating on becomes a chore, one coating is always best, watching gets worse, the economy runs away, or a save is lost.

## Decided by the owner

- Every 5th level is a milestone where the gem changes and its rule gets stronger.
- Mastery unlocks coatings (approach C below).
- The ten tastes, and that coatings carry a gem's taste to another gem.
- The mastery track: taste at 1, stronger at 5, coating at 10, stronger at 15, coating improves at 20.
- Only open gems, and things already unlocked, are shown.

## Approaches

| Approach | Gain | Cost |
| --- | --- | --- |
| A. Permanent links: a milestone helps another gem for good | Simple, nothing to manage | An old gem feeds only once, then goes quiet |
| B. Coatings, separate from mastery | Old gems stay in demand | Two unrelated systems to learn |
| **C. Mastery unlocks coatings (picked)** | One track leads to the other | The most work, and feeding starts at level 10 |

# The design

## Mastery

A gem's mastery is its best broken level, `best`. **(call)** It never goes down, and mining a lower level keeps the taste at full strength.

| Break level | Unlock |
| --- | --- |
| None needed | The taste, at strength 1 |
| 5 | Taste at strength 2, first new look |
| 10 | Its coating |
| 15 | Taste at strength 3, second new look |
| 20 | Its coating improves, final look |

Nothing unlocks after 20, so bonuses stay fixed. Levels go on.

## The ten tastes

A **weak hit** below means the damage of one weak-point hit at that moment, including combo and relics.

| Gem | Taste | Rule | Strength 1 / 2 / 3 |
| --- | --- | --- | --- |
| Verdigris Geode | Hollow | Each fracture leaves a hole, up to three. Taps inside one deal more | x1.5 / 1.75 / 2 |
| Amber Heart | Sticky | A weak point stays for three hits. The second and third deal more | +25% and +50% / +40% and +80% / +50% and +100% |
| Drowned Sapphire | Tidal | Tap damage swings smoothly between low and high water every 8 s. Low is x0.7 | High is x1.65 / 1.95 / 2.25 |
| Rust Garnet | Corroding | While a combo lives, rust deals damage every second, in proportion to how full the combo is | At full combo, 0.5 / 0.7 / 0.9 weak hits a second |
| Moss Peridot | Overgrown | A moss patch grows every 4 s, up to three. Each softens all taps by 15%. Two taps clear a patch, and it bursts | Burst of 2.6 / 3.1 / 3.6 weak hits |
| Rose Relic | Blooming | Weak points open as a flower of five petals, lit in order. Hitting all five sets off a burst. If a lit petal fades, the flower starts again | Burst of 1.5 / 2 / 2.5 weak hits |
| Violet Engine | Wound up | 20 weak-point hits wind it fully. Then every tap is a weak-point hit for a while, and hits on the real weak point deal 50% more | Lasts 3 / 3.5 / 4 s |
| Glacier Core | Frozen | Taps deal 35%, as today. Drones deal more | x2 / 2.3 / 2.6 |
| Brass Idol | Mirrored | Drones deal 25%, as today. From strength 2, weak-point hits strike twice, the second time weaker | none / 25% / 50% |
| Ember Crown | Volatile | Tapped and broken within 15 s, as today, for a bigger break bonus | x3 / 3.5 / 4 |

The new tastes were tuned in the simulator on 2026-12-24. 70% of new weak points on a Hollow gem open inside a hole once there is one, because most damage comes from weak points.

### Details that matter

- **Drones** are never weakened by the seven new tastes. The tide and moss change taps, lightning, rust and bursts only.
- **Bursts and rust** are not hits. They add no combo, wind nothing and are not repeated by Brass. They do pay shards, can break a gem, and are weakened by Frozen.
- **Hollow:** holes sit where the chunks broke off, facing the player. A tap can hit a hole and a weak point together, and then gets both.
- **Sticky:** each hit restarts the weak point's 3.2 seconds. With Twin Fault, each point counts its own hits.
- **Tidal:** the tide keeps running between copies of the gem. Low water lasts about 4 s and a combo about 2.5 s, so resting completely costs the combo. That is the decision it offers.
- **Overgrown:** moss never grows over a weak point, and weak points never appear under moss. A tap on moss deals its softened damage, does not count as a normal tap for Glass Hammer, and adds no combo. New copies start clean.
- **Blooming:** unlit petals show faintly, so the player can see where to go next. Hitting an unlit petal is an ordinary tap and does no harm. With Twin Fault two petals are lit, and either may be hit first.
- **Wound up:** winding carries over between copies. At most 6 taps a second count while it runs, so frantic tapping does not win. Those taps add combo, do not wind it again, and do not end a Glass Hammer combo.
- **Lightning** counts as a weak-point hit for combo, winding and Brass. It does not advance a petal or a sticky point, because it never moves the player's target.
- **Keyboard taps** still cannot hit weak points or holes. On Moss Peridot they go to the oldest patch, or keyboard players would be stuck with it.
- **Changing gem or reloading** clears moss, petals, winding and sticky counts. Holes on a damaged gem come back in their usual places.
- **Pay while away** ignores tastes and coatings, as it ignores traits today.

## Coatings

Some numbers below changed in tuning. `docs/GDD.md` has the final ones.

A coating gives your mining another gem's taste. It comes from a gem at mastery 10 and is paid for in that gem's crystals.

**A coating carries only the helpful side.** **(call)** First is mastery 10, improved is mastery 20.

| Coating | On any other gem | First / improved |
| --- | --- | --- |
| Verdigris | Fractures leave holes | x1.5 / 1.75 |
| Amber | Weak points stay for three hits | +25%, +50% / +40%, +80% |
| Sapphire | Taps swell with a tide that never goes below normal | High is x1.65 / 1.95 |
| Garnet | Combos make rust | 0.5 / 0.7 |
| Peridot | Moss grows but does not soften taps; clearing it bursts | 2.6 / 3.1 |
| Rose | Weak points open as flowers | 1.5 / 2 |
| Violet | Weak-point hits wind a charge | 3 / 3.5 s |
| Glacier | Drones fighting beside you deal more | x1.4 / 1.6 |
| Brass | Weak-point hits strike twice, the second time weaker | 25% / 40% |
| Ember | Breaking within 15 s, with a tap, raises the break bonus. On Glacier Core, taps thaw from 35% | x2, taps 70% / x2.5, taps 100% |

**Rules (all calls, except the first two)**

- One coating at a time.
- It wears off with mining, not by the clock. It wears only while the gem has taken damage in the last 3 seconds, from taps or drones. It does not wear while the game is closed.
- One coat lasts 10 minutes. Buying the same coating again adds 10 minutes, up to 60, so a long session is not interrupted.
- Buying a different coating replaces the current one and loses its remaining time. The button asks for a second press.
- It follows the player between gems. On its own gem it does nothing and does not wear.
- The gem's own taste and the coating both work. A Rose flower with an Amber coating needs three hits on each petal.
- **Price:** about 1 minute of the player's income from the source gem at its best level, in crystals. Work it out from upgrades, with drones present and no relics or coating, and round to two figures. It rises as the player grows, so it stays a decision. A fixed price would soon be nothing.

## What the player sees

**Gems tab.** Each open gem shows its taste and its track:

```text
Moss Peridot                       Level 8
  Overgrown: moss softens taps. Clear it for a burst.
  *5 ----- o10 ----- o15 ----- o20
  Next: break level 10 for the Peridot coating
```

Future steps are shown for open gems, because looking forward to them is the point. **(call)** Locked gems stay hidden.

**Beside the gem.** The taste's name and one-line rule, where trait labels are now, with wording that matches the current strength. The active coating shows below it with its time left.

**Workshop.** A Coatings section appears when the first one is unlocked. It lists only unlocked coatings:

```text
Coatings                     Amber, 7 min left
  Verdigris   Fractures leave holes       310 cr  [Coat]
  Amber       Weak points stay            1.2K cr [Add 10 min]
```

If the player has the shards but not the crystals, the row points to Exchange.

**On the gem.** Every taste can be read without its label:

| Taste | Sight |
| --- | --- |
| Hollow | Open, lit cavities |
| Sticky | A weak point with three marks that go out one by one |
| Tidal | A water line that rises and falls inside the gem |
| Corroding | Rust spreading from the cracks as the combo grows |
| Overgrown | Moss patches with a clear edge |
| Blooming | Five petals, one lit |
| Wound up | A ring that fills, then spins |

Amber stays reserved for weak points, so none of these use it. Each taste has its own short sound. A coating uses the same effects, tinted by its source gem. Reduced motion keeps the information and drops the movement.

**New looks. (call)** Three shared stages, coloured and placed for each gem, instead of 30 new models: glowing veins at 5, small crystals growing from the surface at 15, a floating crown of shards at 20. The gem's outline and place on the screen stay the same, because taps are matched to them.

**The moment.** Breaking a milestone level for the first time shows a message naming the unlock and plays a fuller break. The new look arrives with the next copy. It never makes the player wait.

## Saves

- `SAVE_VERSION` stays 2, and progress is kept. Mastery comes from `best`, so an existing player at once has everything they have earned.
- Those players see one message the first time: their gems have mastery now, and where to look.
- New saved fields: the coating's gem and remaining time, and whether that message was shown. Each needs a safe default in `deserialize()`.

## Balance

Tastes and coatings multiply damage by fixed amounts and stop at mastery 20, so they cannot compound. The taste numbers above are simulated. The coating numbers were simulated later, and some changed.

The final numbers are the builder's, tuned until these hold:

| Target | Value |
| --- | --- |
| Gain from each new taste on its own gem, mixed player | 15-50% at strength 1, at most 75% at strength 3 |
| Player who only watches, on the seven new tastes | No slower than today |
| Gain from each first coating | 15-40% for at least one kind of player |
| Best coating | No single one is best on every gem for every simulated player |
| Buying coatings steadily | Leaves the player ahead, by no more than 25% over 2 hours |
| Existing balance tests | All still pass, including the tenth gem at 90-150 minutes |

The simulator needs a simple model of each taste and coating, for mixed, careful, fast and watching players. `strength()` also needs them, because it sizes gems that hide finds and picks the hunting level.

## Constraints

- No install or build step. `game.js` has no browser code. All numbers go in `config.js`.
- Positions belong to `scene.js`. The rules are only told what a tap hit, as with weak points now.
- The scene still holds 120 frames a second on the machine that measured it before.
- The shader lights at most two weak points, which is enough: only lit petals count.

## Build order

1. **Tastes and mastery.** The seven new tastes, three strengths, new looks and the track. The track leaves out levels 10 and 20's coating unlocks until they exist. The owner plays this before part 2 is built.
2. **Coatings.** The ten coatings, prices, the Workshop section and the rest of the track.

Each part gets its own plan. Each updates `docs/GDD.md` and `HANDOFF.md`.

## Left to the builder

Final numbers, exact wording, visuals and sounds, how patches and petals are placed, how state is stored, and the order of work inside each part.

# Changed while building part 2

- **Numbers:** Sapphire rises to x1.45 / 1.65, Peridot bursts for 2 / 2.5, Rose bursts for 1.8 / 2.3, Violet lasts 2.5 / 3 s and counts 5 taps a second, and Ember first thaws Glacier Core to 60%.
- **Amber on flowers:** each petal bursts once it has had its three hits, for three fifths of a flower's burst. Waiting for all fifteen hits made quick gems slower.
- **Flowers and holes:** the first petal opens in a hole, and hitting it there gives the rest of the flower and its burst the hole's bonus. Otherwise a Rose coating made Verdigris slower.
- **Steady buying:** "ahead by no more than 25%" is measured by when the tenth gem opens. The simulated players come out between 20% earlier and 8% later.
- **Gain from a first coating:** the best cases reach 60%, above the 15-40% asked for "at least one kind of player", and Ember on Glacier Core about 88%.
- **The label beside the gem** shows the coating's name and time left, not its rule. The rule is in the Workshop.
