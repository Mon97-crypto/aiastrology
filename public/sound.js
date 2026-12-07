// Astaara's background music: a live raga soundscape, synthesised with Web Audio (no audio
// files, nothing to download, never the same twice). Four layers over one long reverb:
//   1. Tanpura: four strings plucked in the classic cycle, tuned to the raga (Pa, or Ma for
//      ragas without Pa), with a sweeping "jawari" buzz and slightly human timing.
//   2. Drone: a warm, slowly breathing shruti-box bed on Sa and Pa.
//   3. Bansuri: a breathy flute that improvises sparse phrases in the raga of the hour, gliding
//      between notes (meend) with delayed vibrato, then resting in long silences.
//   4. Singing bowl: an occasional temple-bowl strike with inharmonic partials.
// Ragas follow the traditional time of day: Bhairav at dawn, Bhimpalasi in the afternoon,
// Yaman in the evening, Malkauns late at night.
const SA = 138.59; // C#3, the most common tanpura tuning for a male/female blended range

const RAGAS = {
  bhairav: { name: 'Bhairav', notes: [0, 1, 4, 5, 7, 8, 11], rest: [0, 7, 8, 1], tanpura: 0.75 },        // dawn: komal Re and Dha
  bhimpalasi: { name: 'Bhimpalasi', notes: [0, 2, 3, 5, 7, 9, 10], rest: [0, 5, 3, 7], tanpura: 0.75 },  // afternoon
  yaman: { name: 'Yaman', notes: [0, 2, 4, 6, 7, 9, 11], rest: [0, 4, 11, 7], tanpura: 0.75 },           // evening: tivra Ma
  malkauns: { name: 'Malkauns', notes: [0, 3, 5, 8, 10], rest: [0, 5, 3], tanpura: 2 / 3 },              // night: no Pa, tanpura on Ma
};
export function ragaForHour(h) { return h >= 4 && h < 11 ? 'bhairav' : h >= 11 && h < 17 ? 'bhimpalasi' : h >= 17 && h < 21 ? 'yaman' : 'malkauns'; }

let ctx = null, master = null, verbIn = null, dryIn = null, noiseBuf = null;
let tanBus = null, fluteBus = null, bowlBus = null, padNodes = [];
let timer = null, on = false, raga = RAGAS.yaman;
let nextPluck = 0, step = 0, nextPhrase = 0, nextBowl = 0;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const hz = (semi, oct = 0) => SA * 2 ** (oct + semi / 12);

function impulse(seconds = 6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < ctx.sampleRate * 0.02 ? i / (ctx.sampleRate * 0.02) : 1);
    }
  }
  return buf;
}

function setup(context = null) {
  ctx = context || new (window.AudioContext || window.webkitAudioContext)();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.05; comp.release.value = 0.6;
  master = ctx.createGain(); master.gain.value = 0;
  // trim the sub-bass phone speakers cannot play anyway, so the flute and strings can be heard
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 75; hp.Q.value = 0.6;
  master.connect(hp); hp.connect(comp); comp.connect(ctx.destination);
  // one long hall reverb with a little pre-delay
  const pre = ctx.createDelay(1); pre.delayTime.value = 0.045;
  const verb = ctx.createConvolver(); verb.buffer = impulse();
  const wet = ctx.createGain(); wet.gain.value = 0.62;
  verbIn = ctx.createGain(); verbIn.connect(pre); pre.connect(verb); verb.connect(wet); wet.connect(master);
  dryIn = ctx.createGain(); dryIn.gain.value = 0.62; dryIn.connect(master);
  const bus = (dry, wetAmt) => { const g = ctx.createGain(); const d = ctx.createGain(); d.gain.value = dry; const w = ctx.createGain(); w.gain.value = wetAmt; g.connect(d); d.connect(dryIn); g.connect(w); w.connect(verbIn); return g; };
  tanBus = bus(0.85, 0.7); tanBus.gain.value = 0.75;
  fluteBus = bus(0.75, 1); fluteBus.gain.value = 0.55;
  bowlBus = bus(0.4, 1.2); bowlBus.gain.value = 0.22;
  // a soft feedback echo on the flute, like playing in a stone courtyard
  const echo = ctx.createDelay(2); echo.delayTime.value = 0.42; const fb = ctx.createGain(); fb.gain.value = 0.28; const eg = ctx.createGain(); eg.gain.value = 0.22;
  const elp = ctx.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 2400;
  fluteBus.connect(echo); echo.connect(elp); elp.connect(fb); fb.connect(echo); elp.connect(eg); eg.connect(verbIn);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
}

// ---- 2. the drone bed ----
function startPad() {
  stopPad();
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.6;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.045; const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 220;
  lfo.connect(lfoAmt); lfoAmt.connect(lp.frequency); lfo.start();
  const breathe = ctx.createGain(); breathe.gain.value = 0.03;
  const blfo = ctx.createOscillator(); blfo.frequency.value = 0.07; const bAmt = ctx.createGain(); bAmt.gain.value = 0.012; blfo.connect(bAmt); bAmt.connect(breathe.gain); blfo.start();
  lp.connect(breathe); breathe.connect(dryIn); breathe.connect(verbIn);
  const oscs = [];
  for (const [f, lvl] of [[SA / 2, 0.55], [SA / 2 * raga.tanpura * 2, 0.5], [SA, 0.45]]) {
    for (const cents of [-7, 6]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents;
      const g = ctx.createGain(); g.gain.value = 0.5 * lvl; o.connect(g); g.connect(lp); o.start(); oscs.push(o);
    }
  }
  padNodes = [...oscs, lfo, blfo, breathe];
}
function stopPad() { for (const n of padNodes) { try { n.stop ? n.stop() : n.disconnect(); } catch { /* already stopped */ } } padNodes = []; }

// ---- 1. tanpura ----
function pluck(freq, t, level = 0.2) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(level, t + 0.03);
  env.gain.exponentialRampToValueAtTime(level * 0.35, t + 1.8);
  env.gain.exponentialRampToValueAtTime(0.0006, t + 9);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
  lp.frequency.setValueAtTime(3600, t); lp.frequency.exponentialRampToValueAtTime(900, t + 7);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9;
  bp.frequency.setValueAtTime(freq * 16, t); bp.frequency.exponentialRampToValueAtTime(freq * 2.5, t + 6);
  const bpGain = ctx.createGain(); bpGain.gain.value = 1.3;
  const oscs = [0, 3, -4].map((cents) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = cents + rnd(-1.5, 1.5);
    o.connect(lp); o.connect(bp); o.start(t); o.stop(t + 9.5); return o;
  });
  lp.connect(env); bp.connect(bpGain); bpGain.connect(env); env.connect(tanBus);
  oscs[0].onended = () => env.disconnect();
}
const TAN_GAPS = [1.4, 1.35, 1.35, 1.9];

// ---- 3. bansuri ----
const FLUTE_WAVE = () => ctx.createPeriodicWave(new Float32Array([0, 1, 0.22, 0.09, 0.04, 0.015]), new Float32Array(6));
/** One legato phrase on a single breath: returns when it ends. */
function phrase(t0) {
  const notes = raga.notes;
  // a short melodic walk that starts near a resting note and comes home to one
  let deg = notes.indexOf(pick(raga.rest)); if (deg < 0) deg = 0;
  let oct = Math.random() < 0.7 ? 1 : 2;
  const len = Math.floor(rnd(4, 9));
  const seq = [];
  for (let i = 0; i < len; i++) {
    seq.push(hz(notes[deg], oct));
    const stepBy = pick([-1, -1, 1, 1, 1, 2, -2, 0]);
    deg += stepBy;
    if (deg >= notes.length) { deg -= notes.length; oct = Math.min(2, oct + 1); }
    if (deg < 0) { deg += notes.length; oct = Math.max(1, oct - 1); }
  }
  seq.push(hz(pick(raga.rest), oct)); // land on a resting note

  const o = ctx.createOscillator(); o.setPeriodicWave(FLUTE_WAVE());
  const vib = ctx.createOscillator(); vib.frequency.value = rnd(4.6, 5.6);
  const vibAmt = ctx.createGain(); vibAmt.gain.value = 0; vib.connect(vibAmt); vibAmt.connect(o.frequency);
  const env = ctx.createGain(); env.gain.value = 0;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2600;
  // breath: filtered noise riding the same envelope
  const nz = ctx.createBufferSource(); nz.buffer = noiseBuf; nz.loop = true;
  const nbp = ctx.createBiquadFilter(); nbp.type = 'bandpass'; nbp.Q.value = 1.4; nbp.frequency.value = seq[0] * 2;
  const ng = ctx.createGain(); ng.gain.value = 0.05;
  o.connect(tone); tone.connect(env); nz.connect(nbp); nbp.connect(ng); ng.connect(env); env.connect(fluteBus);

  let t = t0;
  o.frequency.setValueAtTime(seq[0] * 0.985, t); // scoop up into the first note
  o.frequency.setTargetAtTime(seq[0], t, 0.06);
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.55, t + 0.35);
  seq.forEach((f, i) => {
    const last = i === seq.length - 1;
    const dur = last ? rnd(2.4, 4) : pick([0.55, 0.7, 0.9, 1.2, 1.6, 2.2]);
    if (i > 0) {
      const glide = Math.random() < 0.45 ? rnd(0.12, 0.3) : 0.03; // meend or a clean step
      o.frequency.setTargetAtTime(f, t, glide / 3);
      nbp.frequency.setTargetAtTime(f * 2, t, 0.05);
      env.gain.setTargetAtTime(glide > 0.05 ? 0.5 : 0.38, t, 0.02); // a tiny articulation dip
      env.gain.setTargetAtTime(rnd(0.48, 0.6), t + 0.06, 0.08);
    }
    // vibrato blooms only on longer notes, after the note settles
    vibAmt.gain.setTargetAtTime(0, t, 0.02);
    if (dur > 1) vibAmt.gain.setTargetAtTime(f * 0.0065, t + 0.45, 0.25);
    t += dur;
  });
  env.gain.setTargetAtTime(0, t - 0.6, 0.45);
  const end = t + 2;
  o.start(t0); vib.start(t0); nz.start(t0); o.stop(end); vib.stop(end); nz.stop(end);
  o.onended = () => env.disconnect();
  return t;
}

// ---- 4. singing bowl ----
function bowl(t) {
  const f = pick([hz(0, 2), hz(7, 1), hz(0, 3)]);
  [[1, 1, 11], [2.756, 0.45, 7], [5.404, 0.22, 4.5], [8.933, 0.1, 3]].forEach(([ratio, amp, decay]) => {
    for (const beat of [0, 1.3]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * ratio + beat;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18 * amp, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g); g.connect(bowlBus); o.start(t); o.stop(t + decay + 0.1); o.onended = () => g.disconnect();
    }
  });
}

function schedule(horizon = null) {
  const now = ctx.currentTime;
  const until = horizon ?? now + 0.8;
  const cycle = [SA * raga.tanpura, SA, SA, SA / 2];
  while (nextPluck < until) {
    pluck(cycle[step % 4], nextPluck, step % 4 === 3 ? 0.15 : 0.19);
    nextPluck += TAN_GAPS[step % 4] + rnd(-0.04, 0.05);
    step++;
  }
  while (nextPhrase < until) nextPhrase = phrase(Math.max(nextPhrase, now + 0.1)) + rnd(3.5, 9);
  while (nextBowl < until) { bowl(Math.max(nextBowl, now + 0.1)); nextBowl = Math.max(nextBowl, now) + rnd(22, 45); }
}

function localHour() { return new Date().getHours(); }

export function startTanpura() {
  if (on) return;
  if (!ctx) setup();
  ctx.resume();
  on = true;
  raga = RAGAS[ragaForHour(localHour())];
  startPad();
  const now = ctx.currentTime;
  nextPluck = now + 0.15; step = 0;
  nextPhrase = now + rnd(5, 8); // let the tanpura settle before the flute enters
  nextBowl = now + 1.2;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0.42, now + 5);
  timer = setInterval(schedule, 200);
  schedule();
}

export function stopTanpura(fade = 1.5) {
  if (!on || !ctx) return;
  on = false;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0, now + fade);
  clearInterval(timer);
  setTimeout(() => { if (!on) { stopPad(); ctx.suspend(); } }, fade * 1000 + 200);
}

export const tanpuraOn = () => on;
export const currentRaga = () => raga.name;

// Pause quietly when the app goes to the background, and come back when it returns.
let pausedByHide = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && on) { pausedByHide = true; stopTanpura(0.6); }
  else if (!document.hidden && pausedByHide) { pausedByHide = false; startTanpura(); }
});

/** Renders `seconds` of a raga offline (faster than real time), for previews and tests. */
export async function renderPreview(ragaKey = 'yaman', seconds = 30, sampleRate = 44100) {
  const saved = { ctx, master, verbIn, dryIn, noiseBuf, tanBus, fluteBus, bowlBus, padNodes, raga, nextPluck, step, nextPhrase, nextBowl };
  try {
    setup(new OfflineAudioContext(2, Math.floor(sampleRate * seconds), sampleRate));
    raga = RAGAS[ragaKey]; startPad();
    nextPluck = 0.15; step = 0; nextPhrase = 3; nextBowl = 1.2;
    master.gain.setValueAtTime(0, 0); master.gain.linearRampToValueAtTime(0.42, 3);
    master.gain.setValueAtTime(0.42, seconds - 3); master.gain.linearRampToValueAtTime(0, seconds);
    schedule(seconds - 2);
    return await ctx.startRendering();
  } finally { ({ ctx, master, verbIn, dryIn, noiseBuf, tanBus, fluteBus, bowlBus, padNodes, raga, nextPluck, step, nextPhrase, nextBowl } = saved); }
}
