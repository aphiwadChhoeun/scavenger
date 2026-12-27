# Refinery and Ingots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Shards refine into ingots on a Refinery tab, instead of being pressed back into crystals on the Exchange tab.

**Architecture:** A rename of the material through rules, screens and tools, with one line in `deserialize()` that accepts the old save field. The bar is one convex solid from `gems.js`, drawn with the gem's own material.

**Tech Stack:** Browser JavaScript modules, vendored three.js, Node's test runner. Nothing to install, no build step.

**Spec:** [2026-12-24-refinery-ingots-design.md](../specs/2026-12-24-refinery-ingots-design.md)

## Global Constraints

- The 100 to 1 rate, prices, balance, sounds and machine movement do not change.
- `SAVE_VERSION` stays 2.
- "Crystal" stays where it describes how a gem looks: `crystal.js`, `looks.js`, mastery text.
- Older specs and plans are not edited.
- Nothing is committed until the owner asks.

## Review Focus

1. A save from before the rename: its crystals load as ingots (Task 1).
2. A save with an ingot count of 0 and a leftover crystal count: 0 wins, so spent ingots do not return (Task 1).
3. A damaged ingot count loads as 0 (Task 1, existing test).
4. The bar seen edge-on as it turns still reads as a bar (Task 3).
5. The longer hint text on a phone does not overflow (Task 3).

## Task 1: Rename the material

**Files:** `src/{config,game,ui,main}.js`, `src/exchange.js` to `src/refinery.js`, `src/conversion.js` to `src/refining.js`, `index.html`, `style.css`, `tools/simulate.js`, tests.

**Produces:** `INGOT_COST`, `INGOT_LEVEL`, `state.gems[i].ingot`, currency `'ingot'`, `nextIngotPrice(state, gem)`, `maxRefine(state, gem)`, `refine(state, gem, count)`, `createRefinery(...)` with `refine(gem, count, size)`, `ui.landIngot(gem)`, view and tab id `'refinery'`.

- [x] Add the save tests to `test/game.test.js`: an old `crystal: 31` loads as `ingot: 31` with no `crystal` field; `{ ingot: 0, crystal: 9 }` loads as 0; a round trip keeps the count. See them fail.
- [x] Rename, and read `held.ingot ?? held.crystal` in `deserialize()`.
- [x] Player text follows the table in the spec. Buttons say `Refine 1`, `Refine 10`, `Max (n)`.
- [x] `node --test` passes with no balance number changed.

## Task 2: The ingot

**Files:** `src/gems.js`, `src/refinery.js`, `test/gems.test.js`.

**Produces:** `buildIngot()`, returning one convex solid: a bar, longest along x, narrower at the top, with bevelled edges.

- [x] Test that it passes `checkSolid`, is wider than it is tall, and is narrower at the top than the bottom. See it fail, then build it.
- [x] `createProduct(gem)` uses it for every gem. The heat starts high and fades while the bar hangs. Small bars replace the small octahedra.

## Task 3: Docs and checks

- [x] Update `docs/GDD.md`, `README.md` and `HANDOFF.md`.
- [x] Search for leftover "Exchange", "convert" and material "crystal".
- [x] In the browser on a separate port: 1, 10 and Max on several gems, all four tabs, an old save, a phone-sized layout, reduced motion, no console errors.
