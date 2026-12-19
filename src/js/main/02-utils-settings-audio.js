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

/* Every sound is synthesized from oscillators and filtered noise, the way the
   rest of the game is drawn from code: no audio files. Sounds are grouped in
   mixer channels so the options sliders (Blocks, Players, Friendly, Hostile,
   Ambient, UI) control what their labels describe. */
const SFX = (() => {
  let ctx = null, master = null, noiseBuf = null;
  const lastAt = Object.create(null);
  const busNodes = Object.create(null);
  const busVolumes = Object.create(null);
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
  function bus(name) {
    if (!ctx) return null;
    const key = name || 'players';
    let g = busNodes[key];
    if (!g) {
      g = ctx.createGain();
      g.gain.value = busVolumes[key] === undefined ? 1 : busVolumes[key];
      g.connect(master);
      busNodes[key] = g;
    }
    return g;
  }
  function guard(key, ms) {
    const t = performance.now();
    if (lastAt[key] && t - lastAt[key] < ms) return false;
    lastAt[key] = t;
    return true;
  }
  /* Humanize repetition: the same recipe at a slightly different pitch, the
     way Minecraft's random source varies every sample it plays. */
  function vary(semitones) {
    return Math.pow(2, (Math.random() * 2 - 1) * semitones / 12);
  }
  function tone(freq, dur, type, gain, slideTo, delay, channel, attack) {
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo && Math.abs(slideTo - freq) > 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const atk = Math.min(attack || 0.008, dur * 0.5);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(bus(channel));
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  /* Filtered noise burst. Optional filter type / end cutoff lets the same
     helper make a sword whoosh, a high-frequency crit snap or a low thump. */
  function noise(dur, gain, cutoff, type, cutoffEnd, delay, channel, q) {
    const c = ensure(); if (!c) return;
    if (!noiseBuf) {
      const len = Math.floor(c.sampleRate * 2);
      noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = c.currentTime + (delay || 0);
    const src = c.createBufferSource(); src.buffer = noiseBuf;
    const f = c.createBiquadFilter(); f.type = type || 'lowpass';
    f.frequency.setValueAtTime(Math.max(20, cutoff || 1200), t0);
    if (cutoffEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, cutoffEnd), t0 + dur);
    if (q) f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.006, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(bus(channel));
    src.start(t0, Math.random() * 0.5, dur + 0.02);
  }
  /* Formant-filtered saw: a tiny synthesized voice for the hurt grunt and the
     death groan. `formants` = [[frequency, Q, level], ...] shapes the vowel. */
  function voice(f0, f1, dur, gain, formants, channel) {
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(Math.max(30, f0), t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur * 0.7);
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    for (const [freq, q, lvl] of formants) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
      const fg = c.createGain(); fg.gain.value = lvl;
      o.connect(bp); bp.connect(fg); fg.connect(out);
    }
    const dry = c.createGain(); dry.gain.value = 0.16;
    o.connect(dry); dry.connect(out);
    out.connect(bus(channel));
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  return {
    ensure,
    setVolume(v) { SETTINGS.volume = clamp(v, 0, 1); if (master) master.gain.value = SETTINGS.volume; saveSettings(); },
    setChannelVolumes(v) {
      if (!v) return;
      for (const k in v) {
        if (v[k] === undefined || v[k] === null) continue;
        busVolumes[k] = clamp(Number(v[k]), 0, 1);
        if (busNodes[k]) busNodes[k].gain.value = busVolumes[k];
      }
    },
    /* Melee hit: a short low thud plus a tactile crack. A crit adds the
       bright metallic snap that reads as a critical in vanilla. */
    hit(crit) {
      if (!guard('hit', 35)) return;
      const p = vary(2);
      tone(150 * p, 0.09, 'triangle', 0.13, 60, 0, 'players');
      tone(90, 0.10, 'sine', 0.09, 42, 0, 'players');
      noise(0.045, 0.10, 1900 * p, 'bandpass', 700, 0, 'players', 1.3);
      noise(0.02, 0.06, 5200, 'highpass', 3200, 0, 'players');
      if (crit) {
        tone(1750 * p, 0.05, 'square', 0.05, 900, 0, 'players');
        tone(2400 * p, 0.04, 'sine', 0.04, 1500, 0.02, 'players');
        noise(0.10, 0.10, 3200, 'highpass', 1100, 0, 'players');
      }
    },
    swordSwing() {
      if (!guard('swing', 55)) return;
      noise(0.09, 0.07, 2400 * vary(1.5), 'bandpass', 600, 0, 'players', 1.1);
      tone(520 * vary(1), 0.05, 'triangle', 0.02, 240, 0, 'players');
    },
    /* The player getting hurt: the vanilla "oof" - a short chesty grunt on an
       "uh" vowel that drops in pitch, with a soft body thud underneath. */
    playerHurt() {
      if (!guard('hurt', 70)) return;
      const p = vary(1.6);
      voice(255 * p, 118 * p, 0.16, 0.20, [[620, 2.2, 0.9], [1150, 3.5, 0.45]], 'players');
      noise(0.05, 0.045, 1600, 'bandpass', 600, 0, 'players', 1.2);
      tone(95, 0.10, 'sine', 0.05, 52, 0, 'players');
    },
    death() {
      if (!guard('death', 250)) return;
      const p = vary(1.2);
      voice(235 * p, 58 * p, 0.62, 0.20, [[560, 2, 0.9], [950, 3, 0.4]], 'players');
      tone(120, 0.5, 'sawtooth', 0.09, 38, 0, 'players');
      noise(0.36, 0.09, 700, 'lowpass', 140, 0.02, 'players');
    },
    /* Material-aware block break. Stone cracks, wood knocks, wool muffles,
       glass shatters and metal rings - matching the block's texture. */
    breakBlock(mat) {
      if (!guard('brk', 45)) return;
      const p = vary(1.4);
      switch (mat || 'stone') {
        case 'wool':
          noise(0.08, 0.10, 480 * p, 'lowpass', 220);
          tone(140 * p, 0.05, 'triangle', 0.04, 90);
          break;
        case 'wood':
          noise(0.09, 0.12, 900 * p, 'bandpass', 380, 0, 'blocks', 1.8);
          tone(200 * p, 0.06, 'triangle', 0.09, 120);
          tone(95, 0.05, 'sine', 0.06, 60);
          break;
        case 'glass':
          noise(0.12, 0.12, 5000 * p, 'highpass', 2500);
          [2600, 2100, 1700].forEach((f, i) => tone(f * p, 0.08, 'sine', 0.05, f * 0.6, i * 0.025));
          break;
        case 'dirt':
          noise(0.09, 0.12, 600 * p, 'lowpass', 220);
          tone(110, 0.06, 'sine', 0.05, 60);
          break;
        case 'metal':
          noise(0.10, 0.09, 3000, 'bandpass', 900, 0, 'blocks', 2);
          tone(520 * p, 0.12, 'triangle', 0.05, 380);
          break;
        default:
          noise(0.11, 0.14, 2200 * p, 'bandpass', 600, 0, 'blocks', 1.1);
          tone(130, 0.07, 'triangle', 0.08, 60);
          break;
      }
    },
    place(mat) {
      if (!guard('place', 45)) return;
      const p = vary(1.4);
      switch (mat || 'stone') {
        case 'wool':
          noise(0.05, 0.07, 380 * p, 'lowpass', 180);
          break;
        case 'wood':
          tone(210 * p, 0.05, 'triangle', 0.08, 130);
          noise(0.04, 0.05, 800, 'bandpass', 400, 0, 'blocks', 1.5);
          break;
        case 'glass':
          tone(1400 * p, 0.04, 'sine', 0.04, 900);
          noise(0.03, 0.04, 4200, 'highpass', 2600);
          break;
        case 'metal':
          tone(620 * p, 0.05, 'triangle', 0.05, 420);
          noise(0.03, 0.04, 2600, 'bandpass', 1200, 0, 'blocks', 2);
          break;
        default:
          tone(170 * p, 0.05, 'triangle', 0.08, 100);
          noise(0.04, 0.05, 900, 'bandpass', 300, 0, 'blocks', 1.2);
          break;
      }
    },
    /* Ongoing mining ticks so a held block gives steady material feedback. */
    mineTick(mat) {
      if (!guard('mine', 160)) return;
      const p = vary(1.6);
      switch (mat || 'stone') {
        case 'wool': noise(0.03, 0.03, 400, 'lowpass', 250); break;
        case 'wood': noise(0.03, 0.03, 900, 'bandpass', 500, 0, 'blocks', 1.5); tone(180 * p, 0.025, 'triangle', 0.02, 120); break;
        case 'glass': noise(0.03, 0.03, 3600, 'highpass', 2000); break;
        default: noise(0.03, 0.04, 1600 * p, 'bandpass', 700, 0, 'blocks', 1.2); break;
      }
    },
    footstep(mat, sprint, sneak) {
      if (!guard('step', 60)) return;
      const p = vary(2);
      const g = (sprint ? 0.055 : 0.038) * (sneak ? 0.45 : 1);
      const m = mat || 'stone';
      const cut = m === 'wood' ? 750 : m === 'wool' ? 320 : m === 'glass' ? 1400 : m === 'metal' ? 1600 : m === 'dirt' ? 450 : 600;
      noise(0.045, g, cut * p, 'lowpass', cut * 0.32);
      if (m === 'stone' || m === 'metal') tone(85 * p, 0.035, 'sine', g * 0.5, 50);
      else if (m === 'wood') tone(160 * p, 0.03, 'triangle', g * 0.4, 95);
    },
    land(fall) {
      if (!guard('land', 90)) return;
      const f = clamp(fall || 1, 0.4, 12);
      const g = clamp(0.025 + f * 0.012, 0.03, 0.16);
      noise(0.06, g, 500, 'lowpass', 140);
      tone(85, 0.07, 'sine', g * 0.8, 40);
    },
    chestOpen() {
      if (!guard('chest', 120)) return;
      tone(120, 0.12, 'sawtooth', 0.035, 170, 0, 'blocks', 0.03);
      noise(0.10, 0.04, 700, 'bandpass', 1300, 0, 'blocks', 2);
    },
    fuse() {
      if (!guard('fuse', 250)) return;
      noise(0.55, 0.05, 5200, 'highpass', 2600, 0, 'blocks');
      for (let i = 0; i < 4; i++) noise(0.02, 0.03, 3000, 'bandpass', 1500, 0.08 + i * 0.11, 'blocks', 2);
    },
    buy() {
      if (!guard('buy', 60)) return;
      tone(392, 0.07, 'triangle', 0.07, null, 0, 'friendly');
      tone(523, 0.07, 'triangle', 0.07, null, 0.06, 'friendly');
      tone(659, 0.10, 'triangle', 0.06, null, 0.12, 'friendly');
      noise(0.03, 0.03, 1500, 'bandpass', 900, 0, 'friendly');
    },
    upgrade() {
      if (!guard('upg', 80)) return;
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.16, 'triangle', 0.09, null, i * 0.06, 'friendly'));
      noise(0.25, 0.03, 6000, 'highpass', 3000, 0.1, 'friendly');
    },
    bed() {
      if (!guard('bed', 200)) return;
      noise(0.5, 0.26, 1400, 'lowpass', 80, 0, 'blocks');
      tone(90, 0.45, 'sawtooth', 0.14, 30, 0, 'blocks');
      noise(0.16, 0.12, 5200, 'highpass', 2600, 0, 'blocks');
      [1800, 1400, 1100].forEach((f, i) => tone(f, 0.12, 'sine', 0.04, f * 0.5, i * 0.05, 'blocks'));
      tone(300, 0.6, 'triangle', 0.08, 60, 0.05, 'blocks');
    },
    respawn() {
      tone(440, 0.18, 'triangle', 0.09, 880, 0, 'players');
      tone(660, 0.2, 'sine', 0.06, 1320, 0.1, 'players');
      noise(0.18, 0.02, 4000, 'highpass', 6000, 0.05, 'players');
    },
    bowDraw() {
      if (!guard('bowd', 100)) return;
      tone(90, 0.22, 'sawtooth', 0.028, 150, 0, 'players', 0.05);
      noise(0.2, 0.028, 1200, 'bandpass', 2600, 0, 'players', 3);
    },
    bowShot() {
      if (!guard('bows', 55)) return;
      tone(380, 0.07, 'triangle', 0.09, 150, 0, 'players');
      tone(1500, 0.05, 'sine', 0.04, 600, 0.01, 'players');
      noise(0.06, 0.06, 2800, 'highpass', 1200, 0, 'players');
    },
    /* The Hypixel "ding" when a player arrow lands: bright two-tone bell. */
    arrowDing() {
      if (!guard('ding', 60)) return;
      tone(1180, 0.12, 'sine', 0.10, null, 0, 'players');
      tone(2372, 0.08, 'sine', 0.03, null, 0, 'players');
      tone(1568, 0.14, 'sine', 0.09, null, 0.13, 'players');
    },
    arrowHit() {
      if (!guard('arh', 50)) return;
      noise(0.05, 0.09, 1100, 'bandpass', 400, 0, 'players', 1.5);
      tone(160, 0.05, 'triangle', 0.05, 90, 0, 'players');
    },
    explosion() {
      if (!guard('exp', 80)) return;
      noise(0.65, 0.32, 1300, 'lowpass', 60, 0, 'blocks');
      tone(75, 0.5, 'sine', 0.18, 26, 0, 'blocks');
      noise(0.1, 0.16, 4200, 'highpass', 1800, 0, 'blocks');
      noise(0.45, 0.10, 260, 'lowpass', 60, 0.12, 'blocks');
    },
    pop() { if (!guard('pop', 60)) return; tone(520, 0.05, 'sine', 0.05, 860, 0, 'friendly'); },
    pickup() { if (!guard('pick', 50)) return; tone(760 * vary(1.5), 0.045, 'sine', 0.05, 1180, 0, 'friendly'); },
    eat() {
      if (!guard('eat', 110)) return;
      const p = vary(3);
      noise(0.05, 0.05, 1300 * p, 'bandpass', 500, 0, 'players', 1.5);
      noise(0.03, 0.03, 2600 * p, 'highpass', 1400, 0.02, 'players');
      tone(160 * p, 0.03, 'triangle', 0.02, 90, 0, 'players');
    },
    sweep() {
      if (!guard('sweep', 60)) return;
      noise(0.13, 0.09, 1800, 'bandpass', 500, 0, 'players', 1.2);
      tone(320, 0.1, 'sawtooth', 0.035, 520, 0, 'players');
    },
    /* Dull metallic clang when a sword block absorbs a hit. */
    swordBlock() {
      if (!guard('swb', 90)) return;
      tone(620, 0.06, 'square', 0.05, 420, 0, 'players');
      tone(1240, 0.09, 'triangle', 0.04, 860, 0, 'players');
      noise(0.04, 0.05, 3200, 'bandpass', 1800, 0, 'players', 2);
    },
    click() {
      if (!guard('click', 40)) return;
      noise(0.02, 0.05, 1800, 'bandpass', 1200, 0, 'ui', 2);
      tone(640, 0.03, 'square', 0.025, 480, 0, 'ui');
    },
    throwItem(kind) {
      if (!guard('throw', 80)) return;
      const heavy = kind === 'fireball';
      noise(0.08, 0.05, heavy ? 900 : 1500, 'bandpass', 500, 0, 'players', 1.2);
      tone(heavy ? 220 : 380, 0.06, 'triangle', 0.03, heavy ? 120 : 180, 0, 'players');
    },
    pearlLand() {
      if (!guard('pearl', 100)) return;
      tone(1100, 0.06, 'sine', 0.05, 500, 0, 'players');
      tone(600, 0.08, 'sine', 0.04, 250, 0.03, 'players');
      noise(0.06, 0.04, 1800, 'bandpass', 600, 0, 'players', 1.5);
    },
    snowballHit() {
      if (!guard('snow', 60)) return;
      noise(0.06, 0.07, 900, 'lowpass', 300, 0, 'players');
      tone(240, 0.04, 'triangle', 0.03, 140, 0, 'players');
    },
    /* Water: a soft falling whoosh plus a few droplets. */
    splash() {
      if (!guard('splash', 90)) return;
      noise(0.28, 0.12, 1400, 'lowpass', 260, 0, 'ambient');
      noise(0.10, 0.06, 3200, 'bandpass', 900, 0.02, 'ambient', 1.2);
      [520, 390, 640].forEach((f, i) => tone(f, 0.05, 'sine', 0.02, f * 0.55, 0.05 + i * 0.045, 'ambient'));
    },
    /* Sponge: a dry, porous squeeze. */
    sponge() {
      if (!guard('sponge', 110)) return;
      noise(0.16, 0.08, 700, 'lowpass', 180, 0, 'ambient');
      tone(150, 0.10, 'triangle', 0.04, 70, 0, 'ambient');
      noise(0.06, 0.03, 2400, 'bandpass', 1200, 0.06, 'ambient', 1.5);
    }
  };
})();

/* Which synth family a block belongs to, so breaking, placing, mining and
   footsteps all speak the same material language as the block's texture. */
function blockSoundMaterial(def) {
  if (!def) return 'stone';
  const n = def.name || '';
  if (def.bed) return 'wool';
  if (/Glass|Ice/.test(n)) return 'glass';
  if (/Wool|Leaves|Carpet/.test(n)) return 'wool';
  if (/Iron|Gold|Diamond|Emerald/.test(n)) return 'metal';
  if (def.tool === 'axe') return 'wood';
  if (def.tool === 'shovel') return 'dirt';
  if (def.tool === 'shears') return 'wool';
  return 'stone';
}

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
