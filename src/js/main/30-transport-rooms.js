/* ---- Transport lifecycle ---- */
function attachRelayHandlers(client) {
  const isCurrent = () => client === relayClient;
  client.on('message', (topic, buf) => {
    if (!isCurrent()) return;
    if (!buf || buf.length === 0) { dispatchTopic(topic, null); return; }
    let payload;
    try { payload = JSON.parse(buf.toString()); } catch (e) { return; }
    dispatchTopic(topic, payload);
  });
  client.on('connect', () => {
    if (!isCurrent()) return;
    NET.connected = true;
    onRelayReady();
    updateNetBadge();
  });
  client.on('reconnect', () => { if (!isCurrent()) return; NET.connected = false; updateNetBadge('reconnecting'); });
  client.on('close', () => { if (!isCurrent()) return; NET.connected = false; updateNetBadge('reconnecting'); });
  client.on('offline', () => { if (!isCurrent()) return; NET.connected = false; updateNetBadge('reconnecting'); });
  client.on('error', e => { if (isCurrent() && e && e.message) console.warn('[relay]', e.message); });
}
function mqttConnectOnce(info, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (!mqttLib || !mqttLib.connect) { reject(new Error('MQTT library unavailable')); return; }
    const clientId = (NET_NS + '_' + (NET.myId || 'anon') + '_' + Math.random().toString(36).slice(2, 8)).slice(0, 64);
    let settled = false, client = null;
    const finish = err => {
      if (settled) return; settled = true;
      clearTimeout(timer);
      if (err) { try { if (client) client.end(true); } catch (e) { } reject(err); }
      else resolve(client);
    };
    const timer = setTimeout(() => finish(new Error('connection timed out')), timeoutMs || 6000);
    try {
      client = mqttLib.connect(info.url, {
        clientId, clean: true, protocolVersion: 4,
        keepalive: 20, reconnectPeriod: 0,
        connectTimeout: Math.max(2500, (timeoutMs || 6000) - 800),
        resubscribe: true, queueQoSZero: true,
        will: { topic: NT('p/' + NET.myId), payload: '', qos: 1, retain: true }
      });
    } catch (e) { finish(e); return; }
    client.on('connect', () => finish(null));
    client.on('error', e => { if (!settled) finish(e || new Error('relay error')); });
    client.on('close', () => { if (!settled) finish(new Error('relay closed the connection')); });
  });
}
function onRelayReady() {
  if (!NET.myId) return;
  NET.connected = true;
  if (!NET.players.has(NET.myId)) {
    NET.players.set(NET.myId, { name: NET.myName, skin: NET.mySkin, slim: !!NET.mySlim, team: NET.localTeamName, isHost: NET.mode === 'host' });
  }
  subscribeRoomTopics();
  publishPresence();
  publishMySkin();
  if (NET.mode === 'host') publishLobbyState();
  setTimeout(() => { if (NET.myId) netSend({ t: 'who' }); }, 250);
  /* Re-open direct links after a relay reconnect (they may have survived). */
  for (const pid of NET.players.keys()) if (pid !== NET.myId) ensurePeerLink(pid);
  /* Measure the new relay immediately instead of waiting for the next tick. */
  PING.lastPeerPing = 0; PING.lastSelfPing = 0;
  updateNetBadge();
  updatePingMeter();
  if (NET.mode === 'host' && !NET.started) {
    setLobbyStatus('Room ' + NET.roomCode + ' is live on ' + relayName() + '. Waiting for players.');
  } else if (NET.mode === 'client' && !NET.hostId) {
    setLobbyStatus('Connected to ' + relayName() + '. Looking for the host.');
  }
}
function waitForHost(ms) {
  if (NET.mode === 'host') return Promise.resolve(true);
  return new Promise(resolve => {
    const start = performance.now();
    const tick = () => {
      if (NET.hostId && NET.players.has(NET.hostId)) return resolve(true);
      if (performance.now() - start > ms) return resolve(false);
      setTimeout(tick, 90);
    };
    tick();
  });
}
/* The retained lobby snapshot is the source of truth for "has the match
   started?" during the join handshake. A client that arrives mid-match must be
   turned away instead of joining a half-built world. */
let _lobbyStateWaiters = [];
function notifyLobbyStateWaiters(d) {
  const list = _lobbyStateWaiters.slice();
  _lobbyStateWaiters.length = 0;
  for (const w of list) w(d);
}
function waitForLobbyState(ms) {
  if (NET.lastLobbyState) return Promise.resolve(NET.lastLobbyState);
  return new Promise(resolve => {
    const t = setTimeout(() => resolve(NET.lastLobbyState || null), ms);
    _lobbyStateWaiters.push(d => { clearTimeout(t); resolve(d); });
  });
}
async function connectRoom(code, asHost) {
  NET.roomCode = code;
  NET.connected = false;
  const lib = await loadMqttLib();
  if (!lib) {
    setLobbyStatus('Could not load the relay library (offline?). Using local mode.');
    connectLocal(code);
    return;
  }
  let candidates = relayCandidates();
  const failed = [];
  /* Host: pick the free relay with the lowest measured round-trip time instead
     of always taking the same default server. The choice is cached for 30 min,
     so only the first room of a session pays the ~2 s probe cost. */
  if (asHost) {
    const sel = relaySelectEl ? relaySelectEl.value : 'auto';
    const custom = relayCustomEl ? relayCustomEl.value.trim() : '';
    if (sel === 'auto' && !custom) {
      try { candidates = await rankRelaysByLatency(candidates); } catch (e) { }
    }
  }
  for (let i = 0; i < candidates.length; i++) {
    const info = candidates[i];
    setLobbyStatus((asHost ? 'Connecting to ' : 'Looking for room on ') + info.name + ' (' + (i + 1) + '/' + candidates.length + ')');
    let client = null;
    try { client = await mqttConnectOnce(info, 6000); }
    catch (e) { failed.push(info); continue; }
    relay = info; relayClient = client; NET.transport = 'mqtt';
    try { client.options.reconnectPeriod = 1600; } catch (e) { }
    attachRelayHandlers(client);
    onRelayReady();
    if (asHost) { rememberRelay(info.key); return; }
    const found = await waitForHost(2800);
    if (found) {
      const state = await waitForLobbyState(1800);
      if (NET.joinRejected || (state && state.started && !NET.inLobby)) {
        setLobbyStatus('That match has already started. You can join again when the host returns to the lobby.');
        teardownRelay(true);
        NET.joinRejected = false;
        NET.mode = 'idle'; NET.roomCode = null; NET.myId = null;
        return;
      }
      rememberRelay(info.key); return;
    }
    teardownRelay(true);
  }
  /* Public sandboxes occasionally refuse a single handshake. Give the relays
     that never accepted a connection one more try before giving up, so one
     flaky broker cannot make an existing room look missing. */
  if (!asHost) {
    for (const info of failed) {
      setLobbyStatus('Retrying ' + info.name + '.');
      let client = null;
      try { client = await mqttConnectOnce(info, 6000); }
      catch (e) { continue; }
      relay = info; relayClient = client; NET.transport = 'mqtt';
      try { client.options.reconnectPeriod = 1600; } catch (e) { }
      attachRelayHandlers(client);
      onRelayReady();
      if (await waitForHost(2800)) { rememberRelay(info.key); return; }
      teardownRelay(true);
    }
  }
  const missedRoom = NET.mode === 'client';
  connectLocal(code);
  if (missedRoom) {
    setLobbyStatus('Room ' + code + ' was not found on any relay. Check the code, or make sure the host is online.');
  }
}
function connectLocal(code) {
  NET.roomCode = code;
  if (LocalBus.open(code)) {
    NET.transport = 'local';
    relay = { key: 'local', name: 'Local mode', url: '' };
  } else {
    NET.transport = 'offline';
    relay = { key: 'offline', name: 'Offline', url: '' };
  }
  NET.connected = true;
  if (NET.mode === 'host') NET.hostId = NET.myId;
  subscribeRoomTopics();
  onRelayReady();
  if (NET.mode === 'host' && !NET.started) {
    setLobbyStatus('Relay unreachable - room is in local mode (same-browser tabs only).');
  } else if (NET.mode === 'client' && !NET.hostId) {
    setLobbyStatus('Relay unreachable - local mode has no other players.');
  }
  updateNetBadge();
}
function teardownRelay(publishLeave) {
  if (publishLeave && NET.myId) {
    /* Best-effort retained cleanup; the MQTT last-will also clears presence
       if the tab is closed before these packets reach the broker. */
    try { rawPublish(NT('p/' + NET.myId), undefined, { qos: 0, retain: true }); } catch (e) { }
    try { rawPublish(NT('sk/' + NET.myId), undefined, { qos: 0, retain: true }); } catch (e) { }
    if (NET.mode === 'host') { try { rawPublish(NT('lobby'), undefined, { qos: 0, retain: true }); } catch (e) { } }
  }
  if (relayClient) { try { relayClient.end(true); } catch (e) { } }
  relayClient = null; relay = null; NET.connected = false;
  NET.hostId = null;
  NET.players.clear();
  NET.skins.clear();
  NET._announced.clear();
  _outQ.length = 0;
  if (_outFlushTimer) { clearTimeout(_outFlushTimer); _outFlushTimer = 0; }
  closeAllPeerLinks();
  resetPingState();
  LocalBus.close();
  updateNetBadge();
  updatePingMeter();
}
function updateNetBadge(force) {
  const el = document.getElementById('netBadge');
  if (!el) return;
  let text = 'not connected', cls = 'off';
  if (NET.mode === 'idle') { text = 'not connected'; }
  else if (!NET.connected || force === 'reconnecting') { text = 'reconnecting'; cls = 'warn'; }
  else if (NET.transport === 'local') { text = 'local mode'; cls = 'warn'; }
  else if (NET.transport === 'offline') { text = 'offline mode'; cls = 'warn'; }
  else { text = relayName() + ' relay'; cls = 'on'; }
  el.textContent = text;
  el.className = 'net-' + cls;
}

/* ---- Room buttons ---- */
btnCreateRoom.addEventListener('click', async () => {
  if (NET.creating) return;
  requestAppFullscreen();
  NET.creating = true;
  btnCreateRoom.disabled = true; btnJoinRoom.disabled = true; btnStartGame.disabled = true;
  teardownRelay(true);
  resetNetSession();
  /* A fresh room starts with no mode/map/team chosen: the lounge Match
     Master owns those choices now. */
  gameMode = 'bedwars'; currentMapKey = 'standard';
  NET.myName = (hostNameInput.value.trim() || 'Host').slice(0, 16);
  NET.mode = 'host';
  NET.myId = newPeerId('h');
  NET.hostId = NET.myId;
  NET.roomCode = generateRoomCode();
  NET.mapName = currentMapKey;
  NET.players.set(NET.myId, { name: NET.myName, skin: NET.mySkin, slim: !!NET.mySlim, team: null, isHost: true });
  roomCodeEl.textContent = NET.roomCode;
  setLobbyStatus('Creating room.');
  try {
    await connectRoom(NET.roomCode, true);
    if (NET.mode === 'host' && !NET.started) enterPhysicalLobby();
  } catch (e) {
    setLobbyStatus('Could not create the room: ' + (e && e.message ? e.message : 'relay error'));
  } finally {
    NET.creating = false;
    btnCreateRoom.disabled = false; btnJoinRoom.disabled = false;
    rebuildTeamButtons(); rebuildMapButtons(); checkStartReady();
    updateNetBadge();
  }
});

btnJoinRoom.addEventListener('click', async () => {
  if (NET.creating) return;
  const code = (joinCodeInput.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) { setLobbyStatus('Enter a valid room code.'); return; }
  requestAppFullscreen();
  NET.creating = true;
  btnCreateRoom.disabled = true; btnJoinRoom.disabled = true; btnStartGame.disabled = true;
  teardownRelay(true);
  resetNetSession();
  NET.myName = (joinNameInput.value.trim() || 'Player').slice(0, 16);
  NET.mode = 'client';
  NET.myId = peerIdForRoom(code);
  NET.roomCode = code;
  NET.players.set(NET.myId, { name: NET.myName, skin: NET.mySkin, slim: !!NET.mySlim, team: null, isHost: false });
  roomCodeEl.textContent = code;
  setLobbyStatus('Connecting to room ' + code + '.');
  try {
    await connectRoom(code, false);
  } catch (e) {
    setLobbyStatus('Could not join: ' + (e && e.message ? e.message : 'relay error'));
  } finally {
    NET.creating = false;
    btnCreateRoom.disabled = false; btnJoinRoom.disabled = false;
    rebuildTeamButtons(); rebuildMapButtons();
    updateNetBadge();
  }
});

