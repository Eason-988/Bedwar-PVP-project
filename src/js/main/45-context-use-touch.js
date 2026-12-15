/* ---- Contextual "use" button -------------------------------------------
   The shop is no longer opened from a permanent HUD button. A single
   interact button pops up next to the block you are actually aiming at
   (vending machine, team-upgrade stand or chest), which saves HUD space and
   makes it impossible to open the shop while looking elsewhere. */
let interactTarget = null;
let interactBtnTimer = 0;
function updateTouchInteract(dt) {
  if (!isTouchMode()) return;
  const btn = document.getElementById('tbInteract');
  if (!btn) return;
  const canShow = NET.started && !invOpen && !shopOpen && !upgradeOpen && !chestOpen &&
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
  const block = hit && hit.block;
  if (block) {
    let kind = null, label = null;
    if (block.id === 21) { kind = 'shop'; label = 'SHOP'; }
    else if (block.id === 29) { kind = 'upgrade'; label = 'UPGRADE'; }
    else if (block.id === 44 || block.id === 45) { kind = 'chest'; label = 'CHEST'; }
    if (kind) interactTarget = { kind, label, x: block.x, y: block.y, z: block.z };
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
  const clearMove = () => {
    keys['KeyW'] = keys['KeyA'] = keys['KeyS'] = keys['KeyD'] = false;
    player.sprint = false;
  };
  function applyStick(e) {
    /* A thumb held on the stick while a GUI opens must stop moving the
       player: otherwise the character keeps walking (often off the island)
       behind the shop and the game seems to "fly away". */
    if (invOpen || shopOpen || upgradeOpen || chestOpen) {
      clearMove();
      if (stickKnob) stickKnob.style.transform = '';
      return;
    }
    const dx = e.clientX - stickCX, dy = e.clientY - stickCY;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / STICK_R);
    const nx = (dx / d) * k, ny = (dy / d) * k;
    if (stickKnob) stickKnob.style.transform = `translate(${nx * STICK_R}px, ${ny * STICK_R}px)`;
    keys['KeyW'] = ny < -DEAD;
    keys['KeyS'] = ny > DEAD;
    keys['KeyA'] = nx < -DEAD;
    keys['KeyD'] = nx > DEAD;
    player.sprint = keys['KeyW'] && k > 0.9;
  }
  stickZone.addEventListener('pointerdown', e => {
    if (stickId !== null || (!NET.started && !NET.inLobby)) return;
    if (invOpen || shopOpen || upgradeOpen || chestOpen) return;
    stickId = e.pointerId;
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
    if (stickKnob) stickKnob.style.transform = '';
    clearMove();
  };
  stickZone.addEventListener('pointerup', endStick);
  stickZone.addEventListener('pointercancel', endStick);

  let lookId = null, lastLX = 0, lastLY = 0;
  lookZone.addEventListener('pointerdown', e => {
    if (lookId !== null || (!NET.started && !NET.inLobby)) return;
    lookId = e.pointerId; lastLX = e.clientX; lastLY = e.clientY;
    try { lookZone.setPointerCapture(e.pointerId); } catch (err) { }
    e.preventDefault();
  });
  lookZone.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId) return;
    if (invOpen || shopOpen || upgradeOpen || chestOpen || player.eliminated) return;
    const dx = e.clientX - lastLX, dy = e.clientY - lastLY;
    lastLX = e.clientX; lastLY = e.clientY;
    /* Touch look needs a much higher rad/px gain than a mouse: the old 0.0028
       made a full swipe barely turn the camera. */
    const s = 0.0060 * SETTINGS.sensitivity;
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

  function bindTouchBtn(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (onDown) onDown(); });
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
    if (NET.inLobby) { if (tryLobbyInteract()) return; handleRightClick(); return; }
    if (matchStarting || !NET.started || player.respawnCooldown > 0) return;
    if (player.spectator) { useSpectatorItem(); return; }
    if (player.eliminated) return;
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
  bindTouchBtn('tbInteract', () => {
    if (!NET.started || !interactTarget) return;
    if (interactTarget.kind === 'shop') openShop();
    else if (interactTarget.kind === 'upgrade') openUpgradeShop();
    else if (interactTarget.kind === 'chest') {
      const type = getBlock(interactTarget.x, interactTarget.y, interactTarget.z) === 45 ? 'ender' : 'normal';
      openChestAt(interactTarget.x, interactTarget.y, interactTarget.z, type);
    }
  });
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
    keys['KeyW'] = keys['KeyA'] = keys['KeyS'] = keys['KeyD'] = false;
    keys['Space'] = false;
    player.sprint = false;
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
  const interactive = t => !!(t && t.closest && t.closest('button, input, select, textarea, .touch-btn, .slot, .gui-slot, .cat-btn, .tab, .lobby-btn, .team-slot, .map-slot, #inventory, #chestPanel, #tbInteract'));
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

