/* ============================================================================
   22. DEATH / RESPAWN
   ========================================================================== */
/* Hypixel Bed Wars keeps your armour and your tools when you die, but every
   tool drops exactly one tier (diamond pickaxe -> gold -> iron -> wooden).
   Blocks, consumables, swords and the knockback stick are lost. Doing this
   before the respawn teleport means the loot stays where you died. */
const TOOL_DOWNGRADE_CHAIN = {
  pickaxe: ['wood', 'iron', 'gold', 'diamond'],
  axe: ['wood', 'stone', 'iron', 'diamond']
};
function downgradeToolId(id) {
  const def = ITEMS[id];
  if (!def || def.kind !== 'tool') return id;
  const chain = TOOL_DOWNGRADE_CHAIN[def.tool];
  if (!chain) return id;                       // shears (and anything else) are kept as-is
  const idx = chain.indexOf(def.material);
  if (idx <= 0) return id;                     // already the lowest tier
  return chain[idx - 1] + '_' + def.tool;
}
function dropInventoryOnDeath() {
  const dx = player.pos.x, dy = Math.max(BASE_Y + 1.2, player.pos.y + 0.8), dz = player.pos.z;
  let any = false;
  for (let i = 0; i < 36; i++) {
    const s = inv[i]; if (!s) continue;
    const def = ITEMS[s.id];
    /* Tools survive death one tier lower (a sword is a weapon, not a tool). */
    if (def && def.kind === 'tool' && def.tool !== 'sword' && def.tool !== 'stick') {
      const next = downgradeToolId(s.id);
      if (next !== s.id) inv[i] = { id: next, count: 1 };
      continue;
    }
    inv[i] = null; any = true;
    dropItemLocal(s.id, s.count, dx + (Math.random() - 0.5) * 0.9, dy, dz + (Math.random() - 0.5) * 0.9, null, 1.4);
  }
  if (cursorItem) {
    dropItemLocal(cursorItem.id, cursorItem.count, dx, dy, dz, null, 1.4);
    cursorItem = null; any = true;
  }
  selectedSlot = 0;
  updateUI();
}
function ensureRespawnKit() {
  const hasSword = inv.some(s => s && ITEMS[s.id] && ITEMS[s.id].tool === 'sword');
  if (!hasSword) { addItemStack({ id: 'wood_sword', count: 1 }); updateUI(); }
}

/* The PvP loadout is identical for every fighter, so the arena is decided by
   positioning and aim rather than by who gathered first. */
function givePvpLoadout() {
  for (let i = 0; i < 36; i++) inv[i] = null;
  cursorItem = null; selectedSlot = 0;
  player.armor.helmet = 'diamond_helmet';
  player.armor.chest = 'diamond_chest';
  player.armor.legs = 'diamond_legs';
  player.armor.boots = 'diamond_boots';
  const woolId = 'b' + PLAYER_TEAM.wool;
  addItemStack({ id: 'diamond_sword', count: 1 });
  addItemStack({ id: 'bow_power1', count: 1 });
  addItemStack({ id: 'arrow', count: 32 });
  addItemStack({ id: woolId, count: 64 });
  addItemStack({ id: woolId, count: 64 });
  updateArmorTier();
  try { syncArmorDisplay(); } catch (e) { }
  try { applyPlayerArmorToModel(playerModel); } catch (e) { }
  updateHealthBar(); updateUI();
}
function respawnPlayer() {
  player.respawning = false;
  exitSpectator();
  if (gameMode === 'pvp') givePvpLoadout(); else ensureRespawnKit();
  SFX.respawn();
  player.health = player.maxHealth; player.absorption = 0; player.absorptionTimer = 0; player.regenTimer = 0; player.regenTick = 0;
  player.pos.set(PLAYER_TEAM.spawnX, BASE_Y + 2, PLAYER_TEAM.spawnZ);
  player.yaw = Math.atan2(PLAYER_TEAM.x, PLAYER_TEAM.z); player.pitch = 0;
  player.vel.set(0, 0, 0);
  player.lastDamageSource = null; player.lastDamageTime = 0; player.hurtTime = 0;
  player.invulnerableTime = 0; player.lastHurt = 0;
  player.hurtTicks = 0; player.hurtTimer = 0;
  player.damageTiltTimer = 0; player.damageTiltSign = 0;
  player.sprintResetReady = false; player.swordBlocking = false;
  player._prevSprint = false;
  player.invulnerableUntil = 0;
  player.spawnProtection = gameMode === 'pvp' ? 3.0 : 5.0;
  player.spawnProtectUntil = performance.now() + (gameMode === 'pvp' ? 3000 : 5000);
  player.knockbackTime = 0;
  player.noFallDamageUntil = 0;
  maxFallY = player.pos.y; playerTimeSinceDamage = 0; playerRegenAccum = 0;
  player.effects.speed = 0; player.effects.jump = 0; player.effects.invis = 0;
  player.effects.slowness = 0; player.effects.blindness = 0; player.effects.fatigue = 0; player.effects.trapImmune = 0;
  updateHealthBar();
}
function startRespawnCooldown() {
  dropInventoryOnDeath();
  player.respawnCooldown = gameMode === 'pvp' ? PVP_RESPAWN_SECONDS : 5.0;
  player.respawning = true;
  enterSpectator({ fromDeath: true });
  player.health = 0; player.absorption = 0; player.absorptionTimer = 0; player.regenTimer = 0; player.regenTick = 0; player.hurtTime = 0;
  player.hurtTimer = 0; player.damageTiltTimer = 0; player.swordBlocking = false;
  player.pos.set(PLAYER_TEAM.spawnX, BASE_Y + 2, PLAYER_TEAM.spawnZ);
  player.vel.set(0, 0, 0); player.knockbackTime = 0; player.noFallDamageUntil = 0;
  maxFallY = player.pos.y;
  updateHealthBar();
  mining = false; player.eating = false; player.bowCharging = false;
  if (chestOpen) closeChest();
  player.effects.speed = 0; player.effects.jump = 0; player.effects.invis = 0;
  player.effects.slowness = 0; player.effects.blindness = 0; player.effects.fatigue = 0; player.effects.trapImmune = 0;
  document.getElementById('respawnOverlay').classList.add('show');
  const roHead = document.querySelector('#respawnOverlay h2');
  if (roHead) roHead.textContent = gameMode === 'pvp' ? 'RESPAWNING' : 'SPECTATING';
  document.getElementById('respawnTimer').textContent = player.respawnCooldown.toFixed(1);
}
function eliminatePlayer() {
  dropInventoryOnDeath();
  player.eliminated = true; player.respawning = false; player.health = 0; player.absorption = 0;
  updateHealthBar();
  mining = false; player.eating = false; player.bowCharging = false;
  if (chestOpen) closeChest();
  /* No blocking "DEFEATED" window: the eliminated player immediately becomes
     a spectator so they can watch the rest of the match. The cross item and
     the HUD button are the way back to the lobby. */
  document.getElementById('deadOverlay').classList.remove('show');
  document.getElementById('deadTeamInfo').textContent = '';
  addEventMessage('<b>' + NET.myName + '</b> was eliminated · spectating', '#ff8888');
  showMessage('ELIMINATED · SPECTATING', '#ff8888');
  enterSpectator({ indefinite: true, eliminated: true });
  updateInstructionVisibility();
}
document.getElementById('respawnBtn').addEventListener('click', () => { returnToLobby(); });
/* Hypixel-style kill feed line: team-coloured victim and killer, with the
   FINAL KILL! banner when the victim's bed is gone. */
function teamHex(name) { const t = TEAMS.find(x => x.name === name); return t ? '#' + t.hex.toString(16).padStart(6, '0') : '#ffffff'; }
function playerDeathMessage(victimName, victimTeam, killerName, final, cause) {
  const v = `<b style="color:${teamHex(victimTeam)}">${victimName}</b>`;
  const banner = final ? '<b style="color:#ff5555">FINAL KILL!</b> ' : '';
  if (!killerName) return banner + v + (cause === 'void' ? ' fell into the void' : ' died');
  const kt = teamNameFromPlayerName(killerName);
  const k = `<b style="color:${teamHex(kt)}">${killerName}</b>`;
  if (cause === 'void') return banner + v + ' was kicked into the void by ' + k;
  return banner + v + ' was slain by ' + k;
}
function flashHurtOverlay() {
  const ov = document.getElementById('hurtOverlay');
  if (!ov) return;
  ov.classList.add('show');
  clearTimeout(ov._t);
  ov._t = setTimeout(() => ov.classList.remove('show'), 220);
}
/* opts = { attackerPos:[x,y,z], tool:'sword'|'axe'..., crit, sweep } */
function damagePlayer(amount, source, bypassArmor, kb, opts) {
  /* The lounge is a safe zone: every damage path (melee packets, arrows,
     fireballs, TNT, pearls, fall damage) funnels through here. */
  if (NET.inLobby) return false;
  if (matchEvolved || matchStarting) return false;
  if (amount <= 0 || player.eliminated || player.respawnCooldown > 0 || player.spectator) return false;
  const nowMs = performance.now();
  if (nowMs < player.spawnProtectUntil) return false;
  const attackOpts = opts || {};
  /* --- Sword blocking (1.8.9 / Hypixel) ----------------------------------
     Holding RMB with a sword reduces frontal incoming damage by 20%. It is
     not a full block: the hit still lands, still applies knockback and still
     respects the 10-tick hurt cadence. */
  let incoming = amount;
  const swordBlocked = !bypassArmor && player.swordBlocking &&
    (!attackOpts.attackerPos || isFrontalAttack(attackOpts.attackerPos));
  if (swordBlocked) {
    incoming = amount * (1 - PVP_FEEL.swordBlockReduction);
    SFX.swordBlock();
  }
  let applyAmount = incoming;
  const meleeHit = !!(attackOpts.tool && attackOpts.tool !== 'arrow' && attackOpts.tool !== 'fireball');
  /* 10-tick (500 ms) melee invulnerability: a second sword/axe/fist hit inside
     the window is ignored, establishing the 1.8 hit cadence. Non-melee damage
     keeps the stronger-hit rule below. */
  if (meleeHit && player.hurtTimer > 0 && !bypassArmor) return false;
  /* 10-tick invulnerability frames, advanced by the fixed combat clock. A
     stronger hit inside the window still lands, minus the damage already
     taken, and refreshes the window exactly like
     EntityLivingBase#attackEntityFrom. */
  if (player.hurtTicks > 0) {
    if (incoming <= player.lastHurt) return false;
    applyAmount = incoming - player.lastHurt;
  }
  player.lastHurt = incoming;
  player.hurtTicks = COMBAT_1_9_CONFIG.invulnerabilityTicks;
  player.hurtTime = COMBAT_1_9_CONFIG.invulnerabilityTicks / COMBAT_1_9_CONFIG.TICKS_PER_SECOND;
  player.hurtTimer = PVP_FEEL.hurtSeconds;
  player.invulnerableTime = player.hurtTime;
  player.invulnerableUntil = nowMs + COMBAT_1_9_CONFIG.invulnerabilityTicks * COMBAT_1_9_CONFIG.TICK_MS;
  if (source) { player.lastDamageSource = source; player.lastDamageTime = performance.now(); }
  let afterArmor = applyAmount;
  if (!bypassArmor) {
    /* Java 1.9+ armour + toughness penetration:
       effective = clamp(armour - damage / (2 + toughness / 4), armour / 5, 20)
       reduction = effective / 25                                             */
    const armorPoints = getArmorPoints();
    const toughness = getArmorToughness();
    const effectiveArmor = Math.min(20, Math.max(armorPoints / 5, armorPoints - applyAmount / (2 + toughness / 4)));
    afterArmor = applyAmount * (1 - effectiveArmor / 25);
    /* Protection is applied after armour, 4% per level, capped at 80%. */
    const protLvl = (teamUpgrades[PLAYER_TEAM.name] && teamUpgrades[PLAYER_TEAM.name].protection) || 0;
    if (protLvl > 0) afterArmor *= (1 - Math.min(0.8, protLvl * 0.04));
  }
  let remaining = afterArmor;
  if (player.absorption > 0) {
    const absorbed = Math.min(player.absorption, remaining);
    player.absorption -= absorbed; remaining -= absorbed;
    if (player.absorption < 0) player.absorption = 0;
  }
  if (remaining > 0) player.health = Math.max(0, player.health - remaining);
  playerTimeSinceDamage = 0; playerRegenAccum = 0;
  updateHealthBar();
  flashHurtOverlay();
  SFX.playerHurt();
  /* Directional damage tilt: push the camera away from the side the hit came
     from, then recover over 180 ms. */
  let tiltSign = 0;
  if (kb && kb.length === 3) {
    const rightX = Math.cos(player.yaw), rightZ = -Math.sin(player.yaw);
    tiltSign = (kb[0] * rightX + kb[2] * rightZ) >= 0 ? 1 : -1;
  } else if (attackOpts.attackerPos) {
    const ax = attackOpts.attackerPos[0] - player.pos.x;
    const az = attackOpts.attackerPos[2] - player.pos.z;
    const rightX = Math.cos(player.yaw), rightZ = -Math.sin(player.yaw);
    tiltSign = (ax * rightX + az * rightZ) >= 0 ? 1 : -1;
  }
  if (!tiltSign) tiltSign = Math.random() < 0.5 ? -1 : 1;
  player.damageTiltSign = tiltSign;
  player.damageTiltTimer = 0.18;
  if (kb && kb.length === 3) applyKnockbackImpulse(kb[0], kb[1], kb[2], 0.40);
  if (player.health <= 0) {
    const killer = getKillerName(player);
    const final = gameMode === 'pvp' ? false : teamBedBroken[PLAYER_TEAM.name];
    addEventMessage(playerDeathMessage(NET.myName, PLAYER_TEAM.name, killer, final), '#ffaaaa');
    reportLocalDeath(killer, final);
    if (gameMode === 'pvp' || !teamBedBroken[PLAYER_TEAM.name]) startRespawnCooldown();
    else eliminatePlayer();
  }
  return true;
}

