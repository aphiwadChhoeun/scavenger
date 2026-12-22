# Scavenger

A browser clicker about cracking giant gems. No dependencies and no build step.

    npm start          # then open http://localhost:5180
    npm test           # rules tests
    npm run simulate   # prints how long each stage takes for a simple player

| File | What it does |
| --- | --- |
| `src/config.js` | Every balance number, upgrade, currency and gem |
| `src/game.js` | The rules. No browser code; actions return events |
| `src/scene.js` | Canvas drawing: gem, cracks, weak point, drones, particles |
| `src/ui.js` | Wallet, tabs and buttons |
| `src/audio.js` | Synthesized sounds |
| `src/main.js` | Input, game loop, saving |

Open the page with `?debug` to get `window.scavenger` in the console.

Picking this up? Start with [HANDOFF.md](HANDOFF.md). The game design is in [docs/GDD.md](docs/GDD.md).
