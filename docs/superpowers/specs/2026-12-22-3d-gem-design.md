# 3D gem

**Why:** the gem is the centre of the game, and a flat drawing undersells it. Approved by the owner on 2026-12-22.

**Goals**
- A translucent, faceted crystal with lighting, reflections and an inner glow. It sways slowly and tilts when hit.
- Each of the ten gems has its own model.
- Cracks spread over the surface, chunks break off at each fracture, and the break throws 3D pieces.
- Drones and flying shards are 3D too.

**Unchanged:** rules, balance, saves and menus. The weak point always faces the player. Damage numbers stay 2D. Reduced motion still works.

**Must not:** add an install or build step, need a network connection, or run slowly on phones.

**Approaches for three.js**
- *Copy in the repo (chosen):* works offline with no install.
- *CDN:* breaks offline play.
- *npm:* adds an install step.

**Approaches for the crystal**
- *Trace light inside the gem in a shader (chosen):* every model is a set of convex solids, so this only needs a few plane tests per pixel. The same planes make cutting and shattering simple.
- *three.js transmission material:* redraws the scene each frame and does not show the back facets.
