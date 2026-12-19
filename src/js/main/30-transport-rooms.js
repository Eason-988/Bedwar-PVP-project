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
  client.on('reconnect', () => { if (!isCurrent()) return; NET.connected = false; NET._relayLost = true; updateNetBadge('reconnecting'); });
  client.on('close', () => { if (!isCurrent()) return; NET.connected = false; if (NET.transport === 'mqtt') NET._relayLost = true; updateNetBadge('reconnecting'); });
  client.on('offline', () => { if (!isCurrent()) return; NET.connected = false; if (NET.transport === 'mqtt') NET._relayLost = true; updateNetBadge('reconnecting'); });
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
    const limit = timeoutMs || 8000;
    const timer = setTimeout(() => finish(new Error('connection timed out')), limit);
    try {
      client = mqttLib.connect(info.url, {
        clientId, clean: true, protocolVersion: 4,
        keepalive: 20, reconnectPeriod: 0,
        connectTimeout: Math.max(3000, limit - 1000),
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
  const wasLost = NET._relayLost;
  NET._relayLost = false;
  const checkingHost = NET.mode === 'host' && wasLost && NET.transport === 'mqtt' && !NET.solo;
  if (checkingHost) beginHostCheck();
  else if (NET.mode === 'host') NET.hostPresentAt = performance.now();
  if (!NET.players.has(NET.myId)) {
    NET.players.set(NET.myId, { name: NET.myName, skin: NET.mySkin, slim: !!NET.mySlim, team: NET.localTeamName, isHost: NET.mode === 'host' });
  }
  subscribeRoomTopics();
  if (!checkingHost) publishPresence();
  publishMySkin();
  if (NET.mode === 'host' && !checkingHost) publishLobbyState();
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
function delayMs(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
function hostIsPresent() {
  if (!NET.hostId || !NET.players.has(NET.hostId)) return false;
  /* Require a real presence assertion (not only a stale retained lobby
     snapshot) and keep it fresh; the host answers our periodic `who`. */
  return !!NET.hostPresentAt && (performance.now() - NET.hostPresentAt < 15000);
}
function waitForHost(ms) {
  if (NET.mode === 'host') return Promise.resolve(true);
  return new Promise(resolve => {
    const start = performance.now();
    let lastWho = -1e9;
    const tick = () => {
      if (hostIsPresent()) return resolve(true);
      const now = performance.now();
      /* Retained presence can be lost to an LWT race or a missed SUBSCRIBE.
         Nudging the room makes an online host republish presence + lobby. */
      if (now - lastWho >= 800 && NET.connected && NET.transport === 'mqtt') {
        lastWho = now;
        netSend({ t: 'who' });
      }
      if (now - start > ms) return resolve(false);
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
  NET.hostId = null;
  NET.hostPresentAt = 0;
  NET.lastLobbyState = null;
  NET.joinRejected = false;
  const lib = await loadMqttLib();
  if (!lib || !lib.connect) {
    NET.transport = 'none';
    setLobbyStatus('Could not load the relay library. Check your internet connection and try again.');
    return false;
  }
  /* HiveMQ is the only relay. Never silently create or join a local-only room
     when it is briefly unreachable: retry the handshake first, then fail
     loudly so the player knows the room is not visible to other players. */
  const info = RELAYS[0];
  const MAX_TRIES = 3;
  let client = null;
  for (let attempt = 1; attempt <= MAX_TRIES && !client; attempt++) {
    setLobbyStatus((asHost ? 'Connecting to ' : 'Looking for room on ') + info.name +
      (attempt > 1 ? ' (retry ' + (attempt - 1) + '/' + (MAX_TRIES - 1) + ')' : ''));
    try { client = await mqttConnectOnce(info, 8000); }
    catch (e) { if (attempt < MAX_TRIES) await delayMs(400 + attempt * 400); }
  }
  if (!client) {
    NET.transport = 'none';
    if (asHost) setLobbyStatus('Could not create the room: ' + info.name + ' is unreachable. Check your connection and try again.');
    else setLobbyStatus('Could not reach ' + info.name + '. Check your connection and try again.');
    return false;
  }
  relay = info; relayClient = client; NET.transport = 'mqtt';
  try { client.options.reconnectPeriod = 1600; } catch (e) { }
  attachRelayHandlers(client);
  onRelayReady();
  if (asHost) return true;
  let found = await waitForHost(6500);
  if (!found) {
    /* A fresh connection recovers from a dropped SUBSCRIBE or a host that
       reconnected while we were looking, without declaring the room missing. */
    setLobbyStatus('Still looking for room ' + code + ' on ' + info.name + '.');
    teardownRelay(true);
    let retryClient = null;
    try { retryClient = await mqttConnectOnce(info, 8000); } catch (e) { retryClient = null; }
    if (retryClient) {
      relay = info; relayClient = retryClient; NET.transport = 'mqtt';
      try { retryClient.options.reconnectPeriod = 1600; } catch (e) { }
      attachRelayHandlers(retryClient);
      onRelayReady();
      found = await waitForHost(5000);
    }
  }
  if (!found) {
    teardownRelay(true);
    NET.transport = 'none';
    setLobbyStatus('Room ' + code + ' was not found on HiveMQ. Check the code, or make sure the host is online.');
    return false;
  }
  const state = await waitForLobbyState(2500);
  if (NET.joinRejected || (state && state.started && !NET.inLobby)) {
    setLobbyStatus('That match has already started. You can join again when the host returns to the lobby.');
    teardownRelay(true);
    NET.transport = 'none';
    NET.joinRejected = false;
    NET.mode = 'idle'; NET.roomCode = null; NET.myId = null;
    return false;
  }
  return true;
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
    setLobbyStatus('HiveMQ unreachable - room is in local mode (same-browser tabs only).');
  } else if (NET.mode === 'client' && !NET.hostId) {
    setLobbyStatus('HiveMQ unreachable - local mode has no other players.');
  }
  updateNetBadge();
}
function teardownRelay(publishLeave) {
  const oldClient = relayClient;
  if (publishLeave && NET.myId && oldClient && NET.transport !== 'local' && NET.transport !== 'offline') {
    /* Best-effort retained cleanup; the MQTT last-will also clears presence
       if the tab is closed before these packets reach the broker. QoS 1 so a
       graceful end() below flushes them before DISCONNECT. */
    try { rawPublish(NT('p/' + NET.myId), undefined, { qos: 1, retain: true }); } catch (e) { }
    try { rawPublish(NT('sk/' + NET.myId), undefined, { qos: 1, retain: true }); } catch (e) { }
    if (NET.mode === 'host') { try { rawPublish(NT('lobby'), undefined, { qos: 1, retain: true }); } catch (e) { } }
  }
  relayClient = null; relay = null; NET.connected = false;
  if (oldClient) {
    /* A clean DISCONNECT suppresses the last-will. Force-closing here used to
       fire the LWT later, wiping the retained presence we had just published
       on the next connection (same peer id) and making the room look gone. */
    try { oldClient.end(false); } catch (e) { try { oldClient.end(true); } catch (e2) { } }
    setTimeout(() => { try { oldClient.end(true); } catch (e) { } }, 1500);
  }
  NET.hostId = null;
  NET.hostPresentAt = 0;
  NET.lastLobbyState = null;
  NET.joinRejected = false;
  NET._hostChecking = false;
  NET._relayLost = false;
  NET._otherHostId = null; NET._otherHostAt = 0;
  NET._hostElectionRounds = 0;
  if (typeof cancelHostElection === 'function') cancelHostElection();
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
    const ok = await connectRoom(NET.roomCode, true);
    if (ok && NET.mode === 'host' && NET.transport === 'mqtt' && !NET.started) enterPhysicalLobby();
    else if (!ok) {
      NET.mode = 'idle'; NET.roomCode = null; NET.myId = null; NET.hostId = null; NET.hostPresentAt = 0;
      NET.transport = 'none'; relay = null;
      roomCodeEl.textContent = '------';
      rebuildTeamButtons(); rebuildMapButtons(); checkStartReady();
      updateNetBadge();
    }
  } catch (e) {
    NET.mode = 'idle'; NET.roomCode = null; NET.myId = null; NET.hostId = null; NET.hostPresentAt = 0;
    NET.transport = 'none'; relay = null;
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
    const ok = await connectRoom(code, false);
    if (!ok) {
      NET.mode = 'idle'; NET.roomCode = null; NET.myId = null; NET.hostId = null; NET.hostPresentAt = 0;
      NET.transport = 'none'; relay = null;
      roomCodeEl.textContent = '';
      rebuildTeamButtons(); rebuildMapButtons();
    }
  } catch (e) {
    NET.mode = 'idle'; NET.roomCode = null; NET.myId = null; NET.hostId = null; NET.hostPresentAt = 0;
    NET.transport = 'none'; relay = null;
    setLobbyStatus('Could not join: ' + (e && e.message ? e.message : 'relay error'));
  } finally {
    NET.creating = false;
    btnCreateRoom.disabled = false; btnJoinRoom.disabled = false;
    rebuildTeamButtons(); rebuildMapButtons();
    updateNetBadge();
  }
});

