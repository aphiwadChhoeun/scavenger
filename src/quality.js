// Lowers the picture quality if the device cannot keep up. Browsers also slow
// down pages for their own reasons, so a step that does not help is undone.

/** `steps` run from best to cheapest; `apply` is given the one to use. */
export function createQuality(steps, apply) {
  let level = 0, frames = 0, seconds = 0, before = 0, done = false;
  const use = (next) => { level = next; apply(steps[level]); };
  return {
    get step() { return steps[level]; },
    reset() {
      frames = seconds = before = 0;
      done = false;
      use(0);
    },
    /** Apply the current step again, after the canvas was used by another view. */
    refresh() {
      frames = seconds = before = 0;
      use(level);
    },
    measure(dt) {
      if (document.hidden || done) return;
      frames += 1;
      seconds += dt;
      if (seconds < 1.5) return;
      const fps = frames / seconds;
      frames = seconds = 0;
      if (before && fps < before * 1.1) {
        done = true;
        use(level - 1);
      } else if (fps < 40 && level < steps.length - 1) {
        before = fps;
        use(level + 1);
      } else {
        before = 0;
      }
    },
  };
}
