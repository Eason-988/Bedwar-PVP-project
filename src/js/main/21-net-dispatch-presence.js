/* ---- Transport dispatch ---- */
function dispatchTopic(topic, payload) {
  /* Batched publishes arrive as JSON arrays; replay them in order so message
     ordering (e.g. place-then-break in the same frame) is preserved. */
  if (Array.isArray(payload)) { for (const p of payload) dispatchTopic(topic, p); return; }
  const base = roomBase();
  if (!topic || topic.slice(0, base.length + 1) !== base + '/') return;
  const rest = topic.slice(base.length + 1);
  if (rest === 'all') { handleNetData(payload, payload && payload.from); return; }
  if (rest === 'lobby') { handleLobbyState(payload); return; }
  if (rest.slice(0, 2) === 'p/') { handlePresence(rest.slice(2), payload); return; }
  if (rest.slice(0, 3) === 'sk/') { handleSkinTopic(rest.slice(3), payload); return; }
  if (rest.slice(0, 2) === 'u/') { if (rest.slice(2) === NET.myId) handleNetData(payload, payload && payload.from); return; }
}

/* ---- Presence (roster) ---- */
let _hostElectionTimer = 0;
function cancelHostElection() {
  if (_hostElectionTimer) { clearTimeout(_hostElectionTimer); _hostElectionTimer = 0; }
  NET._hostElectionRounds = 0;
}
function scheduleHostElection(delay) {
  if (NET.mode !== 'client') return;
  if (_hostElectionTimer) { clearTimeout(_hostElectionTimer); _hostElectionTimer = 0; }
  _hostElectionTimer = setTimeout(runHostElection, delay === undefined ? 600 : delay);
}
function runHostElection() {
  _hostElectionTimer = 0;
  if (NET.mode !== 'client' || !NET.myId) return;
  if (hostIsPresent()) return;
  const ids = [];
  for (const id of NET.players.keys()) if (id && id !== NET.hostId) ids.push(id);
  if (ids.indexOf(NET.myId) < 0) ids.push(NET.myId);
  ids.sort();
  if (!ids.length) return;
  /* The lowest-id remaining guest takes over first. If it never announces
     itself (it may have missed the host dropping), a later round promotes
     this client too; the rival-host comparison then settles on the lower id. */
  if (ids[0] === NET.myId || NET._hostElectionRounds >= 1) { promoteToHost(); return; }
  NET._hostElectionRounds++;
  scheduleHostElection(1800 + Math.random() * 500);
}
function promoteToHost() {
  if (NET.mode !== 'client' || !NET.myId) return;
  cancelHostElection();
  NET.mode = 'host';
  NET.hostId = NET.myId;
  NET.hostPresentAt = performance.now();
  NET._otherHostId = null; NET._otherHostAt = 0; NET._hostChecking = false;
  if (!NET.players.has(NET.myId)) {
    NET.players.set(NET.myId, { name: NET.myName, skin: NET.mySkin, slim: !!NET.mySlim, team: NET.localTeamName, isHost: true });
  }
  for (const [pid, p] of NET.players) p.isHost = pid === NET.myId;
  if (!NET.localTeamName) {
    for (const k in NET.teamsTaken) if (NET.teamsTaken[k] === NET.myId) {
      NET.localTeamName = k;
      PLAYER_TEAM = TEAMS.find(t => t.name === k) || PLAYER_TEAM;
      break;
    }
  }
  const me = NET.players.get(NET.myId);
  if (me) {
    me.isHost = true;
    if (!me.team && NET.localTeamName) me.team = NET.localTeamName;
  }
  if (NET.localTeamName && !NET.teamsTaken[NET.localTeamName]) NET.teamsTaken[NET.localTeamName] = NET.myId;
  publishPresence(); publishMySkin(); publishLobbyState();
  /* Republish after a beat too, in case the first snapshot raced a client
     that was still dropping the old host. */
  setTimeout(() => { if (NET.mode === 'host' && NET.myId) publishLobbyState(); }, 450);
  appendChat('[System]', 'You are now the host.', '#7fe0a0');
  setLobbyStatus('You are now the host of room ' + (NET.roomCode || '') + '.');
  rebuildTeamButtons(); rebuildMapButtons(); checkStartReady(); updateNetBadge();
  if (typeof rebuildLobbyPlayers === 'function') rebuildLobbyPlayers();
  if (NET.inLobby) updateLobbyHud();
  if (typeof applyBotSelectsToNet === 'function') applyBotSelectsToNet();
}
function yieldHostTo(otherId, otherAt, reason) {
  if (NET.mode !== 'host' || !NET.myId || !otherId || otherId === NET.myId) return;
  NET.mode = 'client';
  NET.hostId = otherId;
  NET.hostPresentAt = otherAt || performance.now();
  NET._otherHostId = null; NET._otherHostAt = 0; NET._hostChecking = false;
  cancelHostElection();
  if (!NET.players.has(NET.myId)) {
    NET.players.set(NET.myId, { name: NET.myName, skin: NET.mySkin, slim: !!NET.mySlim, team: NET.localTeamName, isHost: false });
  }
  for (const [pid, p] of NET.players) p.isHost = pid === otherId;
  const me = NET.players.get(NET.myId);
  if (me) me.isHost = false;
  /* Never clear the retained lobby here: the other host owns it now. */
  publishPresence(); publishMySkin();
  const otherName = (NET.players.get(otherId) || {}).name || 'Another player';
  appendChat('[System]', reason || (otherName + ' is hosting the room.'), '#ffd966');
  setLobbyStatus('Reconnected. ' + otherName + ' is hosting the room.');
  rebuildTeamButtons(); rebuildMapButtons(); checkStartReady(); updateNetBadge();
  if (typeof rebuildLobbyPlayers === 'function') rebuildLobbyPlayers();
  if (NET.inLobby) updateLobbyHud();
  ensurePeerLink(otherId);
  setTimeout(() => { if (NET.myId && NET.mode === 'client') netSend({ t: 'who' }); }, 180);
}
/* After a relay reconnect a host briefly listens for another host before
   re-asserting ownership. If a guest took over while this client was offline,
   the returning host yields to it instead of producing two competing hosts. */
function beginHostCheck() {
  if (NET.mode !== 'host') return;
  NET._hostChecking = true;
  NET._otherHostId = null; NET._otherHostAt = 0;
  const started = performance.now();
  const finish = () => {
    if (!NET._hostChecking || NET.mode !== 'host') return;
    const rival = NET._otherHostId && NET._otherHostId !== NET.myId ? NET.players.get(NET._otherHostId) : null;
    if (rival && rival.isHost) {
      const rid = NET._otherHostId;
      NET._hostChecking = false;
      yieldHostTo(rid, NET._otherHostAt || performance.now(), (rival.name || 'Another player') + ' is hosting the room.');
      return;
    }
    if (performance.now() - started < 1800) { setTimeout(finish, 150); return; }
    NET._hostChecking = false;
    NET.hostPresentAt = performance.now();
    publishPresence();
    publishLobbyState();
  };
  setTimeout(finish, 200);
}
function publishPresence() {
  if (!NET.myId || NET._hostChecking) return;
  rawPublish(NT('p/' + NET.myId), { name: NET.myName, slim: !!NET.mySlim, host: NET.mode === 'host', ts: Date.now() }, { qos: 1, retain: true });
}
function publishMySkin() {
  if (!NET.myId) return;
  rawPublish(NT('sk/' + NET.myId), NET.mySkin ? { skin: NET.mySkin, slim: !!NET.mySlim } : undefined, { qos: 1, retain: true });
}
function handlePresence(id, p) {
  if (!id || id === NET.myId) return;
  if (!p) { schedulePeerDrop(id); return; }
  cancelPeerDrop(id);
  let entry = NET.players.get(id);
  const isNew = !entry;
  if (!entry) {
    const sk = NET.skins.get(id) || null;
    let team = null;
    for (const k in NET.teamsTaken) if (NET.teamsTaken[k] === id) team = k;
    entry = { name: p.name || 'Player', skin: sk ? sk.skin : null, slim: !!p.slim, team, isHost: !!p.host };
    NET.players.set(id, entry);
  }
  entry.name = String(p.name || entry.name || 'Player').slice(0, 16);
  entry.slim = !!p.slim;
  entry.isHost = !!p.host;
  if (p.host) {
    if (NET.mode === 'host' && id !== NET.myId) {
      /* Two hosts can only coexist if a reconnect/transfer raced. Record the
         rival: a reconnecting host yields after its grace check, and two
         simultaneous promotions settle on the lower peer id. */
      NET._otherHostId = id; NET._otherHostAt = performance.now();
      if (!NET._hostChecking) {
        if (String(NET.myId) > String(id)) {
          setTimeout(() => {
            if (NET.mode === 'host' && NET.myId && String(NET.myId) > String(id) && NET._otherHostId === id) {
              yieldHostTo(id, NET._otherHostAt || performance.now());
            }
          }, 0);
        } else {
          publishLobbyStateSoon();
        }
      }
    } else {
      const prevHost = NET.hostId;
      NET.hostId = id;
      NET.hostPresentAt = performance.now();
      if (prevHost && prevHost !== id) {
        const old = NET.players.get(prevHost);
        if (old) old.isHost = false;
        if (NET.mode === 'client') setTimeout(() => { if (NET.myId && NET.mode === 'client') netSend({ t: 'who' }); }, 80);
      }
      if (NET.mode === 'client') cancelHostElection();
    }
  } else if (NET._otherHostId === id) {
    NET._otherHostId = null; NET._otherHostAt = 0;
  }
  if (isNew) {
    if (NET.mode === 'host') publishLobbyStateSoon();
    if (NET.started || NET.inLobby) addOrUpdateRemotePlayer(id, entry.name, entry.skin, entry.team, entry.slim);
    if (NET.mode === 'host' && NET.started) setTimeout(() => sendWorldDiffTo(id), 400);
    ensurePeerLink(id);
    if (NET.hostId && id !== NET.hostId && !NET._announced.has(id)) {
      NET._announced.add(id);
      appendChat('[System]', entry.name + ' joined.', '#7fe0a0');
    }
    rebuildTeamButtons(); checkStartReady();
    if (NET.mode === 'client' && !NET.started) setLobbyStatus('Connected to ' + relayName() + '. Pick a team.');
  } else {
    const rp = remotePlayers.find(r => r.id === id);
    /* The roster entry survived but the entity did not (dropped presence,
       reconnect churn). Rebuild it instead of waiting for a later state packet
       that the roster-only path would have ignored anyway. */
    if (!rp && (NET.started || NET.inLobby)) addOrUpdateRemotePlayer(id, entry.name, entry.skin, entry.team, entry.slim);
    else if (rp && rp.name !== entry.name) {
      rp.name = entry.name;
      if (rp.nameTag) rp.nameTag.querySelector('.tag-name').textContent = entry.name;
    }
    if (rp && !!rp._skinSlim !== entry.slim && entry.skin) rp.setSkin(entry.skin, entry.slim);
  }
}
function schedulePeerDrop(id) {
  if (!NET.players.has(id) || dropTimers.has(id)) return;
  const t = setTimeout(() => {
    dropTimers.delete(id);
    /* Presence lives on the relay while gameplay can still flow over a direct
       P2P link (relay blip, reconnect, or an LWT that raced the new
       connection). Keep the player while that link is demonstrably alive and
       re-check later; pingTick tears silent links down after 6 s. A half-open
       link from a sleeping machine must not keep a ghost forever, so recent
       state traffic is required too. */
    const rp = remotePlayers.find(r => r.id === id);
    if (peerLinkOpen(PEER.get(id)) && rp && remoteStallMs(rp) < 5000 && NET.players.has(id)) { schedulePeerDrop(id); return; }
    dropPeer(id);
  }, 2500);
  dropTimers.set(id, t);
}
function cancelPeerDrop(id) {
  const t = dropTimers.get(id);
  if (t) { clearTimeout(t); dropTimers.delete(id); }
}
function dropPeer(id) {
  const p = NET.players.get(id);
  if (!p) return;
  NET.players.delete(id);
  NET.skins.delete(id);
  NET._announced.delete(id);
  PING.peers.delete(id);
  closePeerLink(id, false);
  for (const k in NET.teamsTaken) if (NET.teamsTaken[k] === id) NET.teamsTaken[k] = null;
  removeRemotePlayer(id);
  rebuildTeamButtons(); checkStartReady();
  if (typeof rebuildLobbyPlayers === 'function') rebuildLobbyPlayers();
  appendChat('[System]', (p.name || 'A player') + ' left.', '#ff8888');
  if (NET._otherHostId === id) { NET._otherHostId = null; NET._otherHostAt = 0; }
  if (NET.mode === 'host') publishLobbyStateSoon();
  if (NET.mode === 'client' && id === NET.hostId) {
    NET.hostId = null;
    NET.hostPresentAt = 0;
    NET._hostElectionRounds = 0;
    setLobbyStatus('Host left the room. Choosing a new host...');
    appendChat('[System]', 'Host disconnected. Choosing a new host...', '#ff8888');
    scheduleHostElection(600);
  }
}

/* ---- Skins ---- */
function handleSkinTopic(id, p) {
  if (!id || id === NET.myId) return;
  const skin = p && p.skin ? p.skin : null;
  const slim = p && typeof p.slim === 'boolean' ? p.slim : false;
  NET.skins.set(id, { skin, slim });
  const entry = NET.players.get(id);
  if (entry) { entry.skin = skin; entry.slim = slim; }
  const rp = remotePlayers.find(r => r.id === id);
  if (rp) rp.setSkin(skin, slim);
}

