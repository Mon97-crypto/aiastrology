// Astaara luxe layer: gold-leaf flakes drifting through the sky, a light that follows your
// finger (or drifts on its own) across every gold surface, and the ornaments that hang
// beside the palace window. One small rAF loop; everything stops for reduced motion.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;

// ---------- 1. Moving light on gold ----------
// --lx / --ly (0–100) feed the foil gradients in CSS, so the gold "catches" the light.
let lx = 50, ly = 30, tx = 50, ty = 30, lastInput = 0;
function onPoint(x, y) { tx = x; ty = y; lastInput = performance.now(); }

// ---------- 2. Gold-leaf flakes ----------
// Each flake is an irregular quad of beaten gold that tumbles in 3D: its width follows
// cos(spin), and it flashes bright when it faces the viewer.
let back, bctx, front, fctx, W = 0, H = 0, DPR = 1;
const flakes = [];
function shape() {
  const n = 4 + ((Math.random() * 2) | 0);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
    const r = 0.6 + Math.random() * 0.5;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}
function newFlake(anywhere, layer) {
  return {
    layer, x: Math.random() * W, y: anywhere ? Math.random() * H : -20,
    size: layer === 'front' ? 5 + Math.random() * 5 : 2.5 + Math.random() * 4.5,
    vy: (layer === 'front' ? 9 : 5) + Math.random() * 9, sway: Math.random() * Math.PI * 2, swayAmp: 10 + Math.random() * 22,
    spin: Math.random() * Math.PI * 2, spinV: (Math.random() * 1.6 + 0.6) * (Math.random() < 0.5 ? -1 : 1),
    rot: Math.random() * Math.PI, rotV: (Math.random() - 0.5) * 0.6, pts: shape(),
  };
}
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
  for (const c of [back, front]) { c.width = W * DPR; c.height = H * DPR; c.style.width = `${W}px`; c.style.height = `${H}px`; }
  bctx.setTransform(DPR, 0, 0, DPR, 0, 0); fctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const lowEnd = (navigator.deviceMemory || 4) <= 2 || (navigator.hardwareConcurrency || 8) <= 4;
  const nBack = Math.round(Math.min(26, (W * H) / 26000) * (lowEnd ? 0.5 : 1));
  const nFront = lowEnd ? 2 : 4;
  flakes.length = 0;
  for (let i = 0; i < nBack; i++) flakes.push(newFlake(true, 'back'));
  for (let i = 0; i < nFront; i++) flakes.push(newFlake(true, 'front'));
}

function drawFlake(ctx, f) {
  const face = Math.cos(f.spin);                 // −1..1: which side faces us
  const shine = Math.pow(Math.abs(face), 6);     // a sharp flash when flat to the viewer
  ctx.save();
  ctx.translate(f.x + Math.sin(f.sway) * f.swayAmp, f.y);
  ctx.rotate(f.rot);
  ctx.scale(f.size * Math.max(0.12, Math.abs(face)), f.size);
  const g = ctx.createLinearGradient(-1, -1, 1, 1);
  const l = 52 + shine * 38;
  g.addColorStop(0, `hsl(44, 85%, ${Math.min(96, l + 18)}%)`);
  g.addColorStop(0.5, `hsl(40, 70%, ${l}%)`);
  g.addColorStop(1, `hsl(34, 65%, ${Math.max(22, l - 24)}%)`);
  ctx.fillStyle = g;
  ctx.globalAlpha = f.layer === 'front' ? 0.85 : 0.55 + shine * 0.45;
  if (shine > 0.5) { ctx.shadowColor = 'rgba(255, 236, 180, .9)'; ctx.shadowBlur = 10 * shine; }
  ctx.beginPath();
  f.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

let last = performance.now();
let lastLight = 0, shownX = -1, shownY = -1;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  // Light: follow input, or drift in a slow figure-eight when nobody is touching.
  if (now - lastInput > 2500) { tx = 50 + Math.sin(now / 5200) * 38; ty = 32 + Math.sin(now / 3700) * 22; }
  lx += (tx - lx) * Math.min(1, dt * 3); ly += (ty - ly) * Math.min(1, dt * 3);
  // Restyling every gold surface is the expensive part, so move the light ~12 times a second
  // and only when it has visibly moved.
  if (now - lastLight > 80 && (Math.abs(lx - shownX) > 0.4 || Math.abs(ly - shownY) > 0.4)) {
    lastLight = now; shownX = lx; shownY = ly;
    root.style.setProperty('--lx', `${lx.toFixed(1)}%`);
    root.style.setProperty('--ly', `${ly.toFixed(1)}%`);
  }

  bctx.clearRect(0, 0, W, H); fctx.clearRect(0, 0, W, H);
  for (const f of flakes) {
    f.y += f.vy * dt; f.sway += dt * 0.9; f.spin += f.spinV * dt; f.rot += f.rotV * dt;
    if (f.y > H + 20) Object.assign(f, newFlake(false, f.layer));
    drawFlake(f.layer === 'front' ? fctx : bctx, f);
  }
  if (!document.hidden) requestAnimationFrame(frame);
}

// ---------- 3. Ornaments: a star lantern and a crescent with a bell ----------
const GOLD = '<linearGradient id="og" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c1"/><stop offset=".45" stop-color="#e2b95f"/><stop offset=".75" stop-color="#9c6f24"/><stop offset="1" stop-color="#f2d58c"/></linearGradient>';
export const ORNAMENTS = {
  lantern: `<svg viewBox="0 0 60 120" aria-hidden="true"><defs>${GOLD}<radialGradient id="ruby" cx=".35" cy=".3"><stop offset="0" stop-color="#ff9a8a"/><stop offset=".5" stop-color="#b3192f"/><stop offset="1" stop-color="#4a0612"/></radialGradient></defs>
    <path d="M30 4 L34 22 L50 14 L40 30 L58 36 L40 42 L50 58 L34 50 L30 68 L26 50 L10 58 L20 42 L2 36 L20 30 L10 14 L26 22Z" fill="rgba(11, 16, 38,.55)" stroke="url(#og)" stroke-width="2"/>
    <path d="M30 16 L33 30 L44 26 L37 36 L44 46 L33 42 L30 56 L27 42 L16 46 L23 36 L16 26 L27 30Z" fill="none" stroke="url(#og)" stroke-width="1" opacity=".8"/>
    <circle cx="30" cy="36" r="5.5" fill="url(#ruby)" stroke="url(#og)" stroke-width="1.2"/>
    <path d="M30 68 v10" stroke="url(#og)" stroke-width="1.4"/><circle cx="30" cy="81" r="3" fill="url(#og)"/>
    <path d="M30 84 c-5 8 -6 22 -4 32 M30 84 v34 M30 84 c5 8 6 22 4 32" stroke="url(#og)" stroke-width="1.1" fill="none"/></svg>`,
  crescent: `<svg viewBox="0 0 60 120" aria-hidden="true"><defs>${GOLD}<radialGradient id="emer" cx=".35" cy=".3"><stop offset="0" stop-color="#9ff2cf"/><stop offset=".5" stop-color="#0f7a57"/><stop offset="1" stop-color="#033524"/></radialGradient></defs>
    <path d="M39 11 A22 22 0 1 0 39 49 A20 20 0 0 1 39 11Z" fill="url(#og)"/>
    <circle cx="44" cy="20" r="3" fill="url(#emer)" stroke="url(#og)" stroke-width=".8"/>
    <path d="M30 56 v12" stroke="url(#og)" stroke-width="1.4"/>
    <path d="M22 86 c0-10 4-16 8-16 s8 6 8 16 l3 4 h-22Z" fill="url(#og)"/><circle cx="30" cy="94" r="2.6" fill="url(#og)"/></svg>`,
};

/** Two ornaments that hang on gold threads and sway; drop them into any positioned box. */
export function ornaments() {
  return `<div class="orn orn-left" aria-hidden="true"><i class="thread"></i>${ORNAMENTS.lantern}</div>
    <div class="orn orn-right" aria-hidden="true"><i class="thread"></i>${ORNAMENTS.crescent}</div>`;
}

export function initLux() {
  addEventListener('pointermove', (e) => onPoint((e.clientX / innerWidth) * 100, (e.clientY / innerHeight) * 100), { passive: true });
  addEventListener('deviceorientation', (e) => {
    if (e.gamma == null) return;
    onPoint(50 + Math.max(-1, Math.min(1, e.gamma / 35)) * 45, 35 + Math.max(-1, Math.min(1, (e.beta - 50) / 35)) * 30);
  }, { passive: true });
  if (reduce) { root.style.setProperty('--lx', '40%'); root.style.setProperty('--ly', '25%'); return; }
  back = document.getElementById('flakes'); bctx = back.getContext('2d');
  front = document.getElementById('flakes-front'); fctx = front.getContext('2d');
  resize(); addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); requestAnimationFrame(frame); } });
  requestAnimationFrame(frame);
}
