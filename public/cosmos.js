// Astaara cosmos: 3D starfield, nebula drift, shooting stars, warp travel,
// stardust bursts and the portal intro. One rAF loop, paused when the tab is hidden.
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STAR_COLOURS = ['255,255,255', '255,246,216', '242,222,170', '255,246,216'];

let bg, bgc, fx, fxc, W = 0, H = 0, DPR = 1;
let stars = [];
let particles = [];
let shooting = [];
let speed = 0.6;          // current forward speed
let targetSpeed = 0.6;    // eased toward
let parX = 0, parY = 0, parTX = 0, parTY = 0;
let last = performance.now();
let nextShoot = 2500;
let running = true;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  for (const c of [bg, fx]) { c.width = W * DPR; c.height = H * DPR; c.style.width = `${W}px`; c.style.height = `${H}px`; }
  bgc.setTransform(DPR, 0, 0, DPR, 0, 0);
  fxc.setTransform(DPR, 0, 0, DPR, 0, 0);
  const lowEnd = (navigator.deviceMemory || 4) <= 2 || (navigator.hardwareConcurrency || 8) <= 4;
  const target = Math.round(Math.min(900, (W * H) / 1400) * (lowEnd ? 0.5 : 1));
  while (stars.length < target) stars.push(newStar(true));
  stars.length = target;
}

function newStar(anywhere) {
  return {
    x: (Math.random() - 0.5) * 2, y: (Math.random() - 0.5) * 2,
    z: anywhere ? Math.random() : 1,
    pz: null,
    size: Math.random() < 0.08 ? 1.9 : Math.random() * 1.1 + 0.35,
    c: STAR_COLOURS[(Math.random() * STAR_COLOURS.length) | 0],
    tw: Math.random() * Math.PI * 2, tws: 0.6 + Math.random() * 2.2,
  };
}

function project(s, z) {
  const k = 0.55 / Math.max(z, 0.02);
  return [W / 2 + (s.x * W * k) / 2 + parX * (1 - z) * 40, H / 2 + (s.y * W * k) / 2 + parY * (1 - z) * 40];
}

function frame(now) {
  if (!running) return;
  const dt = Math.min(64, now - last) / 16.67; last = now;
  speed += (targetSpeed - speed) * 0.06 * dt;
  parX += (parTX - parX) * 0.04 * dt; parY += (parTY - parY) * 0.04 * dt;

  bgc.clearRect(0, 0, W, H);
  const warp = speed > 4;
  const dz = (reduceMotion ? 0 : speed) * 0.00055 * dt;
  for (const s of stars) {
    s.pz = s.z;
    s.z -= dz;
    if (s.z <= 0.02) { Object.assign(s, newStar(false)); s.pz = s.z; continue; }
    const [x, y] = project(s, s.z);
    if (x < -50 || x > W + 50 || y < -50 || y > H + 50) { Object.assign(s, newStar(false)); s.pz = s.z; continue; }
    s.tw += 0.03 * s.tws * dt;
    const depth = 1 - s.z;
    const alpha = Math.min(1, 0.25 + depth * 0.9) * (warp ? 1 : 0.65 + 0.35 * Math.sin(s.tw));
    const r = s.size * (0.4 + depth * 1.4);
    if (warp) {
      const [px, py] = project(s, Math.min(1, s.pz + dz * 6));
      bgc.strokeStyle = `rgba(${s.c},${alpha})`;
      bgc.lineWidth = r;
      bgc.beginPath(); bgc.moveTo(px, py); bgc.lineTo(x, y); bgc.stroke();
    } else {
      bgc.fillStyle = `rgba(${s.c},${alpha})`;
      bgc.beginPath(); bgc.arc(x, y, r, 0, 6.283); bgc.fill();
      if (s.size > 1.5 && depth > 0.5) { // diffraction glint on bright stars
        bgc.strokeStyle = `rgba(${s.c},${alpha * 0.35})`; bgc.lineWidth = 0.6;
        bgc.beginPath(); bgc.moveTo(x - r * 4, y); bgc.lineTo(x + r * 4, y); bgc.moveTo(x, y - r * 4); bgc.lineTo(x, y + r * 4); bgc.stroke();
      }
    }
  }

  // Shooting stars
  if (!reduceMotion && !warp) {
    nextShoot -= dt * 16.67;
    if (nextShoot <= 0) {
      nextShoot = 3500 + Math.random() * 6000;
      const fromLeft = Math.random() < 0.5;
      shooting.push({ x: fromLeft ? Math.random() * W * 0.5 : W * (0.5 + Math.random() * 0.5), y: Math.random() * H * 0.4,
        vx: (fromLeft ? 1 : -1) * (9 + Math.random() * 6), vy: 3 + Math.random() * 3, life: 1 });
    }
  }
  shooting = shooting.filter((s) => s.life > 0);
  for (const s of shooting) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= 0.018 * dt;
    const g = bgc.createLinearGradient(s.x, s.y, s.x - s.vx * 9, s.y - s.vy * 9);
    g.addColorStop(0, `rgba(255,246,216,${s.life})`); g.addColorStop(1, 'rgba(255,246,216,0)');
    bgc.strokeStyle = g; bgc.lineWidth = 1.6;
    bgc.beginPath(); bgc.moveTo(s.x, s.y); bgc.lineTo(s.x - s.vx * 9, s.y - s.vy * 9); bgc.stroke();
  }

  // Foreground particles (stardust)
  fxc.clearRect(0, 0, W, H);
  particles = particles.filter((p) => p.life > 0);
  for (const p of particles) {
    p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.02; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
    fxc.fillStyle = `rgba(${p.c},${Math.max(0, p.life)})`;
    fxc.shadowColor = `rgba(${p.c},1)`; fxc.shadowBlur = 8;
    fxc.beginPath(); fxc.arc(p.x, p.y, p.r * (0.5 + p.life / 2), 0, 6.283); fxc.fill();
  }
  fxc.shadowBlur = 0;
  requestAnimationFrame(frame);
}

/** Burst of stardust at a screen point. */
export function burst(x, y, { count = 14, colours = ['217,176,98', '255,246,216', '217,176,98', '242,222,170'], power = 3 } = {}) {
  if (reduceMotion || !fxc) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2; const v = (0.4 + Math.random()) * power;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.3, r: 1 + Math.random() * 2.2,
      life: 1, decay: 0.012 + Math.random() * 0.02, c: colours[(Math.random() * colours.length) | 0] });
  }
}

/** Hyperspace jump. Resolves when the warp peaks (good moment to swap content). */
export function warp(ms = 900, peak = 38) {
  if (reduceMotion) return Promise.resolve();
  targetSpeed = peak;
  document.documentElement.classList.add('warping');
  return new Promise((res) => setTimeout(() => {
    targetSpeed = 0.6;
    setTimeout(() => document.documentElement.classList.remove('warping'), 500);
    res();
  }, ms));
}

/** Gentle forward surge, used on tab changes. */
export function surge() { if (!reduceMotion) { targetSpeed = 9; setTimeout(() => { targetSpeed = 0.6; }, 260); } }

export function initCosmos() {
  bg = document.getElementById('cosmos'); bgc = bg.getContext('2d');
  fx = document.getElementById('stardust'); fxc = fx.getContext('2d');
  resize();
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => { parTX = (e.clientX / W - 0.5) * 2; parTY = (e.clientY / H - 0.5) * 2; }, { passive: true });
  addEventListener('deviceorientation', (e) => {
    if (e.gamma == null) return;
    parTX = Math.max(-1, Math.min(1, e.gamma / 30)); parTY = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
  }, { passive: true });
  addEventListener('pointerdown', (e) => burst(e.clientX, e.clientY, { count: 9, power: 2 }), { passive: true });
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) { last = performance.now(); requestAnimationFrame(frame); }
  });
  requestAnimationFrame(frame);
}

// ---------- Sacred geometry ----------

/** A Sri-Yantra-inspired mandala as SVG markup; rings counter-rotate via CSS. */
export function yantra(size = 320, { petals = true } = {}) {
  const c = size / 2;
  const ring = (r, n, rx, ry, cls) => Array.from({ length: n }, (_, i) =>
    `<ellipse cx="${c}" cy="${c - r}" rx="${rx}" ry="${ry}" transform="rotate(${(360 / n) * i} ${c} ${c})" class="${cls}"/>`).join('');
  const tri = (r, up, rot = 0) => {
    const pts = [0, 120, 240].map((a) => {
      const t = ((a + (up ? -90 : 90) + rot) * Math.PI) / 180;
      return `${c + r * Math.cos(t)},${c + r * Math.sin(t)}`;
    }).join(' ');
    return `<polygon points="${pts}"/>`;
  };
  return `<svg class="yantra" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <defs><radialGradient id="ybindu"><stop offset="0" stop-color="#d9b062" stop-opacity="1"/><stop offset="1" stop-color="#d9b062" stop-opacity="1"/></radialGradient></defs>
    <g class="y-outer"><circle cx="${c}" cy="${c}" r="${c * 0.97}"/><circle cx="${c}" cy="${c}" r="${c * 0.92}" stroke-dasharray="2 6"/>
      ${petals ? ring(c * 0.78, 16, c * 0.07, c * 0.15, 'petal') : ''}</g>
    <g class="y-mid">${petals ? ring(c * 0.56, 8, c * 0.08, c * 0.16, 'petal') : ''}<circle cx="${c}" cy="${c}" r="${c * 0.62}"/></g>
    <g class="y-inner">${tri(c * 0.5, true)}${tri(c * 0.5, false)}${tri(c * 0.36, true, 0)}${tri(c * 0.36, false, 0)}${tri(c * 0.22, true)}${tri(c * 0.22, false)}</g>
    <circle cx="${c}" cy="${c}" r="${c * 0.08}" fill="url(#ybindu)" stroke="none" class="bindu"/>
  </svg>`;
}

// ---------- Portal intro ----------

export function portal(onEnter) {
  const el = document.getElementById('portal');
  let seen = false;
  try { seen = sessionStorage.getItem('mt.portal') === '1'; } catch { /* ignore */ }
  if (seen || reduceMotion) { el.remove(); return Promise.resolve(); }
  el.querySelector('.portal-yantra').innerHTML = yantra(360);
  document.documentElement.classList.add('portal-open');
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('open'));
  return new Promise((resolve) => {
    const enter = async () => {
      try { onEnter?.(); } catch { /* audio blocked */ }
      try { sessionStorage.setItem('mt.portal', '1'); } catch { /* ignore */ }
      el.classList.add('entering');
      const r = el.querySelector('.portal-btn').getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, { count: 60, power: 7 });
      await warp(1100, 46);
      el.classList.add('gone');
      document.documentElement.classList.remove('portal-open');
      setTimeout(() => el.remove(), 900);
      resolve();
    };
    el.querySelector('.portal-btn').addEventListener('click', enter, { once: true });
  });
}

// ---------- Scroll reveal ----------
const io = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' })
  : null;

export function reveal(root) {
  const items = root.querySelectorAll('.card, .hero, .sky-wheel, .chapter, .flat, .invites, .sky-more, .today-end');
  items.forEach((el, i) => {
    el.classList.add('reveal');
    el.style.setProperty('--d', `${Math.min(i, 6) * 70}ms`);
    if (io && !reduceMotion) io.observe(el); else el.classList.add('in');
  });
}

/** Count a number up inside an element. */
export function countUp(el, to, ms = 1400) {
  if (!el) return;
  if (reduceMotion) { el.textContent = to; return; }
  const start = performance.now();
  const tick = (t) => {
    const k = Math.min(1, (t - start) / ms);
    el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
