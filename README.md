# Scavenger

A browser clicker about cracking giant gems. Nothing to install and no build step; three.js is included in `vendor/`.

    npm start          # then open http://localhost:5180
    npm test           # rules tests
    npm run simulate   # prints when each gem opens for a simple player

| File | What it does |
| --- | --- |
| `src/config.js` | Every balance number, upgrade, relic and gem |
| `src/game.js` | The rules. No browser code; actions return events |
| `src/gems.js` | The shape of each gem, how it cracks and breaks. No browser code |
| `src/tastes.js` | What each gem's taste, mastery and coating are worth, and how two tastes combine. No browser code |
| `src/targets.js` | Where holes, petals, moss and growths go on a gem. No browser code |
| `src/looks.js` | The crystals and crown a gem gains with mastery |
| `src/crystal.js` | The crystal and crack shaders |
| `src/drones.js` | Where the drones are and how they move |
| `src/dronemodels.js` | The shapes of the six drones. No browser code |
| `src/dronelight.js` | How drones catch and give off light, and the laser |
| `src/relics.js` | The artifacts that circle the gem for equipped relics |
| `src/scene.js` | The gem's 3D scene, plus flat effects: numbers, rings, weak point |
| `src/cavern.js` | The cave around the gem: rock, lake and light |
| `src/cavelight.js` | How strongly the cave answers each hit. No browser code |
| `src/exchange.js` | The converter machine's scene, shown on the Exchange tab |
| `src/reactor.js` | The machine's model and how it moves. Its shapes and metals are in `parts.js` |
| `src/conversion.js` | When the machine charges, clamps and strikes. No browser code |
| `src/particles.js`, `src/bloom.js` | Sparks, smoke and lightning, and the glow, for both scenes |
| `src/quality.js` | Lowers the resolution on slow devices |
| `src/ui.js` | Wallet, tabs and buttons |
| `src/audio.js` | Synthesized sounds |
| `src/storage.js` | Opens the save, and backs up one from an older version |
| `src/main.js` | Input, game loop, saving |

Open the page with `?debug` to get `window.scavenger` in the console.

Picking this up? Start with [HANDOFF.md](HANDOFF.md). The game design is in [docs/GDD.md](docs/GDD.md).
