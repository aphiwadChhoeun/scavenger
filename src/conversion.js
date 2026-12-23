// The timing of a conversion at the machine: it charges, may land some early
// blows, then strikes. No browser code. The currency itself has already
// changed hands in game.js; this only decides when things look and sound.

// `blows` are seconds before the strike.
export const SIZES = {
  pulse: { power: 0.42, seconds: 1.05, blows: [] },
  surge: { power: 0.72, seconds: 1.7, blows: [0.9, 0.45] },
  overload: { power: 1, seconds: 2.6, blows: [2, 1.6, 1.2, 0.8, 0.4] },
};
const SETTLE = 1.2; // from the strike until the machine is idle

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const smooth = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

/**
 * Add an order: { from, to, count, size }. Returns the run to keep. It joins an
 * order for the same currency that has not struck yet, or else waits its turn.
 */
export function start(run, order) {
  if (!run) {
    return { ...order, time: -SIZES[order.size].seconds, seconds: SIZES[order.size].seconds, struck: false, waiting: [], charge: 0, press: 0 };
  }
  const same = !run.struck && run.to === order.to ? run : run.waiting.find((other) => other.to === order.to);
  if (!same) return { ...run, waiting: [...run.waiting, order] };
  const merged = {
    ...same,
    count: same.count + order.count,
    size: SIZES[order.size].power > SIZES[same.size].power ? order.size : same.size,
  };
  return same === run ? merged : { ...run, waiting: run.waiting.map((other) => (other === same ? merged : other)) };
}

/** Move on by `dt`. Returns the run, or null once idle, and what it hit. */
export function advance(run, dt) {
  const { blows, power } = SIZES[run.size];
  const time = run.time + dt;
  const passed = (moment) => run.time < moment && time >= moment;
  const about = { from: run.from, to: run.to, count: run.count, size: run.size, power };
  const hits = blows.filter((before) => passed(-before)).map(() => ({ ...about, final: false }));
  if (passed(0)) hits.push({ ...about, final: true });
  if (time > SETTLE || (time > 0.45 && run.waiting.length)) {
    const [next, ...waiting] = run.waiting;
    return { run: next ? { ...start(null, next), waiting } : null, hits };
  }
  const press = blows.reduce((sum, before) => sum + stroke(time + before, true), stroke(time, false));
  return {
    run: {
      ...run,
      time,
      struck: time >= 0,
      charge: time < 0 ? smooth(1 + time / run.seconds) : 0,
      press: clamp(press, -0.25, 1),
    },
    hits,
  };
}

/** How far the jaws are shut, `t` seconds after a hit. They draw back first. */
function stroke(t, quick) {
  const windup = quick ? 0.2 : 0.34;
  if (t < -windup) return 0;
  if (t < -0.06) return -0.22 * smooth((t + windup) / (windup - 0.06));
  if (t < 0) return -0.22 + 1.22 * ((t + 0.06) / 0.06) ** 2;
  const hold = quick ? 0.04 : 0.2;
  return t < hold ? 1 : 1 - smooth((t - hold) / (quick ? 0.16 : 0.55));
}

/** How full a gauge is. Each tenfold rise in what you can afford adds the same amount. */
export function gaugeLevel(held, cost) {
  if (!(held > 0)) return 0;
  return clamp(0.06 + Math.log10(1 + held / cost) * 0.2, 0, 0.94);
}
