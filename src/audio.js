// Synthesized sounds, so there are no audio files to load.
//
// Each event is placed left or right, then goes straight to the mix and also,
// quieter, through the cave's echo. Notes ring on in that echo and overlap, so
// they all come from A major. Only the leak is meant to sound wrong.

// How each gem sounds when struck, in the order of GEMS. `ring` is seconds and
// `grit` is how bright the scrape of the pick is, in Hz. `parts` are the pitches
// heard at once, as [multiple of `pitch`, loudness]. Uneven multiples sound like
// stone, glass or metal; whole ones sound like a flute. `loud` evens out a
// voice that would drown the others, and `bend` is where its pitch slides to.
const VOICES = [
  { pitch: 210, ring: 0.17, grit: 1800, parts: [[1, 1], [2.7, 0.35], [5.2, 0.15]] }, // a hollow shell
  { pitch: 170, ring: 0.1, grit: 1100, parts: [[1, 1], [2, 0.2], [3.1, 0.08]] }, // soft resin
  { pitch: 230, ring: 0.17, grit: 900, bend: 1.3, parts: [[1, 1], [2.1, 0.25]] }, // a drop of water
  { pitch: 150, ring: 0.13, grit: 2600, parts: [[1, 1], [1.41, 0.6], [2.9, 0.4], [4.3, 0.2]] }, // rough iron
  { pitch: 160, ring: 0.09, grit: 700, parts: [[1, 1], [2.2, 0.2]] }, // damp earth
  { pitch: 330, ring: 0.2, grit: 3800, parts: [[1, 1], [2.76, 0.4], [5.4, 0.2]] }, // thin glass
  { pitch: 290, ring: 0.22, grit: 5000, parts: [[1, 1], [2.32, 0.5], [4.25, 0.35], [6.6, 0.15]] }, // ice
  { pitch: 220, ring: 0.4, grit: 3000, loud: 0.6, parts: [[1, 1], [2, 0.5], [2.4, 0.45], [3, 0.25], [4.5, 0.2]] }, // a bell
  { pitch: 185, ring: 0.15, grit: 2400, parts: [[1, 1], [2, 0.5], [3.5, 0.35], [7, 0.12]] }, // a machine's casing
  { pitch: 125, ring: 0.18, grit: 1500, parts: [[1, 1], [1.9, 0.45], [3.3, 0.2]] }, // heavy coal
];

const LEVEL = 0.5;
const ATTACK = 0.002; // starting any faster clicks
const SCALE = [0, 2, 4, 7, 9];
const TOP = 14; // the highest step a combo climbs to

const vary = (amount) => 1 + (Math.random() * 2 - 1) * amount;
const note = (root, semitones) => root * 2 ** (semitones / 12);

/** The pitch of a combo's latest hit. Past the top it wanders down and back, as one high note repeated is tiring. */
function comboNote(combo) {
  let step = combo - 1;
  if (step > TOP) {
    const along = (step - TOP) % 8;
    step = TOP - Math.min(along, 8 - along);
  }
  return note(220, SCALE[step % 5] + 12 * Math.floor(step / 5));
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let mix = null;
  let echo = null;
  let hiss = null;
  let out = null; // where the event being played goes
  let muted = false;
  let lastDrone = 0;

  // Browsers only allow sound after the player interacts with the page.
  function unlock() {
    if (!ctx && window.AudioContext) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : LEVEL;
      master.connect(ctx.destination);
      // Holds down busy moments, when drones, combos and a break all overlap.
      mix = ctx.createDynamicsCompressor();
      mix.threshold.value = -14;
      mix.knee.value = 10;
      mix.ratio.value = 10;
      mix.attack.value = 0.002;
      mix.release.value = 0.18;
      mix.connect(master);
      echo = ctx.createConvolver();
      echo.buffer = cave();
      echo.connect(mix);
      hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx?.state === 'suspended') ctx.resume();
  }

  /** The cave's answer to a single click: noise that fades and grows duller, different in each ear. */
  function cave() {
    const seconds = 2.2;
    const gap = 0.03; // the walls are some way off
    const buffer = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let ear = 0; ear < 2; ear++) {
      const data = buffer.getChannelData(ear);
      let smooth = 0;
      for (let i = Math.floor(gap * ctx.sampleRate); i < data.length; i++) {
        const along = i / data.length;
        smooth += (Math.random() * 2 - 1 - smooth) * (0.5 * (1 - along) ** 2 + 0.03);
        data[i] = smooth * Math.exp(-6 * along);
      }
    }
    return buffer;
  }

  /** Send what follows to a place from -1, left, to 1, right. `far` is how much of it echoes. */
  function place(pan, far) {
    out = ctx.createStereoPanner();
    out.pan.value = pan;
    out.connect(mix);
    const send = ctx.createGain();
    send.gain.value = far;
    out.connect(send).connect(echo);
  }

  /** Swell, then cut off. */
  function swell(gain, t, length, volume) {
    gain.setValueAtTime(0.001, t);
    gain.exponentialRampToValueAtTime(volume, t + length * 0.95);
    gain.linearRampToValueAtTime(0, t + length);
  }

  /** Jump up, then fade. `left` is the share of the volume that remains near the end. */
  function fade(gain, t, length, volume, left) {
    gain.setValueAtTime(0, t);
    gain.linearRampToValueAtTime(volume, t + ATTACK);
    gain.exponentialRampToValueAtTime(volume * left, t + length * 0.95);
    gain.linearRampToValueAtTime(0, t + length);
  }

  function tone(freq, length, volume, { type = 'triangle', slideTo = freq, delay = 0, rise = false } = {}) {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    if (rise) swell(gain.gain, t, length, volume);
    else fade(gain.gain, t, length, volume, 0.003);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length);
  }

  function noise(length, volume, cutoff, { slideTo = cutoff, delay = 0 } = {}) {
    const t = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = hiss;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff, t);
    filter.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    fade(gain.gain, t, length, volume, 0.05); // hiss that fades as fast as a note is lost
    source.connect(filter).connect(gain).connect(out);
    source.start(t, Math.random() * (hiss.duration - length), length);
  }

  const chord = (root, notes, length, volume, { gap = 0.07, delay = 0, type } = {}) => {
    notes.forEach((n, i) => tone(note(root, n), length, volume, { type, delay: delay + i * gap }));
  };

  /** A blow to the gem. No two are quite alike, as if each lands somewhere new. */
  function knock(voice, volume, { pitch = 1, ring = 1, grit = 1, dull = false } = {}) {
    const freq = voice.pitch * pitch * vary(0.04);
    const loud = volume * (voice.loud ?? 1) * vary(0.12);
    (dull ? voice.parts.slice(0, 1) : voice.parts).forEach(([multiple, part], i) => {
      const length = (voice.ring * ring) / (1 + i * 0.35);
      const share = i ? part * vary(0.35) : part;
      tone(freq * multiple, length, loud * share, { type: 'sine', slideTo: freq * multiple * (voice.bend ?? 0.94) });
    });
    tone(130 * vary(0.06), 0.09, loud * 0.9, { type: 'sine', slideTo: 55 }); // the weight behind it
    noise(0.045, loud * 0.7, (dull ? 600 : voice.grit) * grit * vary(0.15));
  }

  /** Bits of the gem ringing as they scatter. */
  function debris(voice, count, seconds, volume) {
    for (let i = 0; i < count; i++) {
      const delay = 0.04 + Math.random() ** 1.6 * seconds;
      const freq = Math.min(voice.pitch * (6 + Math.random() * 12), 6500);
      tone(freq, 0.05 + Math.random() * 0.12, volume * (1 - delay / (seconds * 1.4)), { type: 'sine', delay });
    }
  }

  function playStep({ kind, count }) {
    if (kind === 'wind') noise(0.03, 0.25, 1500 + count * 120); // a ratchet, tightening
    else tone(note(330, SCALE[count - 1]), 0.3, 0.16, { type: 'sine' });
  }

  function playTap(event, voice) {
    if (event.moss !== null) {
      noise(0.14 * vary(0.2), 0.7, 480 * vary(0.2)); // a damp scrape
    } else if (event.weak) {
      const freq = comboNote(event.combo);
      const dull = event.scale < 1;
      tone(freq, 0.4, 0.5);
      tone(freq * 2, 0.25, 0.18, { type: 'sine' });
      knock(voice, 0.42, { dull, grit: 1.4 });
    } else if (event.scale < 1) {
      knock(voice, 0.42, { pitch: 0.75, ring: 0.6, dull: true }); // this gem resists taps
    } else {
      knock(voice, 0.46);
    }
  }

  // Each sound that is not a tap: how much of it echoes, then how to play it.
  const SOUNDS = {
    drone: [0.15, ({ scale }) => {
      if (scale < 1) tone(1500 * vary(0.08), 0.12, 0.05, { type: 'sine', slideTo: 2300 }); // glancing off
      else tone(620 * vary(0.1), 0.07, 0.055, { slideTo: 280 });
    }],
    burst: [0.4, () => {
      noise(0.35, 0.5, 2600, { slideTo: 900 });
      chord(440, [0, 4, 7], 0.6, 0.17, { gap: 0.02 });
    }],
    echo: [0.5, () => tone(1320, 0.25, 0.1, { type: 'sine', delay: 0.08 })],
    moss: [0.2, () => noise(0.25, 0.12, 380)],
    wound: [0.3, () => {
      tone(110, 0.55, 0.22, { type: 'sawtooth', slideTo: 440 });
      tone(220, 0.55, 0.24, { type: 'sine', slideTo: 880 });
    }],
    tide: [0.5, () => noise(0.7, 0.14, 350, { slideTo: 900 })],
    fracture: [0.5, (event, voice) => {
      // A few snaps, then the chunk comes away.
      [0, 0.035, 0.08].forEach((delay, i) => noise(0.05, 0.6 - i * 0.12, voice.grit * vary(0.3), { delay }));
      noise(0.45, 0.55, 1100, { slideTo: 250, delay: 0.03 });
      tone(115, 0.5, 0.6, { type: 'sine', slideTo: 42 });
      knock(voice, 0.35, { pitch: 0.7, ring: 2 });
      debris(voice, 5, 0.35, 0.05);
    }],
    break: [0.6, ({ mastery, quick }, voice) => {
      noise(0.09, 0.8, voice.grit * 1.3);
      noise(1, 0.75, 2200, { slideTo: 220 });
      tone(95, 0.9, 0.8, { type: 'sine', slideTo: 30 });
      knock(voice, 0.4, { pitch: 0.6, ring: 3 });
      debris(voice, 16, 0.9, 0.07);
      chord(440, [0, 4, 7, 12], 0.7, 0.2, { delay: 0.14 });
      if (mastery !== null) chord(440, [12, 16, 19, 24], 1, 0.18, { type: 'sine', delay: 0.45, gap: 0.12 });
      if (quick) chord(440, [16, 19, 24], 0.5, 0.16, { delay: 0.4 });
    }],
    lightning: [0.5, () => {
      noise(0.26, 1.2, 5200, { slideTo: 1200 });
      tone(1400, 0.16, 0.18, { type: 'sawtooth', slideTo: 180 });
    }],
    leak: [0.6, () => { // something is wrong with this one
      tone(110, 1.1, 0.4, { slideTo: 82 });
      tone(165, 1.1, 0.18, { type: 'sine', slideTo: 156 });
    }],
    find: [0.8, () => {
      chord(220, [0, 7, 12, 16, 19, 24], 1.8, 0.16, { type: 'sine', delay: 0.5, gap: 0.13 });
      chord(440, [0, 7, 12, 16, 19, 24], 0.9, 0.05, { delay: 0.5, gap: 0.13 });
    }],
    // The machine winds up until it strikes.
    charge: [0.12, ({ seconds, power }) => {
      tone(55, seconds, 0.06 + power * 0.12, { type: 'sawtooth', slideTo: 55 + power * 110, rise: true });
      tone(220, seconds, 0.04 + power * 0.07, { type: 'sine', slideTo: 440 + power * 660, rise: true });
    }],
    clamp: [0.2, () => {
      noise(0.03, 0.5, 2600);
      noise(0.12, 0.4, 1100 * vary(0.1));
      tone(140, 0.18, 0.45, { type: 'sine', slideTo: 55 });
    }],
    strike: [0.35, ({ power }) => {
      noise(0.04, 0.6, 3200);
      noise(0.3 + power * 0.5, 0.4 + power * 0.4, 1600, { slideTo: 300 });
      tone(95, 0.4 + power * 0.5, 0.75, { type: 'sine', slideTo: 32 });
      chord(440, [0, 7, 12, 19].slice(0, power < 0.5 ? 2 : 4), 1, 0.19, { type: 'sine', delay: 0.06 });
    }],
    craft: [0.35, () => {
      noise(0.15, 0.4, 2600);
      chord(440, [0, 7, 12, 19], 0.6, 0.2, { gap: 0.08 });
    }],
    coat: [0.3, () => {
      noise(0.45, 0.3, 1100, { slideTo: 2000 }); // brushed on
      chord(330, [0, 5, 9], 0.5, 0.17, { type: 'sine' });
    }],
    dry: [0.3, () => {
      noise(0.35, 0.18, 900);
      tone(330, 0.5, 0.14, { type: 'sine', slideTo: 220 });
    }],
    buy: [0.12, () => chord(440, [7, 12], 0.13, 0.17, { gap: 0.055 })],
  };

  /** Play an event on a gem, by its position in GEMS. `pan` runs from -1, left, to 1, right. */
  function play(event, { gem = 0, pan = 0 } = {}) {
    if (!ctx || muted) return;
    const voice = VOICES[gem];
    if (event.type === 'tap') {
      place(pan, 0.16);
      if (event.step) playStep(event.step);
      playTap(event, voice);
      return;
    }
    if (!SOUNDS[event.type]) return;
    if (event.type === 'drone') {
      if (ctx.currentTime - lastDrone <= 0.3) return;
      lastDrone = ctx.currentTime;
      pan = Math.random() * 1.2 - 0.6; // they fly all round the gem
    }
    const [far, sound] = SOUNDS[event.type];
    place(pan, far);
    if (event.step) playStep(event.step); // lightning counts as a hit too
    sound(event, voice);
  }

  function setMuted(value) {
    muted = value;
    // Turning the mix down also stops what is still ringing.
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : LEVEL, ctx.currentTime, 0.015);
  }

  return { unlock, play, setMuted };
}
