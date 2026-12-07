// Astaara's background music: bansuri flute only, synthesised live with Web Audio (no audio
// files, nothing to download, never the same twice). A breathy lead flute improvises phrases in
// the raga of the hour, gliding between notes (meend) with vibrato that blooms on long notes;
// now and then a second, lower flute answers it. Both sit in a long hall reverb with a soft
// courtyard echo. Ragas follow the traditional time of day: Bhairav at dawn, Bhimpalasi in the
// afternoon, Yaman in the evening, Malkauns late at night.
const SA = 138.59; // C#3

const RAGAS = {
  bhairav: { name: 'Bhairav', notes: [0, 1, 4, 5, 7, 8, 11], rest: [0, 7, 8, 1] },      // dawn: komal Re and Dha
  bhimpalasi: { name: 'Bhimpalasi', notes: [0, 2, 3, 5, 7, 9, 10], rest: [0, 5, 3, 7] }, // afternoon
  yaman: { name: 'Yaman', notes: [0, 2, 4, 6, 7, 9, 11], rest: [0, 4, 11, 7] },          // evening: tivra Ma
  malkauns: { name: 'Malkauns', notes: [0, 3, 5, 8, 10], rest: [0, 5, 3] },              // night
};
export function ragaForHour(h) { return h >= 4 && h < 11 ? 'bhairav' : h >= 11 && h < 17 ? 'bhimpalasi' : h >= 17 && h < 21 ? 'yaman' : 'malkauns'; }

let ctx = null, master = null, verbIn = null, dryIn = null, noiseBuf = null, fluteBus = null, wave = null;
let timer = null, on = false, raga = RAGAS.yaman;
let nextPhrase = 0, phraseCount = 0;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const hz = (semi, oct = 0) => SA * 2 ** (oct + semi / 12);

function impulse(seconds = 6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * (i < ctx.sampleRate * 0.02 ? i / (ctx.sampleRate * 0.02) : 1);
  }
  return buf;
}

function setup(context = null) {
  ctx = context || new (window.AudioContext || window.webkitAudioContext)();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.05; comp.release.value = 0.6;
  master = ctx.createGain(); master.gain.value = 0;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120; hp.Q.value = 0.6;
  master.connect(hp); hp.connect(comp); comp.connect(ctx.destination);
  // one long hall reverb with a little pre-delay
  const pre = ctx.createDelay(1); pre.delayTime.value = 0.05;
  const verb = ctx.createConvolver(); verb.buffer = impulse();
  const wet = ctx.createGain(); wet.gain.value = 0.7;
  verbIn = ctx.createGain(); verbIn.connect(pre); pre.connect(verb); verb.connect(wet); wet.connect(master);
  dryIn = ctx.createGain(); dryIn.gain.value = 0.6; dryIn.connect(master);
  fluteBus = ctx.createGain(); fluteBus.gain.value = 0.9;
  const dry = ctx.createGain(); dry.gain.value = 0.75; fluteBus.connect(dry); dry.connect(dryIn);
  const send = ctx.createGain(); send.gain.value = 1; fluteBus.connect(send); send.connect(verbIn);
  // a soft feedback echo, like playing in a stone courtyard
  const echo = ctx.createDelay(2); echo.delayTime.value = 0.42; const fb = ctx.createGain(); fb.gain.value = 0.3; const eg = ctx.createGain(); eg.gain.value = 0.26;
  const elp = ctx.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 2400;
  fluteBus.connect(echo); echo.connect(elp); elp.connect(fb); fb.connect(echo); elp.connect(eg); eg.connect(verbIn);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  wave = ctx.createPeriodicWave(new Float32Array([0, 1, 0.22, 0.09, 0.04, 0.015]), new Float32Array(6));
}

/** One legato phrase on a single breath. Returns the time it ends. */
function phrase(t0, { low = false, level = 0.55 } = {}) {
  const notes = raga.notes;
  let deg = notes.indexOf(pick(raga.rest)); if (deg < 0) deg = 0;
  let oct = low ? 0 : Math.random() < 0.7 ? 1 : 2;
  const lo = low ? 0 : 1, hi = low ? 1 : 2;
  const len = Math.floor(low ? rnd(3, 6) : rnd(5, 10));
  const seq = [];
  for (let i = 0; i < len; i++) {
    seq.push(hz(notes[deg], oct));
    deg += pick([-1, -1, 1, 1, 1, 2, -2, 0]);
    if (deg >= notes.length) { deg -= notes.length; oct = Math.min(hi, oct + 1); }
    if (deg < 0) { deg += notes.length; oct = Math.max(lo, oct - 1); }
  }
  seq.push(hz(pick(raga.rest), oct)); // land on a resting note

  const o = ctx.createOscillator(); o.setPeriodicWave(wave);
  const vib = ctx.createOscillator(); vib.frequency.value = rnd(4.6, 5.6);
  const vibAmt = ctx.createGain(); vibAmt.gain.value = 0; vib.connect(vibAmt); vibAmt.connect(o.frequency);
  const env = ctx.createGain(); env.gain.value = 0;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = low ? 1700 : 2600;
  const nz = ctx.createBufferSource(); nz.buffer = noiseBuf; nz.loop = true; // breath
  const nbp = ctx.createBiquadFilter(); nbp.type = 'bandpass'; nbp.Q.value = 1.4; nbp.frequency.value = seq[0] * 2;
  const ng = ctx.createGain(); ng.gain.value = low ? 0.035 : 0.05;
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) pan.pan.value = low ? -0.25 : rnd(-0.1, 0.15);
  o.connect(tone); tone.connect(env); nz.connect(nbp); nbp.connect(ng); ng.connect(env);
  if (pan) { env.connect(pan); pan.connect(fluteBus); } else env.connect(fluteBus);

  let t = t0;
  o.frequency.setValueAtTime(seq[0] * 0.985, t); // scoop up into the first note
  o.frequency.setTargetAtTime(seq[0], t, 0.06);
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(level, t + 0.35);
  seq.forEach((f, i) => {
    const last = i === seq.length - 1;
    const dur = last ? rnd(2.4, 4.2) : pick(low ? [0.9, 1.2, 1.6, 2.2] : [0.5, 0.7, 0.9, 1.2, 1.6, 2.2]);
    if (i > 0) {
      const glide = Math.random() < 0.45 ? rnd(0.12, 0.3) : 0.03; // meend or a clean step
      o.frequency.setTargetAtTime(f, t, glide / 3);
      nbp.frequency.setTargetAtTime(f * 2, t, 0.05);
      env.gain.setTargetAtTime(level * (glide > 0.05 ? 0.9 : 0.7), t, 0.02); // a tiny articulation dip
      env.gain.setTargetAtTime(level * rnd(0.88, 1.08), t + 0.06, 0.08);
    }
    vibAmt.gain.setTargetAtTime(0, t, 0.02);
    if (dur > 1) vibAmt.gain.setTargetAtTime(f * 0.0065, t + 0.45, 0.25); // vibrato blooms on long notes
    t += dur;
  });
  env.gain.setTargetAtTime(0, t - 0.6, 0.45);
  const end = t + 2;
  o.start(t0); vib.start(t0); nz.start(t0); o.stop(end); vib.stop(end); nz.stop(end);
  o.onended = () => env.disconnect();
  return t;
}

function schedule(horizon = null) {
  const now = ctx.currentTime;
  const until = horizon ?? now + 0.8;
  while (nextPhrase < until) {
    const start = Math.max(nextPhrase, now + 0.1);
    let end = phrase(start);
    phraseCount++;
    // every few phrases a lower flute answers, overlapping the lead's last note
    if (phraseCount % 3 === 0) end = Math.max(end, phrase(end - 1.2, { low: true, level: 0.42 }));
    nextPhrase = end + rnd(1.6, 4.2);
  }
}

export function startMusic() {
  if (on) return;
  if (!ctx) setup();
  ctx.resume();
  on = true;
  raga = RAGAS[ragaForHour(new Date().getHours())];
  const now = ctx.currentTime;
  nextPhrase = now + 0.6; phraseCount = 0;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0.5, now + 3);
  timer = setInterval(schedule, 200);
  schedule();
}

export function stopMusic(fade = 1.5) {
  if (!on || !ctx) return;
  on = false;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0, now + fade);
  clearInterval(timer);
  setTimeout(() => { if (!on) ctx.suspend(); }, fade * 1000 + 200);
}

export const musicOn = () => on;
export const currentRaga = () => raga.name;
// Older names, kept so nothing else has to change.
export { startMusic as startTanpura, stopMusic as stopTanpura, musicOn as tanpuraOn };

// Pause quietly when the app goes to the background, and come back when it returns.
let pausedByHide = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && on) { pausedByHide = true; stopMusic(0.6); }
  else if (!document.hidden && pausedByHide) { pausedByHide = false; startMusic(); }
});

/** Renders `seconds` of a raga offline (faster than real time), for previews and tests. */
export async function renderPreview(ragaKey = 'yaman', seconds = 30, sampleRate = 44100) {
  const saved = { ctx, master, verbIn, dryIn, noiseBuf, fluteBus, wave, raga, nextPhrase, phraseCount };
  try {
    setup(new OfflineAudioContext(2, Math.floor(sampleRate * seconds), sampleRate));
    raga = RAGAS[ragaKey];
    nextPhrase = 0.4; phraseCount = 0;
    master.gain.setValueAtTime(0, 0); master.gain.linearRampToValueAtTime(0.5, 2);
    master.gain.setValueAtTime(0.5, seconds - 3); master.gain.linearRampToValueAtTime(0, seconds);
    schedule(seconds - 3);
    return await ctx.startRendering();
  } finally { ({ ctx, master, verbIn, dryIn, noiseBuf, fluteBus, wave, raga, nextPhrase, phraseCount } = saved); }
}
