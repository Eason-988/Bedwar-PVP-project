/* ---- Match Master panel --------------------------------------------------- */
function syncBotSelectsFromNet() {
  const c = NET.solo ? soloBotCountEl : botCountEl;
  const d = NET.solo ? soloBotDiffEl : botDiffEl;
  NET.botCount = clamp(parseInt(c && c.value, 10) || 0, 0, 3);
  NET.botDifficulty = clamp(parseInt(d && d.value, 10) || 0, 0, 3);
}
function applyBotSelectsToNet() {
  if (botCountEl) botCountEl.value = String(NET.botCount);
  if (soloBotCountEl) soloBotCountEl.value = String(NET.botCount);
  if (botDiffEl) botDiffEl.value = String(NET.botDifficulty);
  if (soloBotDiffEl) soloBotDiffEl.value = String(NET.botDifficulty);
}
function renderMatchConfig() {
  if (!matchConfigOpen) return;
  const host = NET.mode === 'host';
  const locked = lobbyLocked();
  const modeGrid = document.getElementById('mcModeGrid');
  if (modeGrid) {
    modeGrid.innerHTML = '';
    for (const m of GAME_MODES) {
      const el = document.createElement('div');
      el.className = 'map-slot' + (gameMode === m.key ? ' selected' : '');
      if (!host || locked) el.classList.add('locked');
      el.textContent = m.name; el.title = m.desc;
      el.addEventListener('click', () => { if (!host || locked) return; setGameMode(m.key); renderMatchConfig(); });
      modeGrid.appendChild(el);
    }
  }
  const mapSection = document.getElementById('mcMapSection');
  if (mapSection) mapSection.style.display = gameMode === 'pvp' ? 'none' : '';
  const mapGrid = document.getElementById('mcMapGrid');
  if (mapGrid) {
    mapGrid.innerHTML = '';
    for (const m of MAP_OPTIONS) {
      const el = document.createElement('div');
      el.className = 'map-slot' + (currentMapKey === m.key ? ' selected' : '');
      if (!host || locked) el.classList.add('locked');
      el.textContent = m.name; el.title = m.desc;
      el.addEventListener('click', () => {
        if (!host || locked) return;
        currentMapKey = m.key; NET.mapName = m.key;
        rebuildMapButtons(); publishLobbyStateSoon(); renderMatchConfig(); updateLobbyHud();
      });
      mapGrid.appendChild(el);
    }
  }
  const teamGrid = document.getElementById('mcTeamGrid');
  if (teamGrid) {
    teamGrid.innerHTML = '';
    for (const team of TEAMS) {
      const el = document.createElement('div');
      el.className = 'team-slot';
      el.style.background = '#' + team.hex.toString(16).padStart(6, '0');
      const owner = NET.teamsTaken[team.name];
      const mine = NET.localTeamName === team.name;
      if (owner && owner !== NET.myId) el.classList.add('taken');
      if (locked) el.classList.add('locked');
      if (mine) el.classList.add('mine');
      const sub = document.createElement('span'); sub.className = 'sub';
      if (owner) { const p = NET.players.get(owner); sub.textContent = owner === NET.myId ? 'YOU' : (p ? p.name : 'taken'); }
      el.textContent = team.name; el.appendChild(sub);
      el.addEventListener('click', () => { pickTeam(team.name); });
      teamGrid.appendChild(el);
    }
  }
  const botSection = document.getElementById('mcBotSection');
  if (botSection) botSection.style.display = host ? '' : 'none';
  const bc = document.getElementById('mcBotCount'), bd = document.getElementById('mcBotDiff');
  if (bc) bc.value = String(NET.botCount);
  if (bd) bd.value = String(NET.botDifficulty);
  const startBtn = document.getElementById('mcStart');
  if (startBtn) { startBtn.style.display = host ? '' : 'none'; startBtn.disabled = !host || locked || !isStartReady(); }
  const note = document.getElementById('mcHostNote');
  if (note) {
    if (!host) note.textContent = 'Only the host can change the mode, map, bots or start the match. You can still pick your team.';
    else if (locked) note.textContent = 'The match is starting - setup is locked.';
    else if (!isStartReady()) note.textContent = 'Every player needs a team before the match can start.';
    else note.textContent = '';
  }
}
function openMatchConfig() {
  if (!NET.inLobby || NET.started) return;
  syncBotSelectsFromNet();
  matchConfigOpen = true;
  renderMatchConfig();
  const el = document.getElementById('matchConfig'); if (el) el.classList.add('open');
  document.exitPointerLock();
}
function closeMatchConfig(silent) {
  matchConfigOpen = false;
  const el = document.getElementById('matchConfig'); if (el) el.classList.remove('open');
  if (!silent && NET.inLobby && !NET.started) requestGamePointerLock();
}
function tryLobbyInteract() {
  if (!NET.inLobby) return false;
  const { entity } = getCrosshairTarget();
  /* Touch players get the forgiving near-aim cone; mouse players keep the
     exact raycast behaviour they had before. */
  const ent = entity && entity.entity;
  const npc = (ent && ent.isLobbyNpc) ? ent : (!ent && isTouchMode() ? lobbyNpcAim() : null);
  if (npc) { openMatchConfig(); return true; }
  return false;
}
document.getElementById('matchConfigClose').addEventListener('click', () => closeMatchConfig());
document.getElementById('mcClose').addEventListener('click', () => closeMatchConfig());
document.getElementById('mcStart').addEventListener('click', () => { if (isStartReady()) { closeMatchConfig(true); hostBeginMatch(); } });
document.getElementById('lobbyLeaveBtn').addEventListener('click', () => leaveLobby());
document.getElementById('mcBotCount').addEventListener('change', e => {
  if (NET.mode !== 'host') return;
  NET.botCount = clamp(parseInt(e.target.value, 10) || 0, 0, 3);
  applyBotSelectsToNet(); publishLobbyStateSoon(); renderMatchConfig(); updateLobbyHud();
});
document.getElementById('mcBotDiff').addEventListener('change', e => {
  if (NET.mode !== 'host') return;
  NET.botDifficulty = clamp(parseInt(e.target.value, 10) || 0, 0, 3);
  applyBotSelectsToNet(); publishLobbyStateSoon(); renderMatchConfig();
});
function relayName() { return relay ? relay.name : 'relay'; }
function generateRoomCode() { const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)]; return s; }
function newPeerId(kind) { return (kind || 'p') + Math.random().toString(36).slice(2, 9) + Math.random().toString(36).slice(2, 5); }
/* Keep one identity per room for the lifetime of the tab. A refresh or a
   dropped relay connection then re-uses the same peer id, so the host
   recognises the player instead of showing a duplicate ghost entry. */
function peerIdForRoom(code) {
  const key = 'vbwPeer:' + String(code || '');
  try {
    const saved = sessionStorage.getItem(key);
    if (saved && /^[a-z0-9]{3,40}$/i.test(saved)) return saved;
  } catch (e) { }
  const id = newPeerId('p');
  try { sessionStorage.setItem(key, id); } catch (e) { }
  return id;
}
function normalizeWsUrl(u) {
  u = (u || '').trim();
  if (!u) return '';
  if (/^wss?:\/\//i.test(u)) return u;
  if (/^https:\/\//i.test(u)) return 'wss://' + u.slice(8);
  if (/^http:\/\//i.test(u)) return 'ws://' + u.slice(7);
  return 'wss://' + u;
}
function relayPreference() { try { return localStorage.getItem(RELAY_PREF_KEY) || ''; } catch (e) { return ''; } }
function rememberRelay(key) { try { localStorage.setItem(RELAY_PREF_KEY, key); } catch (e) { } }
function relayCandidates() {
  const custom = normalizeWsUrl(relayCustomEl ? relayCustomEl.value : '');
  const sel = relaySelectEl ? relaySelectEl.value : 'auto';
  if (custom) return [{ key: 'custom', name: 'Custom', url: custom }];
  if (sel && sel !== 'auto' && sel !== 'custom') {
    const only = RELAYS.find(r => r.key === sel);
    if (only) return [only];
  }
  const pref = relayPreference();
  const stats = relayStats();
  const score = r => { const s = stats[r.key]; return (s && s.rtt > 0) ? s.rtt : 1e9; };
  /* Fastest relay we have measured goes first; the manual pick breaks ties, so
     a player who knows their best broker still starts with it. */
  return RELAYS.slice().sort((a, b) => (score(a) - score(b)) || (a.key === pref ? -1 : b.key === pref ? 1 : 0));
}

