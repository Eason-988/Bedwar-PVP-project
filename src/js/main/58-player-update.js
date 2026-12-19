/* ============================================================================
   20. PLAYER UPDATE
   ========================================================================== */
let netSendAccum = 0;
let _sfxStepAccum = 0, _sfxWasOnGround = true;
const NET_SEND_INTERVAL = 0.033;          // 30 Hz while moving: smooth without flooding a free broker
const NET_IDLE_SEND_INTERVAL = 0.75;      // standing still: a keep-alive every 750 ms is enough
const NET_KEYFRAME_INTERVAL = 1000;       // repeat the optional fields once a second so a lost packet self-heals
let netSeqCounter = 0;
const _lastSentState = { px: 99999, py: 99999, pz: 99999, yaw: 999, pitch: 999, hp: -1, item: null, sneak: null, mining: null, sw: null, ar: '', rs: null, oh: null, sb: null, bw: null, bh: null, ea: null, ep: null, eh: null, lastTime: 0, lastFull: 0 };
function sendLocalState() {
  if (!NET.started && !NET.inLobby) return;
  if (NET.mode !== 'host' && NET.mode !== 'client') return;
  /* 2 decimals (1 cm) is far below one visible voxel and keeps the packet small. */
  const px = Math.round(player.pos.x * 100) / 100, py = Math.round(player.pos.y * 100) / 100, pz = Math.round(player.pos.z * 100) / 100;
  const ry = +player.yaw.toFixed(3); const rp = +player.pitch.toFixed(3);
  const hp = Math.round(player.health * 10) / 10;
  const item = inv[selectedSlot] ? inv[selectedSlot].id : null;
  const sw = swinging && swingT < 0.22;
  const arKey = (player.armor.helmet || '') + '|' + (player.armor.chest || '') + '|' + (player.armor.legs || '') + '|' + (player.armor.boots || '');
  const ohKey = player.offhand || '';

  const sbKey = !!player.swordBlocking;
  const mg = !!(mining && mineTarget);
  const rs = !!player.respawning;
  /* Pose state that only exists on the sender used to stay local, so everyone
     else saw a charging bow or a eaten apple as a frozen arm. Charge/eat
     progress changes every frame, which also keeps the packet flowing while
     the player stands still. */
  const bw = player.bowCharging ? Math.round(clamp(player.bowCharge, 0, 1) * 100) / 100 : 0;
  const bh = player.bowCharging ? (player.bowHand || 'main') : '';
  const ea = player.eating ? 1 : 0;
  const ep = player.eating ? Math.round(player.eatProgress * 100) / 100 : 0;
  const eh = player.eating ? (player.eatingHand || 'main') : '';
  const now = performance.now();
  const distSq = (px - _lastSentState.px) ** 2 + (py - _lastSentState.py) ** 2 + (pz - _lastSentState.pz) ** 2;
  const rotChanged = Math.abs(ry - _lastSentState.yaw) > 0.02 || Math.abs(rp - _lastSentState.pitch) > 0.02;
  const changed = distSq > 0.0016 || rotChanged || hp !== _lastSentState.hp || item !== _lastSentState.item || player.sneak !== _lastSentState.sneak || mg !== _lastSentState.mining || sw !== _lastSentState.sw || arKey !== _lastSentState.ar || rs !== _lastSentState.rs || ohKey !== _lastSentState.oh || sbKey !== _lastSentState.sb || bw !== _lastSentState.bw || bh !== _lastSentState.bh || ea !== _lastSentState.ea || ep !== _lastSentState.ep || eh !== _lastSentState.eh || now - _lastSentState.lastTime > (NET_IDLE_SEND_INTERVAL * 1000);
  if (!changed) return;
  const keyframe = now - _lastSentState.lastFull >= NET_KEYFRAME_INTERVAL;
  if (keyframe) _lastSentState.lastFull = now;
  const prevItem = _lastSentState.item, prevSneak = _lastSentState.sneak, prevMg = _lastSentState.mining, prevSw = _lastSentState.sw, prevAr = _lastSentState.ar, prevRs = _lastSentState.rs, prevOh = _lastSentState.oh, prevSb = _lastSentState.sb;
  const prevBw = _lastSentState.bw, prevBh = _lastSentState.bh, prevEa = _lastSentState.ea, prevEp = _lastSentState.ep, prevEh = _lastSentState.eh;
  _lastSentState.px = px; _lastSentState.py = py; _lastSentState.pz = pz;
  _lastSentState.yaw = ry; _lastSentState.pitch = rp;
  _lastSentState.hp = hp; _lastSentState.item = item; _lastSentState.sneak = player.sneak;
  _lastSentState.mining = mg; _lastSentState.sw = sw; _lastSentState.ar = arKey; _lastSentState.rs = rs;
  _lastSentState.oh = ohKey; _lastSentState.sb = sbKey;
  _lastSentState.bw = bw; _lastSentState.bh = bh; _lastSentState.ea = ea; _lastSentState.ep = ep; _lastSentState.eh = eh;
  _lastSentState.lastTime = now;
  netSeqCounter++;
  /* Only send the optional animation/appearance fields when they actually
     change (or on the keyframe): a walking player used to resend six dead
     fields 25 times a second for no reason. */
  const s = { t: 'st', id: NET.myId, seq: netSeqCounter, p: [px, py, pz], r: [ry, rp], h: hp };
  /* Identity travels with the keyframe: a client that missed this player's
     presence (relay hiccup, LWT race on reconnect) can still build their model
     instead of leaving them invisible while their block edits keep applying. */
  if (keyframe) { s.n = NET.myName; s.tm = (PLAYER_TEAM && PLAYER_TEAM.name) || null; s.xl = typeof playerLevel === 'function' ? playerLevel() : 0; }
  if (keyframe || item !== prevItem) s.i = item;
  if (keyframe || player.sneak !== prevSneak) s.sn = player.sneak;
  if (keyframe || mg !== prevMg) s.mg = mg;
  if (keyframe || sw !== prevSw) s.sw = sw;
  if (keyframe || rs !== prevRs) s.rs = rs;
  if (keyframe || arKey !== prevAr) s.ar = { helmet: player.armor.helmet, chest: player.armor.chest, legs: player.armor.legs, boots: player.armor.boots };
  if (keyframe || ohKey !== prevOh) s.oh = ohKey;
  if (keyframe || sbKey !== prevSb) s.sb = sbKey;
  if (keyframe || bw !== prevBw) s.bw = bw;
  if (keyframe || bh !== prevBh) s.bh = bh;
  if (keyframe || ea !== prevEa) s.ea = ea;
  if (keyframe || ep !== prevEp) s.ep = ep;
  if (keyframe || eh !== prevEh) s.eh = eh;
  netSend(s);
}
/* First-person spectating is intentionally gone: riding a survivor's eyes
   (and reading their inventory) handed spectators information they could not
   see from the outside. Only the free camera and the third-person orbit
   remain. */
const SPECTATE_MODES = ['free', 'third'];
const SPECTATE_MODE_LABELS = { free: 'FREE CAM', third: 'THIRD PERSON' };
/* Everyone the inspection camera can ride: networked players and bots both
   live in remotePlayers, so bots are spectatable for free. */
function spectatorTargetList() {
  const out = [];
  for (const e of remotePlayers) {
    if (!e || e === player || e.isLocalPlayer || e.isSelf) continue;
    if (e.eliminated || e.alive === false || e.respawning) continue;
    if (!e.pos) continue;
    out.push(e);
  }
  for (const b of bots) {
    if (!b || !b.pos) continue;
    if (b.eliminated || b.alive === false) continue;
    if (out.indexOf(b) < 0) out.push(b);
  }
  out.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  return out;
}
function spectatorTarget() {
  const list = spectatorTargetList();
  if (!list.length) return null;
  const found = list.find(e => e.id === player.spectatorTargetId);
  if (found) return found;
  player.spectatorTargetId = list[0].id;
  return list[0];
}
function spectatorCycleTarget(dir) {
  const list = spectatorTargetList();
  if (!list.length) { player.spectatorTargetId = null; updateSpectateHud(); return null; }
  let idx = list.findIndex(e => e.id === player.spectatorTargetId);
  if (idx < 0) idx = 0;
  else idx = (idx + (dir >= 0 ? 1 : -1) + list.length) % list.length;
  player.spectatorTargetId = list[idx].id;
  updateSpectateHud();
  return list[idx];
}
let _spectateHudKey = '';
function updateSpectateHud() {
  const el = document.getElementById('spectateHud');
  if (!el) return;
  const active = !!player.spectator;
  el.classList.toggle('show', active);
  if (!active) { _spectateHudKey = ''; return; }
  const mode = player.spectatorMode || 'free';
  const target = mode === 'free' ? null : spectatorTarget();
  const key = mode + '|' + (target ? target.id : '') + '|' + (player.eliminated ? 'elim' : '');
  if (key === _spectateHudKey) return;
  _spectateHudKey = key;
  const nameEl = document.getElementById('spectateName');
  const modeEl = document.getElementById('spectateMode');
  const statusEl = document.getElementById('spectateStatus');
  if (nameEl) nameEl.textContent = target ? ('Spectating: ' + (target.name || 'Player')) : 'Spectating: free camera';
  if (modeEl) modeEl.textContent = SPECTATE_MODE_LABELS[mode] || 'FREE CAM';
  if (statusEl) statusEl.textContent = player.eliminated ? 'ELIMINATED' : '';
  /* Switching target must repaint the HUD immediately; otherwise the bars and
     hotbar keep describing the previous player until something else changes. */
  try { updateHealthBar(); updateOffhandUI(); updateUI(); } catch (err) { }
}
/* ---- Spectator kit --------------------------------------------------------
   While spectating, the hotbar holds only what a spectator may use:
     slot 1  Player Tracker  - cycles the remaining players (count = how many)
     slot 9  Return to Lobby - the cross that leaves the match
   The real inventory is stashed and restored when the session ends, so a
   developer inspection or a respawn never loses items. */
let spectatorStash = null;
function beginSpectatorKit() {
  if (spectatorStash) return;
  spectatorStash = {
    inv: inv.slice(),
    cursor: cursorItem,
    selected: selectedSlot,
    offhand: player.offhand,
    offhandCount: player.offhandCount,
    armor: { helmet: player.armor.helmet, chest: player.armor.chest, legs: player.armor.legs, boots: player.armor.boots }
  };
  for (let i = 0; i < 36; i++) inv[i] = null;
  cursorItem = null;
  player.offhand = null; player.offhandCount = 0;
  player.armor.helmet = null; player.armor.chest = null; player.armor.legs = null; player.armor.boots = null;
  updateArmorTier();
  selectedSlot = 0;
  inv[0] = { id: 'spectator_compass', count: spectatorTargetList().length };
  inv[8] = { id: 'spectator_exit', count: 1 };
  updateUI();
}
function endSpectatorKit(restore) {
  if (!spectatorStash) return;
  const st = spectatorStash;
  spectatorStash = null;
  const had = st.inv.some(Boolean) || st.cursor || st.offhand || st.armor.helmet || st.armor.chest || st.armor.legs || st.armor.boots;
  for (let i = 0; i < 36; i++) inv[i] = null;
  player.armor.helmet = null; player.armor.chest = null; player.armor.legs = null; player.armor.boots = null;
  if (restore !== false && had) {
    for (let i = 0; i < 36; i++) inv[i] = st.inv[i];
    cursorItem = st.cursor;
    selectedSlot = st.selected;
    player.offhand = st.offhand;
    player.offhandCount = st.offhandCount;
    player.armor.helmet = st.armor.helmet; player.armor.chest = st.armor.chest;
    player.armor.legs = st.armor.legs; player.armor.boots = st.armor.boots;
  }
  updateArmorTier();
  updateUI();
}
function refreshSpectatorKit() {
  if (!player.spectator || !spectatorStash) return;
  const list = spectatorTargetList();
  let compass = null;
  for (let i = 0; i < 36; i++) if (inv[i] && inv[i].id === 'spectator_compass') compass = inv[i];
  if (compass) {
    const n = list.length;
    if (compass.count !== n) { compass.count = n; markUIDirty(); }
  }
  if (ITEMS.spectator_compass) ITEMS.spectator_compass.name = 'Player Tracker (' + list.length + ' left)';
  if ((player.spectatorMode || 'free') !== 'free') {
    const cur = list.find(e => e.id === player.spectatorTargetId);
    if (!cur) {
      if (list.length) { player.spectatorTargetId = list[0].id; }
      else { player.spectatorTargetId = null; player.spectatorMode = 'free'; }
      updateSpectateHud();
    }
  }
}
function useSpectatorItem() {
  if (!player.spectator) return false;
  const stack = heldStack();
  if (!stack) return false;
  if (stack.id === 'spectator_exit') { returnToLobby(); return true; }
  if (stack.id === 'spectator_compass') {
    spectatorCycleTarget(1);
    setSpectatorMode('third');
    return true;
  }
  return false;
}
function setSpectatorMode(mode) {
  const next = SPECTATE_MODES.indexOf(mode) >= 0 ? mode : 'free';
  player.spectatorMode = next;
  if (next !== 'free') {
    if (!spectatorTarget()) player.spectatorMode = 'free';
    else if (next === 'third') {
      /* Start behind the target looking slightly down, which reads better than
         inheriting a random free-cam orientation. */
      const t = spectatorTarget();
      if (t) {
        player.spectatorYaw = (typeof t.yaw === 'number') ? t.yaw : 0;
        player.spectatorPitch = 0.28;
      }
    }
  }
  updateSpectateHud();
  return player.spectatorMode;
}
function cycleSpectatorMode(dir) {
  const cur = SPECTATE_MODES.indexOf(player.spectatorMode || 'free');
  const step = dir >= 0 ? 1 : -1;
  return setSpectatorMode(SPECTATE_MODES[(cur + step + SPECTATE_MODES.length) % SPECTATE_MODES.length]);
}
function enterSpectator(opts) {
  const o = opts || {};
  player.spectator = true;
  player.spectatorIndefinite = !!o.indefinite;
  /* Swap the real inventory for the spectator kit (tracker + exit cross).
     The original contents are stashed and restored by exitSpectator(). */
  beginSpectatorKit();
  /* Free-cam origin starts a little above the player so the first frame is
     never inside terrain (the old default was the world origin). */
  player.spectatorPos.set(player.pos.x, Math.max(player.pos.y + 3, BASE_Y + 12), player.pos.z);
  player.spectatorYaw = (typeof player.yaw === 'number') ? player.yaw : 0;
  player.spectatorPitch = -0.5;
  player.spectatorTargetId = null;
  player.spectatorMode = 'free';
  /* Bots that were chasing this player must drop the stale target and pick a
     new plan immediately, otherwise they stand on the spot where the player
     vanished for as long as the spectator session lasts. */
  for (let i = 0; i < bots.length; i++) {
    const b = bots[i];
    if (!b) continue;
    const chasingPlayer = !!(b.targetEnemy && (b.targetEnemy.isLocalPlayer || b.targetEnemy.ref === player));
    if (chasingPlayer) { b.targetEnemy = null; b.nearest = null; b.lastCombatTargetId = null; }
    b.stateLockUntil = 0;
    b.forceRepath = true;
    b.decisionTimer = 0;
  }
  /* If anyone is alive, immediately show the fight from behind them. */
  if (spectatorTarget()) setSpectatorMode('third');
  if (o.indefinite) document.getElementById('respawnOverlay').classList.remove('show');
  updateSpectateHud();
  updateInstructionVisibility();
}
function exitSpectator() {
  player.spectator = false;
  player.spectatorIndefinite = false;
  player.spectatorMode = 'free';
  player.spectatorTargetId = null;
  _spectatorViewCache = { id: null, mode: '', size: -1, entity: null };
  /* Put the stashed loot back (empty after a death drop, the real kit when a
     developer inspection session ends). */
  endSpectatorKit(true);
  updateSpectateHud();
  /* Restore the local player's bars, kit and first-person arm immediately
     instead of waiting for the next damage event to invalidate the caches. */
  try {
    updateHealthBar();
    updateOffhandUI();
    updateOffhandModel();
    setFPArm(currentSkinTex, currentSkinSlim);
    updateUI();
  } catch (err) { }
}
function updateSpectator(dt) {
  /* A developer-started inspection session has no respawn timer: the player
     stays a camera until /gamemode survival. Death spectating keeps ticking. */
  if (!player.spectatorIndefinite) {
    player.respawnCooldown -= dt;
    const timerEl = document.getElementById('respawnTimer');
    if (timerEl) timerEl.textContent = Math.max(0, player.respawnCooldown).toFixed(1);
    if (player.respawnCooldown <= 0) {
      player.respawnCooldown = 0;
      document.getElementById('respawnOverlay').classList.remove('show');
      respawnPlayer();
      showMessage('Respawned!  (' + (gameMode === 'pvp' ? 3 : 5) + 's spawn protection)', '#7fe0a0');
      return;
    }
  }
  /* Keep the tracker count (and the followed target) in sync as players die. */
  player._specKitTimer = (player._specKitTimer || 0) + dt;
  if (player._specKitTimer >= 0.35) { player._specKitTimer = 0; refreshSpectatorKit(); }
  if ((player.spectatorMode || 'free') !== 'free') {
    updateSpectateHud();
    return;
  }
  const speed = (keys['ControlLeft'] || keys['ControlRight']) ? 34 : 16;
  let dx = 0, dy = 0, dz = 0;
  if (keys['KeyW']) dz += 1; if (keys['KeyS']) dz -= 1;
  if (keys['KeyA']) dx -= 1; if (keys['KeyD']) dx += 1;
  if (keys['Space']) dy += 1;
  if (keys['ShiftLeft'] || keys['ShiftRight']) dy -= 1;
  const len = Math.hypot(dx, dy, dz);
  if (len > 0) {
    dx /= len; dy /= len; dz /= len;
    const sy = Math.sin(player.spectatorYaw), cy = Math.cos(player.spectatorYaw);
    const cp = Math.cos(player.spectatorPitch), sp = Math.sin(player.spectatorPitch);
    const fx = -sy * cp, fy = sp, fz = -cy * cp;
    const rx = cy, rz = -sy;
    player.spectatorPos.x += (fx * dz + rx * dx) * speed * dt;
    player.spectatorPos.y += (fy * dz + dy) * speed * dt;
    player.spectatorPos.z += (fz * dz + rz * dx) * speed * dt;
  }
  player.spectatorPos.y = clamp(player.spectatorPos.y, BASE_Y - 2, BASE_Y + 90);
}

function updatePlayer(dt) {
  if (!NET.started && !NET.inLobby) return;
  if (player.spectator) { updateSpectator(dt); return; }
  if (player.eliminated) return;
  if (player.respawnCooldown > 0) {
    player.respawnCooldown -= dt;
    document.getElementById('respawnTimer').textContent = Math.max(0, player.respawnCooldown).toFixed(1);
    if (player.respawnCooldown <= 0) { player.respawnCooldown = 0; document.getElementById('respawnOverlay').classList.remove('show'); respawnPlayer(); showMessage('Respawned!  (' + (gameMode === 'pvp' ? 3 : 5) + 's spawn protection)', '#7fe0a0'); }
    return;
  }
  if (player.spawnProtection > 0) player.spawnProtection = Math.max(0, (player.spawnProtectUntil - performance.now()) / 1000);
  /* hurtTime and attack cooldown are advanced by stepCombatTimers() on the
     fixed 20 TPS clock. */
  if (player.knockbackTime > 0) player.knockbackTime = Math.max(0, player.knockbackTime - dt);
  if (player.invulnerableTime > 0) player.invulnerableTime = Math.max(0, player.invulnerableTime - dt);
  if (player.hurtTimer > 0) player.hurtTimer = Math.max(0, player.hurtTimer - dt);
  for (const k of ['speed', 'jump', 'invis', 'slowness', 'blindness', 'fatigue', 'trapImmune']) { if (player.effects[k] > 0) player.effects[k] = Math.max(0, player.effects[k] - dt); }
  /* Opening a menu stops WASD/jump input but never freezes the body: gravity,
     momentum and knockback keep running exactly like vanilla Minecraft, so a
     player who opens the inventory mid-air still falls. */
  const uiOpen = invOpen || shopOpen || upgradeOpen || chestOpen || matchConfigOpen || chatInputWrap.classList.contains('show');
  const wantSneak = !uiOpen && !!(keys['ShiftLeft'] || keys['ShiftRight']);
  player.sneak = wantSneak;
  let goalHeight = wantSneak ? 1.5 : 1.8;
  if (blockedAt(player.pos.x, player.pos.y, player.pos.z, 1.8)) { goalHeight = blockedAt(player.pos.x, player.pos.y, player.pos.z, 1.5) ? 0.6 : 1.5; }
  const transitionSpeed = 3.0;
  if (player.height < goalHeight) player.height = Math.min(goalHeight, player.height + transitionSpeed * dt);
  else if (player.height > goalHeight) player.height = Math.max(goalHeight, player.height - transitionSpeed * dt);
  let f = 0, s = 0;
  /* The touch stick sends an analog vector; keyboard keys are still digital.
     Prefer the vector while the thumb is down so the two never add up. */
  const stickActive = !uiOpen && touchMoveVec.active;
  if (!uiOpen) {
    if (stickActive) { f = touchMoveVec.y; s = touchMoveVec.x; }
    else {
      if (keys['KeyW']) f += 1; if (keys['KeyS']) f -= 1;
      if (keys['KeyA']) s -= 1; if (keys['KeyD']) s += 1;
    }
  }
  const ctrlSprint = !uiOpen && !!(keys['ControlLeft'] || keys['ControlRight']);
  const wantSprint = (player.sprint || ctrlSprint) && f > 0 && !wantSneak;
  /* Starting a sprint arms the W-tap / sprint-reset combo window. */
  if (wantSprint && !player._prevSprint) player.sprintResetReady = true;
  player._prevSprint = wantSprint;
  let wx = 0, wz = 0;
  const len = Math.hypot(f, s);
  if (len > 0) {
    /* Keys are normalised so a keyboard diagonal is not faster; the stick
       keeps its deflection so half a push walks at half speed. */
    const scale = stickActive ? 1 : 1 / len;
    f *= scale; s *= scale;
    const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    wx = -sy * f + cy * s; wz = -cy * f - sy * s;
  }
  /* Static water: no fluid simulation, but you can wade, swim up and catch a
     fall in it. Entering it resets the fall distance (the classic MLG bucket). */
  const inWater = isInLiquid(player.pos, player.height);
  if (inWater && !player._wasInWater) { try { SFX.splash(); } catch (e) { } }
  player._wasInWater = inWater;
  player._inWater = inWater;
  let speed = wantSneak ? 1.35 : (wantSprint ? PVP_FEEL.sprintSpeed : 4.3);
  if (player.eating || player.bowCharging) speed *= 0.4;
  if (inWater) speed *= 0.55;
  if (player.effects.speed > 0) speed *= 1.4;
  /* Trap effects: Slowness and Blindness both slow you down (Hypixel's
     "It's a Trap!"), while Jump Boost only raises the jump. */
  if (player.effects.slowness > 0) speed *= 0.45;
  const tvx = wx * speed, tvz = wz * speed;
  const hasInput = len > 0;
  const onIce = player.onGround && isOnSlippery(player.pos);
  let accel; if (player.onGround) accel = hasInput ? 10 : 5; else accel = hasInput ? 2 : 0.8;
  if (onIce) accel *= 0.15;
  let k = Math.min(1, accel * dt);
  if (player.knockbackTime > 0) {
    k *= 0.08;
    const drag = Math.pow(0.5, dt / 0.50);
    player.vel.x *= drag;
    player.vel.z *= drag;
  }
  player.vel.x += (tvx - player.vel.x) * k;
  player.vel.z += (tvz - player.vel.z) * k;
  const inLadder = isInLadderBlock(player.pos);
  if (inLadder) {
    const up = !uiOpen ? ((keys['KeyW'] ? 1 : 0) + (keys['Space'] ? 1 : 0)) : 0;
    const down = !uiOpen ? ((keys['ShiftLeft'] || keys['ShiftRight']) ? 1 : 0) : 0;
    if (up > down) player.vel.y = 3.2;
    else if (down > up) player.vel.y = -3.2;
    else player.vel.y = 0;
    maxFallY = player.pos.y; player.fallDistance = 0;
  } else if (inWater) {
    /* Buoyant, slow fall with a gentle swim-up while Space is held. */
    player.vel.y -= 9 * dt;
    if (player.vel.y < -5.5) player.vel.y = -5.5;
    if (!uiOpen && keys['Space']) player.vel.y = Math.min(4.2, player.vel.y + 24 * dt);
    maxFallY = player.pos.y; player.fallDistance = 0;
  } else {
    player.vel.y -= 32 * dt;
    if (player.vel.y < -TERMINAL_VELOCITY) player.vel.y = -TERMINAL_VELOCITY;
    if (!uiOpen && keys['Space'] && player.onGround) { player.vel.y = player.effects.jump > 0 ? 11.5 : MC_JUMP_VELOCITY; player.onGround = false; }
  }
  let dx = player.vel.x * dt, dz = player.vel.z * dt;
  if (wantSneak && player.onGround) {
    if (!hasSupportAt(player.pos.x + dx, player.pos.y, player.pos.z)) { dx = 0; player.vel.x = 0; }
    if (!hasSupportAt(player.pos.x + dx, player.pos.y, player.pos.z + dz)) { dz = 0; player.vel.z = 0; }
  }
  player.onGround = false;
  player.pos.x += dx; resolveAxisFor(player, 0, dx);
  const dy = player.vel.y * dt;
  player.pos.y += dy; resolveAxisFor(player, 1, dy);
  player.pos.z += dz; resolveAxisFor(player, 2, dz);
  if (!player.onGround && player.vel.y <= 0) player.onGround = checkGroundFor(player);
  player.fallDistance = Math.max(0, maxFallY - player.pos.y);
  if (player.onGround) {
    const fallDist = maxFallY - player.pos.y;
    if (!_sfxWasOnGround && fallDist > 0.8) SFX.land(fallDist);
    if (fallDist > 3 && !NET.inLobby && !player._inWater && performance.now() > player.noFallDamageUntil) { const dmg = Math.floor(fallDist - 3); damagePlayer(dmg, null, true, null); }
    maxFallY = player.pos.y; player.fallDistance = 0;
  } else maxFallY = Math.max(maxFallY, player.pos.y);
  _sfxWasOnGround = player.onGround;
  /* Footsteps, voiced by the block underfoot and paced by distance walked. */
  const stepSpeed = Math.hypot(player.vel.x, player.vel.z);
  if (player.onGround && stepSpeed > 0.6) {
    _sfxStepAccum += stepSpeed * dt;
    if (_sfxStepAccum >= (wantSprint ? 2.8 : 2.2)) {
      _sfxStepAccum = 0;
      const below = getBlock(Math.floor(player.pos.x), Math.floor(player.pos.y - 0.12), Math.floor(player.pos.z));
      SFX.footstep(blockSoundMaterial(BLOCKS[below]), wantSprint, wantSneak);
    }
  } else _sfxStepAccum = 0;
  if (player.pos.y < -12) {
    if (NET.inLobby) {
      player.pos.set(LOBBY_SPAWN.x, LOBBY_SPAWN.y, LOBBY_SPAWN.z);
      player.vel.set(0, 0, 0); maxFallY = player.pos.y; player.fallDistance = 0;
      return;
    }
    const killer = getKillerName(player);
    addEventMessage(playerDeathMessage(NET.myName, PLAYER_TEAM.name, killer, gameMode === 'pvp' ? false : teamBedBroken[PLAYER_TEAM.name], 'void'), '#ff8888');
    reportLocalDeath(killer, gameMode === 'pvp' ? false : teamBedBroken[PLAYER_TEAM.name]);
    if (gameMode === 'pvp' || !teamBedBroken[PLAYER_TEAM.name]) startRespawnCooldown();
    else eliminatePlayer();
    return;
  }
  const charge = getAttackCooldownFraction();
  updateCooldownMeter(charge);
  if (player.bowCharging) {
    const stack = handStack(player.bowHand); const def = stack ? ITEMS[stack.id] : null;
    if (!def || def.kind !== 'bow') { player.bowCharging = false; player.bowCharge = 0; }
    else player.bowCharge = Math.min(1, player.bowCharge + dt);
  }
  if (player.bowCharging) { bowChargeWrapEl.classList.add('show'); bowChargeFillEl.style.width = (player.bowCharge * 100).toFixed(1) + '%'; }
  else bowChargeWrapEl.classList.remove('show');
  playerTimeSinceDamage += dt;
  if (player.health < player.maxHealth && playerTimeSinceDamage > 5) {
    playerRegenAccum += dt;
    if (playerRegenAccum >= 0.8) { playerRegenAccum -= 0.8; player.health = Math.min(player.maxHealth, player.health + 1); updateHealthBar(); }
  }
  if (player.absorptionTimer > 0) { player.absorptionTimer -= dt; if (player.absorptionTimer <= 0) { player.absorption = 0; updateHealthBar(); } }
  if (player.regenTimer > 0) {
    player.regenTimer -= dt; player.regenTick += dt;
    if (player.regenTick >= 1.25) { player.regenTick -= 1.25; if (player.health < player.maxHealth) { player.health = Math.min(player.maxHealth, player.health + 1); updateHealthBar(); } }
  }
}

