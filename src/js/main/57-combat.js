/* ============================================================================
   19. COMBAT  (Vanilla Java 1.9+ rules)
   ========================================================================== */
const SWEEP_VISUALS = [];
function spawnSweepCrescent() {
  const geo = new THREE.RingGeometry(0.75, 2.35, 22, 1, Math.PI / 2 - Math.PI * 0.45, Math.PI * 0.9);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  const grp = new THREE.Group();
  grp.add(mesh);
  const dir = getLookDir();
  grp.position.set(player.pos.x + dir.x * 0.9, player.pos.y + 1.05, player.pos.z + dir.z * 0.9);
  grp.rotation.y = player.yaw;
  grp.scale.setScalar(0.62);
  scene.add(grp);
  SWEEP_VISUALS.push({ grp, mat, life: 0.26, maxLife: 0.26 });
}
function updateSweepVisuals(dt) {
  for (let i = SWEEP_VISUALS.length - 1; i >= 0; i--) {
    const s = SWEEP_VISUALS[i];
    s.life -= dt;
    if (s.life <= 0) { scene.remove(s.grp); s.grp.traverse(o => { o.geometry?.dispose?.(); }); s.mat.dispose(); SWEEP_VISUALS.splice(i, 1); continue; }
    const t = 1 - s.life / s.maxLife;
    s.grp.scale.setScalar(0.62 + t * 0.72);
    s.mat.opacity = 0.85 * (1 - t);
  }
}
function getHeldAttackStats() {
  const profile = getHeldCombatProfile();
  const sharp = (teamUpgrades[PLAYER_TEAM.name] && teamUpgrades[PLAYER_TEAM.name].sharpness) || 0;
  let dmg = profile.damage;
  if (sharp > 0 && profile.def && (profile.def.tool === 'sword' || profile.def.tool === 'axe' || profile.def.tool === 'pickaxe')) dmg += 1.25 * sharp;
  return { damage: dmg, attackTicks: profile.attackTicks, speed: COMBAT_1_9_CONFIG.TICKS_PER_SECOND / profile.attackTicks, kind: profile.def ? profile.def.tool : null };
}

/* ---- Attack helpers shared by melee and sweep ----------------------------- */

function targetHitCenter(rp) {
  return { x: rp.renderPos.x, y: rp.renderPos.y + Math.min(1.4, (rp.height || 1.8) * 0.62), z: rp.renderPos.z };
}
function isLiveCombatTarget(rp) {
  if (!rp || !rp.alive || rp.eliminated || rp.respawning) return false;
  if (typeof rp.health === 'number' && rp.health <= 0) return false;
  if (rp.model && !rp.model.visible) return false;
  return true;
}
/* Voxel line of sight from the attacker's eye to the target's chest.
   tagLineOfSight is owned by the nametag code so both systems agree on what
   counts as a wall (water, ladders and transparent blocks never block). */
function combatLineOfSight(eye, rp) {
  if (typeof tagLineOfSight !== 'function') return true;
  const c = targetHitCenter(rp);
  return tagLineOfSight(eye, c);
}
function kbBlocked(x, y, z) {
  const id = getBlock(Math.floor(x), Math.floor(y), Math.floor(z));
  if (!id) return false;
  const def = BLOCKS[id];
  return !def || (!def.trans && !def.ladder);
}
/* Keep an impulse from firing the victim through the geometry they are
   standing against: a ceiling caps the pop, a wall damps the push. */
function clampKnockbackToWorld(rp, kb) {
  const px = rp.renderPos.x, py = rp.renderPos.y, pz = rp.renderPos.z;
  const h = rp.height || 1.8;
  if (kbBlocked(px, py + h + 0.1, pz) || kbBlocked(px, py + h + 0.6, pz)) kb[1] = Math.min(kb[1], PVP_FEEL.ceilingKbCap);
  const hl = Math.hypot(kb[0], kb[2]);
  if (hl > 0.01) {
    const chestY = py + Math.min(1.2, h * 0.6);
    if (kbBlocked(px + (kb[0] / hl) * 0.45, chestY, pz + (kb[2] / hl) * 0.45)) { kb[0] *= PVP_FEEL.wallKbScale; kb[2] *= PVP_FEEL.wallKbScale; }
  }
  return kb;
}
function damagePower(amount) { return clamp(amount / 6.5, 0.55, 2.2); }
/* One owner for the visual punch of a landed hit, scaled by the damage dealt. */
function meleeHitFeedback(rp, x, y, z, amount, crit) {
  const power = damagePower(amount);
  spawnImpactParticles(x, y, z, crit, power);
  if (crit) spawnCritParticles(x, y, z, power);
  spawnDamageNumber(rp.renderPos.x, rp.renderPos.y + (rp.height || 1.8) + 0.25, rp.renderPos.z, amount, crit);
  triggerParticleHitStop(crit ? 0.06 : 0.03);
}

/* Apply a 1.9 sweep to every other enemy in the arc in front of the player.
   Sweeps are friendly-fire free and cannot reach through walls. */
function performSweepAttack(primary, profile, charge, sprinting) {
  const sweepCfg = COMBAT_1_9_CONFIG.sweep;
  if (!profile.sword || !player.onGround || sprinting) return;
  if (charge < sweepCfg.minCharge) return;
  const eye = getEyePos(); const ex = eye.x, ey = eye.y, ez = eye.z;
  const look = getLookDir();
  const flat = Math.hypot(look.x, look.z) || 1;
  const lx = look.x / flat, lz = look.z / flat;
  const targets = [];
  for (const rp of remotePlayers) {
    if (!rp || rp === primary || rp === player || !isLiveCombatTarget(rp)) continue;
    /* Sweeps are friendly-fire free: never hit a teammate. */
    if (rp.teamName === PLAYER_TEAM.name) continue;
    /* Respect the same 10-tick hurt window as a direct hit. */
    if (rp.hurtTimer > 0) continue;
    const dx = rp.renderPos.x - player.pos.x, dz = rp.renderPos.z - player.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > sweepCfg.radius || dist < 1e-4) continue;
    const dy = rp.renderPos.y - player.pos.y;
    if (dy < -2.2 || dy > 2.6) continue;
    if ((dx / dist) * lx + (dz / dist) * lz < sweepCfg.arcCos) continue;
    /* An arc is not an x-ray: each extra target needs its own eye-to-chest
       line of sight before it can take damage. */
    if (!combatLineOfSight({ x: ex, y: ey, z: ez }, rp)) continue;
    targets.push({ rp, dx: dx / dist, dz: dz / dist });
  }
  if (targets.length === 0) return;
  const kbStr = COMBAT_1_9_CONFIG.knockback.base * COMBAT_1_9_CONFIG.knockback.horizontalUnit;
  for (const { rp, dx, dz } of targets) {
    const kb = clampKnockbackToWorld(rp, [dx * kbStr, sweepCfg.kbVertical, dz * kbStr]);
    const amount = sweepCfg.damage;
    if (rp.isBot && NET.mode === 'host') {
      damageBot(rp, amount, NET.myName, kb);
    } else {
      netSend({ t: 'dmg', target: rp.id, amount, source: NET.myName, kb, p: charge, tool: 'sword', sweep: true, atk: [player.pos.x, player.pos.y, player.pos.z], _from: NET.myId });
      rp.flashHurt();
      rp.applyOptimisticDamage(amount, remoteIsStalled(rp));
    }
    const c = targetHitCenter(rp);
    meleeHitFeedback(rp, c.x, c.y, c.z, amount, false);
  }
  spawnSweepCrescent();
  SFX.sweep();
}

function attackEntityTarget(hit) {
  if (player.swordBlocking) return false;
  if (player.eliminated || player.eating || player.respawnCooldown > 0 || player.spectator) return false;
  if (!hit || !hit.entity) return false;
  const rp = hit.entity;
  if (!isLiveCombatTarget(rp)) return false;
  /* The hit object must come from the ENTITY_REACH ray; a stale one is
     never allowed to extend melee range. */
  if (typeof hit.t === 'number' && hit.t > ENTITY_REACH + 0.01) return false;

  const eye = getEyePos(); const ex = eye.x, ey = eye.y, ez = eye.z;
  const look = getLookDir(); const dirX = look.x, dirY = look.y, dirZ = look.z;
  /* Exact point where the hitbox was entered, so crit/impact particles land
     on the sword hit instead of a fixed offset above the victim's feet. */
  const t = typeof hit.t === 'number' ? hit.t : ENTITY_REACH;
  const hx = ex + dirX * t, hy = ey + dirY * t, hz = ez + dirZ * t;

  if (NET.inLobby || matchStarting) {
    /* Particle-only sparring in the lounge and during the pre-match
       countdown: the arm swings and hit sparks fly, but no damage,
       knockback or hurt flash is applied. */
    const profile = getHeldCombatProfile();
    const chargeProgress = getAttackProgress(profile);
    SFX.hit(false);
    spawnImpactParticles(hx, hy, hz, chargeProgress > COMBAT_1_9_CONFIG.crit.minCharge, 1);
    return true;
  }
  /* Never damage through a wall or a hidden/dead model. */
  if (!combatLineOfSight({ x: ex, y: ey, z: ez }, rp)) return false;
  /* 10-tick (500 ms) melee cadence: the victim cannot be hit again until the
     red hurt flash has expired. The caller already spent the swing. */
  if (rp.hurtTimer > 0) return false;

  const profile = getHeldCombatProfile();
  const chargeProgress = getAttackProgress(profile);
  /* Hypixel Bed Wars runs on 1.8.9: every swing deals full damage (the 10-tick
     hurt window is the only limiter), a crit only needs a fall, and there is no
     sweeping attack. The PvP arena keeps the modern 1.9 charge rules. */
  const legacyCombat = gameMode === 'bedwars';
  const charge = legacyCombat ? 1 : getChargeDamageMultiplier(chargeProgress);
  player.attackCooldownMax = profile.attackTicks / COMBAT_1_9_CONFIG.TICKS_PER_SECOND;
  player.attackTicksMax = profile.attackTicks;

  /* Sprint hits trade the sweep for extra knockback, exactly like Java:
     sprinting attacks never crit and never sweep. Ctrl-sprint counts too. */
  const sprinting = (player.sprint || keys['ControlLeft'] || keys['ControlRight']) && !player.sneak;
  const sprintHit = sprinting && Math.hypot(player.vel.x, player.vel.z) > 1.2;
  const sprintReset = !!player.sprintResetReady;
  player.sprintResetReady = false;
  /* A W-tap is a hit after releasing sprint. Hitting while still sprinting
     already gets the sprint impulse, so the two bonuses never stack. */
  const wTapHit = sprintReset && !sprinting;
  /* Modern Java critical: fully charged, airborne and falling, not
     sprinting, not on a ladder. 1.8 only requires the fall. */
  const isCrit = !player.onGround && player.vel.y < 0 && !sprinting && !isInLadderBlock(player.pos) &&
    (legacyCombat || chargeProgress > COMBAT_1_9_CONFIG.crit.minCharge);

  const sharp = (teamUpgrades[PLAYER_TEAM.name] && teamUpgrades[PLAYER_TEAM.name].sharpness) || 0;
  const sharpBonus = (sharp > 0 && profile.def && (profile.def.tool === 'sword' || profile.def.tool === 'axe' || profile.def.tool === 'pickaxe')) ? 1.25 * sharp : 0;
  /* `charge` is the 1.9 damage multiplier for the current attack strength. */
  let damage = (profile.damage + sharpBonus) * charge;
  if (isCrit) damage *= PVP_FEEL.critMultiplier;

  SFX.hit(isCrit);

  /* Knockback travels along the attacker's flat look direction, not the
     direction to the target, so strafing hits still push where you aim. */
  const flat = Math.hypot(dirX, dirZ) || 1;
  const lx = dirX / flat, lz = dirZ / flat;
  let kbStr, kbVert;
  if (profile.knockbackStick) { kbStr = COMBAT_1_9_CONFIG.knockbackStick.kb; kbVert = COMBAT_1_9_CONFIG.knockbackStick.vertical; }
  /* Sprinting attacks get vanilla's extra knockback; the W-tap window keeps
     its legacy bonus for players who time it. */
  else { kbStr = pvpHorizontalKb(sprintHit || wTapHit); kbVert = pvpVerticalKb(); }
  const kb = clampKnockbackToWorld(rp, [lx * kbStr, kbVert, lz * kbStr]);

  const msg = {
    t: 'dmg', target: rp.id, amount: damage, source: NET.myName, kb, p: charge,
    tool: profile.def ? (profile.def.tool || 'fist') : 'fist',
    crit: isCrit, atk: [player.pos.x, player.pos.y, player.pos.z], _from: NET.myId
  };
  /* Mobs are host-authoritative like bots: the host applies the hit, clients
     forward it and get their feedback from the local model. */
  if (rp.isMob) {
    if (NET.mode === 'host') damageMob(rp, damage, NET.myName, kb, NET.myId);
    else { netSend(msg); mobFlashHurt(rp); }
    meleeHitFeedback(rp, hx, hy, hz, damage, isCrit);
    if (sprintHit) player.sprint = false;
    return true;
  }
  if (rp.isBot && NET.mode === 'host') {
    /* Bots are simulated here; their state packet would never echo our own
       broadcast back, so apply the authoritative hit directly. */
    damageBot(rp, damage, NET.myName, kb);
  } else {
    netSend(msg);
    rp.flashHurt();
    /* Our own copy of the victim updates as soon as their state packet arrives,
       which can take a second if they are throttled in a background tab - so
       show our hit immediately and let their authoritative health correct it. */
    rp.applyOptimisticDamage(damage, remoteIsStalled(rp));
  }

  meleeHitFeedback(rp, hx, hy, hz, damage, isCrit);
  /* 1.8 has no sweep and no crit banner; 1.9 keeps both. */
  if (!legacyCombat) {
    if (isCrit) showMessage('CRITICAL HIT!', '#ffd966');
    else performSweepAttack(rp, profile, chargeProgress, sprinting);
  }
  /* A landed sprint hit ends the sprint, forcing the player to W-tap again. */
  if (sprintHit) player.sprint = false;
  return true;
}
function updateAutoAttack(dt) {
  if (!mining) return;
  if (player.swordBlocking) return;
  if (invOpen || shopOpen || upgradeOpen || chestOpen) return;
  if (player.eliminated || player.eating || player.bowCharging || player.respawnCooldown > 0 || player.spectator) return;
  if (!isPlayLocked()) return;
  const p = getAttackCooldownFraction();
  if (p < 0.999) return;
  const { entity } = getCrosshairTarget();
  if (!entity) return;
  SFX.swordSwing();
  startSwing();
  attackEntityTarget(entity);
  /* Spend the swing once, after the hit has read the charged attack strength. */
  resetSwingCooldown();
}
function tryManualAttack() {
  if (matchEvolved || player.eliminated || player.eating || player.respawnCooldown > 0 || player.spectator) return;
  /* A left click cancels a held sword block and immediately arms the
     sprint-reset bonus, exactly like a 1.8 block-hit into a combo. */
  if (player.swordBlocking) { player.swordBlocking = false; player.sprintResetReady = true; }
  const { entity } = getCrosshairTarget();
  SFX.swordSwing();
  startSwing();
  if (entity) attackEntityTarget(entity);
  /* Every swing spends the attack cooldown exactly once, hit or miss, and
     only after the hit snapshot above was taken at full charge. */
  resetSwingCooldown();
}

