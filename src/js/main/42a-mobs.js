/* ============================================================================
   HOSTILE / DEFENDER MOBS
   ----------------------------------------------------------------------------
   Host-authoritative, like bots: the host simulates the AI and broadcasts
   spawn / state / death packets; clients only render and interpolate.

   Kinds:
     dragon  - Ender Dragon, spawned at Sudden Death. Circles the map, dives,
               breathes, destroys player-built blocks and damages everyone.
     golem   - Dream Defender (iron golem), bought as a team upgrade. Guards
               the team's base and attacks intruders.
     bedbug  - Bed Bug (silverfish), spawned by the Bed Bug team upgrade when
               an enemy enters the base.
   ========================================================================== */
const MOB_XP = { dragon: 100, golem: 15, bedbug: 5 };
const MOB_NAMES = { dragon: 'Ender Dragon', golem: 'Dream Defender', bedbug: 'Bed Bug' };
const MOB_CAP = 16;
let mobs = [];
let mobSerial = 0;
let mobNetAccum = 0;
const mobRespawnAt = {}; for (const t of TEAMS) mobRespawnAt[t.name] = 0;
const mobBedBugAt = {}; for (const t of TEAMS) mobBedBugAt[t.name] = 0;

function findMobById(id) { for (const m of mobs) if (m && m.id === id) return m; return null; }
function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
function mobOwnedMaterial(hex, emissive) {
  if (!emissive) return getBoxMat(hex);
  const m = new THREE.MeshStandardMaterial({ color: hex, emissive, emissiveIntensity: 1.8, roughness: 0.55, metalness: 0.1 });
  m.userData._mobOwned = true;
  return m;
}
function mobBox(parent, w, h, d, x, y, z, hex, emissive) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mobOwnedMaterial(hex, emissive));
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/* ---- Models --------------------------------------------------------------- */
function buildDragonModel() {
  const g = new THREE.Group(); const parts = {};
  /* Tapered body from chest to hips. */
  mobBox(g, 1.5, 1.15, 1.7, 0, 1.0, 0.3, 0x14101c);
  mobBox(g, 1.15, 0.95, 1.5, 0, 1.05, -1.15, 0x1a1222);
  mobBox(g, 0.8, 0.78, 1.0, 0, 1.1, -2.05, 0x1e1428);
  /* Spine ridge. */
  for (let i = 0; i < 6; i++) mobBox(g, 0.15, 0.3 + i * 0.02, 0.36, 0, 1.62, 1.0 - i * 0.5, 0x33204a);
  /* Neck and head. */
  for (let i = 0; i < 3; i++) mobBox(g, 0.6 - i * 0.1, 0.55, 0.55, 0, 1.15 + i * 0.04, -2.6 - i * 0.42, 0x1e1428);
  const head = new THREE.Group(); head.position.set(0, 1.28, -4.05); g.add(head); parts.head = head;
  mobBox(head, 1.0, 0.78, 1.15, 0, 0, -0.4, 0x201630);
  mobBox(head, 0.55, 0.4, 0.6, 0, -0.12, -1.15, 0x2a1c3e);
  mobBox(head, 0.2, 0.16, 0.1, -0.3, 0.14, -1.02, 0xff48e8, 0xff20d0);
  mobBox(head, 0.2, 0.16, 0.1, 0.3, 0.14, -1.02, 0xff48e8, 0xff20d0);
  mobBox(head, 0.13, 0.55, 0.13, -0.32, 0.55, -0.2, 0x0e0a12);
  mobBox(head, 0.13, 0.55, 0.13, 0.32, 0.55, -0.2, 0x0e0a12);
  /* Wings: two swept panels per side plus a lighter leading-edge bone, so the
     silhouette reads as a wing from the front, side and below. */
  function buildWing(side) {
    const wing = new THREE.Group(); wing.position.set(side * 0.7, 1.35, 0.1);
    /* Dihedral tilt: a perfectly flat wing is edge-on from the front, so the
       membrane plane is angled up and the depth reads as visible area. */
    wing.rotation.x = 0.3;
    const seg1 = new THREE.Group(); seg1.rotation.y = -side * 0.22; wing.add(seg1);
    mobBox(seg1, 3.0, 0.1, 1.45, side * 1.5, 0, 0.15, 0x2c1f44);
    mobBox(seg1, 3.0, 0.13, 0.14, side * 1.5, 0.04, -0.5, 0x4a3468);
    const seg2 = new THREE.Group(); seg2.rotation.y = -side * 0.55; wing.add(seg2);
    mobBox(seg2, 2.1, 0.09, 1.0, side * 1.0, -0.01, 0.6, 0x241a38);
    mobBox(seg2, 2.1, 0.11, 0.1, side * 1.0, 0.02, 0.12, 0x3e2b58);
    return wing;
  }
  parts.wingL = buildWing(-1); g.add(parts.wingL);
  parts.wingR = buildWing(1); g.add(parts.wingR);
  /* Tail: a chain of shrinking segments. */
  parts.tail = [];
  for (let i = 0; i < 6; i++) {
    const seg = mobBox(g, 0.48 - i * 0.07, 0.34 - i * 0.04, 0.62, 0, 1.0 - i * 0.06, 1.55 + i * 0.55, 0x160f1e);
    parts.tail.push(seg);
  }
  g.userData.parts = parts;
  return g;
}
function buildGolemModel() {
  const g = new THREE.Group(); const parts = {};
  const legL = new THREE.Group(); legL.position.set(-0.25, 1.0, 0); g.add(legL);
  mobBox(legL, 0.3, 1.0, 0.35, 0, -0.5, 0, 0x8a8a94);
  const legR = new THREE.Group(); legR.position.set(0.25, 1.0, 0); g.add(legR);
  mobBox(legR, 0.3, 1.0, 0.35, 0, -0.5, 0, 0x8a8a94);
  mobBox(g, 0.9, 1.1, 0.55, 0, 1.55, 0, 0xb8b8c0);
  mobBox(g, 0.96, 0.18, 0.6, 0, 1.12, 0, 0x8a8a94);
  const armL = new THREE.Group(); armL.position.set(-0.62, 1.95, 0); g.add(armL);
  mobBox(armL, 0.28, 1.15, 0.3, 0, -0.45, 0, 0xa8a8b2);
  const armR = new THREE.Group(); armR.position.set(0.62, 1.95, 0); g.add(armR);
  mobBox(armR, 0.28, 1.15, 0.3, 0, -0.45, 0, 0xa8a8b2);
  mobBox(g, 0.6, 0.55, 0.55, 0, 2.32, 0, 0xc8c8d0);
  mobBox(g, 0.25, 0.2, 0.2, 0, 2.26, -0.35, 0x9a9aa4);
  mobBox(g, 0.1, 0.08, 0.04, -0.14, 2.4, -0.29, 0xff5a4a, 0xff2a1a);
  mobBox(g, 0.1, 0.08, 0.04, 0.14, 2.4, -0.29, 0xff5a4a, 0xff2a1a);
  mobBox(g, 0.06, 0.32, 0.06, 0.16, 2.05, 0.26, 0x4a8a3a);
  mobBox(g, 0.05, 0.2, 0.05, -0.2, 1.8, 0.25, 0x3a7028);
  parts.legL = legL; parts.legR = legR; parts.armL = armL; parts.armR = armR;
  g.userData.parts = parts;
  return g;
}
function buildBedBugModel() {
  const g = new THREE.Group(); const parts = {};
  mobBox(g, 0.3, 0.2, 0.32, 0, 0.24, 0.2, 0xb8b8c2);
  mobBox(g, 0.26, 0.18, 0.28, 0, 0.22, -0.08, 0xc8c8d2);
  mobBox(g, 0.22, 0.16, 0.24, 0, 0.2, -0.33, 0xd8d8e0);
  mobBox(g, 0.18, 0.14, 0.18, 0, 0.2, -0.52, 0xe0e0e8);
  mobBox(g, 0.05, 0.05, 0.22, -0.06, 0.28, -0.68, 0x8a8a94);
  mobBox(g, 0.05, 0.05, 0.22, 0.06, 0.28, -0.68, 0x8a8a94);
  mobBox(g, 0.04, 0.04, 0.04, -0.05, 0.26, -0.6, 0x101014);
  mobBox(g, 0.04, 0.04, 0.04, 0.05, 0.26, -0.6, 0x101014);
  parts.legs = [];
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const leg = mobBox(g, 0.04, 0.16, 0.04, side * 0.17, 0.12, 0.16 - i * 0.2, 0x9a9aa4);
      parts.legs.push(leg);
    }
  }
  g.userData.parts = parts;
  return g;
}

/* ---- Mob entities --------------------------------------------------------- */
const MOB_STATS = {
  dragon: { health: 200, height: 2.4, radius: 1.5, speed: 13, attack: 5, reach: 3.4 },
  golem: { health: 70, height: 2.75, radius: 0.55, speed: 3.4, attack: 5, reach: 2.4 },
  bedbug: { health: 8, height: 0.55, radius: 0.3, speed: 4.6, attack: 1, reach: 1.3 }
};
function createMob(type, teamName, x, y, z, opts) {
  const o = opts || {};
  if (mobs.length >= MOB_CAP) return null;
  const stats = MOB_STATS[type]; if (!stats) return null;
  const mob = {
    id: o.id || ('mob_' + (++mobSerial) + '_' + type),
    type, isMob: true, teamName: teamName || null,
    pos: new THREE.Vector3(x, y, z), targetPos: new THREE.Vector3(x, y, z),
    renderPos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(),
    yaw: o.yaw || 0, targetYaw: o.yaw || 0,
    height: stats.height, radius: stats.radius, hitRadius: stats.radius,
    health: o.hp !== undefined ? o.hp : stats.health, maxHealth: o.mx !== undefined ? o.mx : stats.health,
    alive: true, eliminated: false, respawning: false, remote: !!o.remote,
    hurtTimer: 0, attackCd: 0, aiTime: Math.random() * 10, removeAt: 0,
    onGround: false, model: null, parts: null, phase: 'circle', orbitAngle: Math.random() * Math.PI * 2,
    diveTimer: 5 + Math.random() * 4, diveTime: 0, diveTarget: null, breathCd: 3 + Math.random() * 2, breakCd: 0,
    wander: null, wanderUntil: 0, life: type === 'bedbug' ? 22 : 0, lastAttackerName: null, lastAttackerId: null
  };
  mob.model = type === 'dragon' ? buildDragonModel() : type === 'golem' ? buildGolemModel() : buildBedBugModel();
  mob.parts = mob.model.userData.parts || {};
  mob.model.position.copy(mob.pos);
  scene.add(mob.model);
  mobs.push(mob);
  if (!o.silent && NET.mode === 'host') netSend({ t: 'mob', a: 'spawn', id: mob.id, k: type, team: mob.teamName, x, y, z, hp: mob.health, mx: mob.maxHealth, yaw: mob.yaw });
  return mob;
}
function disposeMob(mob) {
  if (!mob) return;
  if (mob.model) {
    scene.remove(mob.model);
    mob.model.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material && o.material.userData && o.material.userData._mobOwned) o.material.dispose(); } });
    mob.model = null;
  }
}
function clearMobs() {
  for (const m of mobs) disposeMob(m);
  mobs = [];
  mobNetAccum = 0;
  for (const t of TEAMS) { mobRespawnAt[t.name] = 0; mobBedBugAt[t.name] = 0; }
}
function mobFlashHurt(mob) { mob.hurtTimer = 0.3; }

/* ---- Damage / death ------------------------------------------------------- */
function killMob(mob, sourceName, sourceId) {
  if (!mob || !mob.alive) return;
  mob.alive = false; mob.eliminated = true; mob.removeAt = performance.now() + 900;
  if (mob.model) mob.model.visible = false;
  const p = mob.pos;
  try { spawnCritParticles(p.x, p.y + mob.height * 0.5, p.z, mob.type === 'dragon' ? 2.2 : 1); } catch (e) { }
  try { if (mob.type === 'dragon') SFX.explosion(); else SFX.snowballHit(); } catch (e) { }
  addEventMessage(`<b style="color:#d8a0ff">${MOB_NAMES[mob.type] || mob.type}</b> was slain${sourceName ? ' by <b>' + sourceName + '</b>' : ''}`, '#d8a0ff');
  if (mob.type === 'golem' && mob.teamName) mobRespawnAt[mob.teamName] = performance.now() + 9000;
  const xp = MOB_XP[mob.type] || 0;
  if (NET.mode === 'host') {
    if (xp && sourceId) {
      if (sourceId === NET.myId) { if (typeof addXp === 'function') addXp(xp, (MOB_NAMES[mob.type] || 'mob') + ' slain'); }
      else netSend({ t: 'xp', to: sourceId, amount: xp, reason: (MOB_NAMES[mob.type] || 'mob') + ' slain' });
    }
    netSend({ t: 'mob', a: 'dead', id: mob.id, by: sourceName || null, byId: sourceId || null });
  }
}
function damageMob(mob, amount, sourceName, kb, sourceId) {
  if (!mob || !mob.alive || !(amount > 0)) return false;
  mob.lastAttackerName = sourceName || mob.lastAttackerName;
  mob.lastAttackerId = sourceId || mob.lastAttackerId;
  if (NET.mode !== 'host') { mobFlashHurt(mob); return false; }
  if (mob.hurtTimer > 0) return false;
  mob.health -= amount;
  mobFlashHurt(mob);
  try { spawnDamageNumber(mob.pos.x, mob.pos.y + mob.height + 0.3, mob.pos.z, amount, false); } catch (e) { }
  try { SFX.hit(false); } catch (e) { }
  if (kb && mob.type !== 'dragon') {
    mob.vel.x += kb[0] * 0.16; mob.vel.z += kb[2] * 0.16;
    mob.vel.y = Math.max(mob.vel.y, kb[1] * 0.25);
  }
  if (mob.health <= 0) killMob(mob, sourceName, sourceId);
  return true;
}
/* AOE helper used by fireball explosions. */
function mobAoeDamage(ex, ey, ez, radius, amount, sourceName, sourceId) {
  if (NET.mode !== 'host') return;
  for (const mob of mobs) {
    if (!mob.alive) continue;
    const d = Math.hypot(mob.pos.x - ex, mob.pos.y + mob.height * 0.4 - ey, mob.pos.z - ez);
    if (d > radius) continue;
    damageMob(mob, Math.max(1, Math.round(amount * (1 - d / (radius + 1)))), sourceName, null, sourceId);
  }
}

/* ---- Target selection ----------------------------------------------------- */
function mobFindNearestEnemy(mob, maxD) {
  let best = null;
  const consider = (kind, entity, pos, teamName, id, name) => {
    if (teamName && mob.teamName && teamName === mob.teamName) return;
    const d = Math.hypot(pos.x - mob.pos.x, pos.z - mob.pos.z);
    if (d >= maxD) return;
    const dy = pos.y - mob.pos.y;
    /* A flying dragon hunts far below it; ground mobs stay near their level. */
    const down = mob.type === 'dragon' ? 48 : 4, up = mob.type === 'dragon' ? 48 : 8;
    if (dy < -down || dy > up) return;
    if (!best || d < best.dist) best = { kind, entity, pos, dist: d, id, name };
  };
  if (PLAYER_TEAM.name !== mob.teamName && !player.eliminated && !player.spectator && player.respawnCooldown <= 0) consider('local', player, player.pos, PLAYER_TEAM.name, NET.myId, NET.myName);
  for (const b of bots) if (b && b.alive && !b.eliminated && !b.respawning) consider('bot', b, b.pos, b.teamName, b.id, b.name);
  for (const rp of remotePlayers) if (rp && !rp.isBot && rp.alive && !rp.respawning) consider('remote', rp, rp.pos, rp.teamName, rp.id, rp.name);
  return best;
}
function mobAttackTarget(mob, target, amount, kb) {
  if (!target) return;
  const src = MOB_NAMES[mob.type] || 'Mob';
  if (target.kind === 'local') {
    damagePlayer(amount, src, false, kb, { attackerPos: [mob.pos.x, mob.pos.y + mob.height * 0.5, mob.pos.z], tool: 'mob' });
  } else if (target.kind === 'bot') {
    damageBot(target.entity, amount, src, kb);
  } else if (target.kind === 'remote' && NET.mode === 'host') {
    netSend({ t: 'dmg', target: target.entity.id, amount, source: src, kb, tool: 'mob', _from: NET.myId });
  }
}
function mobKbToward(mob, pos, strength) {
  const dx = pos.x - mob.pos.x, dz = pos.z - mob.pos.z;
  const d = Math.hypot(dx, dz) || 1;
  return [(dx / d) * (strength || 7), 4.5, (dz / d) * (strength || 7)];
}

/* ---- World helpers -------------------------------------------------------- */
function mobBreakBlocksAround(cx, cy, cz, radius) {
  const r = Math.ceil(radius);
  let broken = 0;
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
    if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
    const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy, z = Math.floor(cz) + dz;
    const id = getBlock(x, y, z); if (!id) continue;
    const def = BLOCKS[id];
    if (!def || def.bed || def.unbreakable || def.shop || def.upgrade || def.chest) continue;
    if (mapProtected.has(wk(x, y, z))) continue;
    setBlock(x, y, z, 0);
    markDirty(x, y, z);
    broadcastBlock(x, y, z, 0);
    broken++;
    if (broken % 4 === 0) { try { spawnImpactParticles(x + 0.5, y + 0.5, z + 0.5, false, 0.6); } catch (e) { } }
  }
  return broken;
}
function mobMoveGround(mob, dt, target, speed) {
  const dx = target.x - mob.pos.x, dz = target.z - mob.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.05) {
    const want = Math.atan2(-dx, -dz);
    mob.yaw = lerpAngle(mob.yaw, want, Math.min(1, dt * 9));
    const tvx = (dx / dist) * speed, tvz = (dz / dist) * speed;
    const k = Math.min(1, dt * 9);
    mob.vel.x += (tvx - mob.vel.x) * k;
    mob.vel.z += (tvz - mob.vel.z) * k;
  } else {
    mob.vel.x *= Math.max(0, 1 - dt * 8);
    mob.vel.z *= Math.max(0, 1 - dt * 8);
  }
  mob.vel.y -= 28 * dt;
  const before = Math.hypot(mob.vel.x, mob.vel.z);
  const dxm = mob.vel.x * dt, dzm = mob.vel.z * dt;
  mob.onGround = false;
  mob.pos.x += dxm; resolveAxisFor(mob, 0, dxm);
  const dym = mob.vel.y * dt;
  mob.pos.y += dym; resolveAxisFor(mob, 1, dym);
  mob.pos.z += dzm; resolveAxisFor(mob, 2, dzm);
  if (!mob.onGround && mob.vel.y <= 0) mob.onGround = checkGroundFor(mob);
  /* Hop over a wall instead of grinding against it. */
  if (mob.onGround && dist > 1.0 && Math.hypot(mob.vel.x, mob.vel.z) < before * 0.45) mob.vel.y = 7.6;
  if (mob.pos.y < -12) { killMob(mob, null, null); }
}
function mobMouthPos(mob, out) {
  const s = Math.sin(mob.yaw), c = Math.cos(mob.yaw);
  return out.set(mob.pos.x - s * 3.4, mob.pos.y + 1.3, mob.pos.z - c * 3.4);
}

/* ---- Dragon behaviour ----------------------------------------------------- */
const _mobMouth = new THREE.Vector3();
function dragonBreakBlocks(mob) {
  if (NET.mode !== 'host') return;
  mobMouthPos(mob, _mobMouth);
  mobBreakBlocksAround(_mobMouth.x, _mobMouth.y, _mobMouth.z, 1.9);
  mobBreakBlocksAround(mob.pos.x, mob.pos.y + 1.0, mob.pos.z, 1.3);
}
function spawnDragonBreathVisual(x1, y1, z1, x2, y2, z2) {
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t, z = z1 + (z2 - z1) * t;
    try { spawnGlintParticle(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.5); } catch (e) { }
  }
}
function dragonBreath(mob) {
  const target = mobFindNearestEnemy(mob, 999);
  if (!target) return;
  mobMouthPos(mob, _mobMouth);
  const sx = _mobMouth.x, sy = _mobMouth.y, sz = _mobMouth.z;
  const tx = target.pos.x, ty = target.pos.y + 0.9, tz = target.pos.z;
  let dx = tx - sx, dy = ty - sy, dz = tz - sz;
  const full = Math.hypot(dx, dy, dz) || 1;
  dx /= full; dy /= full; dz /= full;
  let len = Math.min(22, full + 2);
  for (let t = 0.6; t <= len; t += 0.5) {
    if (getBlock(Math.floor(sx + dx * t), Math.floor(sy + dy * t), Math.floor(sz + dz * t))) { len = t; break; }
  }
  const ex = sx + dx * len, ey = sy + dy * len, ez = sz + dz * len;
  spawnDragonBreathVisual(sx, sy, sz, ex, ey, ez);
  if (NET.mode !== 'host') return;
  netSend({ t: 'mob', a: 'breath', p1: [sx, sy, sz], p2: [ex, ey, ez] });
  /* Melt player-built blocks along the beam. */
  for (let t = 1; t <= len; t += 1.1) mobBreakBlocksAround(sx + dx * t, sy + dy * t, sz + dz * t, 1.1);
  /* Damage every target close to the beam once. */
  const hit = new Set();
  const tryHit = (kind, entity, pos, id, name) => {
    if (!pos || hit.has(id)) return;
    const vx = pos.x - sx, vy = pos.y + 0.9 - sy, vz = pos.z - sz;
    const t = clamp(vx * dx + vy * dy + vz * dz, 0, len);
    const px = sx + dx * t, py = sy + dy * t, pz = sz + dz * t;
    if (Math.hypot(pos.x - px, pos.y + 0.9 - py, pos.z - pz) > 1.5) return;
    hit.add(id);
    mobAttackTarget(mob, { kind, entity, pos, id, name }, 4, mobKbToward(mob, pos, 5));
  };
  tryHit('local', player, player.pos, NET.myId, NET.myName);
  for (const b of bots) if (b && b.alive && !b.eliminated) tryHit('bot', b, b.pos, b.id, b.name);
  for (const rp of remotePlayers) if (rp && !rp.isBot && rp.alive && !rp.respawning) tryHit('remote', rp, rp.pos, rp.id, rp.name);
}
function updateDragon(mob, dt) {
  mob.aiTime += dt;
  const target = mobFindNearestEnemy(mob, 999);
  if (mob.phase === 'dive') {
    mob.diveTime -= dt;
    const tp = mob.diveTarget && mob.diveTarget.pos ? mob.diveTarget.pos : mob.pos;
    const gx = tp.x, gy = tp.y + 2.5, gz = tp.z;
    const dx = gx - mob.pos.x, dy = gy - mob.pos.y, dz = gz - mob.pos.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const sp = 19;
    mob.pos.x += (dx / d) * sp * dt; mob.pos.y += (dy / d) * sp * dt; mob.pos.z += (dz / d) * sp * dt;
    mob.yaw = lerpAngle(mob.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 5));
    if (mob.diveTime <= 0 || d < 2.4) { mob.phase = 'circle'; mob.diveTimer = 7 + Math.random() * 5; }
  } else {
    mob.orbitAngle += dt * 0.24;
    const r = 32;
    const gx = Math.cos(mob.orbitAngle) * r;
    const gz = Math.sin(mob.orbitAngle) * r;
    const gy = BASE_Y + 19 + Math.sin(mob.aiTime * 0.6) * 3;
    const dx = gx - mob.pos.x, dy = gy - mob.pos.y, dz = gz - mob.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const sp = 11;
    mob.pos.x += (dx / Math.max(1, d)) * sp * dt;
    mob.pos.z += (dz / Math.max(1, d)) * sp * dt;
    mob.pos.y += dy * Math.min(1, dt * 1.2);
    mob.yaw = lerpAngle(mob.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 4));
    mob.diveTimer -= dt;
    if (mob.diveTimer <= 0 && target) { mob.phase = 'dive'; mob.diveTarget = target; mob.diveTime = 4.5; mob.diveTimer = 12; }
  }
  mob.pos.y = clamp(mob.pos.y, BASE_Y + 6, BASE_Y + 32);
  /* Contact damage */
  if (target && target.dist < 3.4 && Math.abs(target.pos.y - mob.pos.y) < 4 && mob.attackCd <= 0) {
    mobAttackTarget(mob, target, 5, mobKbToward(mob, target.pos, 8));
    mob.attackCd = 1.4;
  }
  mob.breathCd -= dt;
  if (mob.breathCd <= 0) { dragonBreath(mob); mob.breathCd = 5 + Math.random() * 2.5; }
  mob.breakCd -= dt;
  if (mob.breakCd <= 0) { mob.breakCd = 0.3; dragonBreakBlocks(mob); }
}
function spawnDragonWave(count) {
  if (gameMode !== 'bedwars' || !NET.started || matchStarting) return 0;
  if (NET.mode !== 'host') return 0;
  let spawned = 0;
  const n = Math.max(1, Math.min(3, count || 1));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random();
    const mob = createMob('dragon', null, Math.cos(a) * 28, BASE_Y + 20, Math.sin(a) * 28, { yaw: a });
    if (mob) spawned++;
  }
  if (spawned) {
    addEventMessage('<b style="color:#d8a0ff">Ender Dragon' + (spawned > 1 ? 's' : '') + ' spawned!</b>', '#d8a0ff');
    try { SFX.explosion(); } catch (e) { }
  }
  return spawned;
}

/* ---- Golem / bed bug behaviour ------------------------------------------- */
function updateGolem(mob, dt) {
  const anchor = mob.anchor || mob.pos;
  const enemy = mobFindNearestEnemy(mob, 12);
  if (enemy) {
    if (enemy.dist > MOB_STATS.golem.reach) mobMoveGround(mob, dt, enemy.pos, MOB_STATS.golem.speed);
    else {
      mob.vel.x *= Math.max(0, 1 - dt * 10); mob.vel.z *= Math.max(0, 1 - dt * 10);
      mob.yaw = lerpAngle(mob.yaw, Math.atan2(-(enemy.pos.x - mob.pos.x), -(enemy.pos.z - mob.pos.z)), Math.min(1, dt * 10));
      if (mob.attackCd <= 0) { mobAttackTarget(mob, enemy, MOB_STATS.golem.attack, mobKbToward(mob, enemy.pos, 7)); mob.attackCd = 1.1; }
    }
  } else {
    const now = performance.now();
    if (!mob.wander || now > mob.wanderUntil) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 6;
      mob.wander = new THREE.Vector3(anchor.x + Math.cos(a) * r, anchor.y, anchor.z + Math.sin(a) * r);
      mob.wanderUntil = now + 3000 + Math.random() * 3000;
    }
    mobMoveGround(mob, dt, mob.wander, 2.0);
  }
}
function updateBedBug(mob, dt) {
  mob.life -= dt;
  if (mob.life <= 0) { killMob(mob, null, null); return; }
  const enemy = mobFindNearestEnemy(mob, 14);
  if (enemy) {
    if (enemy.dist > MOB_STATS.bedbug.reach) mobMoveGround(mob, dt, enemy.pos, MOB_STATS.bedbug.speed);
    else {
      mob.vel.x *= Math.max(0, 1 - dt * 12); mob.vel.z *= Math.max(0, 1 - dt * 12);
      if (mob.attackCd <= 0) { mobAttackTarget(mob, enemy, MOB_STATS.bedbug.attack, mobKbToward(mob, enemy.pos, 3)); mob.attackCd = 0.7; }
    }
  } else if (mob.home) mobMoveGround(mob, dt, mob.home, 2.4);
}
function updateMobAI(mob, dt) {
  mob.attackCd = Math.max(0, mob.attackCd - dt);
  if (!mob.alive) return;
  if (mob.type === 'dragon') updateDragon(mob, dt);
  else if (mob.type === 'golem') updateGolem(mob, dt);
  else updateBedBug(mob, dt);
}

/* ---- Team upgrades: Dream Defender golems + Bed Bug swarm ---------------- */
function teamIntruderNear(team, radius) {
  let best = null, bestD = radius;
  const consider = (pos, teamName) => {
    if (!pos || teamName === team.name) return;
    const d = Math.hypot(pos.x - team.x, pos.z - team.z);
    if (d < bestD) { bestD = d; best = pos; }
  };
  if (!player.eliminated && !player.spectator) consider(player.pos, PLAYER_TEAM.name);
  for (const b of bots) if (b && b.alive && !b.eliminated) consider(b.pos, b.teamName);
  for (const rp of remotePlayers) if (rp && !rp.isBot && rp.alive && !rp.respawning) consider(rp.pos, rp.teamName);
  return best;
}
function maintainTeamMobs(dt) {
  if (NET.mode !== 'host') return;
  const now = performance.now();
  for (const team of TEAMS) {
    const tu = teamUpgrades[team.name] || {};
    const wantGolems = clamp(tu.dreamDefender | 0, 0, 2);
    if (wantGolems > 0 && now >= (mobRespawnAt[team.name] || 0)) {
      let alive = 0;
      for (const m of mobs) if (m.alive && m.type === 'golem' && m.teamName === team.name) alive++;
      if (alive < wantGolems) {
        const sx = team.spawnX != null ? team.spawnX : team.x, sz = team.spawnZ != null ? team.spawnZ : team.z;
        const g = createMob('golem', team.name, sx + (Math.random() - 0.5) * 3, BASE_Y + 1, sz + (Math.random() - 0.5) * 3);
        if (g) g.anchor = new THREE.Vector3(team.x, BASE_Y + 1, team.z);
        mobRespawnAt[team.name] = now + 9000;
      }
    }
    if ((tu.bedBug | 0) > 0 && now >= (mobBedBugAt[team.name] || 0)) {
      const intruder = teamIntruderNear(team, 12);
      if (intruder) {
        const sx = team.spawnX != null ? team.spawnX : team.x, sz = team.spawnZ != null ? team.spawnZ : team.z;
        for (let i = 0; i < 2; i++) {
          const b = createMob('bedbug', team.name, sx + (Math.random() - 0.5) * 2, BASE_Y + 1.2, sz + (Math.random() - 0.5) * 2);
          if (b) b.home = new THREE.Vector3(intruder.x, intruder.y, intruder.z);
        }
        mobBedBugAt[team.name] = now + 20000;
        addEventMessage(`<b style="color:#d8a0ff">Bed Bugs</b> swarm an intruder at <b style="color:${teamHex(team.name)}">${team.name}</b>'s base!`, '#d8a0ff');
        try { SFX.snowballHit(); } catch (e) { }
      }
    }
  }
}

/* ---- Per-frame update, animation and replication -------------------------- */
function animateMob(mob, dt) {
  const P = mob.model; if (!P) return;
  P.position.copy(mob.pos);
  P.rotation.y = mob.yaw;
  mob._animT = (mob._animT || 0) + dt;
  const at = mob._animT;
  if (mob.hurtTimer > 0) P.scale.setScalar(1 + Math.sin(at * 60) * 0.05);
  else P.scale.setScalar(1);
  const parts = mob.parts || {};
  if (mob.type === 'dragon') {
    const flap = Math.sin(at * 5.5) * 0.55;
    if (parts.wingL) parts.wingL.rotation.z = -0.18 - flap;
    if (parts.wingR) parts.wingR.rotation.z = 0.18 + flap;
    if (parts.head) parts.head.rotation.x = Math.sin(at * 1.3) * 0.08;
    if (parts.tail) parts.tail.forEach((seg, i) => { seg.position.x = Math.sin(at * 2.2 + i * 0.7) * 0.12; });
  } else if (mob.type === 'golem') {
    const speed = Math.hypot(mob.vel.x, mob.vel.z);
    const amp = clamp(speed / 4, 0, 1) * 0.55;
    const sw = Math.sin(at * speed * 2.4);
    if (parts.legL) parts.legL.rotation.x = sw * amp;
    if (parts.legR) parts.legR.rotation.x = -sw * amp;
    if (parts.armL) parts.armL.rotation.x = -sw * amp * 0.8;
    if (parts.armR) parts.armR.rotation.x = sw * amp * 0.8;
  } else {
    const wig = Math.sin(at * 14);
    if (parts.legs) parts.legs.forEach((leg, i) => { leg.rotation.x = wig * (i % 2 ? 0.5 : -0.5); });
  }
}
function updateMobs(dt) {
  if (!NET.started) return;
  if (NET.mode === 'host' && !matchStarting && !matchEvolved) maintainTeamMobs(dt);
  for (let i = mobs.length - 1; i >= 0; i--) {
    const mob = mobs[i];
    mob.hurtTimer = Math.max(0, mob.hurtTimer - dt);
    if (mob.remote) {
      if (mob.alive) {
        mob.pos.lerp(mob.targetPos, Math.min(1, dt * 10));
        mob.yaw = lerpAngle(mob.yaw, mob.targetYaw, Math.min(1, dt * 10));
      }
    } else if (mob.alive && !matchStarting && !matchEvolved) {
      updateMobAI(mob, dt);
    }
    mob.renderPos.copy(mob.pos);
    animateMob(mob, dt);
    if (!mob.alive && mob.removeAt && performance.now() > mob.removeAt) { disposeMob(mob); mobs.splice(i, 1); }
  }
  if (NET.mode !== 'host') return;
  mobNetAccum += dt;
  if (mobNetAccum < 0.1) return;
  mobNetAccum = 0;
  const batch = [];
  for (const mob of mobs) {
    if (!mob.alive || mob.remote) continue;
    batch.push([mob.id, +mob.pos.x.toFixed(2), +mob.pos.y.toFixed(2), +mob.pos.z.toFixed(2), +mob.yaw.toFixed(2), Math.max(0, Math.round(mob.health))]);
  }
  if (batch.length) netSend({ t: 'mob', a: 'st', b: batch }, { qos: 0 });
}
/* updateBots runs once per frame in a live match; ride it instead of editing
   the main loop. */
const _updateBotsForMobs = updateBots;
updateBots = function (dt) {
  _updateBotsForMobs(dt);
  updateMobs(dt);
};

/* ---- Inbound packets ------------------------------------------------------ */
function applyMobState(entry) {
  if (!Array.isArray(entry) || entry.length < 4) return;
  const mob = findMobById(entry[0]); if (!mob) return;
  mob.targetPos.set(entry[1], entry[2], entry[3]);
  if (typeof entry[4] === 'number') mob.targetYaw = entry[4];
  if (typeof entry[5] === 'number') mob.health = entry[5];
}
function handleMobPacket(data) {
  if (!data) return;
  if (data.a === 'spawn') {
    if (findMobById(data.id)) return;
    const mob = createMob(data.k, data.team, data.x, data.y, data.z, { id: data.id, hp: data.hp, mx: data.mx, yaw: data.yaw, silent: true, remote: true });
    if (mob) mob.targetPos.copy(mob.pos);
  } else if (data.a === 'st') {
    if (Array.isArray(data.b)) for (const e of data.b) applyMobState(e);
  } else if (data.a === 'dead') {
    const mob = findMobById(data.id);
    if (mob && mob.alive) {
      mob.alive = false; mob.eliminated = true; mob.removeAt = performance.now() + 900;
      if (mob.model) mob.model.visible = false;
      try { spawnCritParticles(mob.pos.x, mob.pos.y + mob.height * 0.5, mob.pos.z, 1.2); } catch (e) { }
      if (data.by) addEventMessage(`<b style="color:#d8a0ff">${MOB_NAMES[mob.type] || mob.type}</b> was slain by <b>${data.by}</b>`, '#d8a0ff');
    }
  } else if (data.a === 'breath') {
    if (Array.isArray(data.p1) && Array.isArray(data.p2)) spawnDragonBreathVisual(data.p1[0], data.p1[1], data.p1[2], data.p2[0], data.p2[1], data.p2[2]);
  } else if (data.a === 'clear') {
    clearMobs();
  }
}
const _handleNetDataForMobs = handleNetData;
handleNetData = function (data, fromId) {
  if (!data || !data.t) return _handleNetDataForMobs(data, fromId);
  if (data.t === 'who' && NET.mode === 'host') {
    /* A peer just (re)connected: replay every live mob so a late joiner sees
       the dragons and defenders instead of an empty world. */
    for (const mob of mobs) {
      if (!mob.alive || mob.remote) continue;
      netSend({ t: 'mob', a: 'spawn', id: mob.id, k: mob.type, team: mob.teamName, x: mob.pos.x, y: mob.pos.y, z: mob.pos.z, hp: mob.health, mx: mob.maxHealth, yaw: mob.yaw });
    }
  }
  const mobTarget = data.t === 'dmg' ? findMobById(data.target) : null;
  if (data.t !== 'mob' && data.t !== 'xp' && !mobTarget) return _handleNetDataForMobs(data, fromId);
  /* Mirror the base handler's duplicate + self-echo filtering: a replayed
     damage packet must never hurt a mob twice. */
  if (data._m) {
    if (seenMsg.has(data._m)) return;
    seenMsg.add(data._m); seenOrder.push(data._m);
    if (seenOrder.length > 800) { const old = seenOrder.shift(); seenMsg.delete(old); }
  }
  const src = data._from || data.from || fromId;
  if (src && NET.myId && src === NET.myId) return;
  if (data.t === 'mob') { handleMobPacket(data); return; }
  if (data.t === 'xp') {
    if (data.to === NET.myId && typeof addXp === 'function') addXp(data.amount, data.reason || 'match reward');
    return;
  }
  if (NET.mode === 'host' && mobTarget) damageMob(mobTarget, data.amount, data.source || 'Player', data.kb, src);
};

/* ---- Raycast / melee / projectile integration ----------------------------- */
const _getEntityRayHitForMobs = getEntityRayHit;
getEntityRayHit = function (origin, dir, maxD) {
  let best = _getEntityRayHitForMobs(origin, dir, maxD);
  let bestT = best ? best.t : maxD;
  for (const mob of mobs) {
    if (!mob || !mob.alive || !mob.model || !mob.model.visible) continue;
    if (!NET.inLobby && mob.teamName === PLAYER_TEAM.name) continue;   // friendly defender
    const r = (mob.hitRadius || 0.5) + ENTITY_HIT_INFLATE;
    _entMin.set(mob.renderPos.x - r, mob.renderPos.y - ENTITY_HIT_INFLATE, mob.renderPos.z - r);
    _entMax.set(mob.renderPos.x + r, mob.renderPos.y + mob.height + ENTITY_HIT_INFLATE, mob.renderPos.z + r);
    const hit = rayBoxIntersect(origin, dir, _entMin, _entMax);
    if (!hit || hit.t >= bestT) continue;
    if (typeof tagLineOfSight === 'function' && !tagLineOfSight(origin, { x: mob.renderPos.x, y: mob.renderPos.y + mob.height * 0.5, z: mob.renderPos.z })) continue;
    bestT = hit.t; best = { entity: mob, isPlayer: false, t: hit.t };
  }
  return best;
};
/* Shared by arrows and throwables: returns the mob that was hit, if any. */
function mobProjectileHit(pos, damage, knockback, sourceName, sourceId, skipFriendly) {
  for (const mob of mobs) {
    if (!mob || !mob.alive) continue;
    if (skipFriendly && mob.teamName === PLAYER_TEAM.name) continue;
    const dy = (mob.pos.y + mob.height * 0.5) - pos.y;
    if (Math.hypot(mob.pos.x - pos.x, mob.pos.z - pos.z) > (mob.hitRadius || 0.5) + 0.3) continue;
    if (Math.abs(dy) > mob.height * 0.5 + 0.6) continue;
    if (NET.mode === 'host') damageMob(mob, damage, sourceName, knockback ? [0, knockback * 2, 0] : null, sourceId);
    else {
      mobFlashHurt(mob);
      netSend({ t: 'dmg', target: mob.id, amount: damage, source: sourceName, tool: 'arrow', _from: sourceId });
    }
    return mob;
  }
  return null;
}
/* Collision probe without applying damage (fireballs explode on the mob). */
function mobProbeHit(pos, skipFriendly) {
  for (const mob of mobs) {
    if (!mob || !mob.alive) continue;
    if (skipFriendly && mob.teamName === PLAYER_TEAM.name) continue;
    const dy = (mob.pos.y + mob.height * 0.5) - pos.y;
    if (Math.hypot(mob.pos.x - pos.x, mob.pos.z - pos.z) > (mob.hitRadius || 0.5) + 0.35) continue;
    if (Math.abs(dy) > mob.height * 0.5 + 0.7) continue;
    return mob;
  }
  return null;
}
/* Fireball explosions also singe mobs. */
const _fireballExplodeForMobs = fireballExplode;
fireballExplode = function (ex, ey, ez) {
  _fireballExplodeForMobs(ex, ey, ez);
  mobAoeDamage(ex, ey, ez, 2.5, 4, NET.myName, NET.myId);
};

/* ---- Reset + debug -------------------------------------------------------- */
const _resetRoundStateForMobs = resetRoundState;
resetRoundState = function () {
  _resetRoundStateForMobs();
  clearMobs();
};
function debugSpawnMob(kind) {
  const type = String(kind || 'dragon').toLowerCase();
  const map = { dragon: 'dragon', golem: 'golem', defender: 'golem', bug: 'bedbug', bedbug: 'bedbug', silverfish: 'bedbug' };
  const k = map[type];
  if (!k) { devSay('Unknown mob "' + kind + '". Use dragon, golem or bug.', '#ff8888'); return; }
  if (NET.mode !== 'host') { devSay('Only the host simulates mobs.', '#ff8888'); return; }
  const dir = getLookDir();
  const x = player.pos.x + dir.x * 5, z = player.pos.z + dir.z * 5;
  const y = k === 'dragon' ? player.pos.y + 12 : player.pos.y;
  const mob = createMob(k, k === 'dragon' ? null : PLAYER_TEAM.name, x, y, z);
  if (!mob) { devSay('Mob cap reached.', '#ff8888'); return; }
  if (k === 'golem') mob.anchor = new THREE.Vector3(PLAYER_TEAM.x, BASE_Y + 1, PLAYER_TEAM.z);
  devSay('Spawned ' + (MOB_NAMES[k] || k) + '.', '#7fe0a0');
}
function debugClearMobs() { clearMobs(); devSay('All mobs cleared.', '#7fe0a0'); }
