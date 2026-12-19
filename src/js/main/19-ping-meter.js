/* ============================================================================
   LATENCY MEASUREMENT / PING METER
   ----------------------------------------------------------------------------
   A relay is only ever as fast as the broker in the middle, so instead of
   guessing we measure it continuously:
     · every remote player is pinged directly every ~1.2 s
       (client -> broker -> peer -> broker -> client)
     · the broker itself is pinged every ~2 s
       (client -> broker -> client, used for the HUD meter when alone)
   The round-trip times feed the top-left HUD meter and the ping shown on
   every player's nametag. All probes are QoS 0 and tiny, so they cost the
   broker almost nothing.
   ========================================================================== */
const PING = {
  self: { rtt: 0, ema: 0, at: 0 },
  peers: new Map(),          // id -> { rtt, ema, at }
  seq: 0,
  pending: new Map(),        // token -> { ts, peer }
  lastPeerPing: 0,
  lastSelfPing: 0,
  lastRelayRecord: 0,
  lastPresence: 0
};
const PING_PEER_INTERVAL = 1.2;
const PING_SELF_INTERVAL = 2.0;
const PING_STALE_MS = 8000;

function pingToken() { return (NET.myId || 'anon') + '.' + (++PING.seq).toString(36); }
function resetPingState() {
  PING.self.rtt = 0; PING.self.ema = 0; PING.self.at = 0;
  PING.peers.clear(); PING.pending.clear();
  PING.lastPeerPing = 0; PING.lastSelfPing = 0; PING.lastRelayRecord = 0; PING.lastPresence = 0;
}
/* Called when a peer switches between the relay and a direct link so old
   in-flight probes (and the old path's EMA) cannot pollute the new latency. */
function resetPeerPing(id) {
  if (!id) return;
  PING.peers.delete(id);
  for (const [n, rec] of PING.pending) if (rec.peer === id) PING.pending.delete(n);
  PING.lastPeerPing = 0;
}
function pingTick() {
  if (!NET.myId || !NET.connected || NET.transport !== 'mqtt' || !relayClient) return;
  /* Always timestamp with the real clock at send time. The rAF timestamp can
     be a whole slow frame behind once simulation/render work has run, which
     made the measured RTT include that frame time. */
  const now = performance.now();
  /* Drop a direct link that went silent; traffic falls back to the relay and
     the link is retried a bit later. */
  for (const [id, link] of PEER) {
    if (!link.openedAt || !peerLinkOpen(link)) continue;
    if (now - Math.max(link.lastRecv, link.openedAt) > 6000) closePeerLink(id, true);
  }
  /* Keep trying to put every peer on a direct link; the relay covers the
     meantime, so this only ever improves latency. */
  maintainPeerLinks(now);
  /* A client that stopped hearing the host's periodic presence (tab crashed
     or slept without a timely LWT) elects a replacement instead of waiting
     forever on a dead host. */
  if (NET.mode === 'client' && NET.hostId && NET.hostPresentAt && now - NET.hostPresentAt > 20000) {
    const hid = NET.hostId;
    if (NET.players.has(hid)) dropPeer(hid);
    else { NET.hostId = null; NET.hostPresentAt = 0; NET._hostElectionRounds = 0; scheduleHostElection(600); }
  }
  const t = now / 1000;
  if (t - PING.lastPeerPing >= PING_PEER_INTERVAL) {
    PING.lastPeerPing = t;
    for (const id of NET.players.keys()) {
      if (id === NET.myId) continue;
      const n = pingToken();
      PING.pending.set(n, { ts: now, peer: id });
      netSendTo(id, { t: 'pi', n }, { qos: 0 });
    }
  }
  if (t - PING.lastSelfPing >= PING_SELF_INTERVAL) {
    PING.lastSelfPing = t;
    const n = pingToken();
    PING.pending.set(n, { ts: now, peer: NET.myId });
    /* Guarded self-publish: netSendTo filters our own id on purpose. */
    rawPublish(NT('u/' + NET.myId), stampMsg({ t: 'pi', n, self: 1 }), { qos: 0 });
  }
  /* Re-assert presence periodically. Retained presence is wiped by an LWT that
     can race a reconnect (old socket times out after the new one republished),
     and a lost presence topic makes a player invisible to the room while their
     P2P traffic keeps working. A tiny retained publish every few seconds heals
     that within one interval. */
  const holdHostPresence = NET.mode === 'host' && NET._hostChecking;
  if (!holdHostPresence && t - PING.lastPresence >= 4) {
    PING.lastPresence = t;
    publishPresence();
    /* While a match is running, keep the retained lobby snapshot fresh so a
       guest that missed the start packet can recover from the next snapshot. */
    if (NET.mode === 'host' && NET.started) publishLobbyState();
  }
  for (const [n, rec] of PING.pending) if (now - rec.ts > 5000) PING.pending.delete(n);
}
function finalizePing(token, now) {
  const rec = PING.pending.get(token);
  if (!rec) return;
  PING.pending.delete(token);
  if (rec.peer !== NET.myId && !NET.players.has(rec.peer)) return;
  const rtt = Math.max(0, Math.round(now - rec.ts));
  if (rec.peer === NET.myId) {
    PING.self.rtt = rtt;
    PING.self.ema = PING.self.ema ? PING.self.ema * 0.7 + rtt * 0.3 : rtt;
    PING.self.at = now;
    if (relay && relay.key && relay.key !== 'local' && now - PING.lastRelayRecord > 20000) {
      PING.lastRelayRecord = now;
      recordRelayRtt(relay.key, PING.self.ema);
    }
  } else {
    const e = PING.peers.get(rec.peer) || { rtt: 0, ema: 0, at: 0, sentAt: 0 };
    /* A slow probe from an older path must not overwrite a newer sample. */
    if (e.sentAt && rec.ts < e.sentAt) return;
    e.sentAt = rec.ts;
    e.rtt = rtt;
    e.ema = e.ema ? e.ema * 0.7 + rtt * 0.3 : rtt;
    e.at = now;
    PING.peers.set(rec.peer, e);
  }
}
function handlePingRequest(data, src) {
  if (data && data.self) { finalizePing(data.n, performance.now()); return; }
  const target = (data && data.from) || src;
  if (!target || target === NET.myId) return;
  netSendTo(target, { t: 'po', n: data.n, sp: Math.round(PING.self.ema) }, { qos: 0 });
}
function peerPingMs(id) {
  const e = PING.peers.get(id);
  if (!e || !e.at) return null;
  if (performance.now() - e.at > PING_STALE_MS) return null;
  return Math.max(0, Math.round(e.ema || e.rtt));
}
function localPingMs() {
  /* Gameplay latency is what matters, so report the average latency to the
     other players (direct P2P when the fast lane is up). Only when the room
     has nobody else in it fall back to the broker self-probe; otherwise a
     pending peer probe would briefly display the relay's high RTT. */
  let hasRemote = false;
  for (const id of NET.players.keys()) if (id !== NET.myId) { hasRemote = true; break; }
  let sum = 0, n = 0;
  for (const e of PING.peers.values()) {
    if (!e.at || performance.now() - e.at > PING_STALE_MS) continue;
    sum += Math.round(e.ema || e.rtt); n++;
  }
  if (n) return Math.round(sum / n);
  if (hasRemote) return null;
  if (PING.self.at && performance.now() - PING.self.at < PING_STALE_MS) return Math.round(PING.self.ema || PING.self.rtt);
  return null;
}
function linkModeLabel() {
  let open = 0, total = 0;
  for (const id of NET.players.keys()) {
    if (id === NET.myId) continue;
    total++;
    if (peerLinkOpen(PEER.get(id))) open++;
  }
  if (!total) return 'RELAY';
  if (open === total) return 'P2P';
  return open > 0 ? 'MIX' : 'RELAY';
}
function pingColor(ms) { return ms === null ? '#8a93a8' : ms < 90 ? '#7fe0a0' : ms < 180 ? '#ffd966' : '#ff7a7a'; }
function updatePingMeter() {
  const meter = document.getElementById('pingMeter');
  const textEl = document.getElementById('pingText');
  if (!meter || !textEl) return;
  let text = 'PING -- ms', cls = 'ping-idle';
  if (NET.connected && NET.transport === 'mqtt') {
    const ms = localPingMs();
    const mode = linkModeLabel();
    if (ms === null) { text = 'PING -- ms · ' + mode; cls = 'ping-idle'; }
    else { text = 'PING ' + ms + ' ms · ' + mode; cls = ms < 90 ? 'ping-good' : ms < 180 ? 'ping-ok' : 'ping-bad'; }
  } else if (NET.transport === 'local') {
    text = 'PING 0 ms · LOCAL'; cls = 'ping-good';
  } else if (NET.transport === 'offline') {
    text = 'PING -- ms · OFFLINE'; cls = 'ping-idle';
  }
  if (textEl.textContent !== text) textEl.textContent = text;
  if (meter.className !== cls) meter.className = cls;
}

