/* ============================================================================
   17. MINING & INTERACTION
   ========================================================================== */
let mineTarget = null, mineProgress = 0;
let mineNetActive = false;
let mineNetTimer = 0;
function broadcastMineState() {
  if (!NET.started) return;
  if (NET.mode !== 'host' && NET.mode !== 'client') return;
  const active = !!mineTarget;
  if (active) {
    netSend({ t: 'mine', x: mineTarget.x, y: mineTarget.y, z: mineTarget.z, p: mineProgress, id: NET.myId }, { qos: 0 });
  } else if (mineNetActive) {
    netSend({ t: 'mine', x: -1, y: 0, z: 0, p: 0, id: NET.myId }, { qos: 0 });
  }
  mineNetActive = active;
}
function showMessage(text, color) {
  const el = document.getElementById('msg');
  el.textContent = text; el.style.color = color || '#fff'; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2400);
}
function addEventMessage(html, color) {
  const log = document.getElementById('eventLog'); if (!log) return;
  const el = document.createElement('div'); el.className = 'ev'; el.innerHTML = html; if (color) el.style.borderLeftColor = color;
  log.appendChild(el);
  while (log.children.length > 8) log.removeChild(log.firstChild);
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 10000);
}
function getKillerName(entity) { if (!entity || !entity.lastDamageSource) return null; if (performance.now() - (entity.lastDamageTime || 0) > 5000) return null; return entity.lastDamageSource; }
function broadcastBlock(x, y, z, id) { queueBlockChange(x, y, z, id); }
function broadcastBedDestroyed(teamName, byName) { const msg = { t: 'bed', team: teamName, by: byName, byTeam: PLAYER_TEAM.name, _from: NET.myId }; netSend(msg); }
function breakBlock(hit) {
  const id = getBlock(hit.x, hit.y, hit.z);
  const def = BLOCKS[id];
  if (def && def.unbreakable) {
    showMessage('That block is unbreakable!', '#ffcc44');
    mineProgress = 0; mineTarget = null; crackMesh.visible = false;
    return;
  }
  if (def && def.bed) {
    if (def.bed === PLAYER_TEAM.name) { showMessage("You can't break your own bed!", '#ffcc44'); mineProgress = 0; mineTarget = null; crackMesh.visible = false; return; }
    let zStart = hit.z;
    if (getBlock(hit.x, hit.y, hit.z - 1) === id) zStart = hit.z - 1;
    setBlock(hit.x, hit.y, zStart, 0); setBlock(hit.x, hit.y, zStart + 1, 0);
    /* The bed cells were map-protected; once the bed is gone they should
       behave like any other empty voxel again. */
    mapProtected.delete(wk(hit.x, hit.y, zStart)); mapProtected.delete(wk(hit.x, hit.y, zStart + 1));
    markDirty(hit.x, hit.y, zStart); markDirty(hit.x, hit.y, zStart + 1);
    broadcastBlock(hit.x, hit.y, zStart, 0); broadcastBlock(hit.x, hit.y, zStart + 1, 0);
    teamBedBroken[def.bed] = true;
    recordBedBreak(PLAYER_TEAM.name, def.bed);
    SFX.bed();
    showMessage(def.bed + ' Bed destroyed!', '#ff6666');
    addEventMessage(`<b style="color:#ff8888">${def.bed}'s bed</b> was destroyed by <b>${NET.myName}</b>`, '#ff6666');
    broadcastBedDestroyed(def.bed, NET.myName);
    updateStatusBar();
    resetSwingCooldown();
    return;
  }
  /* Generated map structure is indestructible; only player/bot placed blocks
     can be mined or blown up. */
  if (mapProtected.has(wk(hit.x, hit.y, hit.z))) {
    showMessage('That block is part of the map!', '#ffcc44');
    mineProgress = 0; mineTarget = null; crackMesh.visible = false;
    return;
  }
  if (def && def.cactus) {
    let by0 = hit.y;
    while (getBlock(hit.x, by0 - 1, hit.z) === id) by0--;
    let y = by0;
    while (getBlock(hit.x, y, hit.z) === id) {
      setBlock(hit.x, y, hit.z, 0); markDirty(hit.x, y, hit.z);
      broadcastBlock(hit.x, y, hit.z, 0);
      dropItemLocal('b' + id, 1, hit.x + 0.5, y + 0.4, hit.z + 0.5, null, 0.6);
      y++;
    }
    resetSwingCooldown();
    return;
  }
  setBlock(hit.x, hit.y, hit.z, 0); markDirty(hit.x, hit.y, hit.z);
  broadcastBlock(hit.x, hit.y, hit.z, 0);
  if (def) dropItemLocal('b' + id, 1, hit.x + 0.5, hit.y + 0.4, hit.z + 0.5, null, 0.6);
  SFX.breakBlock(blockSoundMaterial(def));
  resetSwingCooldown();
}
/* One consumable can carry several effects (golden apple: absorption + regen).
   Older items still declare a single `effect` / `effectDuration` pair. */
function consumableEffects(def) {
  if (def.effects) return def.effects;
  if (def.effect) return { [def.effect]: def.effectDuration || 30 };
  return null;
}
function tryStartEating(hand) {
  if (invOpen || shopOpen || upgradeOpen || chestOpen || player.eliminated || player.respawnCooldown > 0 || player.spectator) return false;
  if (!isPlayLocked()) return false;
  const stack = handStack(hand); const def = stack ? ITEMS[stack.id] : null;
  if (!def || def.kind !== 'consumable') return false;
  /* Foods with an effect (golden apple) can be eaten even at full health. */
  if (!consumableEffects(def) && player.health >= player.maxHealth) return false;
  player.eating = true; player.eatProgress = 0; player.eatingHand = hand || 'main';
  return true;
}
function updateEating(dt) {
  if (!player.eating) { player.eatProgress = 0; player.eatSoundAccum = 0; return; }
  const stack = handStack(player.eatingHand); const def = stack ? ITEMS[stack.id] : null;
  if (!def || def.kind !== 'consumable') { player.eating = false; return; }
  player.eatProgress += dt;
  /* Chewing feedback: crumbs at the mouth and a soft bite every 0.3 s. */
  player.eatSoundAccum = (player.eatSoundAccum || 0) + dt;
  if (player.eatSoundAccum >= 0.3) { player.eatSoundAccum -= 0.3; SFX.eat(); }
  if (Math.random() < dt * 12) { const eye = getEyePos(); const dir = getLookDir(); spawnEatParticle(eye.x + dir.x * 0.42, eye.y - 0.2, eye.z + dir.z * 0.42); }
  /* Vanilla 1.6 s for food; older potion-style items keep their faster 1.0 s. */
  const dur = def.eatTime || (def.effect ? 1.0 : 1.6);
  if (player.eatProgress >= dur) {
    const hand = player.eatingHand;
    consumeHandItem(hand, 1);
    /* An item can heal AND grant effects, so both are applied. */
    if (def.heal) { player.health = Math.min(player.maxHealth, player.health + def.heal); if (!consumableEffects(def)) showMessage('+' + def.heal + ' HP', '#ffcc44'); }
    const fx = consumableEffects(def);
    if (fx) {
      for (const name in fx) player.effects[name] = Math.max(player.effects[name] || 0, fx[name]);
      showMessage(def.name + ' activated!', '#c060ff');
    }
    updateHealthBar(); player.eating = false; player.eatProgress = 0; player.eatSoundAccum = 0;
    /* Holding the use button keeps eating the stack, like vanilla. */
    if (rightMouseHeld) tryStartEating(hand);
  }
}
function tryInteract() {
  if (matchStarting || invOpen || shopOpen || upgradeOpen || chestOpen || player.eliminated || player.respawnCooldown > 0 || player.spectator) return false;
  const { entity, block } = getCrosshairTarget();
  if (entity) return false;
  if (!block) return false;
  if (block.id === 21) { openShop(); return true; }
  if (block.id === 29) { openUpgradeShop(); return true; }
  if (block.id === 44) { openChestAt(block.x, block.y, block.z, 'normal'); return true; }
  if (block.id === 45) { openChestAt(block.x, block.y, block.z, 'ender'); return true; }
  return placeBlock(block);
}
let lastPlaceTime = 0;
function placeBlock(hit, hand) {
  if (matchStarting) return false;
  const stack = handStack(hand); if (!stack) return false;
  const def = ITEMS[stack.id];
  if (!def || !def.block) return false;
  /* The lounge is shared and cannot be edited: placing would be permanent
     griefing because breaking is disabled there. */
  if (NET.inLobby) { showMessage('The lounge is protected', '#ffcc44'); return true; }
  /* Debounce duplicate right-clicks from mouse chatter / OS double-clicks.
     Only block placement is debounced, so using tools is never delayed. */
  const now = performance.now();
  if (now - lastPlaceTime < 100) return true;
  lastPlaceTime = now;
  const nx = hit.x + hit.face[0];
  const ny = hit.y + hit.face[1];
  const nz = hit.z + hit.face[2];
  /* Water is replaced by whatever you build into it, like vanilla. */
  if (getBlock(nx, ny, nz) && !isLiquidBlock(getBlock(nx, ny, nz))) return false;
  const blockId = def.block;
  const blockDef = BLOCKS[blockId];
  const isBed = blockDef && blockDef.bed;
  const p = player.pos, r = 0.3, h = player.height;
  if (blockDef && blockDef.ladder) {
    const hasWall = (getBlock(nx + 1, ny, nz) && !isLadderBlock(getBlock(nx + 1, ny, nz))) || (getBlock(nx - 1, ny, nz) && !isLadderBlock(getBlock(nx - 1, ny, nz))) || (getBlock(nx, ny, nz + 1) && !isLadderBlock(getBlock(nx, ny, nz + 1))) || (getBlock(nx, ny, nz - 1) && !isLadderBlock(getBlock(nx, ny, nz - 1)));
    if (!hasWall) { showMessage('Ladder needs a wall!', '#ffcc44'); return false; }
  }
  if (blockDef && blockDef.cactus) {
    const below = getBlock(nx, ny - 1, nz);
    if (!below || (BLOCKS[below] && BLOCKS[below].trans)) { showMessage('Cactus needs solid ground', '#ffcc44'); return false; }
    const neighbors = [getBlock(nx + 1, ny, nz), getBlock(nx - 1, ny, nz), getBlock(nx, ny, nz + 1), getBlock(nx, ny, nz - 1)];
    for (const nid of neighbors) { if (nid && BLOCKS[nid] && !BLOCKS[nid].trans) { showMessage('Cactus cannot touch other blocks', '#ffcc44'); return false; } }
  }
  if (isBed) {
    if (getBlock(nx, ny, nz + 1) && !isLiquidBlock(getBlock(nx, ny, nz + 1))) return false;
    for (const zOff of [0, 1]) { if (nx + 1 > p.x - r && nx < p.x + r && ny + 1 > p.y && ny < p.y + h && nz + zOff + 1 > p.z - r && nz + zOff < p.z + r) return false; }
    setBlock(nx, ny, nz, blockId); setBlock(nx, ny, nz + 1, blockId);
    markDirty(nx, ny, nz); markDirty(nx, ny, nz + 1);
    broadcastBlock(nx, ny, nz, blockId); broadcastBlock(nx, ny, nz + 1, blockId);
  } else {
    if (nx + 1 > p.x - r && nx < p.x + r && ny + 1 > p.y && ny < p.y + h && nz + 1 > p.z - r && nz < p.z + r) return false;
    if (blockDef && blockDef.tnt) { primeTNT(nx, ny, nz, TNT_FUSE, true); }
    else { setBlock(nx, ny, nz, blockId); markDirty(nx, ny, nz); broadcastBlock(nx, ny, nz, blockId); }
  }
  consumeHandItem(hand, 1);
  SFX.place(blockSoundMaterial(blockDef));
  startSwing();
  return true;
}
/* Shared right-click pipeline: interactable blocks first, then the main
   hand, then the off-hand (vanilla dual wielding), and finally the 1.8.9
   sword block when nothing else consumed the click. */
function useHandItem(hand, blockHit, allowPlace) {
  const stack = handStack(hand); const def = stack ? ITEMS[stack.id] : null;
  if (!def) return false;
  if (def.kind === 'bow') return startBowCharge(hand);
  if (def.kind === 'throwable') { throwHeldItem(hand); return true; }
  if (def.kind === 'consumable') return tryStartEating(hand);
  if (def.kind === 'bucket') return useWaterBucket(hand, blockHit);
  if (def.kind === 'sponge') return useSponge(hand, blockHit);
  if (allowPlace && def.block && blockHit) return placeBlock(blockHit, hand);
  return false;
}
function handleRightClick() {
  if (tryInteract()) return true;
  const target = getCrosshairTarget();
  if (useHandItem('main', target.block, false)) return true;
  if (useHandItem('off', target.block, true)) return true;
  const def = heldDef();
  if (def && def.kind === 'tool' && def.tool === 'sword') {
    player.swordBlocking = true;
    player.sprintResetReady = true;
    return true;
  }
  return false;
}
/* (off-hand shield equipping removed) */
function updateMining(dt) {
  const locked = isPlayLocked();
  const canMine = !matchStarting && mining && !invOpen && !shopOpen && !upgradeOpen && !chestOpen && locked && !player.eliminated && !player.eating && !player.bowCharging && player.respawnCooldown <= 0 && !player.spectator;
  mineNetTimer += dt;
  if (!canMine) {
    mineTarget = null; mineProgress = 0; crackMesh.visible = false;
    if (mineNetTimer > 0.05) { mineNetTimer = 0; broadcastMineState(); }
    return;
  }
  const { entity, block } = getCrosshairTarget();
  if (entity || !block) {
    mineTarget = null; mineProgress = 0; crackMesh.visible = false;
    if (mineNetTimer > 0.05) { mineNetTimer = 0; broadcastMineState(); }
    return;
  }
  if (!mineTarget || mineTarget.x !== block.x || mineTarget.y !== block.y || mineTarget.z !== block.z) { mineTarget = { x: block.x, y: block.y, z: block.z }; mineProgress = 0; }
  const t = breakTime(block.id, heldDef());
  /* Miner Fatigue trap slows mining without touching the shared breakTime
     used by bots and other players. */
  const tFatigued = player.effects.fatigue > 0 ? t * 2.4 : t;
  mineProgress += dt / tFatigued;
  if (mineProgress >= 1) {
    if (NET.inLobby) {
      /* Indestructible lounge: the crack animation plays but the block stays. */
      spawnImpactParticles(block.x + 0.5, block.y + 0.5, block.z + 0.5, false);
      showMessage('The lounge is protected', '#ffcc44');
    } else breakBlock(block);
    mineProgress = 0; mineTarget = null; crackMesh.visible = false;
  }
  else { crackMesh.position.set(block.x + 0.5, block.y + 0.5, block.z + 0.5); crackMesh.visible = true; setCrackStage(Math.floor(mineProgress * 10)); SFX.mineTick(blockSoundMaterial(BLOCKS[block.id])); }
  if (mineNetTimer > 0.08) { mineNetTimer = 0; broadcastMineState(); }
}

const crackCanvas = document.createElement('canvas'); crackCanvas.width = 16; crackCanvas.height = 160;
(function () {
  const c = crackCanvas.getContext('2d');
  const rnd = mulberry32(1234);
  const pixels = [];
  for (let b = 0; b < 7; b++) {
    let a = rnd() * Math.PI * 2, x = 8, y = 8;
    for (let s = 0; s < 12; s++) {
      x += Math.round(Math.cos(a)); y += Math.round(Math.sin(a));
      if (x < 0 || x > 15 || y < 0 || y > 15) break;
      pixels.push([x, y]);
      a += (rnd() - 0.5) * 1.4;
    }
  }
  for (let stage = 0; stage < 10; stage++) {
    const count = Math.ceil(pixels.length * (stage + 1) / 10);
    c.fillStyle = 'rgba(0,0,0,0.85)';
    for (let i = 0; i < count; i++) c.fillRect(pixels[i][0], stage * 16 + pixels[i][1], 1, 1);
  }
})();
const crackTex = new THREE.CanvasTexture(crackCanvas);
crackTex.magFilter = THREE.NearestFilter; crackTex.minFilter = THREE.NearestFilter; crackTex.generateMipmaps = false;
crackTex.repeat.set(1, 0.1);
const crackMat = new THREE.MeshBasicMaterial({ map: crackTex, alphaTest: 0.4, transparent: false, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.004, 1.004, 1.004), crackMat);
crackMesh.visible = false; scene.add(crackMesh);
function setCrackStage(s) { s = clamp(s, 0, 9); crackTex.offset.y = 1 - (s + 1) * 0.1; }

/* Remote mining cracks: a small pool of meshes keyed by player, so two people
   breaking blocks at once each show their own progress instead of fighting
   over one shared overlay (the old single mesh only ever showed the last
   miner, and a stale entry hid everyone else's animation). */
const REMOTE_CRACK_SLOTS = 4;
const remoteCrackSlots = [];
for (let i = 0; i < REMOTE_CRACK_SLOTS; i++) {
  const tex = new THREE.CanvasTexture(crackCanvas);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  tex.repeat.set(1, 0.1);
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.4, transparent: false, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), mat);
  mesh.visible = false; scene.add(mesh);
  remoteCrackSlots.push({ mesh, tex });
}
const remoteMines = new Map();      // player id -> { x, y, z, p, until }
function updateRemoteMine() {
  const now = performance.now();
  for (const [id, m] of remoteMines) if (now >= m.until) remoteMines.delete(id);
  let used = 0;
  for (const m of remoteMines.values()) {
    if (used >= remoteCrackSlots.length) break;
    const slot = remoteCrackSlots[used++];
    slot.mesh.visible = true;
    slot.mesh.position.set(m.x + 0.5, m.y + 0.5, m.z + 0.5);
    const s = clamp(Math.floor((m.p || 0) * 10), 0, 9);
    slot.tex.offset.y = 1 - (s + 1) * 0.1;
  }
  for (let i = used; i < remoteCrackSlots.length; i++) remoteCrackSlots[i].mesh.visible = false;
}

