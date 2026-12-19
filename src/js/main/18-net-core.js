/* ============================================================================
   9. NETWORKING - HiveMQ signalling relay + direct P2P fast lane
   ----------------------------------------------------------------------------
   Each room is a topic namespace on HiveMQ's free public MQTT broker reachable
   over secure WebSockets. The broker carries the lobby (presence, skins,
   roster, lobby snapshots) and the WebRTC signalling handshake, and it is the
   fallback for gameplay packets when a direct link cannot be established.

   Gameplay itself prefers a direct RTCPeerConnection between players (see
   20-webrtc-fast-lane.js): the free broker is great at fan-out but its
   round trips are 200-400 ms from many networks, which is far too slow for
   movement, mining and combat. HiveMQ is the only relay we keep because it is
   the one that stayed reliable under load in testing; every other free
   sandbox either dropped messages or went down, and a flaky relay is worse
   than no choice at all.

       vbw4/<ROOM>/all        broadcast (all gameplay messages)
       vbw4/<ROOM>/u/<id>     direct messages (host -> one player)
       vbw4/<ROOM>/p/<id>     retained presence  (LWT clears it on disconnect)
       vbw4/<ROOM>/sk/<id>    retained player skin
       vbw4/<ROOM>/lobby      retained lobby snapshot (published by the host)

   Retained topics hand a late joiner (or a client that just reconnected) the
   roster, skins and lobby/start state the instant it subscribes, so clients
   repair themselves instead of getting stuck half-initialised.
   ========================================================================== */
const NET_NS = 'vbw4';
const RELAYS = [
  /* The only relay. Free, no account / API key required, and the one public
     broker that stayed reliable under a match's publish rate. EMQX dropped
     messages under load, Mosquitto was frequently congested, and Eclipse was
     not dependable enough to keep as a failover - a relay that silently loses
     packets is worse than retrying the stable one. */
  { key: 'hivemq', name: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt' }
];
const MQTT_CDNS = [
  'https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js',
  'https://unpkg.com/mqtt@5.10.1/dist/mqtt.min.js',
  'https://cdn.jsdelivr.net/npm/mqtt@5/dist/mqtt.min.js'
];
const NET = {
  mode: 'idle',                 // 'idle' | 'host' | 'client'
  transport: 'none',            // 'mqtt' | 'local' | 'offline' | 'none'
  myId: null, roomCode: null, hostId: null, hostPresentAt: 0,
  matchSerial: 0,               // increments per match start so missed starts can be recovered
  _otherHostId: null, _otherHostAt: 0, _hostChecking: false,
  _hostElectionRounds: 0, _relayLost: false,
  players: new Map(),           // id -> { name, skin, slim, team, isHost }
  skins: new Map(),             // id -> { skin, slim }
  myName: 'Player', mySkin: null, mySlim: false,
  started: false, localTeamName: null,
  inLobby: false,               // walking around the physical lounge (not a match)
  teamsTaken: { Red: null, Blue: null, Green: null, Yellow: null },
  mapName: 'standard',
  solo: false,
  botCount: 0,
  botDifficulty: 1,
  creating: false,
  connected: false,
  awaitingNextMatch: false,     // returned to the lobby, ignore retained started:true until host re-starts
  lastLobbyState: null,         // most recent retained lobby snapshot (join handshake)
  _announced: new Set()
};

let relay = null;               // { key, name, url } currently in use
let relayClient = null;         // mqtt.js client
let mqttLib = null;
let mqttLibPromise = null;
let msgSeq = 0;
const seenMsg = new Set();
const seenOrder = [];
const dropTimers = new Map();
let _lobbyPublishQueued = false;
let _lastLobbyStatus = '';

/* ---- Block change log + batching -------------------------------------------
   Every runtime block edit is recorded here so a late joiner (or a player who
   reconnected mid-match) can receive a full diff of the world instead of only
   the edits that happen after they arrive. Changes are coalesced for ~45 ms so
   an explosion sends one or two packets instead of hundreds. */
const blockHistory = new Map();     // "x,y,z" -> [x, y, z, id]
const pendingBlockChanges = new Map();
let blockFlushTimer = 0;
const _worldDiffSentAt = new Map();
function recordBlockChange(x, y, z, id) {
  blockHistory.set(x + ',' + y + ',' + z, [x, y, z, id | 0]);
}
function queueBlockChange(x, y, z, id) {
  recordBlockChange(x, y, z, id);
  pendingBlockChanges.set(x + ',' + y + ',' + z, [x, y, z, id | 0]);
  if (!blockFlushTimer) blockFlushTimer = setTimeout(flushBlockChanges, 45);
}
function flushBlockChanges() {
  blockFlushTimer = 0;
  if (!pendingBlockChanges.size) return;
  const list = [...pendingBlockChanges.values()];
  pendingBlockChanges.clear();
  for (let i = 0; i < list.length; i += 300) netSend({ t: 'blk', b: list.slice(i, i + 300) });
}
function sendWorldDiffTo(peerId) {
  if (!peerId || !NET.started || NET.mode !== 'host') return;
  const now = performance.now();
  if (now - (_worldDiffSentAt.get(peerId) || -1e9) < 2500) return;
  _worldDiffSentAt.set(peerId, now);
  const entries = [...blockHistory.values()];
  if (!entries.length) return;
  const step = start => {
    if (start >= entries.length) return;
    netSendTo(peerId, { t: 'wdiff', b: entries.slice(start, start + 250) }, { qos: 1 });
    if (start + 250 < entries.length) setTimeout(() => step(start + 250), 140);
  };
  step(0);
}

/* ---- mqtt.js loader (CDN fallback chain) ---- */
function loadMqttLib() {
  if (mqttLib && mqttLib.connect) return Promise.resolve(mqttLib);
  if (typeof window !== 'undefined' && window.mqtt && window.mqtt.connect) { mqttLib = window.mqtt; return Promise.resolve(mqttLib); }
  if (mqttLibPromise) return mqttLibPromise;
  mqttLibPromise = new Promise(resolve => {
    let i = 0, finished = false;
    const finish = lib => { if (finished) return; finished = true; clearTimeout(timer); mqttLib = lib || null; resolve(mqttLib); };
    const timer = setTimeout(() => { mqttLibPromise = null; finish(null); }, 12000);
    const next = () => {
      if (window.mqtt && window.mqtt.connect) return finish(window.mqtt);
      if (i >= MQTT_CDNS.length) return finish(null);
      const s = document.createElement('script');
      s.src = MQTT_CDNS[i++]; s.async = true;
      s.onload = () => { if (window.mqtt && window.mqtt.connect) finish(window.mqtt); else { s.remove(); next(); } };
      s.onerror = () => { s.remove(); next(); };
      document.head.appendChild(s);
    };
    next();
  });
  return mqttLibPromise;
}
loadMqttLib();

/* ---- Topic helpers ---- */
function roomBase() { return NET_NS + '/' + NET.roomCode; }
function NT(name) { return roomBase() + '/' + name; }

/* ---- Same-machine fallback bus (used only if HiveMQ is unreachable) ---- */
const LocalBus = {
  ch: null, subs: [],
  open(code) {
    this.close();
    if (typeof BroadcastChannel === 'undefined') return false;
    try { this.ch = new BroadcastChannel(NET_NS + '/' + code); } catch (e) { this.ch = null; return false; }
    this.ch.onmessage = ev => {
      const d = ev.data;
      if (!d || typeof d.topic !== 'string') return;
      if (!this.matches(d.topic)) return;
      dispatchTopic(d.topic, d.payload);
    };
    return true;
  },
  matches(topic) {
    for (const p of this.subs) {
      if (p === topic) return true;
      if (p.slice(-2) === '/+') { const pre = p.slice(0, -1); if (topic.slice(0, pre.length) === pre) return true; }
    }
    return false;
  },
  subscribe(topic) { if (this.subs.indexOf(topic) < 0) this.subs.push(topic); },
  publish(topic, payload) { if (!this.ch) return; try { this.ch.postMessage({ topic, payload }); } catch (e) { } },
  close() { if (this.ch) { try { this.ch.close(); } catch (e) { } } this.ch = null; this.subs = []; }
};

/* ---- Low-level publish / subscribe ---- */
function rawPublish(topic, payload, opts) {
  if (NET.transport === 'local') { LocalBus.publish(topic, payload); return; }
  if (!relayClient) return;
  const body = (payload === undefined) ? '' : JSON.stringify(payload);
  try { relayClient.publish(topic, body, opts || { qos: 0 }, () => { }); } catch (e) { }
}
function rawSubscribe(topic) {
  if (NET.transport === 'local') { LocalBus.subscribe(topic); return; }
  if (!relayClient) return;
  try { relayClient.subscribe(topic, { qos: 1 }, () => { }); } catch (e) { }
}
function subscribeRoomTopics() {
  if (!NET.myId) return;
  rawSubscribe(NT('all'));
  rawSubscribe(NT('lobby'));
  rawSubscribe(NT('p/+'));
  rawSubscribe(NT('sk/+'));
  rawSubscribe(NT('u/' + NET.myId));
}

/* ---- Message envelope helpers ---- */
function stampMsg(msg) {
  if (!msg.from) msg.from = NET.myId || 'anon';
  if (!msg._m) msg._m = (NET.myId || 'anon') + '.' + (++msgSeq).toString(36);
  return msg;
}
/* ---- Outgoing packet batching ----------------------------------------------
   Every netSend() used to open its own MQTT PUBLISH. A player who is walking
   while mining pushed 2-3 separate publishes per frame into the broker, and a
   free shared broker queues those behind everyone else's traffic - that queue
   *is* the lag. We now collect everything produced in one frame and hand the
   broker a single publish (a JSON array) instead. Fewer packets, less broker
   work, lower and more stable latency.

   A 30 ms fallback timer flushes anything sent outside the render loop (chat,
   block edits, lobby clicks) so nothing can get stuck. */
const _outQ = [];
let _outFlushTimer = 0;
function enqueuePublish(topic, msg, qos) {
  if (!topic || !msg) return;
  _outQ.push({ topic, msg, qos: qos ? 1 : 0 });
  if (!_outFlushTimer) _outFlushTimer = setTimeout(flushOutQueue, 30);
}
function flushOutQueue() {
  if (_outFlushTimer) { clearTimeout(_outFlushTimer); _outFlushTimer = 0; }
  if (!_outQ.length) return;
  const groups = new Map();
  for (const item of _outQ) {
    const key = item.topic + '\u0000' + item.qos;
    let g = groups.get(key);
    if (!g) { g = { topic: item.topic, qos: item.qos, items: [] }; groups.set(key, g); }
    g.items.push(item.msg);
  }
  _outQ.length = 0;
  for (const g of groups.values()) {
    rawPublish(g.topic, g.items.length === 1 ? g.items[0] : g.items, { qos: g.qos });
  }
}
function netQoSFor(msg) {
  /* Position, mining feedback and latency probes are worthless once late, so
     they never wait for an acknowledgement. Durable events stay QoS 1. */
  return (msg.t === 'st' || msg.t === 'mine' || msg.t === 'pi' || msg.t === 'po') ? 0 : 1;
}
const NET_ALWAYS_RELAY = { start: 1, 'lobby-return': 1, end: 1, who: 1 };
function netSend(msg, opts) {
  if (!msg || !msg.t || !NET.myId || NET.mode === 'idle') return;
  /* Solo matches have no relay at all. Queueing publishes only to have
     rawPublish() drop them still costs a JSON-free object plus a 30 ms timer
     per message, and generator pickups can emit dozens per second. */
  if (NET.transport === 'offline') return;
  stampMsg(msg);
  /* Prefer the direct WebRTC channel; fall back to the relay only for peers
     that have not (or cannot) connect P2P. Duplicate copies are harmless:
     handleNetData drops them by message id. Match-control messages are ALSO
     copied over the relay because a half-open P2P link can swallow a start
     or lobby-return packet without reporting an error. */
  let overRelay = NET.players.size <= 1 || !!NET_ALWAYS_RELAY[msg.t];
  for (const pid of NET.players.keys()) {
    if (pid === NET.myId) continue;
    if (!dcSend(PEER.get(pid), msg)) overRelay = true;
  }
  if (!overRelay) return;
  enqueuePublish(NT('all'), msg, (opts && opts.qos !== undefined) ? opts.qos : netQoSFor(msg));
}
function netSendTo(id, msg, opts) {
  if (!msg || !msg.t || !id || !NET.myId || id === NET.myId) return;
  stampMsg(msg);
  if (dcSend(PEER.get(id), msg)) return;
  const qos = (opts && opts.qos !== undefined) ? opts.qos : netQoSFor(msg);
  /* Latency probes must measure the broker, not our own 30 ms batch timer.
     They are tiny QoS 0 packets, so publishing them immediately is cheap and
     keeps the RTT honest. */
  if (msg.t === 'pi' || msg.t === 'po') { rawPublish(NT('u/' + id), msg, { qos }); return; }
  enqueuePublish(NT('u/' + id), msg, qos);
}
/* Kept as a named no-op so stale call sites cannot crash; the broker already
   fans every broadcast out to all subscribers, so relaying is unnecessary. */
function netRelay() { }

