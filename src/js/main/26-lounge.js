/* ============================================================================
   PHYSICAL LOBBY (VOXEL LOUNGE)
   ----------------------------------------------------------------------------
   Hosts and guests walk around the same lounge while waiting. The Match
   Master NPC owns mode/map/bot setup and the start button; a team grid in its
   panel covers team picks. The actual match world is only built when the host
   starts, and everyone drops into the same 10 s sky cage first.
   ========================================================================== */
const LOBBY_SPAWN = { x: 0, y: BASE_Y, z: 14 };
const LOBBY_CENTER = { x: 0, z: 0 };
let lobbyNpc = null;
let lobbyNpcTagEl = null;
let matchConfigOpen = false;
const _npcTagPos = new THREE.Vector3();

function lobbyFill(x0, y0, z0, x1, y1, z1, id) {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) setBlock(x, y, z, id);
}
function buildLobbyWorld() {
  clearWorld();
  _protectingMap = true;
  resetWorldRng();
  const Y = BASE_Y - 1;
  /* Floor + outer walls with a wide entrance on the spawn side. */
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) {
    const edge = Math.abs(x) === 30 || Math.abs(z) === 30;
    const pattern = (((x >> 2) + (z >> 2)) & 1) === 0;
    setBlock(x, Y, z, edge ? 38 : (pattern ? 40 : 38));
    setBlock(x, Y - 1, z, 3);
    if (!edge) continue;
    const entrance = z === 30 && Math.abs(x) <= 3;
    if (entrance) continue;
    for (let y = BASE_Y; y <= BASE_Y + 6; y++) {
      const window = (y === BASE_Y + 2 || y === BASE_Y + 3) && (Math.abs(x) % 6 < 2 || Math.abs(z) % 6 < 2);
      setBlock(x, y, z, window ? 43 : 38);
    }
  }
  /* Entrance arch and pillars. */
  lobbyFill(-4, BASE_Y, 30, -4, BASE_Y + 5, 30, 42); lobbyFill(4, BASE_Y, 30, 4, BASE_Y + 5, 30, 42);
  lobbyFill(-4, BASE_Y + 5, 30, 4, BASE_Y + 5, 30, 42);
  /* Small porch outside the entrance so nobody walks off the edge. */
  for (let z = 31; z <= 34; z++) for (let x = -5; x <= 5; x++) { setBlock(x, Y, z, 38); setBlock(x, Y - 1, z, 3); }
  lobbyFill(-5, BASE_Y, 34, 5, BASE_Y + 3, 34, 42);
  lobbyFill(-5, BASE_Y, 31, -5, BASE_Y + 1, 34, 42);
  lobbyFill(5, BASE_Y, 31, 5, BASE_Y + 1, 34, 42);
  for (let x = -20; x <= 20; x += 10) for (let z = -20; z <= 20; z += 10) {
    /* Keep the central hall open: pillars only around the perimeter ring. */
    if (Math.abs(x) <= 10 && Math.abs(z) <= 10) continue;
    lobbyFill(x, BASE_Y, z, x, BASE_Y + 6, z, 42);
  }
  /* Central carpet path from the entrance to the stage. */
  for (let z = 6; z <= 27; z++) for (let x = -2; x <= 2; x++) setBlock(x, Y, z, x === 0 ? 20 : 10);
  /* Stage for the Match Master. */
  lobbyFill(-9, BASE_Y, -18, 9, BASE_Y, -12, 42);
  lobbyFill(-9, BASE_Y + 1, -18, -9, BASE_Y + 1, -12, 41);
  lobbyFill(9, BASE_Y + 1, -18, 9, BASE_Y + 1, -12, 41);
  lobbyFill(-2, BASE_Y, -15, 2, BASE_Y, -15, 20);
  /* Four team alcoves. */
  const alcoves = [[-24, -24], [24, -24], [-24, 24], [24, 24]];
  TEAMS.forEach((team, i) => {
    const [ax, az] = alcoves[i % 4];
    lobbyFill(ax - 3, Y, az - 3, ax + 3, Y, az + 3, team.wool);
    lobbyFill(ax - 3, BASE_Y, az - 3, ax - 3, BASE_Y + 3, az - 3, 42);
    lobbyFill(ax + 3, BASE_Y, az - 3, ax + 3, BASE_Y + 3, az - 3, 42);
    lobbyFill(ax - 3, BASE_Y, az + 3, ax + 3, BASE_Y + 3, az + 3, team.wool);
    lobbyFill(ax - 3, BASE_Y + 4, az - 3, ax + 3, BASE_Y + 4, az - 3, team.wool);
  });
  /* Fountain. */
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
    const d = Math.hypot(dx, dz);
    if (d > 4.4) continue;
    if (d > 3.2) setBlock(dx, Y, dz, 38);
    else if (d > 2.2) setBlock(dx, Y, dz, 43);
    else setBlock(dx, Y, dz, 22);
  }
  lobbyFill(0, BASE_Y, 0, 0, BASE_Y + 2, 0, 43);
  setBlock(0, BASE_Y + 3, 0, 22);
  /* Couches around the fire pit. */
  function couch(cx, cz, alongX, wool) {
    lobbyFill(cx, BASE_Y, cz, cx + (alongX ? 3 : 0), BASE_Y, cz + (alongX ? 0 : 3), 41);
    lobbyFill(cx, BASE_Y + 1, cz + (alongX ? 1 : 0), cx + (alongX ? 3 : 0), BASE_Y + 1, cz + (alongX ? 1 : 3), wool);
  }
  couch(-13, 4, true, 9); couch(-13, -7, true, 11);
  couch(10, 4, true, 12); couch(10, -7, true, 13);
  /* Trees in the corners. */
  makeTree(-25, BASE_Y, 16, { height: 4, heightVar: 1, spread: 2, logId: 6, leafId: 8 });
  makeTree(25, BASE_Y, 12, { height: 4, heightVar: 1, spread: 2, logId: 6, leafId: 8 });
  /* Parkour course on the west side: a serpentine of 2x2 pads that starts
     flush with the floor and climbs exactly one block per jump, so every gap
     is clearable with the default jump height. Earlier courses started three
     blocks above the floor and could not be mounted at all. */
  const course = [
    [-27, 9, 0], [-27, 7, 0], [-25, 6, 1], [-25, 4, 1], [-27, 3, 2], [-27, 1, 2],
    [-25, 0, 3], [-25, -2, 3], [-27, -3, 4], [-27, -5, 4], [-25, -6, 5], [-25, -8, 5],
    [-23, -8, 6], [-23, -6, 6], [-23, -4, 7], [-23, -2, 7], [-23, 0, 8]
  ];
  course.forEach(([x, z, lvl], i) => {
    const y = BASE_Y + lvl;
    for (let dx = 0; dx <= 1; dx++) for (let dz = 0; dz <= 1; dz++) {
      setBlock(x + dx, y, z + dz, i === course.length - 1 ? 22 : (i % 5 === 0 ? 34 : (i % 3 === 0 ? 25 : 40)));
    }
  });
  /* Finish dais with a beacon on top. */
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    setBlock(-22 + dx, BASE_Y + 8, 1 + dz, (dx === 0 && dz === 0) ? 23 : 40);
  }
  setBlock(-22, BASE_Y + 9, 1, 20);
  setBlock(-22, BASE_Y + 10, 1, 51);
  /* Ceiling lamps along the carpet. */
  for (let z = -10; z <= 20; z += 10) { setBlock(-6, BASE_Y + 6, z, 20); setBlock(6, BASE_Y + 6, z, 20); }
  for (let cx = -3; cx <= 2; cx++) for (let cz = -3; cz <= 2; cz++) buildChunk(cx, cz);
  _protectingMap = false;
  processDirty(1600);
  buildLobbyNpc();
}
function disposeLobbyNpc() {
  if (lobbyNpc && lobbyNpc.model) { scene.remove(lobbyNpc.model); try { disposeModel(lobbyNpc.model); } catch (e) { } }
  lobbyNpc = null;
  if (lobbyNpcTagEl && lobbyNpcTagEl.parentNode) lobbyNpcTagEl.parentNode.removeChild(lobbyNpcTagEl);
  lobbyNpcTagEl = null;
}
function buildLobbyNpc() {
  disposeLobbyNpc();
  const g = new THREE.Group();
  const robe = makeBox(0.72, 1.05, 0.46, 0x4a2470); robe.position.y = 0.95;
  const trim = makeBox(0.74, 0.12, 0.48, 0xffd966); trim.position.y = 0.58;
  const head = makeBox(0.52, 0.52, 0.52, 0x8b6a3f); head.position.y = 1.74;
  const brim = makeBox(0.78, 0.09, 0.78, 0x2a0a4a); brim.position.y = 2.02;
  const hat = makeBox(0.42, 0.36, 0.42, 0x3a1266); hat.position.y = 2.24;
  const hatTip = makeBox(0.22, 0.2, 0.22, 0x5a2a8a); hatTip.position.y = 2.5;
  const armL = makeBox(0.18, 0.85, 0.18, 0x4a2470); armL.position.set(-0.46, 1.05, 0);
  const armR = makeBox(0.18, 0.85, 0.18, 0x4a2470); armR.position.set(0.46, 1.05, 0);
  const staff = makeBox(0.06, 1.15, 0.06, 0x6b4f2c); staff.position.set(0.58, 1.1, 0.12);
  const gem = makeBox(0.2, 0.2, 0.2, 0x4ae0d0); gem.position.set(0.58, 1.72, 0.12);
  g.add(robe, trim, head, brim, hat, hatTip, armL, armR, staff, gem);
  g.position.set(0, BASE_Y + 1, -15);
  scene.add(g);
  lobbyNpc = {
    id: 'lobby_npc', name: 'Match Master', teamName: null, isLobbyNpc: true,
    alive: true, health: 20, maxHealth: 20, height: 2.2,
    pos: new THREE.Vector3(0, BASE_Y + 1, -15),
    model: g, heldItemId: null, offhand: null, sneak: false, yaw: 0, pitch: 0
  };
  lobbyNpc.renderPos = lobbyNpc.pos;
  lobbyNpcTagEl = document.createElement('div');
  lobbyNpcTagEl.className = 'ai-nametag lobby-npc-tag';
  lobbyNpcTagEl.style.left = '-9999px'; lobbyNpcTagEl.style.top = '-9999px'; lobbyNpcTagEl.style.display = 'none';
  lobbyNpcTagEl.innerHTML = '<span class="tag-name" style="color:#ffd966">MATCH MASTER</span><span class="tag-reason">' +
    (isTouchMode() ? 'Tap to configure' : 'Right-click to configure') + '</span>';
  /* Touch players have no right mouse button: tapping the tag opens the panel.
     The tag is only created in the lounge, so it can never fire in a match. */
  lobbyNpcTagEl.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    if (!NET.inLobby || matchConfigOpen) return;
    openMatchConfig();
  });
  document.body.appendChild(lobbyNpcTagEl);
  animateModel(g, 0.016, { pos: lobbyNpc.pos, renderPos: lobbyNpc.pos, yaw: 0, pitch: 0, onGround: true, _walkPhase: 0 }, false);
}
function updateLobbyNpcTag() {
  if (!lobbyNpcTagEl || !lobbyNpc || !NET.inLobby || matchConfigOpen) { if (lobbyNpcTagEl) lobbyNpcTagEl.style.display = 'none'; return; }
  _npcTagPos.set(lobbyNpc.pos.x, lobbyNpc.pos.y + 2.85, lobbyNpc.pos.z);
  const dist = camera.position.distanceTo(_npcTagPos);
  if (dist > 44) { lobbyNpcTagEl.style.display = 'none'; return; }
  _npcTagPos.project(camera);
  if (!isFinite(_npcTagPos.x) || !isFinite(_npcTagPos.y) || !isFinite(_npcTagPos.z) ||
      _npcTagPos.z > 1 || _npcTagPos.z < -1 || Math.abs(_npcTagPos.x) > 1 || Math.abs(_npcTagPos.y) > 1) {
    lobbyNpcTagEl.style.display = 'none'; return;
  }
  lobbyNpcTagEl.style.display = 'block';
  lobbyNpcTagEl.style.left = ((_npcTagPos.x * 0.5 + 0.5) * innerWidth) + 'px';
  lobbyNpcTagEl.style.top = ((-_npcTagPos.y * 0.5 + 0.5) * innerHeight) + 'px';
}
function lobbySpawnOffset(id) {
  let h = 0; const s = String(id || 'x');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  const ang = (Math.abs(h) % 16) / 16 * Math.PI * 2;
  const ring = 1.6 + (Math.abs(h >> 4) % 3) * 1.5;
  return { x: Math.cos(ang) * ring, z: Math.sin(ang) * ring };
}
function positionLobbyRemotes() {
  for (const rp of remotePlayers) {
    if (!rp || rp.isBot) continue;
    const o = lobbySpawnOffset(rp.id);
    rp.pos.set(LOBBY_SPAWN.x + o.x, LOBBY_SPAWN.y, LOBBY_SPAWN.z + o.z);
    rp.targetPos.copy(rp.pos);
    if (rp.stateBuffer) rp.stateBuffer.length = 0;
    rp.alive = true; rp.health = Math.max(1, rp.health || 20); rp.respawning = false;
  }
}
function updateLobbyHud() {
  if (!NET.inLobby) return;
  const room = document.getElementById('lobbyHudRoom');
  if (room) room.textContent = NET.roomCode ? ('ROOM ' + NET.roomCode + ' · ' + NET.players.size + ' PLAYER' + (NET.players.size === 1 ? '' : 'S')) : '';
  const sub = document.getElementById('lobbyHudSub');
  if (sub) {
    const modeName = gameMode === 'pvp' ? 'PvP Arena' : (MAP_OPTIONS.find(m => m.key === currentMapKey)?.name || currentMapKey);
    sub.textContent = isTouchMode()
      ? 'Match: ' + modeName + ' · Tap the Match Master or its tag to change it · stick to move · T to chat'
      : 'Match: ' + modeName + ' · Right-click the Match Master to change it · WASD to explore · LMB/RMB swing & use · F5 view · F off-hand · T to chat';
  }
}
/* ---- Lounge menu (touch) --------------------------------------------------
   On phones the full #lobby overlay is the only place with the room roster and
   settings, but once the lounge is entered it is hidden. MENU reopens it and a
   floating back button returns to the lounge without leaving the room. */
let lobbyBackBtnEl = null;
function setLobbyMenuOpen(open) {
  if (!lobbyEl) return;
  if (open && NET.inLobby) {
    cancelTouchMove();
    lobbyEl.classList.remove('hidden');
    if (!lobbyBackBtnEl) {
      lobbyBackBtnEl = document.createElement('button');
      lobbyBackBtnEl.id = 'lobbyBackBtn';
      lobbyBackBtnEl.type = 'button';
      lobbyBackBtnEl.textContent = 'BACK TO LOUNGE';
      lobbyBackBtnEl.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); setLobbyMenuOpen(false); });
      lobbyEl.appendChild(lobbyBackBtnEl);
    }
    lobbyBackBtnEl.style.display = 'block';
    rebuildLobbyPlayers();
    try { rebuildTeamButtons(); rebuildMapButtons(); updateModeUi(); updateNetBadge(); } catch (e) { }
  } else {
    lobbyEl.classList.add('hidden');
    if (lobbyBackBtnEl) lobbyBackBtnEl.style.display = 'none';
  }
}
document.getElementById('lobbyMenuBtn')?.addEventListener('click', () => { if (NET.inLobby) setLobbyMenuOpen(true); });
function enterPhysicalLobby() {
  if (NET.mode === 'idle' || NET.started) return;
  if (NET.inLobby) { updateLobbyHud(); return; }
  NET.inLobby = true;
  document.body.classList.add('in-lobby');
  lobbyEl.classList.add('hidden');
  const hud = document.getElementById('lobbyHud'); if (hud) hud.classList.add('show');
  try { endSpectatorKit(false); } catch (e) { }
  if (player.spectator) { try { exitSpectator(); } catch (e) { } }
  player.eliminated = false; player.spectator = false; player.respawning = false; player.respawnCooldown = 0;
  resetLocalPlayerForMatch();
  /* A basic lounge kit: the same swing / block / off-hand controls as a
     match need something in hand to show the held-item animation. */
  inv[0] = { id: 'wood_sword', count: 1 };
  selectedSlot = 0;
  updateUI();
  hideMatchOverlay();
  document.getElementById('deadOverlay').classList.remove('show');
  document.getElementById('respawnOverlay').classList.remove('show');
  const ht = document.getElementById('hintTitle'), hs = document.getElementById('hintSub');
  if (ht) ht.textContent = 'VOXEL LOUNGE';
  if (hs) hs.textContent = 'Click to look around · WASD to walk · F5 view · LMB/RMB swing & use · right-click the Match Master';
  buildLobbyWorld();
  player.pos.set(LOBBY_SPAWN.x, LOBBY_SPAWN.y, LOBBY_SPAWN.z);
  player.yaw = 0; player.pitch = 0;
  player.vel.set(0, 0, 0); player.knockbackTime = 0; maxFallY = player.pos.y;
  rebuildRemotePlayersFromRoster();
  positionLobbyRemotes();
  updateLobbyHud();
  updateInstructionVisibility();
  requestGamePointerLock();
  if (NET.mode === 'host') publishLobbyState();
  setLobbyStatus('In the lounge · Room ' + (NET.roomCode || '') + '.');
}
function leaveLobbyPresentation() {
  NET.inLobby = false;
  document.body.classList.remove('in-lobby');
  /* Always hide the menu overlay: a match can also be started straight from
     the menu (solo / host panel), where no physical lounge was entered first. */
  if (typeof lobbyEl !== 'undefined' && lobbyEl) lobbyEl.classList.add('hidden');
  if (lobbyBackBtnEl) lobbyBackBtnEl.style.display = 'none';
  const hud = document.getElementById('lobbyHud'); if (hud) hud.classList.remove('show');
  closeMatchConfig(true);
  disposeLobbyNpc();
}
function leaveLobby() {
  if (NET.mode === 'idle') return;
  const wasHost = NET.mode === 'host';
  const wasSolo = NET.solo;
  teardownRelay(true);
  resetNetSession();
  NET.mode = 'idle'; NET.roomCode = null; NET.myId = null; NET.hostId = null;
  leaveLobbyPresentation();
  clearWorld(); buildInitialWorld();
  player.pos.set(PLAYER_TEAM.spawnX, BASE_Y + 2, PLAYER_TEAM.spawnZ);
  player.vel.set(0, 0, 0); maxFallY = player.pos.y;
  lobbyEl.classList.remove('hidden');
  selectLobbyTab(wasSolo ? 'solo' : 'host');
  rebuildTeamButtons(); rebuildMapButtons(); updateModeUi();
  updateNetBadge();
  setLobbyStatus(wasHost ? 'Room closed. Create or join another room.' : 'Left the room.');
  updateInstructionVisibility();
}

