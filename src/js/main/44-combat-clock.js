/* ---- 1.9+ fixed-tick combat clock -----------------------------------------
   Render frames never touch these counters directly: runCombatTicks() replays
   whole 50 ms ticks from the same accumulator the physics uses, so a 240 Hz
   monitor and a throttled background tab see identical combat timing. */
const COMBAT_TICK_MS = COMBAT_1_9_CONFIG.TICK_MS;
let combatTickAccumulator = 0;
/* Whole combat ticks elapsed since load. Input windows (W-tap) compare this
   counter instead of wall-clock time so they stay deterministic with the
   fixed 20 TPS simulation. */
let combatTickCount = 0;
function getHeldCombatProfile() {
  const stack = heldStack();
  const def = stack ? ITEMS[stack.id] : null;
  return {
    stack, def,
    attackTicks: getAttackTicksFor(def, stack),
    damage: getBaseAttackDamage(def, stack),
    sword: !!(def && def.kind === 'tool' && def.tool === 'sword'),
    axe: !!(def && def.kind === 'tool' && def.tool === 'axe'),
    knockbackStick: !!(stack && stack.id === 'knockback_stick')
  };
}
/* Raw attack strength (0..1) before the damage curve. Vanilla gates crits and
   sweeps on this value, not on the resulting damage multiplier. The partial
   tick keeps the meter smooth between the 20 Hz simulation steps. */
function getAttackProgress(profile, partialTicks) {
  const pr = profile || getHeldCombatProfile();
  const partial = typeof partialTicks === 'number' ? partialTicks : (combatTickAccumulator / COMBAT_TICK_MS);
  const ticks = player.ticksSinceLastSwing + partial;
  return clamp((ticks + 0.5) / Math.max(1e-6, pr.attackTicks), 0, 1);
}
/* Vanilla 1.9 curve: 0.2 + 0.8 * min(1, (t + 0.5) / T)^2. */
function getAttackCharge(profile, partialTicks) {
  return getChargeDamageMultiplier(getAttackProgress(profile, partialTicks));
}
function getAttackCooldownFraction() {
  const profile = getHeldCombatProfile();
  player.attackCooldownMax = profile.attackTicks / COMBAT_1_9_CONFIG.TICKS_PER_SECOND;
  player.attackTicksMax = profile.attackTicks;
  return getAttackProgress(profile);
}
function getAttackStrength() { return getAttackCharge(); }
function resetSwingCooldown() {
  player.ticksSinceLastSwing = 0;
  player.attackStrengthTicker = 0;
}
/* Horizontal knockback in blocks/second: 1.9's 0.4 base impulse plus the
   0.5 sprint-reset bonus, scaled to this game's velocity units. */
function knockbackFromSprint(sprinting) {
  const c = COMBAT_1_9_CONFIG.knockback;
  return (c.base + (sprinting ? c.sprintBonus : 0)) * c.horizontalUnit;
}
function knockbackVerticalFromSprint(sprinting) {
  const c = COMBAT_1_9_CONFIG.knockback;
  return (c.vertical + (sprinting ? c.sprintVertical : 0)) * c.verticalUnit;
}
/* One fixed tick of combat timers, called 20 times per simulated second. */
function stepCombatTimers() {
  combatTickCount++;
  player.ticksSinceLastSwing = Math.min(1e6, player.ticksSinceLastSwing + 1);
  player.attackStrengthTicker = player.ticksSinceLastSwing / COMBAT_1_9_CONFIG.TICKS_PER_SECOND;
  if (player.hurtTicks > 0) {
    player.hurtTicks--;
    player.hurtTime = player.hurtTicks / COMBAT_1_9_CONFIG.TICKS_PER_SECOND;
    if (player.hurtTicks === 0) player.lastHurt = 0;
  }
}
function runCombatTicks(dt) {
  combatTickAccumulator += dt * 1000;
  let guard = 0;
  while (combatTickAccumulator >= COMBAT_TICK_MS && guard++ < 40) {
    combatTickAccumulator -= COMBAT_TICK_MS;
    stepCombatTimers();
  }
  /* A huge stall must not replay minutes of ticks in one frame; the physics
     step already clamps dt, so dropping the remainder is safest. */
  if (guard >= 40) combatTickAccumulator = 0;
}
/* Central off-hand owner: keeps the id, stack count, HUD and models in sync
   no matter how the item got there. */
function setOffhandItem(id, count) {
  player.offhand = id || null;
  player.offhandCount = id ? Math.max(1, count | 0) : 0;
  updateOffhandUI();
  updateOffhandModel();
  if (typeof playerModel !== 'undefined' && playerModel) setModelOffhandItem(playerModel, id);
}
/* Swap the selected hotbar stack with the off-hand item (vanilla F). */
function swapOffhandWithHotbar() {
  if ((!NET.started && !NET.inLobby) || player.eliminated || player.spectator || player.respawnCooldown > 0) return false;
  const hot = inv[selectedSlot] || null;
  const ohId = player.offhand;
  if (!hot && !ohId) return false;
  const ohCount = player.offhandCount || 1;
  if (hot) setOffhandItem(hot.id, hot.count);
  else setOffhandItem(null);
  if (ohId) inv[selectedSlot] = { id: ohId, count: ohCount };
  else inv[selectedSlot] = null;
  updateUI();
  SFX.click();
  showMessage(player.offhand ? ('Off-hand: ' + (ITEMS[player.offhand] ? ITEMS[player.offhand].name : player.offhand)) : 'Off-hand emptied', '#8fe0ff');
  return true;
}
/* Front-facing check against the attacker's position (the attacker's client
   sends the coordinates in the damage packet). */
function isFrontalAttack(attackerPos) {
  if (!attackerPos) return false;
  const ax = Array.isArray(attackerPos) ? attackerPos[0] : attackerPos.x;
  const ay = Array.isArray(attackerPos) ? attackerPos[1] : attackerPos.y;
  const az = Array.isArray(attackerPos) ? attackerPos[2] : attackerPos.z;
  if (!Number.isFinite(ax) || !Number.isFinite(az)) return false;
  const dx = ax - player.pos.x, dz = az - player.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-4) return true;
  const look = getLookDir();
  const flat = Math.hypot(look.x, look.z) || 1;
  return (dx / dist) * (look.x / flat) + (dz / dist) * (look.z / flat) > 0.05;
}

const keys = {};
/* Touch devices cannot use pointer lock, so "locked" means either the real
   pointer lock or the virtual touch controls being active. */
function isTouchMode() { return document.body.classList.contains('touch'); }
function isPlayLocked() { return isTouchMode() || document.pointerLockElement === renderer.domElement; }
/* requestPointerLock() rejects when the browser withholds the gesture (for
   example after the start countdown). Swallow that rejection: the player can
   always click the canvas to lock, and it must not surface as an error. */
function requestGamePointerLock() {
  if (isTouchMode()) return;
  try {
    const p = renderer.domElement.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => { });
  } catch (e) { }
}
let lastWTapTick = -999;
let invOpen = false, shopOpen = false, upgradeOpen = false, chestOpen = false, camMode = 0;
/* Third-person boom length, eased back out after a wall clipped it in. */
let camBoomDist = 4.0;
/* Set by the options bridge while the vanilla-style menu is open. The world
   keeps rendering but the simulation stops, like a paused singleplayer game. */
let optionsPaused = false;
let viewBobbingOn = true;

function isTypingInField(e) { const t = e.target; if (!t) return false; const tag = t.tagName; return tag === 'INPUT' || tag === 'TEXTAREA' || t.isContentEditable; }
/* Rebindable controls: the physical key is translated to the canonical code
   the rest of the game already uses. Unbound keys pass through unchanged. */
function mappedKeyCode(e) {
  try { return (window.MCOptions && window.MCOptions.mapCode) ? window.MCOptions.mapCode(e.code) : e.code; }
  catch (err) { return e.code; }
}
addEventListener('keydown', e => {
  if (isTypingInField(e)) return;
  if (window.MCOptions && window.MCOptions.isOpen()) return;
  if (!NET.started && !NET.inLobby) return;
  const code = mappedKeyCode(e);
  if (e.repeat && code !== 'Space') { keys[code] = true; return; }
  keys[code] = true;
  if (NET.inLobby) {
    if (code === 'KeyT') { openChat(); e.preventDefault(); return; }
    /* The lounge is not a cutscene: look, camera, inventory, hotbar, off-hand
       and drops all work exactly like in a match. Only combat damage and
       block edits are suppressed (see the lobby guards below). */
    if (code === 'F5') { camMode = (camMode + 1) % 3; camBoomDist = 4.0; e.preventDefault(); return; }
    if (code === 'KeyE') { if (matchConfigOpen) closeMatchConfig(); else toggleInventory(); e.preventDefault(); return; }
    if (code === 'KeyF') { swapOffhandWithHotbar(); e.preventDefault(); return; }
    if (code === 'KeyQ') { dropHeldItem(); e.preventDefault(); return; }
    if (code === 'KeyP') { openSkinPicker(); e.preventDefault(); return; }
    if (code.startsWith('Digit')) {
      const n = parseInt(code.slice(5));
      if (n >= 1 && n <= 9) { selectedSlot = n - 1; player.eating = false; resetSwingCooldown(); updateUI(); }
      e.preventDefault(); return;
    }
    if (code === 'Escape') {
      if (matchConfigOpen) closeMatchConfig();
      else if (invOpen) toggleInventory();
      else if (window.MCOptions) window.MCOptions.open('main');
      return;
    }
    return;
  }
  if (code === 'F5') {
    if (player.spectator) { cycleSpectatorMode(1); e.preventDefault(); return; }
    camMode = (camMode + 1) % 3; camBoomDist = 4.0; e.preventDefault();
  }
  if (player.spectator) {
    if (code === 'Space') e.preventDefault();
    if (code === 'KeyQ' || code === 'ArrowLeft' || code === 'BracketLeft') { spectatorCycleTarget(-1); e.preventDefault(); return; }
    if (code === 'KeyR' || code === 'ArrowRight' || code === 'BracketRight') { spectatorCycleTarget(1); e.preventDefault(); return; }
    /* The spectator hotbar is the kit (tracker + exit cross), so number keys
       still select slots and E opens that kit as a normal inventory. */
    if (code.startsWith('Digit')) {
      const n = parseInt(code.slice(5));
      if (n >= 1 && n <= 9) { selectedSlot = n - 1; updateUI(); }
      e.preventDefault(); return;
    }
    if (code === 'KeyE') { toggleInventory(); e.preventDefault(); return; }
    /* Chat still has to work so /gamemode survival can be typed, and Escape
       closes the inspected inventory before it reaches the options menu. */
    if (code === 'KeyT') { openChat(); e.preventDefault(); return; }
    if (code === 'Escape') {
      if (invOpen) toggleInventory();
      else if (window.MCOptions) window.MCOptions.open('main');
      return;
    }
    return;
  }
  /* Double-tap W starts a sprint. The window is measured in combat ticks so
     the same key sequence always produces the same result at any frame rate. */
  if (code === 'KeyW') {
    if (combatTickCount - lastWTapTick <= PVP_FEEL.wTapTicks) player.sprint = true;
    lastWTapTick = combatTickCount;
  }
  if (code === 'KeyQ') { dropHeldItem(); e.preventDefault(); }
  if (code === 'KeyF') { swapOffhandWithHotbar(); e.preventDefault(); }
  if (code === 'KeyT') { openChat(); e.preventDefault(); return; }
  if (code === 'KeyP') { openSkinPicker(); e.preventDefault(); }
  if (code === 'KeyE') {
    if (shopOpen) closeShop();
    else if (upgradeOpen) closeUpgradeShop();
    else if (chestOpen) closeChest();
    else toggleInventory();
    e.preventDefault(); return;
  }
  if (code.startsWith('Digit')) {
    const n = parseInt(code.slice(5));
    if (n >= 1 && n <= 9) {
      if (selectedSlot !== n - 1) {
        player.eating = false;
        selectedSlot = n - 1;
        resetSwingCooldown();
      }
      updateUI();
    }
  }
  if (code === 'Escape') {
    if (shopOpen) closeShop();
    else if (upgradeOpen) closeUpgradeShop();
    else if (chestOpen) closeChest();
    else if (invOpen) toggleInventory();
    else if (window.MCOptions) window.MCOptions.open('main');
  }
  if (code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => {
  const code = mappedKeyCode(e);
  keys[code] = false;
  /* Releasing W while sprinting is the W-tap: the next hit inside the combo
     window gets the sprint-reset knockback. Merely walking never arms it. */
  if (code === 'KeyW') { if (player.sprint) player.sprintResetReady = true; player.sprint = false; }
});
addEventListener('mousemove', e => {
  if (document.pointerLockElement !== renderer.domElement) return;
  if (!NET.started && !NET.inLobby) return;
  if (player.spectator) { player.spectatorYaw -= e.movementX * 0.0024; player.spectatorPitch -= e.movementY * 0.0024; player.spectatorPitch = clamp(player.spectatorPitch, -Math.PI / 2 + 0.02, Math.PI / 2 - 0.02); return; }
  player.yaw -= e.movementX * 0.0024; player.pitch -= e.movementY * 0.0024;
  player.pitch = clamp(player.pitch, -Math.PI / 2 + 0.02, Math.PI / 2 - 0.02);
});
let mining = false;
let rightMouseHeld = false;
renderer.domElement.addEventListener('mousedown', e => {
  if (document.pointerLockElement !== renderer.domElement) return;
  if (NET.inLobby) {
    /* Same controls as a real match, minus destruction and PvP damage. */
    if (e.button === 0) { mining = true; tryManualAttack(); }
    if (e.button === 2) {
      if (rightMouseHeld) return;
      rightMouseHeld = true;
      e.preventDefault();
      if (tryLobbyInteract()) return;
      handleRightClick();
    }
    return;
  }
  if (!NET.started) return;
  if (matchStarting) {
    /* Pre-match countdown: the lounge rules apply - swing, block and use all
       work, but there are no PvP hits and no block edits. */
    if (e.button === 0) { mining = true; tryManualAttack(); }
    if (e.button === 2) {
      if (rightMouseHeld) return;
      rightMouseHeld = true;
      e.preventDefault();
      handleRightClick();
    }
    return;
  }
  if (player.spectator) { if (e.button === 0 || e.button === 2) useSpectatorItem(); return; }
  if (player.eliminated || player.respawnCooldown > 0) return;
  if (e.button === 0) { mining = true; tryManualAttack(); }
  if (e.button === 2) {
    /* One right-click must never place more than one block, even if the mouse
       or OS sends duplicate down events. */
    if (rightMouseHeld) return;
    rightMouseHeld = true;
    e.preventDefault();
    handleRightClick();
  }
});
addEventListener('mouseup', e => {
  if (e.button === 0) mining = false;
  if (e.button === 2) {
    rightMouseHeld = false;
    player.swordBlocking = false;
    if (player.bowCharging) releaseBow(); player.eating = false;
  }
});
addEventListener('blur', () => { mining = false; rightMouseHeld = false; player.swordBlocking = false; });
addEventListener('contextmenu', e => e.preventDefault());

