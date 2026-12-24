// How strongly the cave answers what happens to the gem. No browser code.

/**
 * `light` brightens the walls, `ripple` disturbs the lake, `sparks` is how big
 * the burst is, `wave` bends the view and `stones` fall from the roof.
 * Drones are left out, so that volleys stay calm.
 */
export const HITS = {
  tap: { light: 0.16, ripple: 0.3, sparks: 0.16, wave: 0, stones: 0 },
  weak: { light: 0.5, ripple: 0.65, sparks: 0.6, wave: 0.3, stones: 0 },
  burst: { light: 0.7, ripple: 0.8, sparks: 0.8, wave: 0.45, stones: 0 },
  fracture: { light: 0.9, ripple: 1, sparks: 1, wave: 0.7, stones: 9 },
  break: { light: 1.6, ripple: 1.5, sparks: 1.5, wave: 1.2, stones: 22 },
};

/** What to show for a hit, or null if the cave ignores it. `calm` is reduced motion. */
export function answer(type, calm = false) {
  const hit = HITS[type];
  if (!hit) return null;
  if (!calm) return hit;
  return { light: 0, ripple: hit.ripple * 0.3, sparks: hit.sparks * 0.3, wave: 0, stones: 0 };
}

/** How bright the gem's light is. `beat` is its pulse and `surge` is left over from hits. */
export function caveLevel({ damage, beat = 1, surge = 0, present = true }) {
  return (present ? 0.6 + damage * 1.2 * beat : 0.1) + surge * 1.3;
}

/** How far to turn a light down, as yellow and green look much brighter than blue. Takes linear colour. */
export function evenOut({ r, g, b }) {
  const seen = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return Math.min(1, Math.max(0.5, Math.sqrt(0.2 / Math.max(seen, 1e-3))));
}
