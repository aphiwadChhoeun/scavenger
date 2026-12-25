// Small synthesized sounds, so there are no audio files to load.
export function createAudio() {
  let ctx = null;
  let out = null;
  let muted = false;
  let lastDrone = 0;

  // Browsers only allow sound after the player interacts with the page.
  function unlock() {
    if (!ctx && window.AudioContext) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0.35;
      out.connect(ctx.destination);
    }
    if (ctx?.state === 'suspended') ctx.resume();
  }

  function tone(freq, length, volume, { type = 'triangle', slideTo = freq, delay = 0, rise = false } = {}) {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    if (rise) { // swells, then cuts off
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + length * 0.95);
      gain.gain.linearRampToValueAtTime(0, t + length);
    } else {
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    }
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length);
  }

  function noise(length, volume, cutoff) {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(out);
    source.start();
  }

  const SCALE = [0, 2, 4, 7, 9];
  function play(event) {
    if (!ctx || muted) return;
    if (event.step) {
      const { kind, count } = event.step;
      if (kind === 'wind') noise(0.03, 0.25, 1500 + count * 120); // a ratchet, tightening
      else tone(330 * 2 ** (SCALE[count - 1] / 12), 0.3, 0.22, { type: 'sine' });
    }
    if (event.type === 'tap' && event.moss !== null) {
      noise(0.14, 0.4, 480); // a damp scrape
    } else if (event.type === 'tap' && event.weak) {
      // Each combo step climbs a pentatonic scale.
      const step = Math.min(event.combo - 1, 14);
      const note = SCALE[step % 5] + 12 * Math.floor(step / 5);
      tone(440 * 2 ** (note / 12), 0.35, 0.5);
      tone(880 * 2 ** (note / 12), 0.2, 0.2, { type: 'sine' });
      noise(0.08, 0.5, event.scale < 1 ? 700 : 3500);
    } else if (event.type === 'tap' && event.scale < 1) {
      // A dull knock: this gem resists taps.
      tone(120 + Math.random() * 20, 0.07, 0.35, { slideTo: 80 });
      noise(0.05, 0.3, 700);
    } else if (event.type === 'tap') {
      tone(190 + Math.random() * 40, 0.09, 0.4, { slideTo: 110 });
      noise(0.05, 0.35, 2200);
    } else if (event.type === 'drone' && ctx.currentTime - lastDrone > 0.3) {
      lastDrone = ctx.currentTime;
      if (event.scale < 1) tone(1500, 0.12, 0.06, { type: 'sine', slideTo: 2300 }); // glancing off
      else tone(620, 0.06, 0.05, { type: 'square', slideTo: 300 });
    } else if (event.type === 'burst') {
      noise(0.3, 0.6, 1800);
      [0, 4, 7].forEach((n) => tone(392 * 2 ** (n / 12), 0.5, 0.18));
    } else if (event.type === 'echo') {
      tone(1320, 0.25, 0.14, { type: 'sine', delay: 0.08 });
    } else if (event.type === 'moss') {
      noise(0.25, 0.12, 380);
    } else if (event.type === 'wound') {
      tone(140, 0.55, 0.3, { type: 'sawtooth', slideTo: 560 });
    } else if (event.type === 'tide') {
      noise(0.55, 0.12, 600);
    } else if (event.type === 'fracture') {
      noise(0.4, 0.9, 900);
      tone(120, 0.4, 0.6, { slideTo: 50 });
    } else if (event.type === 'break') {
      noise(0.9, 1.2, 1400);
      tone(90, 0.8, 0.8, { slideTo: 30 });
      [0, 4, 7, 12].forEach((n, i) => tone(523 * 2 ** (n / 12), 0.5, 0.3, { delay: 0.12 + i * 0.07 }));
      if (event.mastery !== null) [12, 19, 24].forEach((n, i) => tone(523 * 2 ** (n / 12), 0.9, 0.28, { type: 'sine', delay: 0.45 + i * 0.12 }));
      if (event.quick) [16, 19, 24].forEach((n, i) => tone(523 * 2 ** (n / 12), 0.5, 0.25, { delay: 0.4 + i * 0.07 }));
    } else if (event.type === 'lightning') {
      noise(0.22, 0.8, 5200);
      tone(1400, 0.18, 0.2, { type: 'sawtooth', slideTo: 180 });
    } else if (event.type === 'leak') {
      tone(110, 0.9, 0.5, { slideTo: 82 }); // something is wrong with this one
      tone(165, 0.9, 0.2, { type: 'sine', slideTo: 156 });
    } else if (event.type === 'find') {
      [0, 7, 12, 16, 19, 24].forEach((n, i) => tone(262 * 2 ** (n / 12), 1.6, 0.26, { type: 'sine', delay: 0.5 + i * 0.13 }));
    } else if (event.type === 'charge') {
      // The machine winds up until it strikes.
      const { seconds, power } = event;
      tone(55, seconds, 0.12 + power * 0.25, { type: 'sawtooth', slideTo: 55 + power * 110, rise: true });
      tone(220, seconds, 0.05 + power * 0.1, { type: 'sine', slideTo: 440 + power * 660, rise: true });
    } else if (event.type === 'clamp') {
      noise(0.12, 0.5, 1100);
      tone(140, 0.16, 0.4, { slideTo: 60 });
    } else if (event.type === 'strike') {
      noise(0.25 + event.power * 0.5, 0.5 + event.power * 0.6, 1300);
      tone(95, 0.35 + event.power * 0.5, 0.7, { slideTo: 32 });
      [0, 7, 12, 19].slice(0, event.power < 0.5 ? 2 : 4).forEach((n, i) => tone(523 * 2 ** (n / 12), 0.9, 0.24, { type: 'sine', delay: 0.06 + i * 0.07 }));
    } else if (event.type === 'craft') {
      noise(0.15, 0.5, 2600);
      [0, 7, 12, 19].forEach((n, i) => tone(392 * 2 ** (n / 12), 0.5, 0.3, { delay: i * 0.08 }));
    } else if (event.type === 'coat') {
      noise(0.45, 0.35, 1500); // brushed on
      [0, 5, 9].forEach((n, i) => tone(330 * 2 ** (n / 12), 0.45, 0.2, { type: 'sine', delay: i * 0.07 }));
    } else if (event.type === 'dry') {
      noise(0.35, 0.18, 900);
      tone(330, 0.5, 0.14, { type: 'sine', slideTo: 220 });
    } else if (event.type === 'buy') {
      tone(520, 0.1, 0.25, { slideTo: 780 });
    }
  }

  return { unlock, play, setMuted(value) { muted = value; } };
}
