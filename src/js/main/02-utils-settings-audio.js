/* ============================================================================
   1. UTILITIES
   ========================================================================== */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const _v3a = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _v3c = new THREE.Vector3();
const _v2a = new THREE.Vector2();
const _quat = new THREE.Quaternion();
const UP_VEC = new THREE.Vector3(0, 1, 0);
const _tmpColor = new THREE.Color();

let WORLD_SEED = 1337;
let worldRng = mulberry32(WORLD_SEED);
function resetWorldRng() { worldRng = mulberry32(WORLD_SEED); }

/* ============================================================================
   SETTINGS + PROCEDURAL AUDIO (no asset files)
   ========================================================================== */
const SETTINGS = { sensitivity: 1.0, volume: 0.5 };
try {
  const raw = localStorage.getItem('vbw_settings');
  if (raw) {
    const s = JSON.parse(raw);
    if (typeof s.sensitivity === 'number') SETTINGS.sensitivity = clamp(s.sensitivity, 0.35, 2.5);
    if (typeof s.volume === 'number') SETTINGS.volume = clamp(s.volume, 0, 1);
  }
} catch (e) { }
function saveSettings() { try { localStorage.setItem('vbw_settings', JSON.stringify(SETTINGS)); } catch (e) { } }

const SFX = (() => {
  let ctx = null, master = null;
  const lastAt = Object.create(null);
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain();
      master.gain.value = SETTINGS.volume;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
    return ctx;
  }
  function guard(key, ms) {
    const t = performance.now();
    if (lastAt[key] && t - lastAt[key] < ms) return false;
    lastAt[key] = t;
    return true;
  }
  function tone(freq, dur, type, gain, slideTo, delay) {
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo && Math.abs(slideTo - freq) > 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  /* Filtered noise burst. Optional filter type / end cutoff lets the same
     helper make a sword whoosh, a high-frequency crit snap or a low thump. */
  function noise(dur, gain, cutoff, type, cutoffEnd) {
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type || 'lowpass';
    f.frequency.setValueAtTime(Math.max(20, cutoff || 1200), t0);
    if (cutoffEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, cutoffEnd), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, gain), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }
  return {
    ensure,
    setVolume(v) { SETTINGS.volume = clamp(v, 0, 1); if (master) master.gain.value = SETTINGS.volume; saveSettings(); },
    /* Punchy low thud (140 Hz -> 55 Hz) + a crisp snap, with an extra
       high-frequency crunch layer for critical hits. */
    hit(crit) {
      if (!guard('hit', 35)) return;
      tone(140, 0.14, 'triangle', 0.16, 55);
      tone(95, 0.12, 'sine', 0.10, 45);
      noise(0.035, 0.09, 4200, 'highpass');
      if (crit) {
        tone(1900, 0.045, 'square', 0.06, 900);
        noise(0.09, 0.10, 2800, 'highpass', 1200);
      }
    },
    swordSwing() {
      if (!guard('swing', 55)) return;
      noise(0.08, 0.075, 2600, 'bandpass', 700);
      tone(520, 0.05, 'triangle', 0.025, 260);
    },
    breakBlock() { if (!guard('brk', 45)) return; noise(0.13, 0.15, 1000); tone(150, 0.09, 'square', 0.07, 80); },
    place() { if (!guard('place', 45)) return; tone(190, 0.06, 'square', 0.09, 120); noise(0.04, 0.04, 700); },
    buy() { tone(660, 0.08, 'triangle', 0.11); tone(990, 0.13, 'triangle', 0.09, null, 0.07); },
    upgrade() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, 'triangle', 0.10, null, i * 0.07)); },
    bed() { if (!guard('bed', 200)) return; tone(220, 0.55, 'sawtooth', 0.16, 70); noise(0.4, 0.18, 500); tone(110, 0.7, 'square', 0.10, 45, 0.15); },
    death() { if (!guard('death', 250)) return; tone(190, 0.5, 'sawtooth', 0.13, 65); noise(0.25, 0.08, 400); },
    respawn() { tone(440, 0.18, 'triangle', 0.10, 880); tone(880, 0.2, 'sine', 0.07, 1320, 0.12); },
    bowDraw() {
      if (!guard('bowd', 100)) return;
      tone(240, 0.22, 'sawtooth', 0.045, 760);
      tone(880, 0.03, 'square', 0.020, 1200, 0.02);
      noise(0.05, 0.022, 1600, 'bandpass', 3200);
    },
    bowShot() {
      if (!guard('bows', 55)) return;
      tone(180, 0.13, 'triangle', 0.09, 80);
      tone(760, 0.06, 'sawtooth', 0.04, 300);
      noise(0.05, 0.05, 3200, 'highpass');
    },
    /* The Hypixel "ding" when a player arrow lands: bright two-tone bell. */
    arrowDing() {
      if (!guard('ding', 60)) return;
      tone(1180, 0.14, 'sine', 0.12);
      tone(1580, 0.14, 'sine', 0.10, null, 0.14);
    },
    playerHurt() {
      if (!guard('hurt', 70)) return;
      tone(90, 0.18, 'sine', 0.14, 48);
      noise(0.08, 0.06, 320);
    },
    arrowHit() { if (!guard('arh', 50)) return; tone(1200, 0.06, 'square', 0.05, 700); },
    explosion() { if (!guard('exp', 80)) return; noise(0.55, 0.30, 420); tone(95, 0.45, 'sawtooth', 0.16, 28); },
    pop() { if (!guard('pop', 60)) return; tone(720, 0.05, 'sine', 0.06, 1080); },
    pickup() { if (!guard('pick', 50)) return; tone(880, 0.06, 'sine', 0.06, 1280); },
    eat() { if (!guard('eat', 180)) return; tone(320, 0.06, 'triangle', 0.05, 260); },
    sweep() { if (!guard('sweep', 60)) return; noise(0.12, 0.10, 900); tone(300, 0.10, 'sawtooth', 0.05, 520); },
    /* Dull metallic tick when a sword block absorbs a hit. */
    swordBlock() { if (!guard('swb', 90)) return; tone(320, 0.06, 'square', 0.07, 210); noise(0.05, 0.05, 2600, 'highpass'); },
    click() { if (!guard('click', 40)) return; tone(520, 0.04, 'square', 0.05, 420); }
  };
})();
document.addEventListener('pointerdown', () => { try { SFX.ensure(); } catch (e) { } }, { passive: true });
document.addEventListener('keydown', () => { try { SFX.ensure(); } catch (e) { } }, { passive: true });

/* ---- Settings button: opens the vanilla-style options screen ------------- */
(function initSettingsUI() {
  const btn = document.getElementById('settingsBtn');
  if (!btn) return;
  btn.addEventListener('click', e => {
    e.stopPropagation();
    try { window.MCOptions && window.MCOptions.open('main'); } catch (err) { }
    try { SFX.click(); } catch (err) { }
  });
})();

