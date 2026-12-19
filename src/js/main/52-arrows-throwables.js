/* ============================================================================
   14. ARROWS & THROWABLES
   ========================================================================== */
const arrows = [];
const arrowGeo = new THREE.BoxGeometry(0.06, 0.06, 0.5);
const arrowMat = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.5, metalness: 0.15, emissive: 0x110022, emissiveIntensity: 0.4 });
class Arrow {
  constructor(x, y, z, vx, vy, vz, damage, knockback, ownerIsPlayer) {
    this.pos = new THREE.Vector3(x, y, z); this.vel = new THREE.Vector3(vx, vy, vz);
    this.damage = damage; this.knockback = knockback; this.ownerIsPlayer = ownerIsPlayer;
    this.life = 6; this.removed = false; this.stuck = false; this.stuckTimer = 0;
    this.mesh = new THREE.Mesh(arrowGeo, arrowMat); this.mesh.castShadow = true;
    this.mesh.position.copy(this.pos); scene.add(this.mesh); this._trailTimer = 0;
  }
  update(dt) {
    if (this.removed) return;
    if (this.stuck) { this.stuckTimer += dt; if (this.stuckTimer > 3) this.remove(); return; }
    this.life -= dt; if (this.life <= 0) { this.remove(); return; }
    this.vel.y -= 22 * dt;
    const speed = this.vel.length();
    const steps = Math.max(1, Math.ceil(speed * dt / 0.4));
    const sdt = dt / steps;
    for (let s = 0; s < steps; s++) {
      const nx = this.pos.x + this.vel.x * sdt;
      const ny = this.pos.y + this.vel.y * sdt;
      const nz = this.pos.z + this.vel.z * sdt;
      if (getBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz))) { this.stuck = true; this.vel.set(0, 0, 0); this.pos.set(nx, ny, nz); this.mesh.position.copy(this.pos); if (player.pos.distanceTo(this.pos) < 24) SFX.arrowHit(); return; }
      this.pos.set(nx, ny, nz);
      if (this.ownerIsPlayer) {
        for (const rp of remotePlayers) {
          if (!rp.alive) continue;
          const dx = rp.pos.x - this.pos.x, dy = (rp.pos.y + rp.height * 0.5) - this.pos.y, dz = rp.pos.z - this.pos.z;
          if (Math.hypot(dx, dz) < 0.55 && Math.abs(dy) < 1.0) {
            const amount = this.damage;
            const horiz = Math.hypot(this.vel.x, this.vel.z) || 1;
            const kb = [(this.vel.x / horiz) * this.knockback * 6, this.knockback * 3, (this.vel.z / horiz) * this.knockback * 6];
            const targetName = rp.name;
            if (NET.inLobby) {
              /* Lounge sparring: spark and ding, but no damage packet at all. */
              spawnImpactParticles(this.pos.x, this.pos.y, this.pos.z, false);
              SFX.arrowDing();
              this.remove(); return;
            }
            if (rp.isBot && NET.mode === 'host') {
              damageBot(rp, amount, NET.myName, kb);
            } else {
              const msg = { t: 'dmg', target: rp.id, amount, source: NET.myName, kb, tool: 'arrow', atk: [this.pos.x, this.pos.y, this.pos.z], _from: NET.myId };
              netSend(msg);
              rp.flashHurt();
              rp.applyOptimisticDamage(amount, remoteIsStalled(rp));
            }
            spawnImpactParticles(this.pos.x, this.pos.y, this.pos.z, false);
            spawnCritParticles(this.pos.x, this.pos.y, this.pos.z);
            SFX.arrowDing();
            const hp = Math.max(0, Math.ceil(rp.health));
            addEventMessage('<b>' + targetName + '</b> is on <b>' + hp + ' HP</b>!', '#ffd966');
            this.remove(); return;
          }
        }
        /* Host-simulated mobs (dragons, defenders) are valid arrow targets. */
        const mobHit = typeof mobProjectileHit === 'function' ? mobProjectileHit(this.pos, this.damage, this.knockback, NET.myName, NET.myId, true) : null;
        if (mobHit) {
          spawnImpactParticles(this.pos.x, this.pos.y, this.pos.z, false);
          spawnCritParticles(this.pos.x, this.pos.y, this.pos.z);
          SFX.arrowDing();
          this.remove(); return;
        }
      }
    }
    this.mesh.position.copy(this.pos);
    if (this.vel.lengthSq() > 0.01) { _v3a.copy(this.vel).normalize(); _quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _v3a); this.mesh.quaternion.copy(_quat); }
    this._trailTimer -= dt;
    if (this._trailTimer <= 0) { this._trailTimer = 0.04; spawnArrowTrail(this.pos.x, this.pos.y, this.pos.z); }
  }
  remove() { if (this.removed) return; this.removed = true; scene.remove(this.mesh); }
}
function startBowCharge(hand) {
  if (matchStarting || player.eliminated || player.respawnCooldown > 0 || player.spectator) return false;
  if (countItem('arrow') <= 0) { showMessage('No arrows!', '#ff6666'); return false; }
  player.bowCharging = true; player.bowCharge = 0; player.bowHand = hand || 'main';
  SFX.bowDraw();
  return true;
}
function releaseBow() {
  if (!player.bowCharging) return;
  const stack = handStack(player.bowHand); const def = stack ? ITEMS[stack.id] : null;
  player.bowCharging = false;
  player.bowFovSnap = true;
  const charge = player.bowCharge; player.bowCharge = 0;
  if (!def || def.kind !== 'bow') return;
  if (charge < 0.1) return;
  if (countItem('arrow') <= 0) { showMessage('No arrows!', '#ff6666'); return; }
  consumeItem('arrow', 1);
  const eye = getEyePos(); const dir = getLookDir();
  const speed = 24 + charge * 36;
  const power = def.enchant.power; const punch = def.enchant.punch;
  const damage = charge * (5 + power * 4);
  const knockback = 1 + punch * 1.5;
  const a = new Arrow(eye.x + dir.x * 0.4, eye.y + dir.y * 0.4, eye.z + dir.z * 0.4, dir.x * speed, dir.y * speed + 1.5, dir.z * speed, damage, knockback, true);
  arrows.push(a); startSwing(); SFX.bowShot();
}
function updateArrows(dt) { for (let i = arrows.length - 1; i >= 0; i--) { arrows[i].update(dt); if (arrows[i].removed) arrows.splice(i, 1); } }

/* --- THROWABLES --- */
const throwables = [];
const fireballMat = new THREE.MeshStandardMaterial({ color: 0xffaa33, emissive: 0xff5500, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.0 });
const pearlMat = new THREE.MeshStandardMaterial({ color: 0x4ae0c0, emissive: 0x1a8060, emissiveIntensity: 1.2, roughness: 0.15, metalness: 0.1 });
const fireballGeo = new THREE.SphereGeometry(0.22, 10, 8);
const pearlGeo = new THREE.SphereGeometry(0.18, 10, 8);
const snowballMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.9, metalness: 0.0 });
const bridgeEggMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.7, metalness: 0.0, emissive: 0x221a08, emissiveIntensity: 0.2 });
const snowballGeo = new THREE.SphereGeometry(0.16, 8, 6);
const bridgeEggGeo = new THREE.SphereGeometry(0.18, 8, 6);

/* Projectiles used to detonate at the first sample inside the block they hit.
   A blast-resistant block (end stone, obsidian, ...) then "shielded" that
   explosion from its own centre, cancelling the fireball knockback entirely.
   Binary-search the last free point so the explosion/teleport happens on the
   surface instead of inside the geometry. */
function refineImpactPoint(ax, ay, az, bx, by, bz) {
  for (let i = 0; i < 6; i++) {
    const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
    if (getBlock(Math.floor(mx), Math.floor(my), Math.floor(mz))) { bx = mx; by = my; bz = mz; }
    else { ax = mx; ay = my; az = mz; }
  }
  return [ax, ay, az];
}

/* Find a spot for the pearl's owner close to the contact point that the player
   hitbox can actually occupy. Walking back along the projectile's path keeps
   the result next to the wall instead of the old behaviour, where landing
   inside the wall made the collision resolver pop the player onto its top. */
function findPearlLanding(x, y, z, vx, vz) {
  const hd = Math.hypot(vx, vz);
  const bx = hd > 0.001 ? -vx / hd : 0, bz = hd > 0.001 ? -vz / hd : 0;
  const sx = hd > 0.001 ? -bz : 1, sz = hd > 0.001 ? bx : 0;
  /* Try the contact height first, then step downwards (a ceiling hit has to
     drop below the block), and only step upwards as a last resort so the
     player is never popped on top of a wall or ceiling. */
  const yOffsets = [0, -0.2, -0.4, -0.6, -0.8, -1.0, -1.2, -1.4, -1.6, -1.8, -2.0, 0.3, 0.6, 0.9, 1.2];
  const laterals = [0, 0.35, -0.35, 0.7, -0.7];
  for (let back = 0; back <= 2.0; back += 0.15) {
    for (const lat of laterals) {
      const px = x + bx * back + sx * lat;
      const pz = z + bz * back + sz * lat;
      for (const dy of yOffsets) {
        const py = y + dy;
        if (!blockedAt(px, py, pz, 1.8)) return [px, py, pz];
      }
    }
  }
  return [x, y + 1.2, z];
}

class Throwable {
  constructor(type, x, y, z, vx, vy, vz, ownerIsPlayer) {
    this.type = type;
    this.pos = new THREE.Vector3(x, y, z);
    this.vel = new THREE.Vector3(vx, vy, vz);
    this.ownerIsPlayer = ownerIsPlayer;
    this.life = type === 'fireball' ? 6 : 5;
    this.removed = false;
    this.trailTimer = 0;
    if (type === 'fireball') { this.mesh = new THREE.Mesh(fireballGeo, fireballMat); }
    else if (type === 'snowball') { this.mesh = new THREE.Mesh(snowballGeo, snowballMat); }
    else if (type === 'bridge_egg') { this.mesh = new THREE.Mesh(bridgeEggGeo, bridgeEggMat); this.bridgeBlocks = 144; this.bridgeDelay = 0.18; }
    else { this.mesh = new THREE.Mesh(pearlGeo, pearlMat); }
    this.mesh.castShadow = true;
    this.mesh.position.copy(this.pos);
    scene.add(this.mesh);
  }
  update(dt) {
    if (this.removed) return;
    this.life -= dt;
    if (this.life <= 0) { this.doImpact(); return; }
    if (this.type === 'fireball') this.vel.y -= 20 * dt;
    else if (this.type === 'bridge_egg') this.vel.y -= 16 * dt;
    else this.vel.y -= 22 * dt;
    const speed = this.vel.length();
    const steps = Math.max(1, Math.ceil(speed * dt / 0.4));
    const sdt = dt / steps;
    for (let s = 0; s < steps; s++) {
      const nx = this.pos.x + this.vel.x * sdt;
      const ny = this.pos.y + this.vel.y * sdt;
      const nz = this.pos.z + this.vel.z * sdt;
      if (getBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz))) {
        const [ix, iy, iz] = refineImpactPoint(this.pos.x, this.pos.y, this.pos.z, nx, ny, nz);
        this.pos.set(ix, iy, iz);
        this.doImpact();
        return;
      }
      this.pos.set(nx, ny, nz);
      if (this.type === 'bridge_egg') this.bridgeStep(sdt);
      if ((this.type === 'fireball' || this.type === 'snowball') && this.ownerIsPlayer) {
        for (const rp of remotePlayers) {
          if (!rp.alive) continue;
          const dx = rp.pos.x - this.pos.x, dy = (rp.pos.y + rp.height * 0.5) - this.pos.y, dz = rp.pos.z - this.pos.z;
          if (Math.hypot(dx, dz) < 0.6 && Math.abs(dy) < 1.1) { if (this.type === 'snowball') this.hitSnowball(rp); else this.doImpact(); return; }
        }
        if (this.type === 'fireball') {
          const mob = typeof mobProbeHit === 'function' ? mobProbeHit(this.pos, true) : null;
          if (mob) { this.doImpact(); return; }
        } else {
          const mob = typeof mobProjectileHit === 'function' ? mobProjectileHit(this.pos, 0.5, 1, NET.myName, NET.myId, true) : null;
          if (mob) { spawnImpactParticles(this.pos.x, this.pos.y, this.pos.z, false); SFX.snowballHit(); this.remove(); return; }
        }
      }
    }
    this.mesh.position.copy(this.pos);
    this.trailTimer -= dt;
    if (this.trailTimer <= 0) {
      this.trailTimer = 0.04;
      if (this.type === 'fireball') spawnEatParticle(this.pos.x, this.pos.y, this.pos.z);
      else spawnGlintParticle(this.pos.x, this.pos.y, this.pos.z);
    }
  }
  /* Bridge Egg: lays the owner's team wool under the flight path, three lanes
     wide, until the block budget runs out or the egg hits something solid. */
  bridgeStep(dt) {
    if (NET.inLobby || this.bridgeBlocks <= 0) return;
    if (this.bridgeDelay > 0) { this.bridgeDelay -= dt; return; }
    const by = Math.floor(this.pos.y) - 1;
    if (by < 0) return;
    const hd = Math.hypot(this.vel.x, this.vel.z);
    const sx = hd > 0.01 ? -this.vel.z / hd : 1, sz = hd > 0.01 ? this.vel.x / hd : 0;
    for (const off of [0, -1, 1]) {
      if (this.bridgeBlocks <= 0) return;
      const px = Math.floor(this.pos.x + sx * off), pz = Math.floor(this.pos.z + sz * off);
      if (getBlock(px, by, pz) || mapProtected.has(wk(px, by, pz))) continue;
      setBlock(px, by, pz, PLAYER_TEAM.wool); markDirty(px, by, pz); broadcastBlock(px, by, pz, PLAYER_TEAM.wool);
      this.bridgeBlocks--;
    }
  }
  /* Snowball: a short knockback burst with almost no damage. damageBot
     ignores zero-damage hits, so the tiny amount keeps the knockback. */
  hitSnowball(rp) {
    if (this.removed) return;
    const horiz = Math.hypot(this.vel.x, this.vel.z) || 1;
    const kb = [(this.vel.x / horiz) * 5, 3, (this.vel.z / horiz) * 5];
    const amount = 0.5;
    if (!NET.inLobby) {
      if (rp.isBot && NET.mode === 'host') damageBot(rp, amount, NET.myName, kb);
      else {
        netSend({ t: 'dmg', target: rp.id, amount, source: NET.myName, kb, atk: [this.pos.x, this.pos.y, this.pos.z], _from: NET.myId });
        rp.flashHurt();
      }
    }
    spawnImpactParticles(this.pos.x, this.pos.y, this.pos.z, false);
    SFX.snowballHit();
    this.remove();
  }
  doImpact() {
    if (this.removed) return;
    this.removed = true;
    scene.remove(this.mesh);
    if (this.type === 'fireball') {
      fireballExplode(this.pos.x, this.pos.y, this.pos.z);
    } else if (this.type === 'snowball') {
      spawnImpactParticles(this.pos.x, this.pos.y, this.pos.z, false);
    } else if (this.type === 'bridge_egg') {
      spawnCritParticles(this.pos.x, this.pos.y, this.pos.z);
    } else if (this.type === 'ender_pearl' && this.ownerIsPlayer) {
      spawnGlintParticles(this.pos.x, this.pos.y, this.pos.z);
      const [lx, ly, lz] = findPearlLanding(this.pos.x, this.pos.y, this.pos.z, this.vel.x, this.vel.z);
      player.pos.set(lx, ly, lz);
      player.vel.set(0, -1.5, 0);
      player.onGround = false;
      maxFallY = player.pos.y; player.fallDistance = 0;
      player.noFallDamageUntil = performance.now() + 1500;
      /* Shared helper applies the configured Java self-damage last, so a lethal
         pearl still leaves the death/respawn state untouched. */
      applyEnderPearlLanding(player, { skipMomentum: true });
      SFX.pearlLand();
      netSend({ t: 'tp', id: NET.myId, x: player.pos.x, y: player.pos.y, z: player.pos.z });
    }
  }
  remove() { if (this.removed) return; this.removed = true; scene.remove(this.mesh); }
}
function throwHeldItem(hand) {
  if (matchStarting || player.eliminated || player.respawnCooldown > 0 || player.spectator) return;
  const stack = handStack(hand); const def = stack ? ITEMS[stack.id] : null;
  if (!def || def.kind !== 'throwable') return;
  const eye = getEyePos(); const dir = getLookDir();
  const speed = def.throwType === 'fireball' ? 22 : 24;
  const t = new Throwable(def.throwType,
    eye.x + dir.x * 0.5, eye.y + dir.y * 0.5, eye.z + dir.z * 0.5,
    dir.x * speed, dir.y * speed + 1.0, dir.z * speed, true);
  throwables.push(t);
  consumeHandItem(hand, 1);
  startSwing();
  SFX.throwItem(def.throwType);
}
/* The eating loop only applies `heal` and the effect markers; these one-frame
   markers are turned into the real player state here (Golden Apple / Magic
   Milk, see 05a-extra-items.js). */
function tickConsumableMarkers() {
  const fx = player.effects;
  if (fx.absorption) { player.absorption = Math.max(player.absorption, 4); player.absorptionTimer = Math.max(player.absorptionTimer, fx.absorption); fx.absorption = 0; updateHealthBar(); }
  if (fx.regen) { player.regenTimer = Math.max(player.regenTimer, fx.regen); player.regenTick = 0; fx.regen = 0; }
  if (fx.milk) { fx.speed = 0; fx.jump = 0; fx.invis = 0; fx.regen = 0; player.regenTimer = 0; fx.milk = 0; showMessage('Potion effects cleared', '#c060ff'); }
}
function updateThrowables(dt) { tickConsumableMarkers(); for (let i = throwables.length - 1; i >= 0; i--) { throwables[i].update(dt); if (throwables[i].removed) throwables.splice(i, 1); } }

const KB_BASE = 16;
function explosionKbVector(ex, ey, ez, px, py, pz, maxDist, strengthScale, verticalBase, verticalScale) {
  const dx = px - ex, dy = (py + 0.9) - ey, dz = pz - ez;
  const d = Math.hypot(dx, dy, dz);
  if (d >= maxDist) return null;
  const strength = strengthScale * (1 - d / maxDist);
  const horiz = Math.hypot(dx, dz);
  if (horiz > 0.15) return [(dx / horiz) * KB_BASE * strength, verticalBase + verticalScale * strength, (dz / horiz) * KB_BASE * strength];
  const ang = Math.random() * Math.PI * 2;
  return [Math.cos(ang) * KB_BASE * strength * 0.6, verticalBase + verticalScale * strength, Math.sin(ang) * KB_BASE * strength * 0.6];
}

function fireballExplode(ex, ey, ez) {
  const radius = 2.5;
  /* The lounge is indestructible and PvP-free: keep the particle burst only. */
  if (NET.inLobby) { spawnCritParticles(ex, ey, ez); return; }
  const r = Math.ceil(radius);
  const cx = Math.floor(ex), cy = Math.floor(ey), cz = Math.floor(ez);
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
    const d = Math.hypot(dx, dy, dz); if (d > radius) continue;
    const bx = cx + dx, by = cy + dy, bz = cz + dz;
    const id = getBlock(bx, by, bz); if (!id) continue;
    const bdef = BLOCKS[id]; if (!bdef) continue;
    if (bdef.bed) continue;
    if (mapProtected.has(wk(bx, by, bz))) continue;
    const blastRes = bdef.blastRes !== undefined ? bdef.blastRes : 1;
    if (blastRes >= 6) continue;
    const effectivePower = radius * (1 - d / (radius * 1.15));
    if (effectivePower * 3 <= blastRes) continue;
    if (isBlockShielded(ex, ey, ez, bx, by, bz)) continue;
    setBlock(bx, by, bz, 0); markDirty(bx, by, bz);
    broadcastBlock(bx, by, bz, 0);
  }
  const DMG = 4;
  if (!player.eliminated && player.respawnCooldown <= 0 && !player.spectator && performance.now() >= player.spawnProtectUntil) {
    const dx = player.pos.x - ex, dy = player.pos.y + 0.9 - ey, dz = player.pos.z - ez;
    const d = Math.hypot(dx, dy, dz);
    if (d < radius + 1.0 && !isBlockShielded(ex, ey, ez, Math.floor(player.pos.x), Math.floor(player.pos.y), Math.floor(player.pos.z))) {
      const dmg = Math.max(1, Math.round(DMG * (1 - d / (radius + 1.0))));
      const kb = explosionKbVector(ex, ey, ez, player.pos.x, player.pos.y, player.pos.z, radius + 1.6, 1.35, 7.5, 4.5);
      damagePlayer(dmg, 'Fireball', false, kb);
    }
  }
  for (const rp of remotePlayers) {
    if (!rp.alive) continue;
    const dx = rp.pos.x - ex, dy = rp.pos.y + 0.9 - ey, dz = rp.pos.z - ez;
    const d = Math.hypot(dx, dy, dz);
    if (d < radius + 1.0 && !isBlockShielded(ex, ey, ez, Math.floor(rp.pos.x), Math.floor(rp.pos.y), Math.floor(rp.pos.z))) {
      const dmg = Math.max(1, Math.round(DMG * (1 - d / (radius + 1.0))));
      const kb = explosionKbVector(ex, ey, ez, rp.pos.x, rp.pos.y, rp.pos.z, radius + 1.6, 1.35, 7.5, 4.5);
      if (rp.isBot && NET.mode === 'host') damageBot(rp, dmg, NET.myName, kb);
      else {
        const msg = { t: 'dmg', target: rp.id, amount: dmg, source: NET.myName, kb, _from: NET.myId };
        netSend(msg);
        rp.flashHurt();
      }
    }
  }
  spawnCritParticles(ex, ey, ez);
  const pd = Math.hypot(player.pos.x - ex, player.pos.z - ez);
  if (pd < 20) showMessage('BOOM!', '#ff8844');
}

