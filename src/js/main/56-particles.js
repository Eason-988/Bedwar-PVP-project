/* ============================================================================
   18. PARTICLES
   ========================================================================== */
const PARTICLE_CAPS = { crit: 40, eat: 30, trail: 50, glint: 20 };
const xParticleCanvas = document.createElement('canvas'); xParticleCanvas.width = xParticleCanvas.height = 32;
(function () { const c = xParticleCanvas.getContext('2d'); c.strokeStyle = '#ffd966'; c.lineWidth = 5; c.lineCap = 'round'; c.shadowColor = '#ff9900'; c.shadowBlur = 4; c.beginPath(); c.moveTo(7, 7); c.lineTo(25, 25); c.moveTo(25, 7); c.lineTo(7, 25); c.stroke(); })();
const xParticleTex = new THREE.CanvasTexture(xParticleCanvas); xParticleTex.magFilter = THREE.NearestFilter;
const xParticleMat = new THREE.SpriteMaterial({ map: xParticleTex, transparent: true, depthWrite: false });
const critParticles = [];
/* Short feedback-only hit-stop: combat freezes just the sparks/X sprites for
   a few milliseconds on impact, never movement, damage or the combat clock. */
let particleHitStop = 0;
function triggerParticleHitStop(seconds) { particleHitStop = Math.max(particleHitStop, seconds || 0); }
function particleStepDt(dt) {
  if (particleHitStop <= 0) return dt;
  const frozen = Math.min(dt, particleHitStop);
  particleHitStop -= frozen;
  return dt - frozen;
}
/* Sprites are pooled: combat spawns crit particles on nearly every hit, and
   allocating + discarding THREE.Sprite/Vector3 objects there caused regular
   GC hitches during fights. */
const _spritePools = { crit: [], eat: [], trail: [], glint: [] };
function acquireSprite(pool, mat) {
  const s = pool.pop();
  if (!s) {
    const sprite = new THREE.Sprite(mat);
    sprite.userData.vel = new THREE.Vector3();
    sprite.userData.life = 0; sprite.userData.maxLife = 1;
    return sprite;
  }
  s.material = mat;
  s.visible = true;
  return s;
}
function releaseSprite(pool, sprite) { scene.remove(sprite); sprite.visible = false; pool.push(sprite); }
function spawnCritParticles(x, y, z, power) {
  const p = clamp(typeof power === 'number' ? power : 1, 0.5, 2);
  const count = Math.max(2, Math.round(5 * p));
  const room = PARTICLE_CAPS.crit - critParticles.length;
  if (room <= 0) return;
  const n = Math.min(count, room);
  for (let i = 0; i < n; i++) {
    const sprite = acquireSprite(_spritePools.crit, xParticleMat);
    sprite.position.set(x, y, z);
    const angle = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const burst = 0.85 + 0.15 * p;
    sprite.userData.vel.set(Math.cos(angle) * 2.5 * burst, (Math.random() * 2 + 1.5) * burst, Math.sin(angle) * 2.5 * burst);
    sprite.userData.life = 0.7; sprite.userData.maxLife = 0.7;
    sprite.scale.set(0.45, 0.45, 1);
    scene.add(sprite); critParticles.push(sprite);
  }
}
function updateCritParticles(dt) {
  dt = particleStepDt(dt);
  if (dt <= 0) return;
  for (let i = critParticles.length - 1; i >= 0; i--) {
    const p = critParticles[i]; p.userData.life -= dt;
    if (p.userData.life <= 0) { critParticles.splice(i, 1); releaseSprite(_spritePools.crit, p); continue; }
    p.position.x += p.userData.vel.x * dt; p.position.y += p.userData.vel.y * dt; p.position.z += p.userData.vel.z * dt;
    p.userData.vel.y -= 8 * dt;
    const sc = 0.45 * (p.userData.life / p.userData.maxLife);
    p.scale.set(sc, sc, 1);
  }
}
/* ---- 3D box impact sparks ------------------------------------------------
   Cyan/white for normal hits, gold/brown for critical hits. Geometry and
   materials are shared and meshes are pooled, so combat never allocates
   textures or shader programs mid-fight. */
const impactParticles = [];
const _impactPool = [];
const IMPACT_GEO = new THREE.BoxGeometry(0.07, 0.07, 0.07);
const IMPACT_MATS = {
  cyan: new THREE.MeshBasicMaterial({ color: 0x7ff5ff }),
  white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  gold: new THREE.MeshBasicMaterial({ color: 0xffd966 }),
  brown: new THREE.MeshBasicMaterial({ color: 0x9a6b2f })
};
function spawnImpactParticles(x, y, z, crit, power) {
  if (impactParticles.length >= 140) return;
  const p = clamp(typeof power === 'number' ? power : 1, 0.4, 2.4);
  const count = Math.max(3, Math.round((crit ? 12 : 8) * p));
  const colors = crit ? ['gold', 'brown', 'white'] : ['cyan', 'white'];
  for (let i = 0; i < count; i++) {
    if (impactParticles.length >= 140) break;
    let mesh = _impactPool.pop();
    if (!mesh) mesh = new THREE.Mesh(IMPACT_GEO, IMPACT_MATS.cyan);
    mesh.material = IMPACT_MATS[colors[(Math.random() * colors.length) | 0]];
    mesh.position.set(x + (Math.random() - 0.5) * 0.35, y + (Math.random() - 0.5) * 0.45, z + (Math.random() - 0.5) * 0.35);
    const a = Math.random() * Math.PI * 2;
    const spd = (crit ? 3.2 : 2.4) * (0.55 + Math.random() * 0.7) * (0.75 + 0.25 * p);
    mesh.userData.vel = mesh.userData.vel || new THREE.Vector3();
    mesh.userData.vel.set(Math.cos(a) * spd, (1.4 + Math.random() * (crit ? 2.6 : 1.8)) * (0.8 + 0.2 * p), Math.sin(a) * spd);
    mesh.userData.spin = mesh.userData.spin || new THREE.Vector3();
    mesh.userData.spin.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    mesh.userData.life = (crit ? 0.55 : 0.42) * (0.8 + 0.2 * p);
    mesh.userData.maxLife = mesh.userData.life;
    mesh.scale.setScalar((0.8 + Math.random() * 0.9) * (0.85 + 0.15 * p));
    scene.add(mesh);
    impactParticles.push(mesh);
  }
}
function updateImpactParticles(dt) {
  dt = particleStepDt(dt);
  if (dt <= 0) return;
  for (let i = impactParticles.length - 1; i >= 0; i--) {
    const p = impactParticles[i];
    p.userData.life -= dt;
    if (p.userData.life <= 0) {
      scene.remove(p);
      _impactPool.push(p);
      impactParticles.splice(i, 1);
      continue;
    }
    const v = p.userData.vel;
    p.position.x += v.x * dt; p.position.y += v.y * dt; p.position.z += v.z * dt;
    v.y -= 14 * dt;
    const s = p.userData.spin;
    p.rotation.x += s.x * dt; p.rotation.y += s.y * dt; p.rotation.z += s.z * dt;
    const t = p.userData.life / p.userData.maxLife;
    p.scale.multiplyScalar(0.92 + 0.08 * t);
  }
}

/* ---- Floating damage numbers ---------------------------------------------
   Pooled DOM labels projected once at spawn and animated with a CSS
   transition, so no per-frame update hook is needed in the main loop and no
   new asset or stylesheet entry is required. */
const _dmgNumVec = new THREE.Vector3();
const _dmgNumPool = [];
function spawnDamageNumber(x, y, z, amount, crit) {
  if (!(amount > 0) || typeof document === 'undefined' || !document.body) return;
  _dmgNumVec.set(x, y, z).project(camera);
  if (!Number.isFinite(_dmgNumVec.x) || !Number.isFinite(_dmgNumVec.y)) return;
  if (_dmgNumVec.z < -1 || _dmgNumVec.z > 1) return;
  const sx = (_dmgNumVec.x * 0.5 + 0.5) * innerWidth;
  const sy = (-_dmgNumVec.y * 0.5 + 0.5) * innerHeight;
  if (sx < -40 || sx > innerWidth + 40 || sy < -40 || sy > innerHeight + 40) return;
  let el = _dmgNumPool.pop();
  if (!el) {
    el = document.createElement('div');
    el.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:60;white-space:nowrap;' +
      'font:900 18px/1 monospace;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.65),0 0 6px rgba(0,0,0,.45);' +
      'will-change:transform,opacity;display:none;';
    document.body.appendChild(el);
  }
  const text = amount >= 10 ? String(Math.round(amount)) : String(Math.round(amount * 10) / 10);
  el.textContent = crit ? text + '!' : text;
  el.style.color = crit ? '#ffd966' : '#ffffff';
  el.style.fontSize = crit ? '22px' : '18px';
  el.style.display = 'block';
  el.style.transition = 'none';
  el.style.opacity = '1';
  el.style.transform = 'translate(' + sx + 'px,' + sy + 'px) translate(-50%,-50%) scale(0.8)';
  /* Flush the style change so the transition starts from the spawn pose. */
  void el.offsetWidth;
  el.style.transition = 'transform 0.7s ease-out, opacity 0.7s ease-out';
  el.style.transform = 'translate(' + sx + 'px,' + (sy - 46) + 'px) translate(-50%,-50%) scale(' + (crit ? 1.2 : 1.05) + ')';
  el.style.opacity = '0';
  setTimeout(() => { el.style.display = 'none'; _dmgNumPool.push(el); }, 720);
}

const eatCanvas = document.createElement('canvas'); eatCanvas.width = eatCanvas.height = 8;
(function () { const c = eatCanvas.getContext('2d'); c.fillStyle = '#ffd966'; c.fillRect(2, 2, 4, 4); c.fillStyle = '#fff5b0'; c.fillRect(3, 3, 2, 2); })();
const eatTex = new THREE.CanvasTexture(eatCanvas); eatTex.magFilter = THREE.NearestFilter;
const eatMat = new THREE.SpriteMaterial({ map: eatTex, transparent: true, depthWrite: false });
const eatParticles = [];
function spawnEatParticle(x, y, z) {
  if (eatParticles.length > PARTICLE_CAPS.eat) return;
  const sprite = acquireSprite(_spritePools.eat, eatMat);
  sprite.position.set(x + (Math.random() - 0.5) * 0.2, y + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.2);
  sprite.userData.vel.set((Math.random() - 0.5) * 1.2, 1 + Math.random() * 1.2, (Math.random() - 0.5) * 1.2);
  sprite.userData.life = 0.5; sprite.userData.maxLife = 0.5;
  sprite.scale.set(0.09, 0.09, 1);
  scene.add(sprite); eatParticles.push(sprite);
}
function updateEatParticles(dt) {
  for (let i = eatParticles.length - 1; i >= 0; i--) {
    const p = eatParticles[i]; p.userData.life -= dt;
    if (p.userData.life <= 0) { eatParticles.splice(i, 1); releaseSprite(_spritePools.eat, p); continue; }
    p.position.x += p.userData.vel.x * dt; p.position.y += p.userData.vel.y * dt; p.position.z += p.userData.vel.z * dt;
    p.userData.vel.y -= 4 * dt;
    const sc = 0.09 * (p.userData.life / p.userData.maxLife);
    p.scale.set(sc, sc, 1);
  }
}
const trailCanvas = document.createElement('canvas'); trailCanvas.width = trailCanvas.height = 8;
(function () { const c = trailCanvas.getContext('2d'); c.fillStyle = '#ffffff'; c.fillRect(3, 3, 2, 2); c.fillStyle = '#d8d8d8'; c.fillRect(2, 3, 1, 2); c.fillRect(5, 3, 1, 2); })();
const trailTex = new THREE.CanvasTexture(trailCanvas); trailTex.magFilter = THREE.NearestFilter;
const trailMat = new THREE.SpriteMaterial({ map: trailTex, transparent: true, depthWrite: false, opacity: 0.7 });
const trailParticles = [];
function spawnArrowTrail(x, y, z) {
  if (trailParticles.length > PARTICLE_CAPS.trail) return;
  const sprite = acquireSprite(_spritePools.trail, trailMat);
  sprite.position.set(x, y, z);
  sprite.userData.life = 0.35; sprite.userData.maxLife = 0.35;
  sprite.scale.set(0.12, 0.12, 1);
  scene.add(sprite); trailParticles.push(sprite);
}
function updateTrailParticles(dt) {
  for (let i = trailParticles.length - 1; i >= 0; i--) {
    const p = trailParticles[i]; p.userData.life -= dt;
    if (p.userData.life <= 0) { trailParticles.splice(i, 1); releaseSprite(_spritePools.trail, p); continue; }
    const sc = 0.12 * (p.userData.life / p.userData.maxLife);
    p.scale.set(sc, sc, 1);
  }
}
const glintCanvas = document.createElement('canvas'); glintCanvas.width = glintCanvas.height = 8;
(function () { const c = glintCanvas.getContext('2d'); c.fillStyle = '#c060ff'; c.fillRect(3, 0, 2, 2); c.fillRect(0, 3, 2, 2); c.fillRect(6, 3, 2, 2); c.fillRect(3, 6, 2, 2); c.fillStyle = '#ffffff'; c.fillRect(3, 3, 2, 2); })();
const glintTex = new THREE.CanvasTexture(glintCanvas); glintTex.magFilter = THREE.NearestFilter;
const glintMat = new THREE.SpriteMaterial({ map: glintTex, transparent: true, depthWrite: false, color: 0xc060ff });
const glintParticles = [];
function spawnGlintParticle(x, y, z) {
  if (glintParticles.length > PARTICLE_CAPS.glint) return;
  const sprite = acquireSprite(_spritePools.glint, glintMat);
  sprite.position.set(x, y, z);
  sprite.userData.vel.set((Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4);
  sprite.userData.life = 0.8; sprite.userData.maxLife = 0.8;
  sprite.scale.set(0.12, 0.12, 1);
  scene.add(sprite); glintParticles.push(sprite);
}
function updateGlintParticles(dt) {
  for (let i = glintParticles.length - 1; i >= 0; i--) {
    const p = glintParticles[i]; p.userData.life -= dt;
    if (p.userData.life <= 0) { glintParticles.splice(i, 1); releaseSprite(_spritePools.glint, p); continue; }
    p.position.x += p.userData.vel.x * dt; p.position.y += p.userData.vel.y * dt; p.position.z += p.userData.vel.z * dt;
    const sc = 0.12 * (p.userData.life / p.userData.maxLife);
    p.scale.set(sc, sc, 1);
  }
}
function spawnGlintParticles(x, y, z) {
  for (let i = 0; i < 8; i++) spawnGlintParticle(x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.3);
}
let glintTimer = 0;
function updateEnchantedGlint(dt) {
  const stack = heldStack(); const def = stack ? ITEMS[stack.id] : null;
  if (!def || def.kind !== 'bow' || def.enchant.power === 0 || camMode !== 0) return;
  glintTimer -= dt; if (glintTimer > 0) return;
  glintTimer = 0.16;
  const eye = getEyePos(); const dir = getLookDir();
  const right = _v3a.crossVectors(dir, UP_VEC).normalize();
  const up = _v3b.crossVectors(right, dir).normalize();
  const px = eye.x + right.x * 0.4 + up.x * -0.3 + dir.x * 0.7;
  const py = eye.y + right.y * 0.4 + up.y * -0.3 + dir.y * 0.7;
  const pz = eye.z + right.z * 0.4 + up.z * -0.3 + dir.z * 0.7;
  spawnGlintParticle(px + (Math.random() - 0.5) * 0.25, py + (Math.random() - 0.5) * 0.25, pz + (Math.random() - 0.5) * 0.25);
}

