/* ---- Relay latency cache ---------------------------------------------------
   Free public brokers are wildly different depending on where you are: the
   same broker can answer in 25 ms from one city and 400 ms from another. We
   remember the round-trip time we measured for each broker and try the lowest
   first on the next session, so a lobby keeps landing on the smoothest server
   instead of re-discovering it (and its bad days) every time. */
const RELAY_STATS_KEY = 'vbw6_relay_rtt';
function relayStats() {
  try {
    const raw = localStorage.getItem(RELAY_STATS_KEY);
    const o = raw ? JSON.parse(raw) : null;
    return (o && typeof o === 'object') ? o : {};
  } catch (e) { return {}; }
}
function recordRelayRtt(key, rtt) {
  if (!key || !(rtt > 0)) return;
  try {
    const o = relayStats();
    const prev = o[key];
    o[key] = { rtt: Math.round(prev && prev.rtt > 0 ? prev.rtt * 0.5 + rtt * 0.5 : rtt), at: Date.now() };
    localStorage.setItem(RELAY_STATS_KEY, JSON.stringify(o));
  } catch (e) { }
}
function recordRelayFailure(key) {
  if (!key) return;
  try {
    const o = relayStats();
    const prev = o[key] || {};
    o[key] = { rtt: prev.rtt > 0 ? prev.rtt : 0, at: Date.now(), failed: 1 };
    localStorage.setItem(RELAY_STATS_KEY, JSON.stringify(o));
  } catch (e) { }
}
function cachedRelayRtt(key, maxAgeMs) {
  const s = relayStats()[key];
  if (!s || !(s.rtt > 0)) return null;
  if (maxAgeMs && Date.now() - (s.at || 0) > maxAgeMs) return null;
  return s.rtt;
}
function medianOf(a) {
  if (!a || !a.length) return null;
  const s = a.slice().sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

/* ---- Active relay probe ----------------------------------------------------
   Connects to a broker, subscribes to a throw-away echo topic and publishes a
   few tokens to it. What comes back is the real client -> broker -> client
   round trip, i.e. exactly the latency MQTT gameplay traffic sees. */
function probeRelay(info, timeoutMs) {
  return new Promise(resolve => {
    if (!mqttLib || !mqttLib.connect) { resolve(null); return; }
    const clientId = (NET_NS + '_probe_' + Math.random().toString(36).slice(2, 10)).slice(0, 64);
    const echoTopic = NET_NS + '/probe/' + clientId;
    const samples = [];
    const pending = new Map();
    let client = null, done = false, attempts = 0, token = 0;
    let capTimer = 0, stepTimer = 0;
    const finish = () => {
      if (done) return; done = true;
      clearTimeout(capTimer); clearTimeout(stepTimer);
      try { if (client) client.end(true); } catch (e) { }
      resolve(samples.length ? medianOf(samples) : null);
    };
    capTimer = setTimeout(finish, timeoutMs || 3200);
    try {
      client = mqttLib.connect(info.url, {
        clientId, clean: true, protocolVersion: 4, keepalive: 15,
        reconnectPeriod: 0, connectTimeout: 2800, queueQoSZero: false
      });
    } catch (e) { finish(); return; }
    client.on('error', finish);
    client.on('close', finish);
    client.on('message', (topic, buf) => {
      if (topic !== echoTopic) return;
      const key = buf && buf.toString();
      const sentAt = pending.get(key);
      if (!sentAt) return;
      pending.delete(key);
      samples.push(performance.now() - sentAt);
      if (samples.length >= 3) { finish(); return; }
      clearTimeout(stepTimer);
      stepTimer = setTimeout(sendProbe, 120);
    });
    client.on('connect', () => {
      client.subscribe(echoTopic, { qos: 0 }, err => {
        if (err) { finish(); return; }
        stepTimer = setTimeout(sendProbe, 60);
      });
    });
    function sendProbe() {
      if (done) return;
      const key = String(++token);
      pending.set(key, performance.now());
      try { client.publish(echoTopic, key, { qos: 0 }); } catch (e) { finish(); return; }
      clearTimeout(stepTimer);
      stepTimer = setTimeout(() => {
        if (done) return;
        if (++attempts >= 5) finish();
        else sendProbe();
      }, 650);
    }
  });
}

/* Probe every candidate in parallel and put the quickest first. Results are
   cached (failures too, for 10 minutes), so this costs ~1-3 s once and is
   instant afterwards - a dead sandbox is not re-probed on every room. */
async function rankRelaysByLatency(cands) {
  if (!cands || cands.length < 2) return cands || [];
  const now = Date.now();
  const stats = relayStats();
  const scored = cands.map(c => {
    const s = stats[c.key];
    const age = s ? now - (s.at || 0) : Infinity;
    const fresh = !!s && (s.rtt > 0 ? age < 30 * 60 * 1000 : (!!s.failed && age < 10 * 60 * 1000));
    return { c, rtt: s && s.rtt > 0 ? s.rtt : null, fresh };
  });
  const todo = scored.filter(x => !x.fresh);
  if (todo.length) {
    if (typeof setLobbyStatus === 'function') setLobbyStatus('Measuring latency of ' + todo.length + ' free relay' + (todo.length > 1 ? 's' : '') + '.');
    const results = await Promise.all(todo.map(async x => {
      let rtt = null;
      try { rtt = await probeRelay(x.c, 3200); } catch (e) { rtt = null; }
      if (rtt !== null && rtt > 0) { recordRelayRtt(x.c.key, rtt); return { x, rtt }; }
      recordRelayFailure(x.c.key);
      return { x, rtt: null };
    }));
    for (const r of results) r.x.rtt = r.rtt;
  }
  scored.sort((a, b) => (a.rtt === null ? 1e9 : a.rtt) - (b.rtt === null ? 1e9 : b.rtt));
  return scored.map(x => x.c);
}


function rebuildTeamButtons() {
  teamGridEl.innerHTML = '';
  const locked = lobbyLocked();
  for (const team of TEAMS) {
    const el = document.createElement('div'); el.className = 'team-slot';
    el.style.background = '#' + team.hex.toString(16).padStart(6, '0');
    const owner = NET.teamsTaken[team.name];
    const mine = NET.localTeamName === team.name;
    const sub = document.createElement('span'); sub.className = 'sub';
    let subText = '';
    if (owner) { const p = NET.players.get(owner); subText = p ? p.name : (mine ? NET.myName : ''); if (owner === NET.myId) subText = 'YOU'; } else subText = '';
    sub.textContent = subText; el.textContent = team.name; el.appendChild(sub);
    if (owner && owner !== NET.myId) el.classList.add('taken');
    if (locked) el.classList.add('locked');
    if (mine) el.classList.add('mine');
    el.addEventListener('click', () => pickTeam(team.name));
    teamGridEl.appendChild(el);
  }
  rebuildLobbyPlayers();
  if (NET.inLobby) updateLobbyHud();
  if (matchConfigOpen) renderMatchConfig();
}
function lobbyLocked() { return NET.started || _countdownRunning; }
function rebuildMapButtons() {
  if (!mapGridEl) return;
  mapGridEl.innerHTML = '';
  for (const m of MAP_OPTIONS) {
    const el = document.createElement('div');
    el.className = 'map-slot' + (currentMapKey === m.key ? ' selected' : '');
    if ((NET.mode !== 'host' && NET.mode !== 'idle') || lobbyLocked()) el.classList.add('locked');
    el.textContent = m.name; el.title = m.desc;
    el.addEventListener('click', () => {
      if (NET.mode !== 'host' && NET.mode !== 'idle') return;
      if (lobbyLocked()) return;
      currentMapKey = m.key; NET.mapName = m.key;
      rebuildMapButtons();
      if (NET.inLobby) updateLobbyHud();
      if (NET.mode === 'host') publishLobbyStateSoon();
    });
    mapGridEl.appendChild(el);
  }
}
