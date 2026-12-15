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

/* Apply a 1.9 sweep to every other enemy in the arc in front of the player. */
function performSweepAttack(primary, profile, charge) {
  const sweepCfg = COMBAT_1_9_CONFIG.sweep;
  if (!profile.sword || !player.onGround || player.sprint) return;
  if (charge < sweepCfg.minCharge) return;
  const look = getLookDir();
  const flat = Math.hypot(look.x, look.z) || 1;
  const lx = look.x / flat, lz = look.z / flat;
  const targets = [];
  for (const rp of remotePlayers) {
    if (!rp || rp === primary || !rp.alive || rp.eliminated || rp.respawning) continue;
    /* Sweeps are friendly-fire free: never hit a teammate. */
    if (rp.teamName === PLAYER_TEAM.name) continue;
    const dx = rp.renderPos.x - player.pos.x, dz = rp.renderPos.z - player.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > sweepCfg.radius || dist < 1e-4) continue;
    const dy = rp.renderPos.y - player.pos.y;
    if (dy < -2.2 || dy > 2.6) continue;
    if ((dx / dist) * lx + (dz / dist) * lz < sweepCfg.arcCos) continue;
    targets.push({ rp, dx: dx / dist, dz: dz / dist });
  }
  if (targets.length === 0) return;
  const kbStr = COMBAT_1_9_CONFIG.knockback.base * COMBAT_1_9_CONFIG.knockback.horizontalUnit;
  for (const { rp, dx, dz } of targets) {
    const kb = [dx * kbStr, 4.6, dz * kbStr];
    const amount = sweepCfg.damage;
    if (rp.isBot && NET.mode === 'host') {
      damageBot(rp, amount, NET.myName, kb);
    } else {
      netSend({ t: 'dmg', target: rp.id, amount, source: NET.myName, kb, p: charge, tool: 'sword', sweep: true, atk: [player.pos.x, player.pos.y, player.pos.z], _from: NET.myId });
      rp.flashHurt();
      rp.applyOptimisticDamage(amount, remoteIsStalled(rp));
    }
    spawnCritParticles(rp.renderPos.x, rp.renderPos.y + 1.1, rp.renderPos.z);
  }
  spawnSweepCrescent();
  SFX.sweep();
}

function attackEntityTarget(hit) {
  if (player.swordBlocking) return false;
  if (player.eliminated || player.eating || player.respawnCooldown > 0 || player.spectator) return false;
  if (!hit || !hit.entity) return false;
  const rp = hit.entity; if (!rp.alive) return false;
  if (NET.inLobby) {
    /* Particle-only sparring in the lounge: the arm swings and hit sparks
       fly, but no damage, knockback or hurt flash is applied. */
    const profile = getHeldCombatProfile();
    const chargeProgress = getAttackProgress(profile);
    resetSwingCooldown();
    startSwing();
    SFX.swordSwing(); SFX.hit(false);
    spawnImpactParticles(rp.renderPos.x, rp.renderPos.y + 1.15, rp.renderPos.z, chargeProgress > COMBAT_1_9_CONFIG.crit.minCharge);
    return true;
  }
  /* 10-tick (500 ms) melee cadence: the victim cannot be hit again until the
     red hurt flash has expired. The swing still plays, exactly like clicking
     an invulnerable entity in 1.8. */
  if (rp.hurtTimer > 0) {
    resetSwingCooldown();
    startSwing();
    SFX.swordSwing();
    return false;
  }

  const profile = getHeldCombatProfile();
  const chargeProgress = getAttackProgress(profile);
  const charge = getChargeDamageMultiplier(chargeProgress);
  player.attackCooldownMax = profile.attackTicks / COMBAT_1_9_CONFIG.TICKS_PER_SECOND;
  player.attackTicksMax = profile.attackTicks;

  /* Sprint hits trade the sweep for extra knockback, exactly like Java:
     sprinting attacks never crit and never sweep. */
  const sprintHit = player.sprint && !player.sneak && Math.hypot(player.vel.x, player.vel.z) > 1.2;
  const sprintReset = !!player.sprintResetReady;
  player.sprintResetReady = false;
  /* Modern Java critical: fully charged, airborne and falling, not
     sprinting, not on a ladder. */
  const isCrit = chargeProgress > COMBAT_1_9_CONFIG.crit.minCharge &&
    !player.onGround && player.vel.y < 0 && !sprintHit && !isInLadderBlock(player.pos);

  const sharp = (teamUpgrades[PLAYER_TEAM.name] && teamUpgrades[PLAYER_TEAM.name].sharpness) || 0;
  const sharpBonus = (sharp > 0 && profile.def && (profile.def.tool === 'sword' || profile.def.tool === 'axe' || profile.def.tool === 'pickaxe')) ? 1.25 * sharp : 0;
  /* `charge` is the 1.9 damage multiplier for the current attack strength. */
  let damage = (profile.damage + sharpBonus) * charge;
  if (isCrit) damage *= PVP_FEEL.critMultiplier;

  resetSwingCooldown();
  startSwing();
  SFX.swordSwing();
  SFX.hit(isCrit);

  /* Knockback travels along the attacker's flat look direction, not the
     direction to the target, so strafing hits still push where you aim. */
  const look = getLookDir();
  const flat = Math.hypot(look.x, look.z) || 1;
  const lx = look.x / flat, lz = look.z / flat;
  let kbStr, kbVert;
  if (profile.knockbackStick) { kbStr = 22; kbVert = 8.5; }
  /* Sprinting attacks get vanilla's extra knockback; the W-tap window keeps
     its legacy bonus for players who time it. */
  else { kbStr = pvpHorizontalKb(sprintReset || sprintHit); kbVert = pvpVerticalKb(); }
  const kb = [lx * kbStr, kbVert, lz * kbStr];

  const msg = {
    t: 'dmg', target: rp.id, amount: damage, source: NET.myName, kb, p: charge,
    tool: profile.def ? (profile.def.tool || 'fist') : 'fist',
    crit: isCrit, atk: [player.pos.x, player.pos.y, player.pos.z], _from: NET.myId
  };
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

  spawnImpactParticles(rp.renderPos.x, rp.renderPos.y + 1.15, rp.renderPos.z, isCrit);
  if (isCrit) { spawnCritParticles(rp.renderPos.x, rp.renderPos.y + 1.2, rp.renderPos.z); showMessage('CRITICAL HIT!', '#ffd966'); }
  else performSweepAttack(rp, profile, chargeProgress);
  /* A landed sprint hit ends the sprint, forcing the player to W-tap again. */
  if (sprintHit) player.sprint = false;
  return true;
}
function updateAutoAttack(dt) {
  if (!mining) return;
  if (player.swordBlocking) return;
  if (invOpen || shopOpen || upgradeOpen || chestOpen || camMode === 2) return;
  if (player.eliminated || player.eating || player.bowCharging || player.respawnCooldown > 0 || player.spectator) return;
  if (!isPlayLocked()) return;
  const p = getAttackCooldownFraction();
  if (p < 0.999) return;
  const { entity } = getCrosshairTarget();
  if (entity) attackEntityTarget(entity);
}
function tryManualAttack() {
  if (matchEvolved || matchStarting || player.eliminated || player.eating || player.respawnCooldown > 0 || player.spectator) return;
  /* A left click cancels a held sword block and immediately arms the
     sprint-reset bonus, exactly like a 1.8 block-hit into a combo. */
  if (player.swordBlocking) { player.swordBlocking = false; player.sprintResetReady = true; }
  const { entity } = getCrosshairTarget();
  if (entity) attackEntityTarget(entity);
  /* Every swing spends the attack cooldown in vanilla, hits and misses. */
  else { resetSwingCooldown(); startSwing(); SFX.swordSwing(); }
}

