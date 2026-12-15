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
function publishPresence() {
  if (!NET.myId) return;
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
  if (p.host) NET.hostId = id;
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
  appendChat('[System]', (p.name || 'A player') + ' left.', '#ff8888');
  if (NET.mode === 'host') publishLobbyStateSoon();
  if (NET.mode === 'client' && id === NET.hostId) {
    NET.hostId = null;
    setLobbyStatus('Host left the room.');
    appendChat('[System]', 'Host disconnected.', '#ff8888');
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

