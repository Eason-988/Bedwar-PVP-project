/* ---- Game-mode selector -------------------------------------------------- */
const modeGridEl = document.getElementById('modeGrid');
let _bedwarsHowToHtml = '';
function rebuildModeButtons() {
  if (!modeGridEl) return;
  modeGridEl.innerHTML = '';
  for (const m of GAME_MODES) {
    const el = document.createElement('div');
    el.className = 'map-slot' + (gameMode === m.key ? ' selected' : '');
    if ((NET.mode !== 'host' && NET.mode !== 'idle') || lobbyLocked()) el.classList.add('locked');
    el.textContent = m.name; el.title = m.desc;
    el.addEventListener('click', () => {
      if (NET.mode !== 'host' && NET.mode !== 'idle') return;
      if (lobbyLocked()) return;
      setGameMode(m.key);
    });
    modeGridEl.appendChild(el);
  }
}
function updateModeUi() {
  const howto = document.getElementById('lobbyHowTo');
  if (howto && !_bedwarsHowToHtml) _bedwarsHowToHtml = howto.innerHTML;
  const pvp = gameMode === 'pvp';
  const mapSection = document.getElementById('mapSection');
  if (mapSection) mapSection.style.display = pvp ? 'none' : '';
  const note = document.getElementById('arenaNote');
  if (note) note.style.display = pvp ? '' : 'none';
  const kt = document.getElementById('arenaKillTarget');
  if (kt) kt.textContent = String(PVP_KILL_TARGET);
  const hintTitle = document.getElementById('hintTitle');
  const hintSub = document.getElementById('hintSub');
  if (hintTitle) hintTitle.textContent = pvp ? 'VOXEL PVP ARENA' : 'VOXEL BED WARS';
  if (hintSub) hintSub.textContent = pvp
    ? 'Full diamond kit · first team to ' + PVP_KILL_TARGET + ' kills wins'
    : 'Destroy the enemy beds · protect your own';
  if (howto) howto.innerHTML = pvp
    ? '<b>PVP ARENA</b> · Full diamond kit (sword, bow and blocks) on every spawn. Die and you respawn after ' + Math.round(PVP_RESPAWN_SECONDS) + 's. First team to <b>' + PVP_KILL_TARGET + ' kills</b> wins. Press <b>E</b> for inventory, <b>RMB</b> to place/use, <b>LMB</b> to attack.'
    : _bedwarsHowToHtml;
  rebuildModeButtons();
}
function setGameMode(mode) {
  if (lobbyLocked()) return;
  const next = mode === 'pvp' ? 'pvp' : 'bedwars';
  if (next === gameMode) return;
  if (next === 'pvp') {
    if (currentMapKey && currentMapKey !== 'arena') lastBedwarsMapKey = currentMapKey;
    currentMapKey = 'arena';
  } else {
    currentMapKey = (lastBedwarsMapKey && lastBedwarsMapKey !== 'arena') ? lastBedwarsMapKey : 'standard';
  }
  gameMode = next;
  NET.mapName = currentMapKey;
  updateModeUi();
  rebuildMapButtons();
  if (NET.inLobby) updateLobbyHud();
  if (NET.mode === 'host') publishLobbyStateSoon();
}
function pickTeam(name) {
  if (lobbyLocked()) { setLobbyStatus('The match is starting - teams are locked.'); return; }
  if (NET.mode === 'idle') {
    /* Solo players (and hosts before creating a room) pick a team locally. */
    NET.localTeamName = name;
    PLAYER_TEAM = TEAMS.find(t => t.name === name) || PLAYER_TEAM;
    rebuildTeamButtons();
    setLobbyStatus('Solo team: ' + name + '. Press PLAY SOLO or create a room.');
    return;
  }
  const owner = NET.teamsTaken[name];
  if (owner && owner !== NET.myId) { setLobbyStatus('Team ' + name + ' is already taken.'); return; }
  if (NET.mode === 'host') {
    for (const k in NET.teamsTaken) if (NET.teamsTaken[k] === NET.myId) NET.teamsTaken[k] = null;
    NET.teamsTaken[name] = NET.myId;
    NET.localTeamName = name;
    PLAYER_TEAM = TEAMS.find(t => t.name === name);
    const p = NET.players.get(NET.myId);
    if (p) p.team = name;
    netSend({ t: 'team-set', id: NET.myId, team: name, teams: NET.teamsTaken });
    publishLobbyState();
    rebuildTeamButtons(); checkStartReady(); rebuildLocalPlayerModel();
  } else { netSend({ t: 'team-pick', id: NET.myId, team: name }); }
}
function isStartReady() {
  if (NET.mode !== 'host') return false;
  if (_countdownRunning || NET.started) return false;
  const assigned = Object.values(NET.teamsTaken).filter(Boolean).length;
  const total = Math.max(1, NET.players.size);
  return assigned === total;
}
function checkStartReady() {
  const ready = isStartReady();
  if (NET.mode === 'host') btnStartGame.disabled = !ready;
  const mc = document.getElementById('mcStart');
  if (mc) mc.disabled = !ready || NET.mode !== 'host';
  if (matchConfigOpen) renderMatchConfig();
}
function disposeAllRemotes() { for (const rp of remotePlayers) { try { rp.dispose(); } catch (e) { } } remotePlayers.length = 0; }
function rebuildRemotePlayersFromRoster() { disposeAllRemotes(); for (const [pid, p] of NET.players) { if (pid === NET.myId) continue; addOrUpdateRemotePlayer(pid, p.name, p.skin, p.team, p.slim); } }

function resetNetSession() {
  NET.started = false;
  NET.inLobby = false;
  NET.awaitingNextMatch = false;
  NET.lastLobbyState = null;
  NET.localTeamName = null;
  NET.hostId = null;
  NET.hostPresentAt = 0;
  NET.matchSerial = 0;
  NET._otherHostId = null; NET._otherHostAt = 0; NET._hostChecking = false;
  NET._hostElectionRounds = 0; NET._relayLost = false;
  if (typeof cancelHostElection === 'function') cancelHostElection();
  NET.connected = false;
  NET.solo = false;
  NET.botCount = 0;
  NET.botDifficulty = 1;
  NET.teamsTaken = { Red: null, Blue: null, Green: null, Yellow: null };
  NET.players.clear();
  NET.skins.clear();
  NET._announced.clear();
  blockHistory.clear();
  pendingBlockChanges.clear();
  if (blockFlushTimer) { clearTimeout(blockFlushTimer); blockFlushTimer = 0; }
  _worldDiffSentAt.clear();
  seenMsg.clear(); seenOrder.length = 0;
  for (const t of dropTimers.values()) clearTimeout(t);
  dropTimers.clear();
  resetPingState();
  closeAllPeerLinks();
  _outQ.length = 0;
  if (_outFlushTimer) { clearTimeout(_outFlushTimer); _outFlushTimer = 0; }
  _lastLobbyStatus = '';
  if (typeof disposeAllRemotes === 'function') disposeAllRemotes();
  if (typeof clearBots === 'function') clearBots();
  PLAYER_TEAM = TEAMS[0];
  matchEvolved = false;
  matchReturnDeadline = 0;
  try { endSpectatorKit(false); } catch (e) { }
  for (const t of TEAMS) {
    teamBedBroken[t.name] = false;
    teamUpgrades[t.name] = { sharpness: 0, protection: 0, haste: 0 };
    teamStats[t.name] = { kills: 0, deaths: 0, beds: 0, finals: 0 };
  }
  updateScoreboard();
  document.getElementById('matchOverlay').classList.remove('show');
  player.eliminated = false;
  player.spectator = false;
  player.spectatorIndefinite = false; player.spectatorMode = 'free'; player.spectatorTargetId = null;
  player.respawning = false;
  player.respawnCooldown = 0;
  player.health = player.maxHealth;
  player.knockbackTime = 0;
  player.noFallDamageUntil = 0;
  document.getElementById('deadOverlay').classList.remove('show');
  document.getElementById('respawnOverlay').classList.remove('show');
  chatPanel.innerHTML = '';
  if (typeof remoteMines !== 'undefined') remoteMines.clear();
  rebuildTeamButtons();
  rebuildMapButtons();
}

function startSoloGame() {
  /* Offline host: no relay, no room, but the exact same lounge + world
     simulation. Team, mode and map are picked from the Match Master NPC. */
  NET.botCount = clamp(parseInt(soloBotCountEl && soloBotCountEl.value, 10) || 0, 0, 3);
  NET.botDifficulty = clamp(parseInt(soloBotDiffEl && soloBotDiffEl.value, 10) || 0, 0, 3);
  NET.mode = 'host';
  NET.solo = true;
  NET.myName = ((soloNameInput && soloNameInput.value.trim()) || 'You').slice(0, 16);
  NET.myId = newPeerId('solo');
  NET.hostId = NET.myId;
  NET.roomCode = 'SOLO';
  NET.mapName = currentMapKey;
  NET.transport = 'offline';
  relay = { key: 'offline', name: 'Solo', url: '' };
  NET.connected = true;
  NET.players.set(NET.myId, { name: NET.myName, skin: NET.mySkin, slim: !!NET.mySlim, team: null, isHost: true });
  NET.teamsTaken = { Red: null, Blue: null, Green: null, Yellow: null };
  NET.localTeamName = null;
  PLAYER_TEAM = TEAMS[0];
  roomCodeEl.textContent = 'SOLO';
  setLobbyStatus('Solo lounge · ' + NET.botCount + ' bot' + (NET.botCount === 1 ? '' : 's') + ' · ' + BOT_DIFFICULTY[NET.botDifficulty].label + ' intelligence. Right-click the Match Master to start.');
  rebuildTeamButtons(); rebuildMapButtons(); updateNetBadge();
  enterPhysicalLobby();
  /* Solo players came here to play, so desktop opens the setup panel right
     away - picking a team and pressing START is one step, not a hunt for the
     NPC. Touch players keep the panel closed: it covers the whole screen and
     blocks the virtual stick/look zones, and they can open it by tapping the
     Match Master (or its tag) while exploring the lounge. */
  if (!isTouchMode()) openMatchConfig();
}

function startGameAsHost() {
  if (NET.mode !== 'host' || NET.started || _countdownRunning) return;
  /* Host-chosen bot settings. Solo already stored its own values. */
  if (!NET.solo) {
    NET.botCount = clamp(parseInt(botCountEl && botCountEl.value, 10) || 0, 0, 3);
    NET.botDifficulty = clamp(parseInt(botDiffEl && botDiffEl.value, 10) || 0, 0, 3);
  }
  const cdEnd = Date.now() + MATCH_COUNTDOWN_MS;
  leaveLobbyPresentation();
  if (player.spectator) { try { exitSpectator(); } catch (e) { } }
  endSpectatorKit(false);
  hideMatchOverlay();
  document.getElementById('deadOverlay').classList.remove('show');
  document.getElementById('respawnOverlay').classList.remove('show');
  matchEvolved = false; matchReturnDeadline = 0; NET.awaitingNextMatch = false;
  clearWorld();
  buildInitialWorld();
  clearBots();
  disposeAllRemotes();
  resetLocalPlayerForMatch();
  resetRoundState();
  NET.started = true;
  matchStarting = true;
  if (gameMode === 'pvp') currentMapKey = 'arena';
  NET.mapName = currentMapKey;
  updateModeUi();
  rebuildRemotePlayersFromRoster();
  spawnBotsForMatch();
  buildStartCage();
  teleportLocalToCage();
  teleportBotsToCage();
  player.eliminated = false; player.spectator = false; player.respawning = false; player.respawnCooldown = 0;
  player.health = player.maxHealth;
  if (gameMode === 'pvp') givePvpLoadout(); else ensureRespawnKit();
  NET.matchSerial = (NET.matchSerial || 0) + 1;
  netSend({ t: 'start', seed: WORLD_SEED, map: currentMapKey, mode: gameMode, cdEnd, ms: NET.matchSerial });
  beginMatchCountdown(cdEnd, () => releaseMatchCountdown());
  publishLobbyState();
  appendChat('[System]', 'Game starting on ' + matchLabel() + '!', '#ffd966');
  requestGamePointerLock();
  updateInstructionVisibility();
  updateStatusBar(); rebuildShopForTeam();
}
function hostBeginMatch() {
  if (NET.mode !== 'host') { setLobbyStatus('Create a room first, then start the match.'); return; }
  if (NET.started || _countdownRunning) return;
  if (!isStartReady()) { setLobbyStatus('Every player needs a team before the match can start.'); return; }
  requestAppFullscreen();
  try { startGameAsHost(); }
  catch (e) {
    console.error(e);
    setLobbyStatus('Could not start the match: ' + (e && e.message ? e.message : e));
    btnStartGame.disabled = false;
  }
}
btnStartGame.addEventListener('click', () => { hostBeginMatch(); });
if (btnSoloGame) btnSoloGame.addEventListener('click', () => {
  if (NET.creating || NET.started || _countdownRunning) return;
  requestAppFullscreen();
  btnSoloGame.disabled = true;
  teardownRelay(true);
  resetNetSession();
  try { startSoloGame(); } catch (e) { console.error(e); setLobbyStatus('Could not start solo: ' + (e && e.message ? e.message : e)); }
  btnSoloGame.disabled = false;
});

