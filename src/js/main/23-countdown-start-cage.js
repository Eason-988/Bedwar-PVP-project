/* ---- Pre-match countdown (10 s in the sky cage) ---------------------------
   Every participant runs the same wall-clock deadline, so the release is
   roughly simultaneous even when a client's world build took longer. */
let _countdownRunning = false;
let matchStartDeadline = 0;
let _matchCountdownTimer = 0;
let _matchCountdownDone = null;
const MATCH_COUNTDOWN_MS = 10000;
function cancelMatchCountdown(hideOverlay) {
  if (_matchCountdownTimer) { clearTimeout(_matchCountdownTimer); _matchCountdownTimer = 0; }
  _matchCountdownDone = null;
  _countdownRunning = false;
  matchStartDeadline = 0;
  if (hideOverlay !== false) { const ov = document.getElementById('countdownOverlay'); if (ov) ov.classList.remove('show'); }
}
function beginMatchCountdown(deadline, done) {
  cancelMatchCountdown(false);
  _countdownRunning = true;
  _matchCountdownDone = done || null;
  matchStartDeadline = (deadline && deadline > 0) ? deadline : Date.now() + MATCH_COUNTDOWN_MS;
  const ov = document.getElementById('countdownOverlay');
  const numEl = document.getElementById('countdownNum');
  const subEl = document.querySelector('#countdownOverlay .cd-sub');
  if (subEl) subEl.textContent = 'MATCH STARTING';
  if (ov) ov.classList.add('show');
  let last = -1;
  const tick = () => {
    const left = matchStartDeadline - Date.now();
    if (left <= 0) {
      if (numEl) numEl.textContent = 'GO!';
      if (ov) ov.classList.remove('show');
      _countdownRunning = false; matchStartDeadline = 0;
      const fn = _matchCountdownDone; _matchCountdownDone = null;
      try { if (fn) fn(); } catch (e) { console.error(e); }
      return;
    }
    const secs = Math.max(1, Math.ceil(left / 1000));
    if (secs !== last && numEl) {
      last = secs; numEl.textContent = String(secs);
      numEl.style.animation = 'none'; void numEl.offsetWidth; numEl.style.animation = '';
      try { SFX.click(); } catch (e) { }
    }
    _matchCountdownTimer = setTimeout(tick, 100);
  };
  tick();
}
/* ---- Start cage -----------------------------------------------------------
   A stone platform high above the map with collision-only barrier walls. It
   is built locally on every client (never broadcast) and removed on release. */
const CAGE_Y = BASE_Y + 22;
let _cageBlocks = [];
let matchStarting = false;
function cageSlotFor(id) {
  let h = 0; const s = String(id || 'x');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  const idx = Math.abs(h) % 25;
  return { x: ((idx % 5) - 2) * 2.5, z: (Math.floor(idx / 5) - 2) * 2.5 };
}
function buildStartCage() {
  removeStartCage(true);
  const R = 8;
  const push = (x, y, z) => { _cageBlocks.push([x, y, z]); };
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    setBlock(x, CAGE_Y - 1, z, 40); push(x, CAGE_Y - 1, z);
  }
  for (let y = 0; y <= 5; y++) {
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
      if (Math.abs(x) !== R && Math.abs(z) !== R) continue;
      setBlock(x, CAGE_Y + y, z, BARRIER_ID); push(x, CAGE_Y + y, z);
    }
  }
  for (const [x, y, z] of _cageBlocks) markDirty(x, y, z);
  processDirty(500);
}
function removeStartCage(silent) {
  if (!_cageBlocks.length) return;
  for (const [x, y, z] of _cageBlocks) { setBlock(x, y, z, 0); markDirty(x, y, z); }
  _cageBlocks = [];
  if (!silent) processDirty(500);
}
function teleportLocalToCage() {
  const o = cageSlotFor(NET.myId || 'local');
  player.pos.set(o.x, CAGE_Y, o.z);
  player.vel.set(0, 0, 0);
  player.yaw = Math.atan2(o.x, o.z); player.pitch = 0.12;
  player.onGround = false; maxFallY = player.pos.y;
}
function teleportBotsToCage() {
  for (const b of bots) {
    if (!b || !b.pos) continue;
    const o = cageSlotFor(b.id || b.name);
    b.pos.set(o.x, CAGE_Y, o.z);
    if (b.vel) b.vel.set(0, 0, 0);
    if (b.targetPos) b.targetPos.copy(b.pos);
    b.yaw = b.targetYaw = Math.atan2(o.x, o.z);
    b.onGround = false;
  }
}
function releaseMatchCountdown() {
  if (!matchStarting) return;
  matchStarting = false;
  removeStartCage();
  player.pos.set(PLAYER_TEAM.spawnX, BASE_Y + 2, PLAYER_TEAM.spawnZ);
  player.yaw = Math.atan2(PLAYER_TEAM.x, PLAYER_TEAM.z); player.pitch = 0;
  player.vel.set(0, 0, 0); player.knockbackTime = 0; maxFallY = player.pos.y;
  player.spawnProtection = 5.0; player.spawnProtectUntil = performance.now() + 5000;
  for (const b of bots) {
    if (!b || !b.pos || !b.team) continue;
    b.pos.set(b.team.spawnX, BASE_Y + 2, b.team.spawnZ);
    if (b.vel) b.vel.set(0, 0, 0);
    if (b.targetPos) b.targetPos.copy(b.pos);
  }
  showMessage('GO!', '#7fe0a0');
  try { SFX.respawn(); } catch (e) { }
  updateHealthBar(); updateStatusBar();
  requestGamePointerLock();
}
function startClientGame(seed, map, mode, cdEnd) {
  if (NET.mode !== 'client') return;
  if (NET.started) {
    /* The host replayed while a result screen was still up: close the old
       match first instead of ignoring the new start. */
    if (!matchEvolved) return;
    returnToLobby({ remote: true });
  }
  NET.started = true;
  NET.awaitingNextMatch = false;
  matchEvolved = false; matchReturnDeadline = 0;
  leaveLobbyPresentation();
  hideMatchOverlay();
  document.getElementById('deadOverlay').classList.remove('show');
  document.getElementById('respawnOverlay').classList.remove('show');
  endSpectatorKit(false);
  if (typeof seed === 'number' && seed > 0) WORLD_SEED = seed;
  if (mode) gameMode = mode === 'pvp' ? 'pvp' : 'bedwars';
  if (gameMode === 'pvp') currentMapKey = 'arena';
  else if (map) currentMapKey = map;
  NET.mapName = currentMapKey;
  updateModeUi();
  /* clearWorld() zeroes the shared state. A client joining a match already in
     progress has just read the retained lobby snapshot, so keep that snapshot
     across the rebuild instead of losing bought upgrades and broken beds. */
  const keepBeds = Object.assign({}, teamBedBroken);
  const keepUpgrades = JSON.parse(JSON.stringify(teamUpgrades));
  clearWorld();
  buildInitialWorld();
  for (const t of TEAMS) {
    if (keepBeds[t.name]) teamBedBroken[t.name] = true;
    const up = keepUpgrades[t.name];
    if (up) for (const key in up) applyTeamUpgrade(t.name, key, up[key]);
  }
  rebuildRemotePlayersFromRoster();
  matchStarting = true;
  buildStartCage();
  beginPlayingAfterStart();
  rebuildShopForTeam();
  rebuildLocalPlayerModel();
  appendChat('[System]', 'Game starting on ' + matchLabel() + '!', '#ffd966');
  beginMatchCountdown(cdEnd, () => releaseMatchCountdown());
}

