/* ---- Contextual "use" button -------------------------------------------
   The shop is no longer opened from a permanent HUD button. A single
   interact button pops up next to the block you are actually aiming at
   (vending machine, team-upgrade stand or chest), which saves HUD space and
   makes it impossible to open the shop while looking elsewhere. */
let interactTarget = null;
let interactBtnTimer = 0;
/* Analog stick deflection shared with the movement code (58-player-update):
   x = strafe (+right), y = forward (+forward), active while a thumb is on it.
   It lives at top level so movement code can read it even on devices where
   the touch layer never initialises. */
let touchMoveVec = { x: 0, y: 0, active: false };
/* Zero every touch movement source. Called on stick release, when a GUI (or
   the lobby overlay) opens, and by the lounge menu button. */
function cancelTouchMove() {
  keys['KeyW'] = keys['KeyA'] = keys['KeyS'] = keys['KeyD'] = false;
  player.sprint = false;
  touchMoveVec.x = 0; touchMoveVec.y = 0; touchMoveVec.active = false;
  const knob = document.getElementById('touchStickKnob');
  if (knob) knob.style.transform = '';
}
/* The lounge Match Master is a big, stationary target: aiming near it is
   enough, the crosshair does not have to sit exactly on the NPC box. */
function lobbyNpcAim() {
  if (!NET.inLobby || !lobbyNpc || !lobbyNpc.pos) return null;
  const eye = getEyePos();
  const dx = lobbyNpc.pos.x - eye.x, dy = (lobbyNpc.pos.y + 1.1) - eye.y, dz = lobbyNpc.pos.z - eye.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.01 || dist > 7) return null;
  const dir = getLookDir();
  const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / dist;
  return dot > 0.86 ? lobbyNpc : null;      // ~30 degree cone
}
function updateTouchInteract(dt) {
  if (!isTouchMode()) return;
  const btn = document.getElementById('tbInteract');
  if (!btn) return;
  const canShow = (NET.started || NET.inLobby) && !invOpen && !shopOpen && !upgradeOpen && !chestOpen && !matchConfigOpen &&
    !player.eliminated && !player.spectator && player.respawnCooldown <= 0;
  if (!canShow) {
    interactTarget = null;
    btn.classList.remove('show');
    return;
  }
  interactBtnTimer += dt;
  if (interactBtnTimer < 0.08) return;
  interactBtnTimer = 0;
  interactTarget = null;
  const hit = getCrosshairTarget();
  let npc = null;
  if (NET.inLobby) {
    const ent = hit && hit.entity && hit.entity.entity;
    npc = (ent && ent.isLobbyNpc) ? ent : (!ent ? lobbyNpcAim() : null);
  }
  if (npc) {
    /* Project from the NPC's chest so the SETUP button floats over the tag. */
    interactTarget = { kind: 'matchmaster', label: 'SETUP', x: npc.pos.x - 0.5, y: npc.pos.y + 0.5, z: npc.pos.z - 0.5 };
  } else {
    const block = hit && hit.block;
    if (block) {
      let kind = null, label = null;
      if (block.id === 21) { kind = 'shop'; label = 'SHOP'; }
      else if (block.id === 29) { kind = 'upgrade'; label = 'UPGRADE'; }
      else if (block.id === 44 || block.id === 45) { kind = 'chest'; label = 'CHEST'; }
      if (kind) interactTarget = { kind, label, x: block.x, y: block.y, z: block.z };
    }
  }
  if (!interactTarget) { btn.classList.remove('show'); return; }
  tempV.set(interactTarget.x + 0.5, interactTarget.y + 0.9, interactTarget.z + 0.5).project(camera);
  if (tempV.z < -1 || tempV.z > 1) { interactTarget = null; btn.classList.remove('show'); return; }
  /* Offset to the right of the crosshair so it never swallows look swipes. */
  const bottomPad = innerWidth > innerHeight ? 140 : 250;
  const sx = clamp((tempV.x * 0.5 + 0.5) * innerWidth + 70, 48, innerWidth - 48);
  const sy = clamp((-tempV.y * 0.5 + 0.5) * innerHeight - 20, 56, innerHeight - bottomPad);
  btn.style.left = sx + 'px';
  btn.style.top = sy + 'px';
  if (btn.textContent !== interactTarget.label) btn.textContent = interactTarget.label;
  btn.classList.add('show');
}

/* ---- Touch controls (phones/tablets) -------------------------------------
   Left thumb drives a virtual stick, right thumb looks around, and the round
   buttons mirror the mouse/keyboard actions. Pointer lock is bypassed through
   isPlayLocked(). */
(function initTouchControls() {
  const mq = window.matchMedia ? window.matchMedia.bind(window) : null;
  const coarse = !!(mq && mq('(pointer: coarse)').matches);
  const fine = !!(mq && mq('(pointer: fine)').matches);
  /* Hybrid laptops with a mouse keep pointer lock; phones/tablets get the
     virtual controls because they have no fine pointer at all. */
  const hasTouch = !fine && (coarse || ('ontouchstart' in window) || navigator.maxTouchPoints > 0);
  if (!hasTouch) return;
  document.body.classList.add('touch');
  /* Tapping a hotbar slot selects it instead of starting an inventory drag. */
  const hotbarEl = document.getElementById('hotbar');
  if (hotbarEl) hotbarEl.addEventListener('click', e => {
    if ((!NET.started && !NET.inLobby) || invOpen) return;
    const slot = e.target && e.target.closest ? e.target.closest('.slot') : null;
    if (!slot) return;
    const idx = Array.prototype.indexOf.call(hotbarEl.children, slot);
    if (idx < 0) return;
    e.preventDefault(); e.stopPropagation();
    selectedSlot = idx;
    player.eating = false;
    resetSwingCooldown();
    updateUI();
  }, true);
  const stickZone = document.getElementById('touchStickZone');
  const stickBase = document.getElementById('touchStickBase');
  const stickKnob = document.getElementById('touchStickKnob');
  const lookZone = document.getElementById('touchLookZone');
  if (!stickZone || !lookZone) return;
  /* Size the virtual stick from its rendered box so tightened mobile CSS
     automatically tightens the travel distance too. */
  const STICK_R = Math.max(36, Math.round((stickBase.offsetWidth || 118) * 0.4)), DEAD = 0.18;
  let stickId = null, stickCX = 0, stickCY = 0;
  /* Double tap on the stick toggles sprint; a full push holds it. The latch
     survives release so the next push sprints without re-tapping. */
  let stickSprintLatch = false, lastStickDownAt = 0;
  const guiOpen = () => invOpen || shopOpen || upgradeOpen || chestOpen || matchConfigOpen;
  const clearMove = () => cancelTouchMove();
  function applyStick(e) {
    /* A thumb held on the stick while a GUI opens must stop moving the
       player: otherwise the character keeps walking (often off the island)
       behind the shop and the game seems to "fly away". */
    if (guiOpen() || !lobbyEl.classList.contains('hidden')) {
      clearMove();
      return;
    }
    const dx = e.clientX - stickCX, dy = e.clientY - stickCY;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / STICK_R);
    const nx = (dx / d) * k, ny = (dy / d) * k;
    if (stickKnob) stickKnob.style.transform = `translate(${nx * STICK_R}px, ${ny * STICK_R}px)`;
    /* Radial dead zone: the vector ramps from 0 at DEAD to 1 at a full push,
       so intermediate deflections walk slower instead of snapping to full
       speed. The boolean keys stay in sync for systems that still read them
       (spectator fly, ladder climb, sprint), but player movement prefers the
       vector and never applies both. */
    const mag = k <= DEAD ? 0 : Math.min(1, (k - DEAD) / (1 - DEAD));
    touchMoveVec.x = (dx / d) * mag;
    touchMoveVec.y = -(dy / d) * mag;
    touchMoveVec.active = true;
    keys['KeyW'] = ny < -DEAD;
    keys['KeyS'] = ny > DEAD;
    keys['KeyA'] = nx < -DEAD;
    keys['KeyD'] = nx > DEAD;
    if (ny > DEAD) stickSprintLatch = false;
    player.sprint = keys['KeyW'] && (k > 0.9 || stickSprintLatch);
  }
  stickZone.addEventListener('pointerdown', e => {
    if (stickId !== null || (!NET.started && !NET.inLobby)) return;
    if (guiOpen() || !lobbyEl.classList.contains('hidden')) return;
    stickId = e.pointerId;
    const now = performance.now();
    if (now - lastStickDownAt < 300) stickSprintLatch = !stickSprintLatch;
    lastStickDownAt = now;
    const r = stickBase.getBoundingClientRect();
    stickCX = r.left + r.width / 2; stickCY = r.top + r.height / 2;
    try { stickZone.setPointerCapture(e.pointerId); } catch (err) { }
    applyStick(e); e.preventDefault();
  });
  stickZone.addEventListener('pointermove', e => {
    if (e.pointerId !== stickId) return;
    applyStick(e); e.preventDefault();
  });
  const endStick = e => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    clearMove();
  };
  stickZone.addEventListener('pointerup', endStick);
  stickZone.addEventListener('pointercancel', endStick);
  stickZone.addEventListener('lostpointercapture', endStick);
  /* Losing focus (tab switch, keyboard) must not leave the stick latched. */
  addEventListener('blur', () => { stickId = null; clearMove(); });

  let lookId = null, lastLX = 0, lastLY = 0;
  lookZone.addEventListener('pointerdown', e => {
    if (lookId !== null || (!NET.started && !NET.inLobby)) return;
    lookId = e.pointerId; lastLX = e.clientX; lastLY = e.clientY;
    try { lookZone.setPointerCapture(e.pointerId); } catch (err) { }
    e.preventDefault();
  });
  lookZone.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId) return;
    if (invOpen || shopOpen || upgradeOpen || chestOpen || matchConfigOpen || player.eliminated || !lobbyEl.classList.contains('hidden')) {
      /* Track the finger while input is suspended so closing the panel does
         not apply the accumulated delta as a camera jump. */
      lastLX = e.clientX; lastLY = e.clientY;
      return;
    }
    const dx = e.clientX - lastLX, dy = e.clientY - lastLY;
    lastLX = e.clientX; lastLY = e.clientY;
    /* Touch look needs a much higher rad/px gain than a mouse: the old 0.0028
       made a full swipe barely turn the camera. Scale it gently with screen
       height so phones and tablets do not feel like different games. */
    const viewScale = clamp(innerHeight / 760, 0.85, 1.25);
    const s = 0.0060 * SETTINGS.sensitivity * viewScale;
    if (player.spectator) {
      player.spectatorYaw -= dx * s;
      player.spectatorPitch = clamp(player.spectatorPitch - dy * s, -Math.PI / 2 + 0.02, Math.PI / 2 - 0.02);
    } else {
      player.yaw -= dx * s;
      player.pitch = clamp(player.pitch - dy * s, -Math.PI / 2 + 0.02, Math.PI / 2 - 0.02);
    }
    e.preventDefault();
  });
  const endLook = e => { if (e.pointerId === lookId) lookId = null; };
  lookZone.addEventListener('pointerup', endLook);
  lookZone.addEventListener('pointercancel', endLook);
  lookZone.addEventListener('lostpointercapture', endLook);

  function bindTouchBtn(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      /* Short haptic tick where supported; silently ignored elsewhere. */
      try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) { }
      if (onDown) onDown();
    });
    const up = e => { e.preventDefault(); if (onUp) onUp(); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }
  bindTouchBtn('tbMine', () => {
    if (matchStarting || (!NET.started && !NET.inLobby) || player.respawnCooldown > 0) return;
    if (player.spectator) { useSpectatorItem(); return; }
    if (player.eliminated) return;
    mining = true; tryManualAttack();
  }, () => { mining = false; });
  bindTouchBtn('tbPlace', () => {
    /* Mirrors a held right mouse button so eating can continue while the
       button stays pressed (see updateEating). */
    rightMouseHeld = true;
    if (NET.inLobby) { if (tryLobbyInteract()) { rightMouseHeld = false; return; } handleRightClick(); return; }
    if (matchStarting || !NET.started || player.respawnCooldown > 0) { rightMouseHeld = false; return; }
    if (player.spectator) { useSpectatorItem(); rightMouseHeld = false; return; }
    if (player.eliminated) { rightMouseHeld = false; return; }
    handleRightClick();
  }, () => {
    rightMouseHeld = false;
    player.swordBlocking = false;
    if (player.bowCharging) releaseBow();
    player.eating = false;
  });
  bindTouchBtn('tbJump', () => { keys['Space'] = true; }, () => { keys['Space'] = false; });
  bindTouchBtn('tbSneak', () => { keys['ShiftLeft'] = !keys['ShiftLeft']; });
  bindTouchBtn('tbInv', () => { if (NET.started || NET.inLobby) toggleInventory(); });
  bindTouchBtn('tbDrop', () => { if (NET.started || NET.inLobby) dropHeldItem(); });
  bindTouchBtn('tbInteract', () => {
    if ((!NET.started && !NET.inLobby) || !interactTarget) return;
    if (interactTarget.kind === 'matchmaster') { if (NET.inLobby) openMatchConfig(); return; }
    if (!NET.started) return;
    if (interactTarget.kind === 'shop') openShop();
    else if (interactTarget.kind === 'upgrade') openUpgradeShop();
    else if (interactTarget.kind === 'chest') {
      const type = getBlock(interactTarget.x, interactTarget.y, interactTarget.z) === 45 ? 'ender' : 'normal';
      openChestAt(interactTarget.x, interactTarget.y, interactTarget.z, type);
    }
  });
  /* A long press on the thumb zones must not pop the browser's context menu
     or start a text selection. */
  for (const id of ['touchControls', 'lobbyHud']) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('contextmenu', e => e.preventDefault());
  }
})();
const hintEl = document.getElementById('hint');
hintEl.addEventListener('click', () => {
  /* Touch players have no pointer lock: a tap simply dismisses the overlay. */
  if (isTouchMode()) { requestAppFullscreen(); hintEl.classList.add('hidden'); return; }
  if (NET.started || NET.inLobby) requestGamePointerLock();
});
renderer.domElement.addEventListener('click', () => { if ((NET.started || NET.inLobby) && !invOpen && !shopOpen && !upgradeOpen && !chestOpen && !matchConfigOpen && (!player.eliminated || player.spectator)) renderer.domElement.requestPointerLock(); });
function updateInstructionVisibility() {
  const locked = isPlayLocked();
  const menuOpen = invOpen || shopOpen || upgradeOpen || chestOpen || matchConfigOpen;
  const infoEl = document.getElementById('info');
  const showInfo = !locked || menuOpen || player.eliminated;
  infoEl.classList.toggle('hidden', !showInfo);
  const inWorld = NET.started || NET.inLobby;
  hintEl.classList.toggle('hidden', !inWorld || locked || menuOpen || player.eliminated);
  /* Hide the thumb buttons only while a GUI panel is actually open. */
  document.body.classList.toggle('menu-open', menuOpen);
  if (menuOpen) {
    /* Opening a GUI must never leave a movement / attack input stuck from the
       touch controls, otherwise the player keeps walking (or mining) behind
       the panel and comes back to a completely different place. */
    cancelTouchMove();
    keys['Space'] = false;
    player.eating = false;
    mining = false;
    rightMouseHeld = false;
  }
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  rightMouseHeld = false; mining = false;
  updateInstructionVisibility();
  if (!locked && !player.spectator) { player.eating = false; player.bowCharging = false; player.bowCharge = 0; }
});

/* ---- Page lock: never scroll or zoom the document -----------------------
   Phones otherwise let a drag pan the page, and a quick double tap zooms in.
   When that happens the fixed HUD stays behind while the canvas "flies away".
   Scrolling is only allowed inside the lobby and inside GUI panels. */
(function initPageLock() {
  const touchMode = () => document.body.classList.contains('touch');
  const scrollable = t => !!(t && t.closest && t.closest('#lobby, .gui-grid, #settingsPanel, #chatPanel, #chatInputWrap, #shop, #upgradeShop, input, textarea, select'));
  document.addEventListener('touchmove', e => {
    if (!touchMode()) return;
    if (e.touches && e.touches.length > 1) { e.preventDefault(); return; }
    if (scrollable(e.target)) return;
    e.preventDefault();
  }, { passive: false });
  const stopGesture = e => { if (touchMode()) e.preventDefault(); };
  document.addEventListener('gesturestart', stopGesture, { passive: false });
  document.addEventListener('gesturechange', stopGesture, { passive: false });
  let lastTapAt = 0;
  const interactive = t => !!(t && t.closest && t.closest('button, input, select, textarea, .touch-btn, .slot, .gui-slot, .cat-btn, .tab, .lobby-btn, .team-slot, .map-slot, .lobby-npc-tag, #inventory, #chestPanel, #tbInteract'));
  document.addEventListener('touchend', e => {
    if (!touchMode() || (e.touches && e.touches.length)) return;
    const now = performance.now();
    if (now - lastTapAt < 300 && !interactive(e.target)) e.preventDefault();
    lastTapAt = now;
  }, { passive: false });
  document.addEventListener('dblclick', e => { if (touchMode()) e.preventDefault(); }, { passive: false });
  /* Ctrl+wheel is browser zoom and would break the fixed layout too. */
  document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
})();

