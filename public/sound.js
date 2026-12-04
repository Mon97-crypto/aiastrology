// Ambient tanpura, synthesised live with Web Audio — no audio files to download.
// Classic four-string cycle: mandra Pa, Sa, Sa, kharaj Sa (tuned near C#, 136.1 Hz "Om").
// Each pluck is a bright sawtooth through a sweeping band-pass (the jawari "buzz"),
// a slow amplitude decay, and a long generated reverb.
const SA = 136.1;
const CYCLE = [SA * 0.75, SA, SA, SA / 2];
const GAPS = [1.15, 1.15, 1.25, 1.65]; // seconds after each pluck

let ctx = null;
let master = null;
let bus = null;
let timer = null;
let nextTime = 0;
let step = 0;
let on = false;

function impulse(seconds = 3.5) {
  const len = ctx.sampleRate * seconds;
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  return buf;
}

function setup() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  const verb = ctx.createConvolver(); verb.buffer = impulse();
  const wet = ctx.createGain(); wet.gain.value = 0.55; verb.connect(wet); wet.connect(master);
  const dry = ctx.createGain(); dry.gain.value = 0.7; dry.connect(master);
  bus = ctx.createGain(); bus.connect(dry); bus.connect(verb);
  // A very soft continuous bed so the silence between plucks never feels empty.
  [SA / 2, SA, SA * 1.5].forEach((f, i) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.value = [0.05, 0.03, 0.015][i];
    o.connect(g); g.connect(bus); o.start();
  });
}

function pluck(freq, t) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.32, t + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0008, t + 6.5);

  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(1400, t + 5);

  // Jawari: a resonant band-pass that sweeps down through the overtones, giving the buzzing shimmer.
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 7;
  bp.frequency.setValueAtTime(freq * 18, t); bp.frequency.exponentialRampToValueAtTime(freq * 3, t + 4.5);
  const bpGain = ctx.createGain(); bpGain.gain.value = 1.6;

  const oscs = [0, 4, -3].map((cents) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = cents;
    o.connect(lp); o.connect(bp); o.start(t); o.stop(t + 7);
    return o;
  });
  lp.connect(env); bp.connect(bpGain); bpGain.connect(env); env.connect(bus);
  oscs[0].onended = () => env.disconnect();
}

function schedule() {
  while (nextTime < ctx.currentTime + 0.6) {
    pluck(CYCLE[step % 4], nextTime);
    nextTime += GAPS[step % 4];
    step++;
  }
}

export function startTanpura() {
  if (on) return;
  if (!ctx) setup();
  ctx.resume();
  on = true;
  nextTime = ctx.currentTime + 0.1;
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 4);
  timer = setInterval(schedule, 200);
  schedule();
}

export function stopTanpura(fade = 1.5) {
  if (!on || !ctx) return;
  on = false;
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
  clearInterval(timer);
  setTimeout(() => { if (!on) ctx.suspend(); }, fade * 1000 + 200);
}

export const tanpuraOn = () => on;
