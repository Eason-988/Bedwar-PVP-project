/* ---- Lobby snapshot (host authority) ---- */
function publishLobbyStateSoon() {
  if (_lobbyPublishQueued) return;
  _lobbyPublishQueued = true;
  setTimeout(() => { _lobbyPublishQueued = false; publishLobbyState(); }, 120);
}
function publishLobbyState() {
  if (NET.mode !== 'host' || !NET.myId || NET._hostChecking) return;
  const players = [];
  for (const [pid, p] of NET.players) players.push({ id: pid, name: p.name, slim: !!p.slim, isHost: !!p.isHost });
  const payload = {
    t: 'lobby', hostId: NET.myId, hostName: NET.myName, players,
    teams: NET.teamsTaken, started: NET.started, ms: NET.matchSerial || 0,
    beds: Object.assign({}, teamBedBroken),
    upgrades: JSON.parse(JSON.stringify(teamUpgrades)),
    stats: JSON.parse(JSON.stringify(teamStats)),
    mode: gameMode,
    seed: WORLD_SEED, map: currentMapKey, ts: Date.now(),
    cdEnd: matchStartDeadline || 0
  };
  rawPublish(NT('lobby'), payload, { qos: 1, retain: true });
}
function handleLobbyState(d) {
  if (!d || d.t !== 'lobby' || NET.mode !== 'client') return;
  if (!d.hostId) return;
  if (NET.hostId && NET.hostId !== d.hostId) return;
  NET.hostId = d.hostId;
  NET.lastLobbyState = d;
  notifyLobbyStateWaiters(d);
  if (d.teams) NET.teamsTaken = d.teams;
  if (d.beds) {
    /* Also apply before startClientGame: the snapshot has to survive the
       clearWorld() rebuild for players who join a match in progress. */
    let changed = false;
    for (const k in d.beds) if (!!teamBedBroken[k] !== !!d.beds[k]) { teamBedBroken[k] = !!d.beds[k]; changed = true; }
    if (changed) updateStatusBar();
  }
  if (d.upgrades) {
    for (const team in d.upgrades) {
      const up = d.upgrades[team];
      if (!up) continue;
      for (const key in up) applyTeamUpgrade(team, key, up[key]);
    }
  }
  let rosterChanged = false;
  for (const p of (d.players || [])) {
    if (!p || !p.id || p.id === NET.myId) continue;
    let e = NET.players.get(p.id);
    if (!e) {
      const sk = NET.skins.get(p.id) || null;
      e = { name: p.name || 'Player', skin: sk ? sk.skin : null, slim: !!p.slim, team: null, isHost: !!p.isHost };
      NET.players.set(p.id, e); rosterChanged = true;
    } else {
      e.name = String(p.name || e.name || 'Player').slice(0, 16);
      e.slim = !!p.slim;
      e.isHost = !!p.isHost;
    }
    ensurePeerLink(p.id);
  }
  for (const k in NET.teamsTaken) {
    const pid = NET.teamsTaken[k];
    const e = pid ? NET.players.get(pid) : null;
    if (e) e.team = k;
  }
  let myTeam = null;
  for (const k in NET.teamsTaken) if (NET.teamsTaken[k] === NET.myId) myTeam = k;
  if (myTeam && myTeam !== NET.localTeamName) {
    NET.localTeamName = myTeam;
    PLAYER_TEAM = TEAMS.find(t => t.name === myTeam) || PLAYER_TEAM;
    if (NET.started) { rebuildShopForTeam(); rebuildLocalPlayerModel(); }
  }
  for (const k in NET.teamsTaken) {
    const rp = remotePlayers.find(r => r.id === NET.teamsTaken[k]);
    if (rp && rp.teamName !== k) rp.setTeam(k);
  }
  rebuildTeamButtons(); rebuildMapButtons();
  if (d.mode) {
    const nextMode = d.mode === 'pvp' ? 'pvp' : 'bedwars';
    if (nextMode !== gameMode) { gameMode = nextMode; updateModeUi(); }
  }
  if (d.stats) {
    for (const k in d.stats) {
      const s = d.stats[k];
      if (!s || !teamStats[k]) continue;
      teamStats[k].kills = s.kills | 0;
      teamStats[k].deaths = s.deaths | 0;
      teamStats[k].beds = s.beds | 0;
      teamStats[k].finals = s.finals | 0;
    }
    updateScoreboard(); updateStatusBar();
  }
  if (!NET.started) {
    if (d.map) { currentMapKey = d.map; NET.mapName = d.map; }
    if (d.started) setLobbyStatus('Connected to ' + (d.hostName || 'the host') + ' · match in progress.');
    else setLobbyStatus('Connected to ' + (d.hostName || 'the host') + ' · ' + relayName() + '. Pick a team.');
  }
  if (d.started && !NET.started) {
    /* Only players already inside this room's lounge may enter an ongoing
       match. A fresh join while started:true is refused (the world on the
       joining side was never built and would crash). `ms` distinguishes a
       fresh start from a stale retained started:true snapshot from the
       previous match after everyone returned to the lobby. */
    const ms = d.ms || 0;
    const staleReturn = NET.awaitingNextMatch && (!ms || ms <= (NET.matchSerial || 0));
    if (!NET.inLobby) {
      NET.joinRejected = true;
      setLobbyStatus('That match has already started. You can join again when the host returns to the lobby.');
    } else if (!staleReturn) {
      if (ms) NET.matchSerial = ms;
      NET.awaitingNextMatch = false;
      startClientGame(d.seed, d.map, d.mode, d.cdEnd);
    }
  } else if (!d.started) {
    NET.awaitingNextMatch = false;
    NET.joinRejected = false;
    if (d.ms && d.ms > (NET.matchSerial || 0)) NET.matchSerial = d.ms;
    /* Fallback when the explicit lobby-return message was missed. */
    if (NET.started) returnToLobby({ remote: true });
    else {
      if (rosterChanged) setLobbyStatus('Connected to ' + (d.hostName || 'the host') + ' · ' + relayName() + '. Pick a team.');
      if (!NET.inLobby && NET.mode === 'client') enterPhysicalLobby();
    }
  }
}
